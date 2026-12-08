import { useEffect, useMemo, useRef, useState } from 'react';
import { EDITION_MODES } from '../../core/edition';
import { SPECIAL_ROLE_LABEL } from '../../core/interior';
import { compareImport, headingPatterns, IMPORT_TARGETS, planImport, preflightImport, type ImportSource, type ImportTarget, type PlannedChapter } from '../../core/importPlan';
import type { StructureRules, StructureUnit } from '../../core/structure';
import type { ChapterKind, EditionMode, Interior, InteriorImage } from '../../core/types';
import { DialogHeader } from '../DialogHeader';

const KIND_LABEL: Record<ChapterKind, string> = { front: '書前', body: '正文', back: '書後' };
const LEVEL_LABEL = ['', '一級標題 #', '二級標題 ##', '三級標題 ###'];

export interface ImportDecision {
  chapters: { md: string; importTitle?: string; kind?: ChapterKind; role?: 'part' | 'chapter' }[];
  mode: EditionMode;
  rules: StructureRules;
}

/**
 * 匯入結構確認：匯入 Markdown、Word 前先看預檢結果，按語義單位（編、卷、篇、部、章、節）批量指定排版層級，
 * 逐章或多選調整書前／正文／書後，選出版模式，並確認切章前後文字一字不差。原始標題文字不改。
 */
