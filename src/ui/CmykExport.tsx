import { useEffect, useRef, useState } from 'react';
import { geometry } from '../core/geometry';
import { buildRasterPdf, deflate, inkCoverage, neutralToK, outputCondition } from '../core/pdfx';
import type { RasterPage, OutputProfile } from '../core/pdfx';
import { authorNames, bookOf, fullTitle } from '../core/project';
import type { Project } from '../core/types';
import { assertOnlineFontOutputAllowed } from '../core/fontChecks';
import {useEditor} from './store';
import { Sheet } from '../template/Sheet';
import { fileTitle } from '../template/output';
import type { Plate } from '../template/finishes';
import { allowProfileBackup, builtinProfiles, importProfiles, listProfiles, loadProfile, removeProfile, rgbaToCmyk } from './icc';
import type { IccMeta, RenderIntent } from './icc';
import { renderToCanvas } from './snapshot';
import { ColorManagementCenter } from './ColorManagementCenter';
import { prepareOpenOutputProfile, preparePsgOutputProfile } from '../icc/output-profile';
import { isPsgV2Id, psgV2Profile } from '../icc/open-v2';
import { bestIcc } from '../icc/recommend';
import { IccRecommend, readIccPick } from './IccRecommend';
import { selectedIcc, isRetiredIccId } from '../icc/registry';

/** 這個瀏覽器記住的 CMYK 輸出選項（ICC 本身也存在瀏覽器，不在書稿裡）。 */
const PREF = 'qjyw-cmyk-pref';
interface Pref { icc: string; intent: RenderIntent; dpi: number; neutralK: boolean; tac: number }
const DEFAULT_PREF: Pref = { icc: '', intent: 'relative', dpi: 400, neutralK: true, tac: 300 };
const readPref = (): Pref => {
  try {
    const stored = { ...DEFAULT_PREF, ...JSON.parse(localStorage.getItem(PREF) ?? '{}') } as Pref;
    // 從未選過時預設用 PSG 自建的推薦描述檔；已選過（含舊版 Amethyst）一律照舊，不靜默替換。
    if (!stored.icc) { const pick = readIccPick(); stored.icc = bestIcc(pick.region, pick.paper, 'cover')?.profile.id ?? ''; }
    return stored;
  } catch {
    return DEFAULT_PREF;
  }
};

const DPIS = [300, 400, 600];

type State =
  | { kind: 'idle' }
  | { kind: 'busy'; text: string }
  | { kind: 'done'; text: string; warn: boolean }
  | { kind: 'error'; text: string };

/**
 * CMYK 交印 PDF：把印刷版印張在本機點陣化，以印廠的 ICC 設定檔（Little CMS）轉成 CMYK，
 * 寫成 PDF/X-1a 結構（OutputIntent、TrimBox、BleedBox）。全部在瀏覽器裡完成，不經過伺服器。
 */
