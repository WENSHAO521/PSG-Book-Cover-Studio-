import { useEffect, useState } from 'react';
import type { Project } from '../core/types';
import { EDIT_LIMITS, elemLabel, type EditFont, type ElemEdit } from '../cover/engine/edits';
import { coverTemplateDef } from '../template/coverTemplates';
import { useCustomMasters } from './customMasters';
import { NumberInput } from './fields';
import { useEditor } from './store';

/**
 * 專業編輯（Cover-08）：新母版的圖層、逐元素調整與自訂母版。
 * 母版排版不變，調整疊在上面；全部經過編輯器的 edit()，可以復原、重做並自動儲存。
 */

const PANEL_ORDER = ['front', 'spine', 'back', 'frontFlap', 'backFlap'];
const FONTS: [EditFont | '', string][] = [['', '母版預設'], ['serif', '宋體'], ['sans', '黑體'], ['kai', '楷體']];

/** 畫布上目前這款母版的可調整元素（依面板排序）。 */
function useCanvasElements(dep: unknown): string[] {
  const [keys, setKeys] = useState<string[]>([]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const found = [...document.querySelectorAll<HTMLElement>('#canvas-jacket [data-el]')].map((e) => e.dataset.el!);
      const uniq = [...new Set(found)].sort((a, b) => PANEL_ORDER.indexOf(a.split('.')[0]!) - PANEL_ORDER.indexOf(b.split('.')[0]!));
      setKeys((prev) => (prev.join('|') === uniq.join('|') ? prev : uniq));
    });
    return () => cancelAnimationFrame(id);
  }, [dep]);
  return keys;
}

export function CoverProEditor({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const pro = useEditor((s) => s.pro);
  const setPro = useEditor((s) => s.setPro);
  const element = useEditor((s) => s.element);
  const setElement = useEditor((s) => s.setElement);
  const id = project.style.template;
  const edits = project.style.coverEdits?.[id] ?? {};
  const keys = useCanvasElements(project);
  const count = Object.keys(edits).length;

  const setEdit = (key: string, patch: Partial<ElemEdit> | null, tag = 'value') =>
    edit(`coverEdits.${id}.${key}.${tag}`, (p) => {
      const all = (p.style.coverEdits ??= {});
      const mine = (all[id] ??= {});
      const next = patch === null ? {} : { ...mine[key], ...patch };
      for (const k of Object.keys(next) as (keyof ElemEdit)[]) if (next[k] === undefined || next[k] === '' as never) delete next[k];
      if (next.size === 100) delete next.size;
      if (!next.dx) delete next.dx;
      if (!next.dy) delete next.dy;
      if (!next.hidden) delete next.hidden;
      if (Object.keys(next).length) mine[key] = next;
      else delete mine[key];
      if (!Object.keys(mine).length) delete all[id];
      if (!Object.keys(all).length) delete p.style.coverEdits;
    });

  const cur = element ? edits[element] ?? {} : null;
  return (
    <fieldset className="group pro-editor">
      <legend className="group-title">專業編輯</legend>
      <label className="toggle toggle-field">
        <input type="checkbox" name="coverPro" checked={pro} onChange={(e) => setPro(e.target.checked)} />
        <span>在畫布上點選、拖曳個別文字（方向鍵微調 0.5 mm，加 Shift 為 5 mm）</span>
      </label>
      <label className="toggle toggle-field">
        <input type="checkbox" name="coverNoArt" checked={!project.style.coverNoArt}
          onChange={(e) => edit('style.coverNoArt', (p) => { if (e.target.checked) delete p.style.coverNoArt; else p.style.coverNoArt = true; })} />
        <span>顯示母版的圖像與裝飾層（關閉後只留版面結構與文字）</span>
      </label>

      <div className="pro-layers" role="list" aria-label="圖層">
        {keys.length === 0 && <p className="note">畫布載入後列出可調整的文字。</p>}
        {keys.map((k) => {
          const e = edits[k];
          return (
            <div key={k} role="listitem" className={`pro-layer${element === k ? ' is-on' : ''}${e?.hidden ? ' is-hidden' : ''}`}>
              <button type="button" className="pro-layer-name" aria-pressed={element === k} onClick={() => { setElement(element === k ? null : k); if (!pro) setPro(true); }}>
                {elemLabel(k)}{e && !e.hidden ? <span className="pro-dot" title="已調整" aria-label="已調整" /> : null}
              </button>
              <button type="button" className="btn btn-quiet btn-sm" aria-label={`${e?.hidden ? '顯示' : '隱藏'}${elemLabel(k)}`} onClick={() => setEdit(k, { hidden: !e?.hidden }, 'hidden')}>
                {e?.hidden ? '顯示' : '隱藏'}
              </button>
            </div>
          );
        })}
      </div>

      {element && cur && (
        <div className="pro-inspector" aria-label={`調整${elemLabel(element)}`}>
          <p className="pro-inspector-title">{elemLabel(element)}</p>
          <div className="pro-grid">
            <NumberInput name={`coverEdit.dx`} label="水平位移" value={cur.dx ?? 0} min={-EDIT_LIMITS.d} max={EDIT_LIMITS.d} step={0.5} onChange={(v) => setEdit(element, { dx: v }, 'dx')} />
            <NumberInput name={`coverEdit.dy`} label="垂直位移" value={cur.dy ?? 0} min={-EDIT_LIMITS.d} max={EDIT_LIMITS.d} step={0.5} onChange={(v) => setEdit(element, { dy: v }, 'dy')} />
            <NumberInput name={`coverEdit.size`} label="字級" unit="%" value={cur.size ?? 100} min={EDIT_LIMITS.size.min} max={EDIT_LIMITS.size.max} step={5} onChange={(v) => setEdit(element, { size: v }, 'size')} />
            <label className="field">
              <span className="field-label">字體</span>
              <select className="input" value={cur.font ?? ''} onChange={(e) => setEdit(element, { font: (e.target.value || undefined) as EditFont | undefined }, 'font')}>
                {FONTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">顏色</span>
              <span className="pro-color">
                <input type="color" aria-label="文字顏色" value={cur.color ?? project.style.palette.ink} onChange={(e) => setEdit(element, { color: e.target.value }, 'color')} />
                {cur.color && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEdit(element, { color: undefined }, 'color')}>用母版顏色</button>}
              </span>
            </label>
          </div>
          <div className="pro-actions">
            <button type="button" className="btn btn-quiet btn-sm" disabled={!edits[element]} onClick={() => setEdit(element, null, 'reset')}>還原這個元素</button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setElement(null)}>取消選取</button>
          </div>
        </div>
      )}
      {count > 0 && (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => edit(`coverEdits.${id}.resetAll`, (p) => { if (p.style.coverEdits) delete p.style.coverEdits[id]; if (p.style.coverEdits && !Object.keys(p.style.coverEdits).length) delete p.style.coverEdits; })}>
          還原全部 {count} 項調整
        </button>
      )}
      <p className="note">調整依母版分開保存，換到別的母版再換回來仍在。調整後請看印前檢查的安全區結果。</p>
      <CustomMasters project={project} />
    </fieldset>
  );
}

