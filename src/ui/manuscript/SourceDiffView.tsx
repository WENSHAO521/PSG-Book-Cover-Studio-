import { useMemo, useState } from 'react';
import { EDITION_MODES, applyEdition, editionMode, reprintConflicts } from '../../core/edition';
import type { Interior, InteriorLayout, Project } from '../../core/types';
import { sourceDiff, type SourceDiff } from '../../interior/sourceDiff';
import { chapterNumbers, volumeChapters } from '../../interior/useTypeset';
import { useEditor } from '../store';
import { ensureInterior } from '../../core/interior';

const KIND: Record<string, string> = { text: '文字', punct: '標點', layout: '空白' };
const visibleWhitespace = (text: string) => text.replace(/ /g, '␠').replace(/\t/g, '⇥').replace(/\n/g, '↵').replace(/\u00a0/g, '⍽').replace(/\u3000/g, '□').replace(/[\u1680\u2000-\u200a\u202f\u205f]/gu, (ch) => `⟦U+${ch.codePointAt(0)!.toString(16).toUpperCase()}⟧`);

/** 本冊各章的原文差異（只在打開時計算）。 */
export function useSourceDiffs(project: Project, interior: Interior, volume: number, layout: InteriorLayout, on: boolean): SourceDiff[] {
  return useMemo(() => {
    if (!on) return [];
    const numbers = chapterNumbers(interior, project.volumes.length, project.volumes.map((v) => v.id));
    return volumeChapters(interior, volume).map((c) => sourceDiff(c, layout, numbers.get(c.id) ?? 0));
  }, [on, project.volumes, interior, volume, layout]);
}

/** 差異清單：每章內容變更、純排版差異與自動編號；可點章名打開稿件。 */
export function SourceDiffList({ diffs, onOpen, limit = 200 }: { diffs: SourceDiff[]; onOpen?: (id: string) => void; limit?: number }) {
  const changed = diffs.filter((d) => d.hunks.length || d.numbering.length);
  if (!changed.length) return <p className="note" role="status">已比較的文字、標點與空白沒有差異，也沒有自動加上的編號。</p>;
  let shown = 0;
  return (
    <ul className="sd-list" role="list">
      {changed.map((d) => (
        <li key={d.chapter}>
          <p>
            {onOpen ? <button type="button" className="link-btn" onClick={() => onOpen(d.chapter)}>{d.title}</button> : <b>{d.title}</b>}
            <span className="muted num">{'　'}內容變更 {d.content} 處 · 空白變更 {d.layout} 處{d.numbering.length ? ` · 自動編號 ${d.numbering.length} 處` : ''}</span>
          </p>
          {d.numbering.slice(0, 5).map((n, i) => <div key={`n${i}`} className="sd-hunk"><span className="sd-kind">編號</span><span>{n}</span></div>)}
          {d.hunks.map((h, i) => (shown++ < limit ? (
            <div key={i} className={`sd-hunk is-${h.kind}`}>
              <span className="sd-kind">{KIND[h.kind]}</span>
              <span>{h.where}：{h.before ? <del>{visibleWhitespace(h.before)}</del> : <span className="muted">（無）</span>} → {h.after ? <ins>{visibleWhitespace(h.after)}</ins> : <span className="muted">（刪去）</span>}<span className="muted">{'　'}…{visibleWhitespace(h.context)}…</span></span>
            </div>
          ) : null))}
        </li>
      ))}
    </ul>
  );
}

/** 出版模式：標準出版、文獻再版、自訂；文獻再版時列出會改字的設定。 */
export function EditionSettings({ project, interior, volume, bare = false }: { project: Project; interior: Interior; volume: number; bare?: boolean }) {
  const edit = useEditor((s) => s.edit);
  const mode = editionMode(interior);
  const conflicts = mode === 'standard' ? [] : reprintConflicts(interior.layout, interior.styles);
  const [open, setOpen] = useState(false);
  const diffs = useSourceDiffs(project, interior, volume, interior.layout, open);
  const Wrap = bare ? 'div' : 'fieldset';
  return (
    <Wrap className={bare ? 'edition-bar' : 'group edition-bar'}>
      {bare ? <p className="field-label">出版模式</p> : <legend className="group-title">出版模式</legend>}
      <div className="segmented" role="radiogroup" aria-label="出版模式">
        {EDITION_MODES.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className="segment"
            onClick={() => edit('interior.edition', (p) => applyEdition(ensureInterior(p), m.id))}>{m.label}</button>
        ))}
      </div>
      <p className="field-hint">{EDITION_MODES.find((m) => m.id === mode)!.note}</p>
      {mode === 'custom' && conflicts.length > 0 && <p className="note">目前會改動原文的設定：{conflicts.join('、')}。</p>}
      <details onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary className="link-btn">原文與排版結果差異</summary>
        {open && <><p className="field-hint">檢查一般原稿文字、已解析文字與輸出文字；複雜 Markdown、公式、注音及實際分頁效果請另行核對。</p><SourceDiffList diffs={diffs} /></>}
      </details>
    </Wrap>
  );
}
