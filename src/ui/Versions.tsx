import { DialogHeader } from './DialogHeader';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteSnapshot, listSnapshots, saveSnapshot } from '../core/storage';
import type { Snapshot } from '../core/storage';
import { diffProjects } from '../core/diff';
import type { Project } from '../core/types';
import { useEditor } from './store';

const fmt = new Intl.DateTimeFormat('zh-Hant', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** 書稿快照：手動存版本，還原時先自動備份目前狀態，還原本身也能用「復原」撤回。 */
export function VersionsDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const edit = useEditor((s) => s.edit);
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

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="versions-title" onClose={onClose}>
      <form method="dialog" className="dialog-body" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <DialogHeader id="versions-title" title="書稿快照" closeLabel="關閉書稿快照" onClose={() => ref.current?.close()} />
        <p className="note">在大改之前存一份，之後可以隨時還原。快照存在這個瀏覽器裡，每本書最多保留 30 份。</p>
        <div className="snapshot-new">
          <label className="visually-hidden" htmlFor="snap-label">快照名稱</label>
          <input id="snap-label" className="input" name="snapLabel" placeholder="快照名稱，例如：送審版" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button type="submit" className="btn btn-primary">存成快照</button>
        </div>
        {message && <p className="note" role="status">{message}</p>}
        {items === null ? (
          <p className="muted">讀取中</p>
        ) : items.length === 0 ? (
          <p className="muted">還沒有快照。</p>
        ) : (
          <ul className="snapshot-list">
            {items.map((s) => (
              <li key={s.key}>
                <div>
                  <span className="snapshot-label">{s.label || '未命名'}</span>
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
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={() => ref.current?.close()}>關閉</button>
        </div>
      </form>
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
