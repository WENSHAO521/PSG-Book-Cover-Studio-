import { useMemo, useState } from 'react';
import { EDITION_MODES, applyEdition, editionMode, reprintConflicts } from '../../core/edition';
import type { Interior, InteriorLayout, Project } from '../../core/types';
import { sourceDiff, type SourceDiff } from '../../interior/sourceDiff';
import { chapterNumbers, volumeChapters } from '../../interior/useTypeset';
import { useEditor } from '../store';
import { ensureInterior } from '../../core/interior';

const KIND: Record<string, string> = { text: '文字', punct: '標點', layout: '排版' };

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
  if (!changed.length) return <p className="note" role="status">排版結果與原文一字不差，也沒有自動加上的編號。</p>;
  let shown = 0;
  return (
    <ul className="sd-list" role="list">
      {changed.map((d) => (
        <li key={d.chapter}>
          <p>
            {onOpen ? <button type="button" className="link-btn" onClick={() => onOpen(d.chapter)}>{d.title}</button> : <b>{d.title}</b>}
            <span className="muted num">{'　'}內容變更 {d.content} 處 · 純排版差異 {d.layout} 處{d.numbering.length ? ` · 自動編號 ${d.numbering.length} 處` : ''}</span>
          </p>
          {d.numbering.slice(0, 5).map((n, i) => <div key={`n${i}`} className="sd-hunk"><span className="sd-kind">編號</span><span>{n}</span></div>)}
          {d.hunks.filter((h) => h.kind !== 'layout').map((h, i) => (shown++ < limit ? (
            <div key={i} className={`sd-hunk is-${h.kind}`}>
              <span className="sd-kind">{KIND[h.kind]}</span>
              <span>{h.where}：{h.before ? <del>{h.before}</del> : <span className="muted">（無）</span>} → {h.after ? <ins>{h.after}</ins> : <span className="muted">（刪去）</span>}<span className="muted">{'　'}…{h.context}…</span></span>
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
        {open && <SourceDiffList diffs={diffs} />}
      </details>
    </Wrap>
  );
}