/** 另存自訂母版、套用與刪除。 */
function CustomMasters({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const { list, add, remove } = useCustomMasters();
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const id = project.style.template;
  const base = coverTemplateDef(id);
  const saveAs = () => {
    const n = name.trim() || `${base.name}（自訂）`;
    const c = add({ name: n, base: id, palette: { ...project.style.palette }, edits: project.style.coverEdits?.[id] ?? {}, noArt: !!project.style.coverNoArt });
    setMsg(c ? `已存成「${c.name}」。` : '這款母版不能另存。');
    setName('');
  };
  return (
    <div className="pro-custom">
      <p className="pro-inspector-title">自訂母版</p>
      <p className="note">把目前母版連同配色、逐元素調整與圖像層開關存成自己的版本，其他書一鍵套用。存在這台電腦的瀏覽器，名稱相同會覆蓋。</p>
      <div className="snapshot-new">
        <label className="visually-hidden" htmlFor="custom-master-name">自訂母版名稱</label>
        <input id="custom-master-name" className="input" placeholder={`${base.name}（自訂）`} value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="btn btn-outline btn-sm" onClick={saveAs}>另存自訂母版</button>
      </div>
      {msg && <p className="note" role="status">{msg}</p>}
      {list.length > 0 && (
        <ul className="series-list">
          {list.map((c) => (
            <li key={c.id}>
              <span>{c.name}<span className="muted">・{coverTemplateDef(c.base).name}{Object.keys(c.edits).length ? `・${Object.keys(c.edits).length} 項調整` : ''}</span></span>
              <span>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => edit('style.customMaster', (p) => {
                  p.style.template = c.base;
                  p.style.palette = { ...c.palette };
                  const all = (p.style.coverEdits ??= {});
                  if (Object.keys(c.edits).length) all[c.base] = structuredClone(c.edits);
                  else delete all[c.base];
                  if (!Object.keys(all).length) delete p.style.coverEdits;
                  if (c.noArt) p.style.coverNoArt = true;
                  else delete p.style.coverNoArt;
                })}>套用</button>
                <button type="button" className="btn btn-quiet btn-sm" aria-label={`刪除${c.name}`} onClick={() => remove(c.id)}>刪除</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