export function CmykExport({ project, volumes, part, plate, blocked }: { project: Project; volumes: number[]; part?: 'jacket' | 'case'; plate?: Plate | null; blocked: boolean }) {
  const [profiles, setProfiles] = useState<IccMeta[]>(builtinProfiles);
  const [pref, setPref] = useState<Pref>(readPref);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [acceptedCandidate, setAcceptedCandidate] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void listProfiles().then(items => { if (active) setProfiles(items); }).catch(() => {
      if (active) setState({ kind: 'error', text: '無法讀取本機或同步 ICC；內建試印候選仍可使用。請確認瀏覽器儲存權限。' });
    });
    return () => { active = false; };
  }, []);
  const update = (p: Partial<Pref>) => {
    const next = { ...pref, ...p };
    setPref(next);
    try {
      localStorage.setItem(PREF, JSON.stringify(next));
    } catch {
      /* 無痕模式下存不了，只影響下次的預設值 */
    }
  };
  const chosen = selectedIcc(profiles, pref.icc);
  const needsAcceptance = !!chosen?.experimental && acceptedCandidate !== chosen.id;

  const onImport = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      let last: IccMeta | null = null;
      const names: string[] = [];
      const skipped: string[] = [];
      for (const f of [...files]) {
        const r = await importProfiles(f);
        names.push(...r.added.map((x) => x.name));
        skipped.push(...r.skipped);
        last = r.added[0] ?? last;
      }
      setProfiles(await listProfiles());
      if (last) update({ icc: last.id });
      setState({ kind: 'done', warn: false, text: `已匯入 ${names.join('、')}${skipped.length ? `；略過非 CMYK 的 ${skipped.join('、')}` : ''}。` });
    } catch (e) {
      setState({ kind: 'error', text: e instanceof Error ? e.message : '匯入失敗。' });
    }
  };

  const run = async () => {
    if (!chosen || needsAcceptance || blocked) return;
    try {
      const guard=()=>{const current=useEditor.getState().project;assertOnlineFontOutputAllowed(current?.id===project.id?current:project);};
      guard();
      setState({ kind: 'busy', text: `載入 ${chosen.name}…` });
      const profile = await loadProfile(chosen.id);
      if (!profile) return setState({ kind: 'error', text: '找不到這個設定檔，請重新匯入。' });
      const outputProfile: OutputProfile = chosen.builtin && isPsgV2Id(chosen.id) ? await preparePsgOutputProfile(chosen.id, profile.bytes)
        : chosen.builtin && chosen.condition ? await prepareOpenOutputProfile(chosen.condition,profile.bytes) : {bytes:profile.bytes,name:profile.name};
      const pages: RasterPage[] = [];
      let maxInk = 0, over = 0, peakK = 0;
      const effectiveTac = Math.min(pref.tac, chosen.tac ?? pref.tac);
      for (const [n, i] of volumes.entries()) {
        guard();
        const book = bookOf(project, i, part);
        const g = geometry(book.spec, 'print');
        const label = volumes.length > 1 ? `第 ${n + 1}／${volumes.length} 冊：` : '';
        setState({ kind: 'busy', text: `${label}點陣化（${pref.dpi} dpi）…` });
        const canvas = await renderToCanvas(<Sheet book={book} mode="print" plate={plate ?? undefined} />, {
          pixelRatio: pref.dpi / 96,
          physicalSizeMm: g.page,
          background: plate ? '#ffffff' : book.style.palette.paper,
          select: (h) => h.querySelector('.psg-sheet'),
        });
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('canvas');
        const { width, height } = canvas;
        const rgba = ctx.getImageData(0, 0, width, height).data;
        canvas.width = canvas.height = 0;
        const { cmyk, rgb } = await rgbaToCmyk(rgba, profile.bytes, pref.intent, (d) => setState({ kind: 'busy', text: `${label}轉換 CMYK ${Math.round(d * 100)}%` }));
        // 工藝版一律只用黑版
        if (pref.neutralK || plate) neutralToK(rgb, cmyk);
        const ink = inkCoverage(cmyk, effectiveTac);
        for (let k = 3; k < cmyk.length; k += 4) peakK = Math.max(peakK, cmyk[k]! * 100 / 255);
        maxInk = Math.max(maxInk, ink.max);
        over = Math.max(over, ink.over);
        setState({ kind: 'busy', text: `${label}壓縮影像…` });
        const deflated = await deflate(cmyk);
        const b = g.bleed;
        pages.push({
          widthMm: g.page.width,
          heightMm: g.page.height,
          trim: { x: b, y: b, width: g.trim.width, height: g.trim.height },
          bleed: { x: 0, y: 0, width: g.page.width, height: g.page.height },
          image: { width, height, components: 4, deflated },
        });
      }
      setState({ kind: 'busy', text: '寫入 PDF…' });
      const bytes = await buildRasterPdf({
        pages,
        profile: outputProfile,
        title: `${fullTitle(project.content) || project.name}（${part === 'case' ? '書殼' : '封面'}）`,
        author: authorNames(project.content).join('、'),
        subject: project.content.subtitle,
        keywords: project.content.keywords,
      });
      guard();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileTitle(project, 'print', volumes, part, plate)}_CMYK${chosen.experimental ? '_試印' : ''}.pdf`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      const cond = outputCondition(outputProfile.name, outputProfile.registeredCondition);
      const overLimit = over > 0;
      const exceedsGeneratedK = chosen.maxK !== undefined && peakK > chosen.maxK + 0.5 * 100 / 255 + 1e-9;
      const warn = overLimit || exceedsGeneratedK || !!chosen.experimental;
      setState({
        kind: 'done',
        warn,
        text: `已下載（${(bytes.byteLength / 1048576).toFixed(1)} MB，${profile.name}，輸出條件 ${cond.id}）。${pref.dpi} dpi 點陣輸出（非文字可搜尋 PDF）。最大總墨量 ${maxInk}%${overLimit ? `，單頁最高超限比例 ${(over * 100).toFixed(2)}%（檢查上限 ${effectiveTac}%），請和印廠確認` : ''}。最大黑墨量 ${peakK.toFixed(1)}%。${exceedsGeneratedK ? `超過 ICC 生成 Max K ${chosen.maxK}%，純黑版後處理可能導致 K100，請核對印廠要求。` : ''}${chosen.experimental ? '此為開放候選設定檔試印輸出，正式量產前必須經印廠打樣確認。' : ''}`,
      });
    } catch (e) {
      const mem = e instanceof RangeError || (e instanceof Error && /memory|allocation/i.test(e.message));
      setState({ kind: 'error', text: mem ? '記憶體不夠，請改用較低的解析度，或一次只輸出一冊。' : e instanceof Error ? e.message : '輸出失敗。請確認字型都已載入後再試一次。' });
    }
  };

  const busy = state.kind === 'busy';
  return (
    <section className="cmyk-export" aria-labelledby="cmyk-title">
      <h3 id="cmyk-title" className="group-title">點陣 CMYK 交印 PDF（PDF/X-1a 結構，未經獨立預檢）</h3>
      <p className="note">
        在本機把印刷版點陣化後，以 ICC 設定檔轉成 CMYK，寫入輸出意圖、裁切框與出血框。內建 PSG Open Color Profiles 2.0（PSG 自建、CC0 1.0，數位擬合與墨量檢查通過，尚未經實物印刷驗證）；舊版 Amethyst 候選保留給已選用的書。正式交印建議匯入印廠指定 ICC。文字也會點陣化，建議 400 dpi 以上。檔案按 PDF/X-1a:2001 的結構寫入，但本工具沒有做獨立的 PDF/X 合規驗證，交印前請用 Acrobat 預檢或印廠的預檢流程確認。
      </p>
      <IccRecommend usage="cover" selected={chosen?.id} onUse={(id) => { setAcceptedCandidate(''); update({ icc: id }); }} />
      {profiles.length ? (
        <div className="cmyk-grid">
          <label className="field">
            <span className="field-label">色彩設定檔</span>
            <select aria-label="色彩設定檔" className="input select-compact" title={chosen ? (chosen.builtin ? `${chosen.name}｜${chosen.hint}` : `${chosen.name}（自行匯入：${chosen.fileName}）`) : undefined} value={chosen?.id ?? ''} onChange={(e) => { setAcceptedCandidate(''); update({ icc: e.target.value }); }} disabled={busy}>
              <option value="">請選擇色彩設定檔</option>
              <optgroup label="PSG 自建 · CC0（建議）">{profiles.filter(p=>p.builtin&&p.family==='psg').map(p=><option key={p.id} value={p.id}>{p.hint}｜{p.name}</option>)}</optgroup>
              <optgroup label="舊版開放 ICC · 試印候選">{profiles.filter(p=>p.builtin&&p.family!=='psg').map(p=><option key={p.id} value={p.id}>{p.name}｜{p.hint}</option>)}</optgroup>
              {profiles.some(p=>!p.builtin)&&<optgroup label="印廠指定／自行匯入">{profiles.filter(p=>!p.builtin).map(p=><option key={p.id} value={p.id}>{p.name}（{p.fileName}）</option>)}</optgroup>}
            </select>
          </label>
          <label className="field">
            <span className="field-label">轉換意圖</span>
            <select className="input" value={pref.intent} onChange={(e) => update({ intent: e.target.value as RenderIntent })} disabled={busy}>
              <option value="relative">相對色度（加黑點補償）</option>
              <option value="perceptual">感知式（照片多時）</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">解析度</span>
            <select className="input" value={pref.dpi} onChange={(e) => update({ dpi: Number(e.target.value) })} disabled={busy}>
              {DPIS.map((d) => <option key={d} value={d}>{d} dpi{d === 600 ? '（較吃記憶體）' : ''}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">總墨量檢查上限</span>
            <select className="input" value={pref.tac} onChange={(e) => update({ tac: Number(e.target.value) })} disabled={busy}>
              {[240, 260, 280, 300, 320, 340, 350].map((t) => <option key={t} value={t}>{t}%</option>)}
            </select>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={pref.neutralK} onChange={(e) => update({ neutralK: e.target.checked })} disabled={busy} />
            黑色與中性灰只用黑版（可達 K100；可能超過 ICC 生成 Max K）
          </label>
        </div>
      ) : (
        <p className="note is-warn">還沒有色彩設定檔。請匯入印廠提供的 CMYK 設定檔（.icc／.icm 或 eci.org 下載的 .zip）。</p>
      )}
      <ColorManagementCenter />
      {!chosen && pref.icc && <p className="note is-warn" role="alert">{isRetiredIccId(pref.icc) ? '舊版 ECI 內建設定檔已移除，不會自動替換分色條件。請重新匯入原 ICC，或明確選擇開放候選設定檔。' : '先前選擇的 ICC 不可用，請重新匯入或選擇。'}</p>}
      {chosen?.tac !== undefined && pref.tac > chosen.tac && <p className="note is-warn">ICC 生成 TAC 為 {chosen.tac}%，仍採較嚴格的 {chosen.tac}% 檢查；不會重新限制或裁切墨量。</p>}
      {chosen?.experimental && <div className="note is-warn"><p>{chosen.family === 'psg'
        ? `PSG 自建 · CC0 1.0 · ${psgV2Profile(chosen.id)?.basis ?? ''} · 總墨量上限 ${chosen.tac}% · Max K ${chosen.maxK}% · 平均 ΔE00 ${psgV2Profile(chosen.id)?.fit.mean.toFixed(2) ?? '—'}（數位擬合）。尚未經實物印刷驗證，不是任何標準協會的官方描述檔。`
        : `來源 Amethyst · CC0 1.0 · ${chosen.condition} · 生成 TAC ${chosen.tac}% · Max K ${chosen.maxK}%。尚未經實際印刷驗證，並非 ECI 等價替代品。`}</p><label className="toggle"><input type="checkbox" checked={!needsAcceptance} disabled={busy} onChange={e=>setAcceptedCandidate(e.target.checked ? chosen.id : '')}/>我了解此設定檔僅供試印，正式量產前須由印廠確認。</label></div>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => input.current?.click()}>匯入印廠設定檔</button>
        {chosen && !chosen.builtin && (
          <button
            type="button"
            className="btn btn-quiet"
            disabled={busy}
            onClick={async () => { await removeProfile(chosen.id); setProfiles(await listProfiles()); }}
          >
            移除這個設定檔
          </button>
        )}
        <button type="button" className="btn btn-outline" disabled={!chosen || needsAcceptance || busy || blocked} onClick={run}>
          {busy ? '產生中' : '產生 CMYK PDF'}
        </button>
      </div>
      {chosen && !chosen.builtin && <label className="toggle">
        <input type="checkbox" checked={!!chosen.backupAllowed} disabled={busy} onChange={async (e) => {
          try { await allowProfileBackup(chosen.id, e.target.checked); setProfiles(await listProfiles()); }
          catch { setState({ kind: 'error', text: '無法更新設定檔的備份授權。' }); }
        }} />
        授權允許將此設定檔備份到共用資料夾並在其他裝置使用
      </label>}
      <input ref={input} type="file" accept=".icc,.icm,.zip,application/vnd.iccprofile,application/zip" multiple hidden onChange={(e) => { void onImport(e.target.files); e.target.value = ''; }} />
      {state.kind === 'busy' && <p className="note" role="status">{state.text}</p>}
      {state.kind === 'done' && <p className={`note${state.warn ? ' is-warn' : ''}`} role="status">{state.text}</p>}
      {state.kind === 'error' && <p className="note is-warn" role="alert">{state.text}</p>}
      <p className="note">色彩轉換使用 Little CMS（MIT 授權）。是否符合 PDF/X 與印廠規範，仍請以 Acrobat 預檢或印廠回覆為準。</p>
    </section>
  );
}