export function ImportReview({ sources, images, warnings, interior, onCancel, onConfirm }: {
  sources: ImportSource[];
  images: InteriorImage[];
  warnings: string[];
  interior: Interior;
  onCancel: () => void;
  onConfirm: (d: ImportDecision) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const patterns = useMemo(() => headingPatterns(sources), [sources]);
  const [targets, setTargets] = useState<Record<string, ImportTarget>>({});
  const [remember, setRemember] = useState(true);
  const [mode, setMode] = useState<EditionMode>(interior.edition?.mode ?? 'standard');
  const planned = useMemo(() => planImport(sources, targets), [sources, targets]);
  const [kinds, setKinds] = useState<Record<number, ChapterKind>>({});
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const names = useMemo(() => [...interior.images, ...images].map((i) => i.name), [interior.images, images]);
  const findings = useMemo(() => preflightImport(sources, names, warnings), [sources, names, warnings]);
  const compare = useMemo(() => compareImport(sources, planned), [sources, planned]);
  // 換了層級映射，章節數可能變：各章的位置指定跟著清掉
  useEffect(() => { setKinds({}); setPicked(new Set()); }, [planned.length]);
  const kindOf = (p: PlannedChapter, i: number) => kinds[i] ?? p.kind;
  const setBatch = (k: ChapterKind | '') => setKinds((old) => {
    const next = { ...old };
    for (const i of picked) { if (k) next[i] = k; else delete next[i]; }
    return next;
  });
  const allPicked = planned.length > 0 && picked.size === planned.length;
  const errors = findings.filter((f) => f.severity === 'error').length;
  const confirm = () => {
    const rules: StructureRules = {};
    if (remember) {
      for (const p of patterns) {
        const t = targets[p.key];
        if (p.unit !== '其他' && (t === 'part' || t === 'chapter')) rules[p.unit as StructureUnit] = t;
      }
    }
    onConfirm({ mode, rules, chapters: planned.map((p, i) => ({ md: p.md, ...(p.importTitle ? { importTitle: p.importTitle } : {}), ...(kinds[i] ? { kind: kinds[i] } : {}), ...(p.role ? { role: p.role } : {}) })) });
  };
  return (
    <dialog ref={ref} className="dialog dialog-wide import-review" aria-labelledby="ir-title" onClose={onCancel}>
      <div className="dialog-body">
        <DialogHeader id="ir-title" title="確認書稿結構" onClose={onCancel} />
        <p className="note">{sources.length} 個檔案，切成 <b className="num">{planned.length}</b> 章{images.length ? `，另有 ${images.length} 張圖片` : ''}。原始標題文字一字不改，只決定每一種標題排成哪一層。</p>

        <fieldset className="ir-section">
          <legend className="group-title">出版模式</legend>
          <div className="segmented" role="radiogroup" aria-label="出版模式">
            {EDITION_MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className="segment" onClick={() => setMode(m.id)}>{m.label}</button>)}
          </div>
          <p className="field-hint">{EDITION_MODES.find((m) => m.id === mode)!.note}{mode === 'reprint' ? ' 匯入後會關閉自動整理標點、引號統一、自動章號與小標編號。' : ''}</p>
        </fieldset>

        <fieldset className="ir-section">
          <legend className="group-title">匯入前預檢 {findings.length ? <span className="num">{findings.length} 項</span> : <span className="muted">沒有發現問題</span>}</legend>
          {findings.length > 0 && (
            <ul className="check-list ir-findings" role="list">
              {findings.slice(0, 40).map((f, i) => (
                <li key={i} className={`check check-${f.severity === 'info' ? 'pass' : f.severity}`}>
                  <span className="check-badge">{f.severity === 'error' ? '需修正' : f.severity === 'warning' ? '提醒' : '說明'}</span>
                  <div className="check-body"><p className="check-title">{f.title}{f.file && sources.length > 1 ? <span className="muted">（{f.file}）</span> : null}</p><p className="check-detail">{f.detail}</p></div>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {patterns.length > 0 && (
          <fieldset className="ir-section">
            <legend className="group-title">標題結構對應</legend>
            <p className="field-hint">依原稿標題開頭的單位分組。「自動」照上下文判定（篇之下有章才排成編，各篇獨立時照章排）。</p>
            <table className="ir-table">
              <thead><tr><th scope="col">原稿標題</th><th scope="col">單位</th><th scope="col" className="num">數量</th><th scope="col">例子</th><th scope="col">排成</th></tr></thead>
              <tbody>
                {patterns.map((p) => (
                  <tr key={p.key}>
                    <td>{LEVEL_LABEL[p.level]}</td>
                    <td>{p.unit === '其他' ? <span className="muted">其他</span> : p.unit}</td>
                    <td className="num">{p.count}</td>
                    <td className="ir-samples">{p.samples.join('、')}</td>
                    <td>
                      <select className="input ir-select" aria-label={`${LEVEL_LABEL[p.level]}「${p.unit}」排成`} value={targets[p.key] ?? 'keep'}
                        onChange={(e) => setTargets((t) => ({ ...t, [p.key]: e.target.value as ImportTarget }))}>
                        {IMPORT_TARGETS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <label className="toggle"><input type="checkbox" name="irRemember" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>把「單位 → 編／章」記成全書規則（之後新增的章也照這個排）</span></label>
          </fieldset>
        )}

        <fieldset className="ir-section">
          <legend className="group-title">章節與位置</legend>
          <div className="ir-batch">
            <label className="toggle"><input type="checkbox" name="irAll" checked={allPicked} onChange={(e) => setPicked(e.target.checked ? new Set(planned.map((_, i) => i)) : new Set())} /><span>全選</span></label>
            <span className="muted num">已選 {picked.size} 章</span>
            {(['front', 'body', 'back'] as const).map((k) => <button key={k} type="button" className="btn btn-quiet btn-sm" disabled={!picked.size} onClick={() => setBatch(k)}>設為{KIND_LABEL[k]}</button>)}
            <button type="button" className="btn btn-quiet btn-sm" disabled={!picked.size} onClick={() => setBatch('')}>復原自動判斷</button>
          </div>
          <ol className="ir-chapters">
            {planned.map((p, i) => (
              <li key={i} className={`ir-ch kind-${kindOf(p, i)}`}>
                <input type="checkbox" aria-label={`選取${p.title}`} checked={picked.has(i)} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n; })} />
                <span className="ir-title">{p.title || '（沒有章名）'}</span>
                {p.special && <span className="ir-chip">{SPECIAL_ROLE_LABEL[p.special]}</span>}
                {p.role && <span className="ir-chip">{p.role === 'part' ? '編' : '章'}</span>}
                <select className="input ir-select" aria-label={`${p.title}的位置`} value={kinds[i] ?? ''} onChange={(e) => setKinds((k) => { const n = { ...k }; if (e.target.value) n[i] = e.target.value as ChapterKind; else delete n[i]; return n; })}>
                  <option value="">自動（{KIND_LABEL[p.kind]}）</option>
                  {(['front', 'body', 'back'] as const).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </li>
            ))}
          </ol>
        </fieldset>

        <p className={`note ir-compare${compare.identical ? '' : ' is-warn'}`} role="status">
          {compare.identical ? '匯入後比對：切章後的文字、順序與空白和原稿一致' : `匯入後比對：文字、順序或空白與原稿不一致（字元數差 ${compare.delta}），請檢查`}
          {compare.relevelled ? `；${compare.relevelled} 個標題改了層級（標題文字不變）` : ''}。
        </p>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={confirm} disabled={!planned.length}>匯入 {planned.length} 章{errors ? `（有 ${errors} 項需修正）` : ''}</button>
          <button type="button" className="btn btn-quiet" onClick={onCancel}>取消</button>
        </div>
      </div>
    </dialog>
  );
}
