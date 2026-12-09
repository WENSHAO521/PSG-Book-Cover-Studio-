import { DialogHeader } from './DialogHeader';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteSnapshot, listSnapshots, saveSnapshot, updateRound } from '../core/storage';
import type { Snapshot } from '../core/storage';
import { diffProjects } from '../core/diff';
import { chapterTitle } from '../core/interior';
import { volumeName } from '../core/project';
import type { Project } from '../core/types';
import { captureProofPages } from '../interior/proofCapture';
import { compareRounds, nextRoundNumber, PAGE_STATUS_LABEL, roundName, type PageCompare, type PageStatus, type ProofPage } from '../interior/proofRounds';
import { download } from './download';
import { requestPreviewPage } from './previewGoto';
import { navigate, projectRoute } from './route';
import { useEditor } from './store';

const fmt = new Intl.DateTimeFormat('zh-Hant', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

type Tab = 'versions' | 'rounds';

/**
 * 版本與校次：手動存版本、還原（還原前先自動備份，也能用「復原」撤回）；
 * 校次是帶逐頁校樣的版本，兩校之間逐頁對紅。
 */
export function VersionsDialog({ project, onClose, initialTab = 'versions' }: { project: Project; onClose: () => void; initialTab?: Tab }) {
  const ref = useRef<HTMLDialogElement>(null);
  const edit = useEditor((s) => s.edit);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [items, setItems] = useState<Snapshot[] | null>(null);
  const [label, setLabel] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [comparing, setComparing] = useState<string | null>(null);

  const refresh = useCallback(() => {
    listSnapshots(project.id).then(setItems, () => setItems([]));
  }, [project.id]);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    refresh();
  }, [refresh]);

  const create = async () => {
    try {
      await saveSnapshot(project, label.trim() || '手動快照');
      setLabel('');
      setMessage('已存成快照。');
      refresh();
    } catch {
      setMessage('快照儲存失敗，瀏覽器空間可能不足。');
    }
  };
  const restore = async (s: Snapshot) => {
    try {
      await saveSnapshot(project, `還原「${s.label}」前的自動備份`);
    } catch {
      setMessage('無法先備份目前狀態，已取消還原。');
      return;
    }
    edit('snapshot.restore', (p) => {
      p.name = s.project.name;
      p.content = structuredClone(s.project.content);
      p.style = structuredClone(s.project.style);
      p.volumes = structuredClone(s.project.volumes);
      // 內文（稿件、圖片、版式）也一起還原；舊版本沒有內文就清空，目前狀態已先自動備份
      if (s.project.interior) p.interior = structuredClone(s.project.interior);
      else delete p.interior;
    });
    setMessage(`已還原「${s.label}」。目前狀態已自動備份，也可以按「復原」撤回。`);
    refresh();
  };
  const remove = async (s: Snapshot) => {
    await deleteSnapshot(s.key).catch(() => undefined);
    refresh();
  };
  const close = () => ref.current?.close();

  return (
    <dialog ref={ref} className={`dialog${tab === 'rounds' ? ' dialog-wide dialog-rounds' : ''}`} aria-labelledby="versions-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="versions-title" title="版本與校次" closeLabel="關閉版本與校次" onClose={close} />
        <div className="segmented" role="radiogroup" aria-label="版本或校次">
          <button type="button" role="radio" className="segment" aria-checked={tab === 'versions'} onClick={() => setTab('versions')}>版本快照</button>
          <button type="button" role="radio" className="segment" aria-checked={tab === 'rounds'} onClick={() => setTab('rounds')}>校次對紅</button>
        </div>
        {message && <p className="note" role="status">{message}</p>}
        {tab === 'versions' ? (
          <>
            <p className="note">在大改之前存一份，之後可以隨時還原。快照存在這個瀏覽器裡，每本書最多保留 30 份；校次另存，不佔這 30 份。</p>
            <form className="snapshot-new" onSubmit={(e) => { e.preventDefault(); void create(); }}>
              <label className="visually-hidden" htmlFor="snap-label">快照名稱</label>
              <input id="snap-label" className="input" name="snapLabel" placeholder="快照名稱，例如：送審版" value={label} onChange={(e) => setLabel(e.target.value)} />
              <button type="submit" className="btn btn-primary">存成快照</button>
            </form>
            {items === null ? (
              <p className="muted">讀取中</p>
            ) : items.length === 0 ? (
              <p className="muted">還沒有快照。</p>
            ) : (
              <ul className="snapshot-list">
                {items.map((s) => (
                  <li key={s.key}>
                    <div>
                      <span className="snapshot-label">{s.round && <span className="pr-badge">{roundName(s.round.n)}</span>}{s.label || '未命名'}</span>
                      <span className="muted num snapshot-time">{fmt.format(s.at)}，{s.project.volumes.length} 冊</span>
                    </div>
                    <div className="snapshot-tools">
                      <button type="button" className="btn btn-quiet btn-sm" aria-expanded={comparing === s.key} onClick={() => setComparing(comparing === s.key ? null : s.key)}>比較</button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => void restore(s)}>還原</button>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => void remove(s)}>刪除</button>
                    </div>
                    {comparing === s.key && <SnapshotDiff before={s.project} after={project} />}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <RoundsPanel project={project} items={items} refresh={refresh} onRestore={(s) => void restore(s)} onRemove={(s) => void remove(s)} setMessage={setMessage} onDone={close} />
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={close}>關閉</button>
        </div>
      </div>
    </dialog>
  );
}

function SnapshotDiff({ before, after }: { before: Project; after: Project }) {
  const changes = diffProjects(before, after);
  if (!changes.length) return <p className="note snapshot-diff">和目前的書稿完全相同。</p>;
  return (
    <div className="snapshot-diff">
      <p className="note">從這份快照到目前，改了 {changes.length} 處：</p>
      <ul>
        {changes.slice(0, 60).map((c, i) => <li key={i}><span className="muted">{c.area}</span>{'\u3000'}{c.text}</li>)}
      </ul>
      {changes.length > 60 && <p className="note">只列出前 60 處。</p>}
    </div>
  );
}

// ---------- 校次 ----------
const CURRENT = 'current';

function RoundsPanel({ project, items, refresh, onRestore, onRemove, setMessage, onDone }: {
  project: Project; items: Snapshot[] | null; refresh: () => void; onRestore: (s: Snapshot) => void; onRemove: (s: Snapshot) => void; setMessage: (m: string | null) => void; onDone: () => void;
}) {
  const rounds = useMemo(() => (items ?? []).filter((s): s is Snapshot & { round: NonNullable<Snapshot['round']> } => !!s.round).sort((a, b) => a.round.n - b.round.n || a.at - b.at), [items]);
  const n = nextRoundNumber(rounds.map((s) => s.round));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState<number | null>(null);
  const [pair, setPair] = useState<{ from: string; to: string } | null>(null);
  const [renaming, setRenaming] = useState<{ key: string; name: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  // 預設對紅：最近一校對目前；選中的校次被刪了就退回預設
  const hasKey = (k: string) => k === CURRENT || rounds.some((r) => r.key === k);
  const fallback = rounds.length ? { from: rounds[rounds.length - 1]!.key, to: CURRENT } : null;
  const shown = pair && hasKey(pair.from) && hasKey(pair.to) ? pair : fallback;

  const save = async () => {
    setSaving(0);
    setMessage(null);
    try {
      const pages = await captureProofPages(project, project.volumes.map((_, i) => i), () => alive.current, (d, t) => setSaving(d / t));
      if (!pages) return;
      const name = roundName(n);
      const prev = rounds[rounds.length - 1];
      const key = await saveSnapshot(project, name, { n, name, ...(note.trim() ? { note: note.trim() } : {}), pages });
      setNote('');
      setMessage(`已存為${name}，共 ${Object.values(pages).reduce((a, p) => a + p.length, 0)} 頁。`);
      refresh();
      // 有前一校就直接對紅前一校 → 這一校
      setPair(prev ? { from: prev.key, to: key } : null);
    } catch {
      setMessage('校次儲存失敗，瀏覽器空間可能不足。');
    } finally {
      if (alive.current) setSaving(null);
    }
  };
  const rename = async () => {
    if (!renaming) return;
    const name = renaming.name.trim();
    if (name) await updateRound(renaming.key, { name }).catch(() => undefined);
    setRenaming(null);
    refresh();
  };

  return (
    <div className="pr-panel">
      <p className="note">每送一次校樣就存一校，記下當時每一頁印出的字。任選兩校（或一校對目前的排版）逐頁對紅：哪幾頁改了字、哪幾頁只是走版、哪幾頁只動了版式。</p>
      <form className="snapshot-new" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="visually-hidden" htmlFor="round-note">校次備註</label>
        <input id="round-note" className="input" placeholder="備註，例如：作者回改第三章" value={note} onChange={(e) => setNote(e.target.value)} disabled={saving !== null} />
        <button type="submit" className="btn btn-primary" disabled={saving !== null}>{saving !== null ? `排版中 ${Math.round(saving * 100)}%` : `存為${roundName(n)}`}</button>
      </form>
      {items === null ? <p className="muted">讀取中</p> : rounds.length === 0 ? (
        <p className="muted">還沒有校次。第一次送校樣前按「存為一校」。</p>
      ) : (
        <ol className="pr-rounds" aria-label="校次">
          {rounds.map((s) => {
            const pages = Object.values(s.round.pages).reduce((a, p) => a + p.length, 0);
            return (
              <li key={s.key}>
                <div className="pr-round-id">
                  <span className="pr-badge">{roundName(s.round.n)}</span>
                  {renaming?.key === s.key ? (
                    <form className="pr-rename" onSubmit={(e) => { e.preventDefault(); void rename(); }}>
                      <input className="input" aria-label="校次名稱" value={renaming.name} autoFocus onChange={(e) => setRenaming({ key: s.key, name: e.target.value })} onBlur={() => void rename()} />
                    </form>
                  ) : s.round.name !== roundName(s.round.n) && <span className="snapshot-label">{s.round.name}</span>}
                  <span className="muted num snapshot-time">{fmt.format(s.at)} · {pages} 頁{s.round.note ? ` · ${s.round.note}` : ''}</span>
                </div>
                <div className="snapshot-tools">
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => setRenaming({ key: s.key, name: s.round.name })}>改名</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => onRestore(s)}>還原</button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => onRemove(s)}>刪除</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {shown && rounds.length > 0 && (
        <RoundCompareView project={project} rounds={rounds} from={shown.from} to={shown.to} onPair={setPair} onDone={onDone} />
      )}
    </div>
  );
}

type RoundSnap = Snapshot & { round: NonNullable<Snapshot['round']> };
const ORDER: PageStatus[] = ['text', 'punct', 'number', 'reflow', 'style', 'added', 'removed', 'same'];
const CHANGED = new Set<PageStatus>(['text', 'punct', 'number', 'reflow', 'style', 'added', 'removed']);

function RoundCompareView({ project, rounds, from, to, onPair, onDone }: { project: Project; rounds: RoundSnap[]; from: string; to: string; onPair: (p: { from: string; to: string }) => void; onDone: () => void }) {
  const editorVolume = useEditor((s) => s.volume);
  const [picked0, setVolume] = useState(editorVolume);
  // 還原成冊數較少的校次時，選中的冊要跟著收回範圍內
  const volume = Math.max(0, Math.min(picked0, project.volumes.length - 1));
  const vol = project.volumes[volume]!;
  const [current, setCurrent] = useState<{ project: Project; pages: Record<string, ProofPage[]> } | null>(null);
  const [progress, setProgress] = useState(0);
  const needsCurrent = from === CURRENT || to === CURRENT;
  const fresh = current?.project === project && !!current.pages[vol.id];
  useEffect(() => {
    if (!needsCurrent || fresh) return;
    let alive = true;
    setProgress(0);
    void captureProofPages(project, [volume], () => alive, (d, t) => setProgress(d / t)).then((pages) => {
      if (alive && pages) setCurrent((c) => ({ project, pages: { ...(c?.project === project ? c.pages : {}), ...pages } }));
    });
    return () => { alive = false; };
  }, [needsCurrent, fresh, project, volume]);

  // undefined：還在排或讀；null：那一校沒有這一冊
  const pagesOf = (key: string): ProofPage[] | null | undefined => {
    if (key === CURRENT) return fresh ? current!.pages[vol.id] : undefined;
    const r = rounds.find((x) => x.key === key);
    return r ? r.round.pages[vol.id] ?? null : undefined;
  };
  const nameOf = (key: string) => key === CURRENT ? '目前排版' : rounds.find((r) => r.key === key)?.round.name ?? '';
  const a = pagesOf(from);
  const b = pagesOf(to);
  const result = useMemo(() => (a && b ? compareRounds(a, b) : null), [a, b]);
  const [filter, setFilter] = useState<PageStatus | 'changed'>('changed');
  const [picked, setPicked] = useState<number | null>(null);
  const titleProject = to === CURRENT ? project : rounds.find((r) => r.key === to)?.project ?? project;
  const titles = useMemo(() => new Map((titleProject.interior?.chapters ?? []).map((c) => [c.id, chapterTitle(c.md)])), [titleProject]);
  const oldTitles = useMemo(() => new Map((rounds.find((r) => r.key === from)?.project.interior?.chapters ?? []).map((c) => [c.id, chapterTitle(c.md)])), [rounds, from]);

  const list = result ? result.pages.filter((p) => (filter === 'changed' ? CHANGED.has(p.status) : p.status === filter)) : [];
  const sel = result ? result.pages.find((p) => p.status !== 'removed' && p.index === picked) ?? result.pages.find((p) => p.status === 'removed' && -1 - p.index === picked) ?? list[0] : undefined;
  const keyOf = (p: PageCompare) => (p.status === 'removed' ? -1 - p.index : p.index);
  const trim = vol.spec;

  const options = [...rounds.map((r) => ({ key: r.key, label: r.round.name })), { key: CURRENT, label: '目前排版' }];
  const exportSheet = () => {
    if (!result) return;
    const lines = [`《${project.name}》${volumeName(project, volume)} 對紅單：${nameOf(from)} → ${nameOf(to)}`, ''];
    for (const p of result.pages) {
      if (p.status === 'same') continue;
      lines.push(`第 ${p.folio} 頁${p.prevFolio ? `（原第 ${p.prevFolio} 頁）` : ''}\u3000${PAGE_STATUS_LABEL[p.status]}${p.chapter ? `\u3000${titles.get(p.chapter) ?? ''}` : ''}`);
      for (const m of p.marks) lines.push(`\u3000${markText(m)}\u3000…${m.context}…`);
    }
    download(`${project.name || '書稿'}-對紅-${nameOf(from)}-${nameOf(to)}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
  };
  const openInPreview = (p: PageCompare) => {
    useEditor.getState().setVolume(volume);
    onDone();
    navigate(projectRoute(project.id, 'layout'));
    requestPreviewPage(volume, p.index);
  };

  return (
    <section className="pr-compare" aria-label="逐頁對紅">
      <div className="pr-compare-bar">
        <label className="pr-pick">舊校
          <select className="input" title={options.find(o => o.key === from)?.label} value={from} onChange={(e) => { setPicked(null); onPair({ from: e.target.value, to }); }}>
            {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </label>
        <span aria-hidden="true">→</span>
        <label className="pr-pick">新校
          <select className="input" title={options.find(o => o.key === to)?.label} value={to} onChange={(e) => { setPicked(null); onPair({ from, to: e.target.value }); }}>
            {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </label>
        {project.volumes.length > 1 && (
          <label className="pr-pick">分冊
            <select className="input" title={volumeName(project, volume)} value={volume} onChange={(e) => { setPicked(null); setVolume(Number(e.target.value)); }}>
              {project.volumes.map((_, i) => <option key={i} value={i}>{volumeName(project, i)}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-quiet btn-sm pr-export" disabled={!result} onClick={exportSheet}>下載對紅單</button>
      </div>
      {a === null || b === null ? (
        <p className="note" role="status">{a === null ? nameOf(from) : nameOf(to)}沒有這一冊的校樣紀錄。</p>
      ) : !result ? (
        <p className="note" role="status">{needsCurrent && !fresh ? `正在排目前的版面 ${Math.round(progress * 100)}%` : '讀取中'}</p>
      ) : (
        <>
          <div className="pr-chips" role="group" aria-label="依頁面狀態篩選">
            <button type="button" className="pr-chip" aria-pressed={filter === 'changed'} onClick={() => setFilter('changed')}>有改動 <b className="num">{result.pages.length - result.counts.same}</b></button>
            {ORDER.filter((s) => result.counts[s] > 0).map((s) => (
              <button key={s} type="button" className={`pr-chip is-${s}`} aria-pressed={filter === s} onClick={() => setFilter(s)}>{PAGE_STATUS_LABEL[s]} <b className="num">{result.counts[s]}</b></button>
            ))}
          </div>
          {result.removedChapters.length > 0 && <p className="note">新校刪去整章：{result.removedChapters.map((id) => `「${oldTitles.get(id) ?? id}」`).join('')}</p>}
          {list.length === 0 ? (
            <p className="note" role="status">{filter === 'changed' ? `${nameOf(from)}與${nameOf(to)}逐頁相同，沒有要對紅的地方。` : '沒有這一類的頁面。'}</p>
          ) : (
            <div className="pr-split">
              <ol className="pr-grid" aria-label="校樣各頁" style={{ ['--pr-ratio' as string]: `${trim.trimWidth} / ${trim.trimHeight}` }}>
                {list.map((p) => (
                  <li key={keyOf(p)}>
                    <button type="button" className={`pr-thumb is-${p.status}`} aria-pressed={sel === p} onClick={() => setPicked(keyOf(p))}
                      aria-label={`第 ${p.folio} 頁，${PAGE_STATUS_LABEL[p.status]}${p.marks.length ? `，${p.marks.length} 處` : ''}`}>
                      <span className="pr-sheet" aria-hidden="true"><Segs page={p} /></span>
                      <span className="pr-thumb-cap num">{p.folio}<span className="pr-tag">{PAGE_STATUS_LABEL[p.status]}</span></span>
                    </button>
                  </li>
                ))}
              </ol>
              {sel && (
                <article className="pr-detail" aria-label={`第 ${sel.folio} 頁對紅`}>
                  <header className="pr-detail-head">
                    <h3>第 <span className="num">{sel.folio}</span> 頁{sel.prevFolio && <span className="muted">（{nameOf(from)}第 {sel.prevFolio} 頁）</span>}</h3>
                    <span className={`pr-tag is-${sel.status}`}>{PAGE_STATUS_LABEL[sel.status]}</span>
                  </header>
                  {sel.chapter && <p className="muted pr-chapter">{titles.get(sel.chapter) ?? oldTitles.get(sel.chapter)}</p>}
                  <p className="note">{statusNote(sel.status)}</p>
                  {sel.marks.length > 0 && (
                    <ul className="pr-marks">
                      {sel.marks.map((m, i) => <li key={i} className={`is-${m.kind}`}><span className="sd-kind">{MARK_KIND[m.kind]}{m.note ? '（注）' : ''}</span><span>{markNode(m)}<span className="muted">{'\u3000'}…{m.context}…</span></span></li>)}
                    </ul>
                  )}
                  <div className="pr-page" style={{ aspectRatio: `${trim.trimWidth} / ${trim.trimHeight}` }}><Segs page={sel} /></div>
                  {to === CURRENT && sel.status !== 'removed' && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => openInPreview(sel)}>在排版預覽中看這頁</button>
                  )}
                </article>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

const MARK_KIND = { text: '文字', punct: '標點', number: '頁碼注號' } as const;
const segNodes = (segs: PageCompare['segs']) => segs.map((s, i) => (s.t === '=' ? <span key={i}>{s.s}</span> : s.t === '+' ? <ins key={i}>{s.s}</ins> : <del key={i}>{s.s}</del>));
function Segs({ page }: { page: PageCompare }) {
  return <>{segNodes(page.segs)}{page.noteSegs.length > 0 && <span className="pr-notes">{segNodes(page.noteSegs)}</span>}</>;
}

const markText = (m: { before: string; after: string }) => (m.before && m.after ? `改「${m.before}」為「${m.after}」` : m.after ? `加上「${m.after}」` : `刪去「${m.before}」`);
function markNode(m: { before: string; after: string }) {
  if (m.before && m.after) return <>改「<del>{m.before}</del>」為「<ins>{m.after}</ins>」</>;
  if (m.after) return <>加上「<ins>{m.after}</ins>」</>;
  return <>刪去「<del>{m.before}</del>」</>;
}

function statusNote(s: PageStatus): string {
  switch (s) {
    case 'text': return '這一頁改了字，請逐處核對紅字。';
    case 'punct': return '這一頁只改了標點或符號。';
    case 'number': return '字沒改，只有頁碼或注號變了（目錄、索引、交叉引用的頁碼，或每頁重新起算的注號），多半是前面走版帶出來的。';
    case 'reflow': return '字沒改，前後頁改動讓文字移進或移出這一頁（走版），請看頁首頁尾的行。';
    case 'style': return '文字與分頁都沒變，只有版式（字體、間距、書眉、頁碼或裝飾）不同。';
    case 'added': return '新校多出的一頁。';
    case 'removed': return '舊校有、新校沒有的一頁。';
    default: return '與舊校相同。';
  }
}
