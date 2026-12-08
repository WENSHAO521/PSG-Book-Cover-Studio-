import { useMemo, useState } from 'react';
import { chapterTitle, ensureInterior, findImage, guessKind, SPECIAL_ROLE_LABEL, wordCount } from '../../core/interior';
import { chapterRole, rolesOf, type RoleInfo, type StructureUnit } from '../../core/structure';
import { manuscriptChapterNames, volumeChapters } from '../../interior/useTypeset';
import { volumeName } from '../../core/project';
import type { ChapterKind, Interior, Project } from '../../core/types';
import { takeHeadingTail } from '../../interior/markdown';
import { sourceLines } from './sourceTools';
import { figureRefs } from '../../interior/check';
import { useEditor } from '../store';

const KIND_LABEL: Record<ChapterKind, string> = { front: '書前', body: '正文', back: '書後' };

/** 稿件裡的二級標題（節），給結構樹用；略過程式碼區塊。 */
export function sectionLocations(md: string): { text: string; offset: number; length: number; level: number }[] {
  const out: { text: string; offset: number; length: number; level: number }[] = [];
  const lines = sourceLines(md);
  let start = 0;
  if (lines[0]?.text.replace(/^\uFEFF/, '').trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)$/.test(l.text.trim()));
    if (end > 0 && lines.slice(1, end).every((l) => /^\s*[\w-]+\s*:|^\s*$|^\s+-/.test(l.text))) start = end + 1;
  }
  let fence: string | undefined;
  let hasTitle = false;
  let paragraph: typeof lines = [];
  let comment = false;
  for (const row of lines.slice(start)) {
    const { text: line, offset } = row;
    const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      const run = marker[1]!;
      if (!fence) fence = run;
      else if (run[0] === fence[0] && run.length >= fence.length && !marker[2]!.trim()) fence = undefined;
      paragraph = [];
      continue;
    }
    if (fence) continue;
    if (comment || line.trimStart().startsWith('<!--')) {
      comment = !line.includes('-->');
      paragraph = [];
      continue;
    }
    const underline = /^(=+|-+)$/.exec(line.trim());
    if (underline && paragraph.length === 1) {
      const previous = paragraph[0]!;
      if (underline[0].startsWith('=') && !hasTitle) hasTitle = true;
      else out.push({ text: previous.text, offset: previous.offset, length: offset + line.length - previous.offset, level: 2 });
      paragraph = [];
      continue;
    }
    const m = /^[ \t]*(#{1,6})[ \t](.*)$/.exec(line);
    if (m) {
      const text = takeHeadingTail(m[2]!.replace(/[ \t]+#+[ \t]*$/, '')).text;
      const level = m[1]!.length;
      if (level === 1 && !hasTitle) hasTitle = !!text.trim();
      else out.push({ text, offset, length: line.length, level: Math.min(4, Math.max(2, level)) });
      paragraph = [];
      continue;
    }
    // A Setext underline only promotes a single pending paragraph; do not
    // promote rules, list items, figures, footnote definitions or table rows.
    if (!line.trim() || /^(?:[-*_]{3,}\s*$|[>*+-]\s|\d+[.)]\s|!\[|<img\b|\[\^[^\]]+\]:|:::+|\$\$|\\newpage|\|)/i.test(line.trim())) paragraph = [];
    else paragraph.push(row);
  }
  return out;
}
export function sectionHeadings(md: string): string[] {
  return sectionLocations(md).filter((h) => h.level === 2).map((h) => h.text);
}

/**
 * 全書結構：冊 → 書前／正文／書後 → 章 → 節。
 * 點章節打開稿件；其他冊的章節先切到那一冊。
 * 正文的一級標題可能是編或章：依全書上下文判定（篇之下有章才是編），可設全書規則（例如「篇」一律排成章），
 * 也可單章或多選批量指定；手動指定永遠優先，不改原稿標題。
 */
