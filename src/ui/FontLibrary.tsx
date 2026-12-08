import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FONT_CATEGORIES, FONT_SCRIPTS, FONT_USES, familyOf, isCustomFontId, libraryFont, searchLibrary,
  type FontCategory, type FontScript, type FontUse, type LibraryFont, type SlotFont,
} from '../core/fontLibrary';
import { ensureFont, isFontRequested } from '../core/fontLoader';
import { covers, embedding, customFontMeta, type CustomFontMeta } from '../core/customFonts';
import { checkTextFonts } from '../core/fonts';
import { slotStack } from '../cover/masters/kit';
import { DialogHeader } from './DialogHeader';
import { importFontFile, loadCustomFonts, removeFont, updateFontMeta, useCustomFonts } from './customFontStore';
import { useFontCssLoaded } from './fontCss';

/**
 * 字體庫瀏覽器：經典學術、現代學術、人文典藏、楷書手寫、書法藝術、國際多語言、自訂字體七類，
 * 可搜尋、依文字與用途篩選、收藏，卡片以書稿的書名即時預覽；自訂字體在這裡匯入與管理。
 * 預覽卡片捲進畫面才載入該字體（lazy 字體的樣式表也在那時才插入），開啟對話框不會一次下載整個字體庫。
 */

const FAV_KEY = 'psg-font-favorites';
function loadFavs(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
function saveFavs(s: Set<string>) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...s])); } catch { /* 無痕模式 */ }
}

const SCRIPT_SAMPLE: Partial<Record<FontScript, string>> = {
  ja: '日本語の書物　永遠', ko: '한국의 책과 출판', latin: 'The Art of the Book', arabic: 'فنّ الكتاب', hebrew: 'אמנות הספר', indic: 'पुस्तक कला', sea: 'ศิลปะหนังสือ',
};

/** 自訂字體涵蓋的文字（由覆蓋率摘要推得） */
export function customScripts(m: CustomFontMeta): FontScript[] {
  const c = m.coverage;
  const ok = (k: string, r = 0.6) => !!c[k] && c[k]![0] / c[k]![1] >= r;
  const out: FontScript[] = [];
  if (ok('中文常用')) out.push('hant', 'hans');
  if (ok('日文假名')) out.push('ja');
  if (ok('韓文')) out.push('ko');
  if (ok('西文')) out.push('latin');
  if (ok('阿拉伯文')) out.push('arabic');
  if (ok('希伯來文')) out.push('hebrew');
  return out.length ? out : ['other'];
}

interface Entry { id: string; label: string; native?: string; category: FontCategory; scripts: FontScript[]; weights: number[]; variable: boolean; license: string; note?: string; rtl?: boolean; lib?: LibraryFont; custom?: CustomFontMeta }

const fromLib = (f: LibraryFont): Entry => ({ id: f.id, label: f.label, native: f.native, category: f.category, scripts: f.scripts, weights: f.weights, variable: !!f.axes?.length, license: f.license.id === 'IPA-1.0' ? 'IPA 1.0' : 'OFL 1.1', note: f.note, rtl: f.dir === 'rtl', lib: f });
const fromCustom = (m: CustomFontMeta): Entry => ({ id: m.id, label: m.name, native: m.version ? `版本 ${m.version}` : undefined, category: 'custom', scripts: customScripts(m), weights: m.weights, variable: !!m.axes?.length, license: m.licenseConfirmed ? '已確認授權' : '自訂', note: m.source, custom: m });

const weightText = (e: Entry) => (e.variable ? `可變 ${e.weights[0]}–${e.weights[e.weights.length - 1]}` : e.weights.join('／'));

