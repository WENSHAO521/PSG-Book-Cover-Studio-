import { useEffect, useRef, useState } from 'react';
import { agoText, KEEP_DAYS } from '../core/autoBackup';
import { backupAgo, formatBytes, readLibrary, restorePlan, type LibraryBackup } from '../core/backup';
import { ProjectFileError } from '../core/project';
import { listProjects, listSeries, saveProject, saveSeries, saveSnapshot } from '../core/storage';
import type { Project } from '../core/types';
import { chooseBackupFolder, listBackupFiles, readBackupFile, resumeAutoBackup, runAutoBackup, stopAutoBackup, useAutoBackup, type BackupFile } from './autoBackup';
import { DialogHeader } from './DialogHeader';

const dateFmt = new Intl.DateTimeFormat('zh-Hant', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** 書庫左欄底部的備份狀態：自動備份開著就顯示多久前寫過，沒開就顯示上次手動下載。 */
export function BackupStatus({ lastManual, overdue, onOpen }: { lastManual: number; overdue: boolean; onOpen: () => void }) {
  const a = useAutoBackup();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const on = !!a.folder;
  const paused = on && a.permission !== 'granted';
  const warn = on ? paused || !!a.error : overdue || !lastManual;
  const text = !on
    ? (lastManual ? `上次備份：${backupAgo(lastManual, now)}` : '還沒有備份')
    : paused ? '自動備份已暫停'
    : a.error ? '自動備份失敗'
    : a.running ? '正在自動備份…'
    : a.last ? `自動備份：${agoText(a.last.at, now)}` : '自動備份：已開啟';
  const title = on ? `備份資料夾：${a.folder}${a.last ? `\n上次寫入：${dateFmt.format(a.last.at)}` : ''}${a.error ? `\n${a.error}` : ''}` : lastManual ? dateFmt.format(lastManual) : undefined;
  return (
    <>
      <span className="lib-backup" title={title} data-testid="backup-status"><i className={`dot${warn ? ' is-warn' : ''}`} />{text}</span>
      {paused && <button type="button" className="btn btn-primary btn-sm" onClick={() => void resumeAutoBackup()}>繼續自動備份</button>}
      <button type="button" className="btn btn-outline btn-sm" onClick={onOpen}>備份與還原</button>
    </>
  );
}

type Pending = { source: string; backup: LibraryBackup; current: Project[]; missingSeries: string[] };

export function BackupDialog({ items, lastManual, onDownload, onClose, onRestored }: {
  items: Project[];
  lastManual: number;
  onDownload: () => void;
  onClose: () => void;
  onRestored: (text: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const a = useAutoBackup();
  const [files, setFiles] = useState<BackupFile[] | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const granted = !!a.folder && a.permission === 'granted';
  const lastAt = a.last?.at;
  useEffect(() => {
    if (!granted) { setFiles(null); return; }
    void listBackupFiles().then(setFiles, () => setFiles([]));
  }, [granted, a.folder, lastAt]);

  const stage = async (source: string, text: string) => {
    setError(null);
    try {
      const backup = readLibrary(text, { keepIds: true });
      if (!backup) { setError('這不是書庫備份檔（.qjyw-library.json）。單本專案檔請用「匯入專案檔」。'); return; }
      if (!backup.projects.length) { setError('這份備份裡沒有可讀的書稿。'); return; }
      const have = new Set((await listSeries().catch(() => [])).map((s) => s.id));
      setPending({ source, backup, current: await listProjects(), missingSeries: backup.series.filter((s) => !have.has(s.id)).map((s) => s.id) });
      setReplace(false);
    } catch (e) {
      setError(e instanceof ProjectFileError ? e.message : '無法讀取這份備份。');
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    const plan = restorePlan(pending.backup.projects, pending.current);
    const byId = new Map(pending.current.map((p) => [p.id, p]));
    let added = 0;
    let replaced = 0;
    try {
      for (const p of pending.backup.projects) {
        if (plan.added.includes(p.id)) {
          await saveProject(p);
          added++;
        } else if (replace && plan.changed.includes(p.id)) {
          const cur = byId.get(p.id);
          if (cur) await saveSnapshot(cur, '從備份還原前');
          await saveProject(p);
          replaced++;
        }
      }
      for (const s of pending.backup.series) if (pending.missingSeries.includes(s.id)) await saveSeries(s);
    } catch {
      setBusy(false);
      setError(`還原到一半失敗（已加回 ${added} 本、換回 ${replaced} 本）。請確認瀏覽器空間後再試。`);
      return;
    }
    setBusy(false);
    const seriesNote = pending.missingSeries.length ? `，書系範本 ${pending.missingSeries.length} 個` : '';
    onRestored(added || replaced || seriesNote ? `已從備份還原：加回 ${added} 本${replaced ? `，換回 ${replaced} 本（原版本已存成快照）` : ''}${seriesNote}` : '書庫已經和這份備份一致，沒有需要還原的書稿');
    ref.current?.close();
  };

  const plan = pending && restorePlan(pending.backup.projects, pending.current);
  const nameOf = (id: string) => pending?.backup.projects.find((p) => p.id === id)?.name || '未命名書稿';

  return (
    <dialog ref={ref} className="dialog dialog-backup" aria-labelledby="backup-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="backup-title" title="書庫備份與還原" onClose={() => ref.current?.close()} />

        <section className="bk-sec" aria-labelledby="bk-auto">
          <h3 id="bk-auto">自動備份</h3>
          {!a.supported ? (
            <p className="note">這個瀏覽器不能直接寫入資料夾，自動備份要用 Chrome 或 Edge 開啟本站。仍可用下方「下載全部書稿」手動備份。</p>
          ) : !a.folder ? (
            <>
              <p className="bk-lead">選一個資料夾，之後每次修改書稿，最多每 10 分鐘就把整個書庫寫進去一次；每天一個檔，保留最近 {KEEP_DAYS} 天。</p>
              <p className="note">建議選 Google 雲端硬碟電腦版（或 Dropbox、OneDrive）的同步資料夾，備份會自己上傳到雲端。清除瀏覽器資料或換電腦時，在這裡選同一個資料夾就能還原。</p>
              <div><button type="button" className="btn btn-primary" onClick={() => void chooseBackupFolder()}>選擇備份資料夾…</button></div>
            </>
          ) : (
            <>
              <dl className="readout bk-readout">
                <dt>資料夾</dt><dd data-testid="backup-folder">{a.folder}</dd>
                <dt>狀態</dt>
                <dd>
                  <i className={`dot${a.permission !== 'granted' || a.error ? ' is-warn' : ''}`} />
                  {a.permission !== 'granted' ? '已暫停：瀏覽器重新開啟後，要再允許一次寫入' : a.error ? a.error : a.running ? '正在備份…' : '已開啟，修改後自動寫入'}
                </dd>
                <dt>上次寫入</dt><dd>{a.last ? `${dateFmt.format(a.last.at)}（${a.last.file}）` : '還沒有'}</dd>
                <dt>保留</dt><dd>每天一個檔，最近 {KEEP_DAYS} 天；資料夾裡其他檔案不會動</dd>
              </dl>
              <div className="bk-actions">
                {a.permission !== 'granted'
                  ? <button type="button" className="btn btn-primary btn-sm" onClick={() => void resumeAutoBackup()}>繼續自動備份</button>
                  : <button type="button" className="btn btn-outline btn-sm" disabled={a.running || !items.length} onClick={() => void runAutoBackup({ always: true })}>立即備份</button>}
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => void chooseBackupFolder()}>換資料夾…</button>
                <button type="button" className="btn btn-quiet btn-sm btn-danger-text" onClick={() => void stopAutoBackup()}>停用自動備份</button>
              </div>
            </>
          )}
        </section>

        <section className="bk-sec" aria-labelledby="bk-manual">
          <h3 id="bk-manual">手動下載</h3>
          <div className="bk-row">
            <span className="note">把整個書庫下載成一個 .qjyw-library.json 檔。上次：{lastManual ? `${backupAgo(lastManual, Date.now())}（${dateFmt.format(lastManual)}）` : '還沒有'}</span>
            <button type="button" className="btn btn-outline btn-sm" disabled={!items.length} onClick={onDownload}>下載全部書稿</button>
          </div>
        </section>

        <section className="bk-sec" aria-labelledby="bk-restore">
          <h3 id="bk-restore">從備份還原</h3>
          {!pending ? (
            <>
              {granted && files && files.length > 0 && (
                <ul className="bk-files" aria-label="備份資料夾裡的備份">
                  {files.slice(0, 8).map((f) => (
                    <li key={f.name}>
                      <span className="bk-file-name">{dateFmt.format(f.at)}<span className="muted"> · {f.auto ? '自動' : '手動'} · {formatBytes(f.size)}</span></span>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => void readBackupFile(f.name).then((t) => stage(f.name, t), () => setError('讀不到這個檔案。'))}>還原…</button>
                    </li>
                  ))}
                </ul>
              )}
              {granted && files && files.length === 0 && <p className="note">備份資料夾裡還沒有備份檔。</p>}
              <div className="bk-row">
                <span className="note">也可以選任何一份書庫備份檔（例如從雲端硬碟網頁下載的）。</span>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => file.current?.click()}>選擇備份檔…</button>
                <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((t) => stage(f.name, t)); e.target.value = ''; }} />
              </div>
            </>
          ) : plan && (
            <div className="bk-plan" data-testid="restore-plan">
              <p className="bk-lead">
                {pending.backup.exportedAt ? `${dateFmt.format(pending.backup.exportedAt)} 的備份，` : ''}共 {pending.backup.projects.length} 本。
                書庫沒有的 {plan.added.length} 本會加回{plan.same.length ? `，${plan.same.length} 本與書庫相同不動` : ''}{pending.missingSeries.length ? `；書庫沒有的書系範本 ${pending.missingSeries.length} 個也會加回` : ''}。
              </p>
              {plan.changed.length > 0 && (
                <label className="bk-replace">
                  <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                  <span>另有 {plan.changed.length} 本和書庫裡的版本不同，也換回備份版本（目前版本先存成快照，可在「版本」還原）：{plan.changed.slice(0, 5).map(nameOf).join('、')}{plan.changed.length > 5 ? '…' : ''}</span>
                </label>
              )}
              <div className="bk-actions">
                <button type="button" className="btn btn-primary btn-sm" disabled={busy || (!plan.added.length && !(replace && plan.changed.length) && !pending.missingSeries.length)} onClick={() => void restore()}>還原</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setPending(null)}>取消</button>
              </div>
            </div>
          )}
          {error && <p className="dialog-alert" role="alert">{error}</p>}
        </section>
      </div>
    </dialog>
  );
}
