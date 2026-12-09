import { useEffect, useState } from 'react';
import { captureColophonPreset, colophonPresetFits, applySavedColophonPreset, COLOPHON_PRESET_NAME_MAX, type SavedColophonPreset } from '../core/colophonPresets';
import { colophonMasterOf } from '../core/colophonMasters';
import { listColophonPresets, saveColophonPreset, deleteColophonPreset } from '../core/storage';
import { bookOf, uid } from '../core/project';
import type { Project } from '../core/types';
import { useEditor } from './store';

export function ColophonPresetManager({ project, volume }: { project: Project; volume: number }) {
  const edit = useEditor(s => s.edit);
  const [open,setOpen] = useState(false);
  const [items,setItems] = useState<SavedColophonPreset[]>([]);
  const [selected,setSelected] = useState('');
  const [name,setName] = useState('');
  const [busy,setBusy] = useState(false);
  const [ready,setReady] = useState(false);
  const [message,setMessage] = useState('');
  const [removeConfirm,setRemoveConfirm] = useState('');
  const current = items.find(i => i.id === selected);
  const { trimWidth,trimHeight } = bookOf(project,volume).block;
  const fits = !!current && project.volumes.every((_,i) => {
    const block = bookOf(project,i).block;
    return colophonPresetFits(current,block.trimWidth,block.trimHeight);
  });
  useEffect(() => {
    if (!open) return;
    let active = true;
    setReady(false);
    setMessage('');
    void listColophonPresets().then(next => {
      if (active) { setItems(next); setReady(true); }
    }).catch(() => { if (active) setMessage('無法讀取本機排印方案。'); });
    return () => { active = false; };
  },[open]);

  const run = async (operation: () => Promise<void>, success: string) => {
    setBusy(true); setMessage('');
    try { await operation(); setItems(await listColophonPresets()); setMessage(success); }
    catch (error) { setMessage(error instanceof Error ? error.message : '本機儲存失敗'); }
    finally { setBusy(false); }
  };
  const save = () => void run(async () => {
    const latest = useEditor.getState().project;
    if (!latest || latest.id !== project.id) throw new Error('目前書稿已變更');
    const block = bookOf(latest,volume).block;
    const preset = captureColophonPreset(latest.content.colophon.layout,uid(),name,block.trimWidth,block.trimHeight);
    await saveColophonPreset(preset);
    setSelected(preset.id); setName(preset.name);
  },'已儲存新排印方案。');
  const rename = () => {
    if (!current || !name.trim()) return;
    void run(() => saveColophonPreset({ ...current,name:name.trim(),updatedAt:Date.now() }),'已重新命名。');
  };
  const remove = () => {
    if (!current || removeConfirm !== current.id) return;
    void run(async () => { await deleteColophonPreset(current.id); setSelected(''); setName(''); setRemoveConfirm(''); },'已刪除排印方案。');
  };
  const apply = () => {
    if (!current || !fits) return;
    edit('content.colophon.layout.saved-preset.' + current.id,p => {
      if (p.id !== project.id || !p.volumes.every((_,i) => {
        const b = bookOf(p,i).block;
        return colophonPresetFits(current,b.trimWidth,b.trimHeight);
      })) return;
      p.content.colophon.layout = applySavedColophonPreset(p.content.colophon.layout,current);
    });
    setMessage('已套用排印方案；可使用編輯器撤銷。');
  };
  return <details className="cpm-saved" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>自訂排印方案</summary>
    <p className="field-hint">本機瀏覽器跨書稿使用，不含雲端同步。只保存母版、字號、行距、間距、邊距、段落對齊（已設定時）及分隔線；不保存書目、署名、權利或手動字體。套用後適用於所有分冊。</p>
    {open && <>
      <label className="field">已儲存排印方案
        <select aria-label="已儲存排印方案" className="input" value={selected} disabled={busy || !ready} onChange={e=>{
          const id = e.target.value; setSelected(id); setName(items.find(i=>i.id===id)?.name ?? ''); setRemoveConfirm(''); setMessage('');
        }}><option value="">選擇方案</option>{items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select>
      </label>
      {current && <p className="field-hint">{colophonMasterOf(current.master).label} · {current.values.fontSize} pt · 原開本 {current.width} × {current.height} mm。以原始數值套用{current.width!==trimWidth||current.height!==trimHeight?'；目前開本不同，請核對留白及溢出':''}。</p>}
      {current && !fits && <p className="dialog-alert" role="alert">方案邊距超過本書至少一個分冊的成品尺寸，無法套用。</p>}
      <label className="field">方案名稱
        <input className="input" aria-label="排印方案名稱" value={name} maxLength={COLOPHON_PRESET_NAME_MAX} onChange={e=>setName(e.target.value)} disabled={busy || !ready} />
      </label>
      <div className="cpm-saved-actions">
        <button type="button" className="btn btn-outline btn-sm" disabled={busy || !ready || !name.trim()} onClick={save}>儲存目前排印方案</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy || !ready || !current || !fits} onClick={apply}>套用已儲存方案</button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={busy || !ready || !current || !name.trim() || name.trim()===current.name} onClick={rename}>重新命名方案</button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={busy || !ready || !current} onClick={()=>setRemoveConfirm(current?.id ?? '')}>刪除方案</button>
      </div>
      {current && removeConfirm===current.id && <div className="cpm-saved-actions" role="group" aria-label="確認刪除方案">
        <span>確定刪除「{current.name}」？不影響已套用的書稿。</span>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={remove}>確認刪除</button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={busy} onClick={()=>setRemoveConfirm('')}>取消</button>
      </div>}
      {message && <p className="field-hint" role="status">{message}</p>}
    </>}
  </details>;
}