/** 一張預覽卡（捲進畫面才載入字體）。 */
function FontCard({ e, text, selected, fav, onFav, onPick }: { e: Entry; text: string; selected: boolean; fav: boolean; onFav: () => void; onPick: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(() => !e.lib || e.lib.load === 'eager' || isFontRequested(e.id));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((xs) => { if (xs.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    if (!seen) return;
    let live = true;
    const fam = familyOf(e.id);
    void ensureFont(e.id).then(() => (fam && document.fonts?.load ? document.fonts.load(`400 24px "${fam}"`, text).catch(() => []) : [])).then(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [seen, e.id, text]);
  // 缺字：自訂字體用 cmap；字體庫字體載入後用 @font-face 的 unicode-range 判斷
  const missing = useMemo(() => {
    if (!ready) return [];
    if (e.custom) return [...new Set(text.replace(/\s+/g, ''))].filter((ch) => !covers(e.custom!.ranges, ch.codePointAt(0)!));
    const fam = familyOf(e.id);
    if (!fam || typeof document === 'undefined' || !document.fonts) return [];
    const r = { notLoaded: new Set<string>(), uncovered: new Set<string>() };
    checkTextFonts(document.fonts, [fam], 400, 'normal', text, r);
    return [...r.uncovered];
  }, [ready, e, text]);
  return (
    <div ref={ref} className={'fl-card' + (selected ? ' is-on' : '')}>
      <button type="button" className="fl-pick" aria-pressed={selected} onClick={onPick}>
        <span className="fl-preview" dir={e.rtl && !/[一-鿿]/.test(text) ? 'rtl' : undefined} style={{ fontFamily: seen ? slotStack(e.id) : undefined, fontSynthesis: 'none' }}>{text}</span>
        <span className="fl-name">{e.label}{e.native && e.native !== e.label && <small>{'\u3000'}{e.native}</small>}</span>
        <span className="fl-meta">
          <span>{FONT_CATEGORIES.find((c) => c.id === e.category)?.name}</span>
          <span>{weightText(e)}</span>
          <span className={'fl-lic' + (e.custom && !e.custom.licenseConfirmed ? ' is-warn' : '')}>{e.license}</span>
          {e.lib?.load === 'lazy' && <span title="用到才下載，不影響首頁速度">按需載入</span>}
          {missing.length > 0 && <span className="fl-miss" title={missing.join(' ')}>缺 {missing.length} 字</span>}
        </span>
        {e.note && <span className="fl-note">{e.note}</span>}
      </button>
      <button type="button" className={'fl-fav' + (fav ? ' is-on' : '')} aria-pressed={fav} aria-label={fav ? `取消收藏 ${e.label}` : `收藏 ${e.label}`} title={fav ? '取消收藏' : '收藏'} onClick={onFav}>{fav ? '★' : '☆'}</button>
    </div>
  );
}

/** 自訂字體：匯入與管理。 */
function CustomFonts({ onPick, value }: { onPick: (id: string) => void; value?: string }) {
  const list = useCustomFonts();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>('');
  const [open, setOpen] = useState<string | null>(null);
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const notes: string[] = [];
    for (const f of [...files]) {
      try {
        const { meta, duplicate } = await importFontFile(f);
        notes.push(duplicate ? `「${meta.name}」已經匯入過，沒有重複儲存` : `已匯入「${meta.name}」`);
        if (!duplicate) setOpen(meta.id);
      } catch (err) {
        notes.push((err as Error).message);
      }
    }
    setMsg(notes.join('；'));
    setBusy(false);
  };
  return (
    <div className="fl-custom">
      <label className="btn btn-outline fl-import">
        <input type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" multiple hidden disabled={busy} onChange={(ev) => { void onFiles(ev.target.files); ev.target.value = ''; }} />
        {busy ? '匯入中…' : '匯入字體（TTF、OTF、WOFF、WOFF2）'}
      </label>
      <p className="field-hint">字檔只存在這台電腦的瀏覽器（IndexedDB），不會上傳，也不會隨書稿檔分享。請確認擁有商業出版與 PDF 內嵌授權；商業字體不可分發給沒有授權的人。</p>
      {msg && <p className="note" role="status">{msg}</p>}
      {list.map((m) => {
        const em = embedding(m.fsType);
        return (
          <details key={m.id} className="fl-cf" open={open === m.id} onToggle={(ev) => setOpen((ev.target as HTMLDetailsElement).open ? m.id : open === m.id ? null : open)}>
            <summary><span style={{ fontFamily: slotStack(m.id) }}>{m.name}</span>{value === m.id && <span className="fl-lic">使用中</span>}{em.restricted && <span className="fl-miss">不可內嵌</span>}</summary>
            <dl className="fl-dl">
              <dt>字族</dt><dd>{m.family}{m.subfamily ? `（${m.subfamily}）` : ''}</dd>
              <dt>版本</dt><dd>{m.version ?? '—'}</dd>
              <dt>格式</dt><dd>{m.format.toUpperCase()}，{(m.bytes / 1024 / 1024).toFixed(1)} MB，{m.glyphs.toLocaleString()} 字形</dd>
              <dt>字重</dt><dd>{m.axes?.length ? `可變字體：${m.axes.map((a) => `${a.name} ${a.min}–${a.max}`).join('；')}` : m.weights.join('、')}{m.italic ? '，斜體' : ''}</dd>
              <dt>字符覆蓋</dt><dd>{Object.entries(m.coverage).map(([k, [a, b]]) => `${k} ${a}/${b}`).join('；') || '—'}</dd>
              <dt>內嵌權限</dt><dd className={em.restricted ? 'fl-miss' : undefined}>{em.label}</dd>
              {m.copyright && <><dt>著作權</dt><dd>{m.copyright}</dd></>}
            </dl>
            <div className="field"><label className="field-label" htmlFor={`cf-name-${m.id}`}>顯示名稱</label>
              <input id={`cf-name-${m.id}`} className="input" defaultValue={m.name} onBlur={(ev) => ev.target.value.trim() && ev.target.value !== m.name && void updateFontMeta(m.id, { name: ev.target.value.trim() })} /></div>
            <div className="field"><label className="field-label" htmlFor={`cf-src-${m.id}`}>來源（廠商、網址、購買紀錄）</label>
              <input id={`cf-src-${m.id}`} className="input" defaultValue={m.source ?? ''} onBlur={(ev) => ev.target.value !== (m.source ?? '') && void updateFontMeta(m.id, { source: ev.target.value.trim() })} /></div>
            <div className="field"><label className="field-label" htmlFor={`cf-lic-${m.id}`}>授權</label>
              <textarea id={`cf-lic-${m.id}`} className="input" rows={2} defaultValue={m.license ?? ''} onBlur={(ev) => ev.target.value !== (m.license ?? '') && void updateFontMeta(m.id, { license: ev.target.value.trim() })} /></div>
            <label className="toggle toggle-field">
              <input type="checkbox" checked={!!m.licenseConfirmed} onChange={(ev) => void updateFontMeta(m.id, { licenseConfirmed: ev.target.checked })} />
              <span>我確認擁有商業出版、網頁使用與 PDF 內嵌授權</span>
            </label>
            <label className="toggle toggle-field">
              <input type="checkbox" checked={!!m.backupAllowed} onChange={(ev) => void updateFontMeta(m.id, { backupAllowed: ev.target.checked })} />
              <span>授權允許將字檔備份到共用資料夾並在其他裝置使用</span>
            </label>
            <div className="dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => { if (confirm(`從這台電腦刪除「${m.name}」？用到它的書稿會提示缺少字體。`)) void removeFont(m.id); }}>刪除</button>
              <button type="button" className="btn" disabled={em.restricted} onClick={() => onPick(m.id)}>選用</button>
            </div>
          </details>
        );
      })}
    </div>
  );
}

export function FontLibraryDialog({ title, use, value, sample, onPick, onClose }: {
  title: string;
  use: FontUse;
  value?: string;
  /** 預覽文字（預設用書名） */
  sample: string;
  onPick: (id: string | undefined) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    void loadCustomFonts();
  }, []);
  useFontCssLoaded();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<FontCategory | 'all' | 'favorites'>(() => (isCustomFontId(value) ? 'custom' : 'all'));
  const [script, setScript] = useState<FontScript | 'all'>('all');
  const [useF, setUseF] = useState<FontUse | 'all'>(use);
  const [text, setText] = useState('');
  const [favs, setFavs] = useState(loadFavs);
  const customs = useCustomFonts();
  const entries = useMemo(() => {
    const libs = cat === 'custom' ? [] : searchLibrary({ text: q, category: cat, script, use: useF, favorites: favs }).map(fromLib);
    const t = q.trim().toLowerCase();
    const cs = cat === 'all' || cat === 'custom' || cat === 'favorites'
      ? customs.map(fromCustom).filter((e) => (cat !== 'favorites' || favs.has(e.id)) && (script === 'all' || e.scripts.includes(script)) && (!t || e.label.toLowerCase().includes(t)))
      : [];
    return [...cs, ...libs];
  }, [q, cat, script, useF, favs, customs]);
  const toggleFav = (id: string) => setFavs((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    saveFavs(n);
    return n;
  });
  const pick = (id: string | undefined) => { onPick(id); ref.current?.close(); };
  const previewFor = (e: Entry) => {
    if (text.trim()) return text;
    if (e.scripts.includes('hant') || e.scripts.includes('hans')) return sample;
    const s = e.scripts.find((x) => SCRIPT_SAMPLE[x]);
    return s ? SCRIPT_SAMPLE[s]! : sample;
  };
  return (
    <dialog ref={ref} className="dialog dialog-wide dialog-fonts" aria-labelledby="fl-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="fl-title" title={title} closeLabel="關閉字體庫" onClose={() => ref.current?.close()} />
        <div className="fl-tabs" role="tablist" aria-label="字體分類">
          {([['all', '全部'], ['favorites', '收藏'], ...FONT_CATEGORIES.map((c) => [c.id, c.name])] as [typeof cat, string][]).map(([id, name]) => (
            <button key={id} type="button" role="tab" aria-selected={cat === id} className="segment" onClick={() => setCat(id)}>{name}</button>
          ))}
        </div>
        {cat !== 'custom' && (
          <div className="fl-filters">
            <input className="input" type="search" placeholder="搜尋字體名稱" aria-label="搜尋字體名稱" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="input" aria-label="文字" value={script} onChange={(e) => setScript(e.target.value as FontScript | 'all')}>
              <option value="all">所有文字</option>
              {FONT_SCRIPTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select className="input" aria-label="用途" value={useF} onChange={(e) => setUseF(e.target.value as FontUse | 'all')}>
              <option value="all">所有用途</option>
              {FONT_USES.map((u) => <option key={u.id} value={u.id}>適合{u.name}</option>)}
            </select>
            <input className="input" placeholder={`預覽文字（預設：${sample}）`} aria-label="預覽文字" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        )}
        {cat === 'custom' && <CustomFonts value={value} onPick={pick} />}
        {cat !== 'custom' && (
          <div className="fl-grid">
            {entries.map((e) => (
              <FontCard key={e.id} e={e} text={previewFor(e)} selected={value === e.id} fav={favs.has(e.id)} onFav={() => toggleFav(e.id)} onPick={() => pick(e.id)} />
            ))}
            {!entries.length && <p className="note">沒有符合條件的字體。{cat === 'favorites' && '在字體卡片右上角按 ☆ 收藏。'}</p>}
          </div>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={() => pick(undefined)}>不指定（照母版）</button>
        </div>
      </div>
    </dialog>
  );
}

/** 一個元素的字體欄：目前字體（以該字體顯示名稱）、選擇、清除，以及實際字重與可變軸。 */
export function SlotFontField({ label, use, value, sample, missingName, plain, onChange }: {
  label: string;
  /** 只選字族（字重由模板決定） */
  plain?: boolean;
  use: FontUse;
  value?: SlotFont;
  sample: string;
  /** 書稿紀錄的名稱（本機沒有這款自訂字體時顯示） */
  missingName?: string;
  onChange: (v: SlotFont | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  useCustomFonts();
  const id = value?.font;
  const lib = libraryFont(id);
  const meta = id && !lib ? customFontMeta(id) : undefined;
  const missing = !!id && !lib && !meta;
  const weights = lib?.weights ?? meta?.weights ?? [];
  const axes = (lib?.axes ?? meta?.axes ?? []).filter((a) => a.tag !== 'wght' && a.tag !== 'ital');
  const name = lib?.label ?? meta?.name ?? (missing ? `${missingName ?? '自訂字體'}（缺少）` : '照母版');
  const fid = `slot-${use}`;
  return (
    <div className={'field fl-slot' + (missing ? ' is-missing' : '')}>
      <span className="field-label" id={fid}>{label}</span>
      <div className="fl-slot-row">
        <button type="button" className="input fl-slot-btn" aria-labelledby={fid} onClick={() => setOpen(true)} style={id && !missing ? { fontFamily: slotStack(id), fontSynthesis: 'none' } : undefined}>{name}</button>
        {id && <button type="button" className="icon-btn" aria-label={`清除${label}字體`} title="清除（照母版）" onClick={() => onChange(undefined)}>×</button>}
      </div>
      {missing && <p className="field-hint fl-miss" role="alert">這台電腦沒有這款自訂字體，畫面暫以後備字體顯示。請到「自訂字體」重新匯入同一個字檔，或改選其他字體。</p>}
      {id && !missing && !plain && weights.length > 1 && (
        <select className="input" aria-label={`${label}字重`} value={value?.weight ?? ''} onChange={(e) => onChange({ ...value!, weight: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">字重：照母版（吸附到實有字重）</option>
          {weights.map((w) => <option key={w} value={w}>字重 {w}</option>)}
        </select>
      )}
      {id && !missing && !plain && axes.map((a) => (
        <label key={a.tag} className="range-row">
          <span className="field-hint">{a.name}（{a.tag}）</span>
          <input type="range" className="range" min={a.min} max={a.max} step={(a.max - a.min) / 100} value={value?.axes?.[a.tag] ?? a.default}
            onChange={(e) => onChange({ ...value!, axes: { ...value?.axes, [a.tag]: e.target.valueAsNumber } })} />
          <output className="num">{Math.round((value?.axes?.[a.tag] ?? a.default) * 10) / 10}</output>
        </label>
      ))}
      {open && <FontLibraryDialog title={`選擇字體：${label}`} use={use} value={id} sample={sample} onPick={(v) => onChange(v ? { font: v } : undefined)} onClose={() => setOpen(false)} />}
    </div>
  );
}