export function StructureTree({ project, interior, volume, onOpen }: { project: Project; interior: Interior; volume: number; onOpen: (id: string, offset?: number, length?: number) => void }) {
  const setVolume = useEditor((s) => s.setVolume);
  const edit = useEditor((s) => s.edit);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const roles = rolesOf(interior);
  const setRole = (ids: string[], role: '' | 'part' | 'chapter') => edit(`interior.role.${ids.length > 1 ? 'batch' : ids[0]}`, (p) => {
    for (const ch of ensureInterior(p).chapters) {
      if (!ids.includes(ch.id) || ch.kind !== 'body') continue;
      if (role) ch.role = role;
      else delete ch.role;
    }
  });
  const setKind = (ids: string[], kind: '' | ChapterKind) => edit(`interior.kind.${ids.length > 1 ? 'batch' : ids[0]}`, (p) => {
    for (const ch of ensureInterior(p).chapters) {
      if (!ids.includes(ch.id)) continue;
      if (kind) { ch.kind = kind; ch.kindManual = true; }
      else { delete ch.kindManual; ch.kind = guessKind(chapterTitle(ch.md)); }
      if (ch.kind !== 'body') delete ch.role;
    }
  });
  /** 復原自動識別：拿掉手動指定的結構與位置，照標題、上下文與全書規則重新判定 */
  const resetAuto = (ids: string[]) => edit('interior.structure.reset', (p) => {
    for (const ch of ensureInterior(p).chapters) {
      if (!ids.includes(ch.id)) continue;
      delete ch.role;
      delete ch.kindManual;
      ch.kind = guessKind(chapterTitle(ch.md));
    }
  });
  const setRule = (unit: StructureUnit, v: '' | 'part' | 'chapter') => edit(`interior.structure.rule.${unit}`, (p) => {
    const it = ensureInterior(p);
    const rules = { ...it.structure?.rules };
    if (v) rules[unit] = v;
    else delete rules[unit];
    if (Object.keys(rules).length) it.structure = { rules };
    else delete it.structure;
  });
  const pending = [...roles.values()].filter((r) => r.status === 'pending').length;
  const units = [...new Set([...roles.values()].flatMap((r) => (r.unit && r.unit !== '章' && r.unit !== 'Chapter' && r.unit !== '節' ? [r.unit] : [])))];
  const volumes = useMemo(() => project.volumes.map((v, i) => {
    const chapters = volumeChapters(interior, i);
    return { id: v.id, i, chapters, names: manuscriptChapterNames(project, interior, i), words: chapters.reduce((n, c) => n + wordCount(c.md), 0) };
  }), [project, interior]);
  const multi = project.volumes.length > 1;
  const total = volumes.reduce((n, v) => n + v.words, 0);
  const ids = [...picked].filter((id) => interior.chapters.some((c) => c.id === id));
  const current = volumes.find((v) => v.i === volume)?.chapters ?? [];
  const toggle = (id: string, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  return (
    <details className="group ms-tree">
      <summary className="group-title">書籍結構 <span className="muted num">{interior.chapters.length} 章 · {total.toLocaleString('zh-Hant')} 字</span>{pending > 0 && <span className="ms-pending">{pending} 處待確認</span>}</summary>
      {units.length > 0 && (
        <div className="ms-rules" role="group" aria-label="全書結構規則">
          {units.map((u) => (
            <label key={u}>
              <span>標題寫「{u}」的一律排成</span>
              <select className="ms-role" name={`rule-${u}`} value={interior.structure?.rules?.[u] ?? ''} onChange={(e) => setRule(u, e.target.value as '' | 'part' | 'chapter')}>
                <option value="">自動判定</option>
                <option value="part">編</option>
                <option value="chapter">章</option>
              </select>
            </label>
          ))}
        </div>
      )}
      <div className="ms-batch" role="toolbar" aria-label="批量修改結構">
        <label className="toggle"><input type="checkbox" name="msAll" checked={current.length > 0 && current.every((c) => picked.has(c.id))} onChange={(e) => setPicked(e.target.checked ? new Set(current.map((c) => c.id)) : new Set())} /><span>全選</span></label>
        <span className="muted num">已選 {ids.length}</span>
        <select className="input input-sm" aria-label="批量設定結構" name="msBatchRole" value="" disabled={!ids.length} onChange={(e) => { if (e.target.value) setRole(ids, e.target.value === 'auto' ? '' : e.target.value as 'part' | 'chapter'); }}>
          <option value="">結構…</option>
          <option value="part">排成編</option>
          <option value="chapter">排成章</option>
          <option value="auto">自動判定</option>
        </select>
        <select className="input input-sm" aria-label="批量設定位置" name="msBatchKind" value="" disabled={!ids.length} onChange={(e) => { if (e.target.value) setKind(ids, e.target.value === 'auto' ? '' : e.target.value as ChapterKind); }}>
          <option value="">位置…</option>
          <option value="front">書前</option>
          <option value="body">正文</option>
          <option value="back">書後</option>
          <option value="auto">自動判斷</option>
        </select>
        <button type="button" className="btn btn-quiet btn-sm" disabled={!ids.length} onClick={() => resetAuto(ids)}>復原自動識別</button>
      </div>
      <ol className="ms-vols">
        {volumes.map((v) => (
          <li key={v.id} className={v.i === volume ? 'is-current' : undefined}>
            {multi && (
              <button type="button" className="link-btn ms-vol" aria-current={v.i === volume ? 'true' : undefined} onClick={() => setVolume(v.i)}>
                {volumeName(project, v.i)} <span className="muted num">{v.chapters.length} 章 · {v.words.toLocaleString('zh-Hant')} 字</span>
              </button>
            )}
            {(v.i === volume || !multi) && (
              <ol className="ms-chapters">
                {v.chapters.map((c, k) => {
                  const heads = sectionLocations(c.md);
                  const kindStart = v.chapters[k - 1]?.kind !== c.kind;
                  const info = roles.get(c.id);
                  const role = chapterRole(c, roles);
                  const inPart = c.kind === 'body' && role === 'chapter' && v.chapters.slice(0, k).some((x) => x.kind === 'body' && chapterRole(x, roles) === 'part');
                  const title = v.names.get(c.id)?.display || chapterTitle(c.md) || '（沒有章名）';
                  const special = v.names.get(c.id)?.specialRole;
                  const own = interior.chapters.find((x) => x.id === c.id);
                  return (
                    <li key={c.id} className={`${role === 'part' ? 'ms-part' : ''}${inPart ? ' ms-in-part' : ''}`}>
                      {kindStart && <p className="ms-kind">{KIND_LABEL[c.kind]}</p>}
                      <div className="ms-row">
                        <input type="checkbox" className="ms-pick" aria-label={`選取${title}`} checked={picked.has(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
                        <button type="button" className="link-btn ms-ch" title={title} style={{ overflowWrap: 'anywhere' }} onClick={() => onOpen(c.id)}>{title}</button>
                        {special && special !== 'part-intro' && <span className="ms-status">{SPECIAL_ROLE_LABEL[special]}</span>}
                        {own?.kindManual && <span className="ms-status" title="位置是手動指定的，自動判斷不會改動">位置已指定</span>}
                        {c.kind === 'body' && info && (
                          <>
                            {info.status === 'pending' ? (
                              <span className="ms-pending" title={info.reason}>待確認{info.suggest === 'part' && <button type="button" className="link-btn" onClick={() => setRole([c.id], 'part')}>（建議：編）</button>}</span>
                            ) : info.status !== 'auto' && <span className="ms-status" title={info.reason}>{STATUS_LABEL[info.status]}</span>}
                            <select className="ms-role" aria-label={`${title}的結構`} value={own?.role ?? ''} onChange={(e) => setRole([c.id], e.target.value as '' | 'part' | 'chapter')}>
                              <option value="">自動（{role === 'part' ? '編' : '章'}）</option>
                              <option value="part">編</option>
                              <option value="chapter">章</option>
                            </select>
                          </>
                        )}
                      </div>
                      {heads.length > 0 && (
                        <details><summary className="muted">小節（{heads.length}）</summary><ul className="ms-heads">
                          {heads.map((h) => <li key={h.offset} style={{ paddingInlineStart: (h.level - 2) * 8 }}><button type="button" className="link-btn" title={h.text} onClick={() => onOpen(c.id, h.offset, h.length)}>{h.text}</button></li>)}
                        </ul></details>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}

const STATUS_LABEL: Record<RoleInfo['status'], string> = { manual: '手動', rule: '依規則', context: '依上下文', auto: '', pending: '待確認' };

/** 稿件引用了、但圖片庫裡沒有的圖片。 */
export function missingImages(interior: Interior): { chapter: string; title: string; src: string }[] {
  const out: { chapter: string; title: string; src: string }[] = [];
  for (const c of interior.chapters) {
    for (const ref of figureRefs(c.md)) {
      if (!findImage(interior.images, ref.src)) out.push({ chapter: c.id, title: chapterTitle(c.md) || '未命名章節', src: ref.src });
    }
  }
  return out;
}

export function MissingImages({ interior, onOpen }: { interior: Interior; onOpen: (id: string) => void }) {
  const list = missingImages(interior);
  if (!list.length) return null;
  return (
    <section className="group ms-missing" aria-labelledby="ms-missing-title">
      <h2 id="ms-missing-title" className="group-title">缺圖 <span className="num">{list.length}</span></h2>
      <p className="note">稿件引用了這些檔名，但圖片庫裡沒有。上傳同名圖片，或點章名回到稿件改正檔名。</p>
      <ul className="ms-missing-list">
        {list.map((m) => (
          <li key={`${m.chapter}-${m.src}`}>
            <code>{m.src}</code>
            <button type="button" className="link-btn" onClick={() => onOpen(m.chapter)}>{m.title}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
