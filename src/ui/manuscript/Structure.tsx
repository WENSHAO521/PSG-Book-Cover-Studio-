import { useMemo } from 'react';
import { chapterTitle, ensureInterior, findImage, wordCount } from '../../core/interior';
import { chapterRole, detectRole, firstTitle, roleStatus } from '../../core/structure';
import { volumeName } from '../../core/project';
import type { Chapter, ChapterKind, Interior, Project } from '../../core/types';
import { figureRefs } from '../../interior/check';
import { useEditor } from '../store';

const KIND_LABEL: Record<ChapterKind, string> = { front: '書前', body: '正文', back: '書後' };

/** 稿件裡的二級標題（節），給結構樹用；略過程式碼區塊。 */
export function sectionHeadings(md: string): string[] {
  const out: string[] = [];
  let fence = false;
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    else if (!fence) {
      const m = /^##\s+(.+?)\s*#*\s*$/.exec(line);
      if (m) out.push(m[1]!.replace(/\s*\{#[^}]*\}\s*$/, ''));
    }
  }
  return out;
}

/**
 * 全書結構：冊 → 書前／正文／書後 → 章 → 節。
 * 點章節打開稿件；其他冊的章節先切到那一冊。
 * 正文的一級標題可能是編或章：自動判定只採用有明確編號的編，說不準的標「待確認」，可手動指定（不改原稿標題）。
 */
export function StructureTree({ project, interior, volume, onOpen }: { project: Project; interior: Interior; volume: number; onOpen: (id: string) => void }) {
  const setVolume = useEditor((s) => s.setVolume);
  const edit = useEditor((s) => s.edit);
  const setRole = (c: Chapter, role: '' | 'part' | 'chapter') => edit(`interior.role.${c.id}`, (p) => {
    const ch = ensureInterior(p).chapters.find((x) => x.id === c.id);
    if (!ch) return;
    if (role) ch.role = role;
    else delete ch.role;
  });
  const pending = interior.chapters.filter((c) => roleStatus(c) === 'pending').length;
  const volumes = useMemo(() => project.volumes.map((v, i) => {
    const chapters = interior.chapters.filter((c) => c.volume === i);
    return { id: v.id, i, chapters, words: chapters.reduce((n, c) => n + wordCount(c.md), 0) };
  }), [project.volumes, interior.chapters]);
  const multi = project.volumes.length > 1;
  const total = volumes.reduce((n, v) => n + v.words, 0);
  return (
    <details className="group ms-tree" open={!multi || undefined}>
      <summary className="group-title">書籍結構 <span className="muted num">{interior.chapters.length} 章 · {total.toLocaleString('zh-Hant')} 字</span>{pending > 0 && <span className="ms-pending">{pending} 處待確認</span>}</summary>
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
                  const heads = sectionHeadings(c.md);
                  const kindStart = v.chapters[k - 1]?.kind !== c.kind;
                  const role = chapterRole(c);
                  const status = roleStatus(c);
                  const inPart = c.kind === 'body' && role === 'chapter' && v.chapters.slice(0, k).some((x) => x.kind === 'body' && chapterRole(x) === 'part');
                  const title = chapterTitle(c.md) || '（沒有章名）';
                  return (
                    <li key={c.id} className={`${role === 'part' ? 'ms-part' : ''}${inPart ? ' ms-in-part' : ''}`}>
                      {kindStart && <p className="ms-kind">{KIND_LABEL[c.kind]}</p>}
                      <div className="ms-row">
                        <button type="button" className="link-btn ms-ch" onClick={() => onOpen(c.id)}>{title}</button>
                        {c.kind === 'body' && (
                          <>
                            {status === 'pending' && <span className="ms-pending" title={detectRole(firstTitle(c.md)).reason}>待確認</span>}
                            <select className="ms-role" aria-label={`${title}的結構`} value={c.role ?? ''} onChange={(e) => setRole(c, e.target.value as '' | 'part' | 'chapter')}>
                              <option value="">自動（{role === 'part' ? '編' : '章'}）</option>
                              <option value="part">編</option>
                              <option value="chapter">章</option>
                            </select>
                          </>
                        )}
                      </div>
                      {heads.length > 0 && (
                        <ul className="ms-heads">
                          {heads.map((h, j) => <li key={j}>{h}</li>)}
                        </ul>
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
