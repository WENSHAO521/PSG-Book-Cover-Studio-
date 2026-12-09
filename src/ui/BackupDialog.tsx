import { useEffect, useRef, useState } from 'react';
import { agoText } from '../core/autoBackup';
import { backupAgo, formatBytes, readLibrary, restorePlan, type LibraryBackup } from '../core/backup';
import { ProjectFileError } from '../core/project';
import { listProjects, listSeries, saveProject, saveSeries, saveSnapshot, storageAvailable } from '../core/storage';
import type { SyncCheckpoint } from '../core/cloudSync';
import type { Project } from '../core/types';
import { chooseBackupFolder, cloudCheckpoints, cloudConflictDetails, cloudHistory, listBackupFiles, readBackupFile, restoreCloudCopy, resumeAutoBackup, runAutoBackup, stopAutoBackup, useAutoBackup, type BackupFile } from './autoBackup';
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
  const warn = on ? paused || !!a.error || !!a.issues.length : overdue || !lastManual;
  const text = !on
    ? (lastManual ? `上次備份：${backupAgo(lastManual, now)}` : '還沒有備份')
    : paused ? '同步已暫停'
    : a.error ? '同步失敗，稍後重試'
    : a.issues.some((issue) => issue.kind === 'conflict') ? '有同步衝突'
    : a.running ? '正在同步…'
    : a.last ? `同步：${agoText(a.last.at, now)}` : '同步已開啟';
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
  const [choosingFolder,setChoosingFolder]=useState(false);
  const choose=async()=>{setChoosingFolder(true);try{await chooseBackupFolder();}finally{setChoosingFolder(false);}};
  const [pending, setPending] = useState<Pending | null>(null);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof cloudHistory>> | null>(null);
  const [checkpoints, setCheckpoints] = useState<SyncCheckpoint[]>([]);
  const [checkpoint, setCheckpoint] = useState('');
  const [comparisons, setComparisons] = useState<Record<string, { signature: string; detail: Awaited<ReturnType<typeof cloudConflictDetails>> }>>({});
  useEffect(() => { setComparisons({}); }, [a.folder]);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const granted = !!a.folder && a.permission === 'granted';
  const lastAt = a.last?.at;
  useEffect(() => {
    if (!granted || choosingFolder) { setFiles(null); return; }
    if(a.running)return;
    let active=true;
    void listBackupFiles().then(next=>{if(active)setFiles(next);},()=>{if(active)setFiles([]);});
    return ()=>{active=false;};
  }, [granted, a.folder, lastAt, a.running, choosingFolder]);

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
  const labelOf = (key: string) => items.find((p) => 'project:' + p.id === key)?.name || key;
  const action = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : '同步操作失敗，請稍後重試。'); }
    finally { setBusy(false); }
  };
  const resolve = (key: string, expected: string[], pick: { local: true } | { revision: string }) => void action(async () => {
    if (!await runAutoBackup({ resolution: { key, expected, ...pick } })) {
      throw new Error('版本已有變動或正在編輯，請重新同步後再選。');
    }
    setComparisons((old) => { const next = { ...old }; delete next[key]; return next; });
    onRestored('已處理同步衝突，原版本仍保留於歷史紀錄');
  });
  const fields = (keys: string[]) => keys.map((k) => ({ name: '書稿名稱', content: '書目／出版資料', style: '封面樣式', volumes: '分冊／開本', interior: '正文與排版', set: '套書資料', record: '整筆資料或刪除狀態' } as Record<string,string>)[k] ?? (k.startsWith('chapter:') ? '章節：' + k.slice(8) : k)).join('、');
  const restoreCopy = (key: string, revision: string) => void action(async () => {
    await restoreCloudCopy(key, revision);
    onRestored('已將同步版本還原為副本');
  });

  return (
    <dialog ref={ref} className="dialog dialog-backup" aria-labelledby="backup-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="backup-title" title="書庫備份與還原" onClose={() => ref.current?.close()} />

        <section className="bk-sec" aria-labelledby="bk-auto">
          <h3 id="bk-auto">PSG Cloud Sync 2.0</h3>
          {!a.supported ? (
            <p className="note">這個瀏覽器不能直接寫入資料夾，自動備份要用 Chrome 或 Edge 開啟本站。仍可用下方「下載全部書稿」手動備份。</p>
          ) : !a.folder ? (
            <>
              <p className="bk-lead">選擇本機資料夾，或選 Google Drive、OneDrive、Dropbox 桌面程式的同步資料夾。其他裝置選同一個已同步的資料夾即可。</p>
              <p className="note">請將資料夾設為可離線使用。網站開啟且瀏覽器授權有效時會自動同步；瀏覽器撤銷權限時可在這裡重新允許。</p>
              {a.error && <p className="dialog-alert" role="alert">{a.error}</p>}
              <div><button type="button" className="btn btn-primary" disabled={choosingFolder||a.running} onClick={() => void choose()}>選擇備份資料夾…</button></div>
            </>
          ) : (
            <>
              <dl className="readout bk-readout">
                <dt>資料夾</dt><dd data-testid="backup-folder" dir="auto">{a.folder}</dd>
                <dt>本機儲存</dt><dd>{storageAvailable() ? 'IndexedDB 可用' : 'IndexedDB 無法使用'}</dd>
                <dt>狀態</dt>
                <dd data-testid="backup-sync-state" data-permission={a.permission??''} data-running={a.running} data-last={a.last?.at??''}>
                  <i className={`dot${a.permission !== 'granted' || a.error ? ' is-warn' : ''}`} />
                  {a.permission !== 'granted' ? '已暫停，請重新授權' : a.error ? a.error : a.running ? '正在同步…' : a.offline ? '離線，可繼續編輯' : !a.last ? '尚未完成首次同步，請檢查待處理項目' : '自動同步已啟用'}
                </dd>
                <dt>上次完成同步</dt><dd>{a.last ? dateFmt.format(a.last.at) : '還沒有'}</dd>
                <dt>待處理與衝突</dt><dd>{new Set([...a.pending, ...a.issues.map((issue) => issue.key)]).size} 筆</dd>
                <dt>自動備份保留</dt><dd>每日 14 天、每週 12 週、每月 12 個月</dd>
              </dl>
              <div className="bk-actions">
                {a.permission !== 'granted'
                  ? <button type="button" className="btn btn-primary btn-sm" onClick={() => void resumeAutoBackup()}>繼續自動備份</button>
                  : <button type="button" className="btn btn-outline btn-sm" disabled={a.running} onClick={() => void runAutoBackup()}>立即同步</button>}
                {granted && <button type="button" className="btn btn-outline btn-sm" disabled={a.running || !items.length} onClick={() => void runAutoBackup({ always: true })}>另存手動備份</button>}
                <button type="button" className="btn btn-quiet btn-sm" disabled={choosingFolder||a.running} onClick={() => void choose()}>換資料夾…</button>
                <button type="button" className="btn btn-quiet btn-sm btn-danger-text" onClick={() => void action(stopAutoBackup)}>停用同步</button>
              </div>
              {a.issues.length > 0 && <ul className="bk-files" aria-label="待同步項目">
                {a.issues.map((issue) => <li key={issue.key}>
                  <div>
                    <span>{labelOf(issue.key)} · {issue.kind === 'conflict' ? '多個版本待選擇' : issue.kind === 'damaged' ? '校驗或寫入失敗，將再試' : '等待下載或關閉正在編輯的書稿'}</span>
                    {issue.kind === 'conflict' && (() => {
                      const signature = [...issue.revisions].sort().join(':');
                      const detail = comparisons[issue.key]?.signature === signature ? comparisons[issue.key]?.detail : undefined;
                      return <div className="bk-conflict">
                        <p className="field-hint">比較實際內容後再選擇。採用版本不會刪除歷史紀錄。</p>
                        <div className="bk-actions">
                          <button type="button" className="btn btn-outline btn-sm" disabled={busy || a.running} onClick={() => void action(async () => {
                            const detail = await cloudConflictDetails(issue.key, issue.revisions);
                            setComparisons((old) => ({ ...old, [issue.key]: { signature, detail } }));
                          })}>比較版本</button>
                          {detail?.localPresent && <button type="button" className="btn btn-outline btn-sm" disabled={busy || a.running} onClick={() => {
                            if (window.confirm('保留目前本機書稿並結束這次衝突？所有雲端版本仍可從歷史紀錄還原。')) resolve(issue.key, issue.revisions, { local: true });
                          }}>保留本機版本</button>}
                        </div>
                        {detail && <>
                          <p className="field-hint">本機：{detail.localPresent ? detail.localSavedAt ? dateFmt.format(detail.localSavedAt) : '已有資料' : '沒有本機版本'}</p>
                          {detail.versions.map((v) => <div key={v.revision} className="bk-conflict-version">
                            <strong>{v.deleted ? '刪除紀錄' : v.sameAsLocal ? '與本機內容相同' : '雲端版本'} · {dateFmt.format(v.savedAt ?? v.at)}</strong>
                            <p className="field-hint">裝置 {v.device.slice(0,8)} · 版本 {v.revision.slice(0,8)}{v.volumes === undefined ? '' : ' · ' + v.volumes + ' 冊'}{v.chapters === undefined ? '' : ' · ' + v.chapters + ' 章'}{v.characters === undefined ? '' : ' · ' + v.characters.toLocaleString() + ' 原稿字元'}</p>
                            <p className="field-hint">{v.sameAsLocal ? '無實質差異' : '與本機差異：' + fields(v.fields)}</p>
                            <div className="bk-actions">
                              {!v.deleted && <button type="button" className="btn btn-quiet btn-sm" disabled={busy || a.running} onClick={() => restoreCopy(issue.key,v.revision)}>還原為副本</button>}
                              <button type="button" className="btn btn-outline btn-sm" disabled={busy || a.running} onClick={() => {
                                if (window.confirm(v.deleted ? '確認採用刪除紀錄？現有內容將移除，歷史版本仍保留。' : '確認採用此版本？本機未同步內容與其他版本仍保留於歷史紀錄。')) resolve(issue.key,issue.revisions,{ revision: v.revision });
                              }}>{v.deleted ? '採用刪除紀錄' : '採用此版本'}</button>
                            </div>
                          </div>)}
                        </>}
                      </div>;
                    })()}
                  </div>
                </li>)}
              </ul>}
              {a.pending.some((key) => !a.issues.some((issue) => issue.key === key)) && <ul className="bk-files" aria-label="待寫入資料">
                {a.pending.filter((key) => !a.issues.some((issue) => issue.key === key)).map((key) => <li key={key}>{labelOf(key)} · 等待同步</li>)}
              </ul>}
              {a.trash.length > 0 && <details>
                <summary>同步回收站（{a.trash.length}）</summary>
                <ul className="bk-files">{a.trash.map(({ key, revision }) => <li key={revision}>
                  <span className="bk-file-name">{labelOf(key)}</span> <button type="button" className="btn btn-quiet btn-sm" disabled={busy} onClick={() => restoreCopy(key, revision)}>還原為副本</button>
                </li>)}</ul>
              </details>}
              {granted && <div className="bk-actions">
                <button type="button" className="btn btn-quiet btn-sm" disabled={busy || a.running} onClick={() => void action(async () => {
                  const [versions, backups] = await Promise.all([cloudHistory(), cloudCheckpoints()]);
                  setHistory(versions);
                  setCheckpoints(backups);
                  setCheckpoint('');
                })}>瀏覽同步版本與自動備份</button>
              </div>}
              {granted && history && <>
                <label className="field">復原來源
                  <select className="input" value={checkpoint} onChange={(e) => setCheckpoint(e.target.value)}>
                    <option value="">全部歷史版本</option>
                    {checkpoints.map((entry) => <option key={entry.name} value={entry.name}>
                      {dateFmt.format(entry.at)} · {entry.name.startsWith('daily-') ? '每日' : entry.name.startsWith('weekly-') ? '每週' : '每月'}
                    </option>)}
                  </select>
                </label>
                <ul className="bk-files">{history.filter((v) => !checkpoint || checkpoints.find((c) => c.name === checkpoint)?.records.some((r) => r.revision === v.revision)).map(({ key, revision, at }) => (
                  <li key={revision}><span className="bk-file-name">{labelOf(key)} {at === undefined ? '' : dateFmt.format(at)}</span>
                    <button type="button" className="btn btn-quiet btn-sm" disabled={busy} onClick={() => restoreCopy(key, revision)}>還原為副本</button>
                  </li>
                ))}</ul>
              </>}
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
