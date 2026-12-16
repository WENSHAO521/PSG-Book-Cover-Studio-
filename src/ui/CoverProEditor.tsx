import { useEffect, useState } from 'react';
import type { Project } from '../core/types';
import { EDIT_LIMITS, elemLabel, isArtKey, isShapeKey, type EditAlign, type EditFont, type EditImage, type ElemEdit } from '../cover/engine/edits';
import { ARTWORKS, img as artImg, thumbUrl } from '../cover/masters/artworks';
import { coverTemplateDef } from '../template/coverTemplates';
import { masterForTemplate } from '../template/masters';
import { useCustomMasters } from './customMasters';
import { ColorControl, Field, NumberInput } from './fields';
import { useEditor } from './store';
import { isCustomFontId, isFontId } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { fontLabel } from '../core/fontChecks';
import { FontLibraryDialog, FontPickerTrigger } from './FontLibrary';
import {parsePinnedBookFamily,pinnedBookFamily} from '../core/onlineFontReference';
import {OnlineFontRecovery} from './OnlineFontRecovery';

/**
 * 專業編輯（Cover-08）：新母版的圖層、逐元素調整與自訂母版。
 * 母版排版不變，調整疊在上面；全部經過編輯器的 edit()，可以復原、重做並自動儲存。
 */

const PANEL_ORDER = ['front', 'spine', 'back', 'frontFlap', 'backFlap'];
const FONTS: [EditFont | '', string][] = [['', '母版預設'], ['serif', '宋體'], ['sans', '黑體'], ['kai', '楷體']];

interface CanvasElem {
  key: string;
  /** 母版預設隱藏 */
  defHidden: boolean;
  /** 對應的書稿欄位（編輯文字內容時跳過去） */
  field?: string;
  /** 整層的結構層或裝飾層：只能調位置、透明度與顯示，不能替換或裁切 */
  layer?: boolean;
}

const PANEL_SORT = [...PANEL_ORDER, 'art'];

/** 畫布上目前這款母版的所有元素（文字與圖像，依面板排序）。 */
function useCanvasElements(dep: unknown): CanvasElem[] {
  const [list, setList] = useState<CanvasElem[]>([]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const m = new Map<string, CanvasElem>();
      for (const e of document.querySelectorAll<HTMLElement | SVGElement>('#canvas-jacket [data-el]')) {
        const key = e.dataset.el!;
        if (!m.has(key)) m.set(key, { key, defHidden: e.hasAttribute('data-default-hidden'), field: e.dataset.field, layer: e.hasAttribute('data-layer') });
      }
      const next = [...m.values()].sort((a, b) => PANEL_SORT.indexOf(a.key.split('.')[0]!) - PANEL_SORT.indexOf(b.key.split('.')[0]!));
      setList((prev) => (prev.map((x) => x.key + x.defHidden).join('|') === next.map((x) => x.key + x.defHidden).join('|') ? prev : next));
    });
    return () => cancelAnimationFrame(id);
  }, [dep]);
  return list;
}

const WEIGHTS: [string, string][] = [['', '母版預設'], ['300', '細'], ['400', '標準'], ['500', '中'], ['600', '半粗'], ['700', '粗'], ['900', '特粗']];
const ALIGNS: [EditAlign | '', string][] = [['', '母版預設'], ['left', '靠左'], ['center', '置中'], ['right', '靠右'], ['justify', '左右對齊']];

/** 讀取使用者選的圖片（data URL 與像素尺寸）。 */
function readImage(file: File): Promise<EditImage> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(fr.error);
    fr.onload = () => {
      const url = String(fr.result);
      const im = new Image();
      im.onload = () => resolve({ url, w: im.naturalWidth, h: im.naturalHeight, name: file.name });
      im.onerror = () => reject(new Error('無法讀取圖片'));
      im.src = url;
    };
    fr.readAsDataURL(file);
  });
}

export function CoverProEditor({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const pro = useEditor((s) => s.pro);
  const setPro = useEditor((s) => s.setPro);
  const element = useEditor((s) => s.element);
  const setElement = useEditor((s) => s.setElement);
  // 調整依母版 ID 保存（文衡的書稿存 classic，調整存在 pcm-wenheng 下）
  const id = masterForTemplate(project.style.template)?.id ?? project.style.template;
  const edits = project.style.coverEdits?.[id] ?? {};
  const elems = useCanvasElements(project);
  const count = Object.keys(edits).length;
  const [imgErr, setImgErr] = useState('');
  const [libTarget,setLibTarget]=useState<{element:string;sample:string;master:string;projectId:string}|null>(null);
  useEffect(()=>{setLibTarget(null);},[element,id,project.id]);

  const setEdit = (key: string, patch: Partial<ElemEdit> | null, tag = 'value') =>
    edit(`coverEdits.${id}.${key}.${tag}`, (p) => {
      const all = (p.style.coverEdits ??= {});
      const mine = (all[id] ??= {});
      const next = patch === null ? {} : { ...mine[key], ...patch };
      for (const k of Object.keys(next) as (keyof ElemEdit)[]) if (next[k] === undefined || next[k] === '' as never) delete next[k];
      for (const k of ['size', 'opacity', 'scale', 'zoom'] as const) if (next[k] === 100) delete next[k];
      for (const k of ['fx', 'fy'] as const) if (next[k] === 50) delete next[k];
      if (!next.dx) delete next.dx;
      if (!next.dy) delete next.dy;
      if (Object.keys(next).length) mine[key] = next;
      else delete mine[key];
      if (!Object.keys(mine).length) delete all[id];
      if (!Object.keys(all).length) delete p.style.coverEdits;
    });

  /** 顯示／隱藏：與母版預設相同時清掉設定，母版預設隱藏的元素以 hidden: false 打開。 */
  const toggle = (el: CanvasElem) => {
    const shown = !(edits[el.key]?.hidden ?? el.defHidden);
    const want = !shown ? false : true; // 目前顯示 → 要隱藏
    setEdit(el.key, { hidden: want === el.defHidden ? undefined : want }, 'hidden');
  };

  const cur = element ? edits[element] ?? {} : null;
  const pinned=parsePinnedBookFamily(cur?.font);
  const curEl = elems.find((x) => x.key === element);
  const art = !!element && isArtKey(element);
  const shape = !!element && isShapeKey(element);
  // 替換、裁切、縮放與上下層只對單張圖像（Pic、Plate）有效，整層圖層沒有這些操作
  const pic = art && !curEl?.layer;
  return (
    <fieldset className="group pro-editor">
      <legend className="group-title">專業編輯</legend>
      <label className="toggle toggle-field">
        <input type="checkbox" name="coverPro" checked={pro} onChange={(e) => setPro(e.target.checked)} />
        <span>在畫布上點選、拖曳個別文字與圖像（方向鍵微調 0.5 mm，加 Shift 為 5 mm）</span>
      </label>
      <label className="toggle toggle-field">
        <input type="checkbox" name="coverNoArt" checked={!project.style.coverNoArt}
          onChange={(e) => edit('style.coverNoArt', (p) => { if (e.target.checked) delete p.style.coverNoArt; else p.style.coverNoArt = true; })} />
        <span>顯示母版的圖像與裝飾層（關閉後只留版面結構與文字）</span>
      </label>

      <div className="pro-layers" role="list" aria-label="圖層">
        {elems.length === 0 && <p className="note">畫布載入後列出可調整的元素。</p>}
        {elems.map((el) => {
          const k = el.key;
          const e = edits[k];
          const hidden = e?.hidden ?? el.defHidden;
          const tweaked = !!e && Object.keys(e).some((x) => x !== 'hidden');
          return (
            <div key={k} role="listitem" data-key={k} className={`pro-layer${element === k ? ' is-on' : ''}${hidden ? ' is-hidden' : ''}`}>
              <button type="button" className="pro-layer-name" aria-pressed={element === k} onClick={() => { setElement(element === k ? null : k); if (!pro) setPro(true); }}>
                {elemLabel(k)}{el.defHidden ? <span className="muted">（母版預設隱藏）</span> : null}{tweaked ? <span className="pro-dot" title="已調整" aria-label="已調整" /> : null}
              </button>
              <button type="button" className="btn btn-quiet btn-sm" aria-label={`${hidden ? '顯示' : '隱藏'}${elemLabel(k)}`} onClick={() => toggle(el)}>
                {hidden ? '顯示' : '隱藏'}
              </button>
            </div>
          );
        })}
      </div>

      {element && cur && (
        <div className="pro-inspector" aria-label={`調整${elemLabel(element)}`}>
          <p className="pro-inspector-title">{elemLabel(element)}</p>
          <div className="pro-grid">
            <NumberInput name="coverEdit.dx" label="水平位移" value={cur.dx ?? 0} min={-EDIT_LIMITS.d} max={EDIT_LIMITS.d} step={0.5} onChange={(v) => setEdit(element, { dx: v }, 'dx')} />
            <NumberInput name="coverEdit.dy" label="垂直位移" value={cur.dy ?? 0} min={-EDIT_LIMITS.d} max={EDIT_LIMITS.d} step={0.5} onChange={(v) => setEdit(element, { dy: v }, 'dy')} />
            <NumberInput name="coverEdit.opacity" label="不透明度" unit="%" value={cur.opacity ?? 100} min={EDIT_LIMITS.opacity.min} max={EDIT_LIMITS.opacity.max} step={5} onChange={(v) => setEdit(element, { opacity: v }, 'opacity')} />
            {shape && (
              <>
                <NumberInput name="coverEdit.size" label="圖形大小" unit="%" value={cur.size ?? 100} min={EDIT_LIMITS.size.min} max={EDIT_LIMITS.size.max} step={5} onChange={(v) => setEdit(element, { size: v }, 'size')} />
                <Field name="coverEdit.color" label="顏色">
                  {(id) => <div className="ui-color-section">
                    <ColorControl id={id} label="圖形顏色" value={cur.color ?? project.style.palette.accent} onChange={v => setEdit(element, { color: v }, 'color')} />
                    {cur.color && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEdit(element, { color: undefined }, 'color')}>用母版顏色</button>}
                  </div>}
                </Field>
              </>
            )}
            {!art && !shape && (
              <>
                <NumberInput name="coverEdit.size" label="字級" unit="%" value={cur.size ?? 100} min={EDIT_LIMITS.size.min} max={EDIT_LIMITS.size.max} step={5} onChange={(v) => setEdit(element, { size: v }, 'size')} />
                <div className="field pro-font-field">
                  <span className="field-label">字體</span>
                  <div className="fl-slot-row">
                    <select className="input" aria-label="元素快速字體" name="coverEdit.font" value={cur.font ?? ''} onChange={(e) => setEdit(element, { font: (e.target.value || undefined) as EditFont | undefined }, 'font')}>
                      {FONTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                      {cur.font && isFontId(cur.font) && <option value={cur.font}>{fontLabel(cur.font, project.style.fontRefs)}</option>}
                      {cur.font&&pinned&&<option value={cur.font}>{pinned.font.split(':')[2]}（{pinned.font.split(':')[3]}）</option>}
                    </select>
                    <FontPickerTrigger label="選擇元素字體庫" value="字體庫…" expanded={libTarget?.element===element} compact onClick={()=>{
                      const node=Array.from(document.querySelectorAll<HTMLElement|SVGElement>('#canvas-jacket [data-el]')).find(el=>el.dataset.el===element);
                      setLibTarget({element,sample:Array.from(node?.textContent?.trim()||'元素文字預覽').slice(0,120).join(''),master:id,projectId:project.id});
                    }}/>
                  </div>
                  {pinned&&<OnlineFontRecovery key={cur.font} id={pinned.font} pin={pinned.onlinePin}/>}
                </div>
                {libTarget&&libTarget.element===element&&libTarget.master===id&&libTarget.projectId===project.id && (
                  <FontLibraryDialog title="選擇字體：這個元素" use="title" value={pinned?.font??(cur.font && isFontId(cur.font) ? cur.font : undefined)}
                    pinnedFamilyOnly onPinnedPick={slot=>{const family=pinnedBookFamily(slot.font,slot.onlinePin);if(family)setEdit(element,{font:family},'font');}}
                    sample={libTarget.sample}
                    onPick={(id) => {
                      setEdit(element, { font: id }, 'font');
                      const m = id && isCustomFontId(id) ? customFontMeta(id) : undefined;
                      if (m && id) edit('style.fontRefs', (p) => { p.style.fontRefs = { ...p.style.fontRefs, [id]: { name: m.name, family: m.family } }; });
                    }}
                    onClose={() => setLibTarget(null)} />
                )}
                <label className="field">
                  <span className="field-label">字重</span>
                  <select className="input" name="coverEdit.weight" value={cur.weight ? String(cur.weight) : ''} onChange={(e) => setEdit(element, { weight: e.target.value ? Number(e.target.value) : undefined }, 'weight')}>
                    {WEIGHTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">對齊</span>
                  <select className="input" name="coverEdit.align" value={cur.align ?? ''} onChange={(e) => setEdit(element, { align: (e.target.value || undefined) as EditAlign | undefined }, 'align')}>
                    {ALIGNS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                  </select>
                </label>
                <Field name="coverEdit.color" label="顏色">
                  {(id) => <div className="ui-color-section">
                    <ColorControl id={id} label="文字顏色" value={cur.color ?? project.style.palette.ink} onChange={v => setEdit(element, { color: v }, 'color')} />
                    {cur.color && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEdit(element, { color: undefined }, 'color')}>用母版顏色</button>}
                  </div>}
                </Field>
              </>
            )}
            {pic && (
              <>
                <NumberInput name="coverEdit.scale" label="圖框大小" unit="%" value={cur.scale ?? 100} min={EDIT_LIMITS.scale.min} max={EDIT_LIMITS.scale.max} step={5} onChange={(v) => setEdit(element, { scale: v }, 'scale')} />
                <NumberInput name="coverEdit.zoom" label="裁切放大" unit="%" value={cur.zoom ?? 100} min={EDIT_LIMITS.zoom.min} max={EDIT_LIMITS.zoom.max} step={5} onChange={(v) => setEdit(element, { zoom: v }, 'zoom')} />
                <NumberInput name="coverEdit.fx" label="裁切水平焦點" unit="%" value={cur.fx ?? 50} min={0} max={100} step={5} onChange={(v) => setEdit(element, { fx: v }, 'fx')} />
                <NumberInput name="coverEdit.fy" label="裁切垂直焦點" unit="%" value={cur.fy ?? 50} min={0} max={100} step={5} onChange={(v) => setEdit(element, { fy: v }, 'fy')} />
                <label className="field">
                  <span className="field-label">圖層</span>
                  <select className="input" name="coverEdit.z" value={cur.z ?? ''} onChange={(e) => setEdit(element, { z: (e.target.value || undefined) as ElemEdit['z'] }, 'z')}>
                    <option value="">母版順序</option>
                    <option value="top">移到最上層</option>
                    <option value="bottom">移到最底層</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">替換圖片</span>
                  <span className="pro-color">
                    <input type="file" name="coverEdit.src" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="選擇替換圖片"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try { setImgErr(''); setEdit(element, { src: await readImage(f), met: undefined }, 'src'); } catch { setImgErr('這個檔案無法讀取成圖片。'); }
                      }} />
                    {(cur.src || cur.met) && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEdit(element, { src: undefined, met: undefined }, 'src')}>用母版圖片</button>}
                  </span>
                </label>
              </>
            )}
          </div>
          {pic && (
            <div className="pro-library">
              <p className="field-label" id="pro-library-label">從館藏圖庫換畫（公有領域，可直接印刷使用）</p>
              <div className="pro-library-grid" role="group" aria-labelledby="pro-library-label">
                {ARTWORKS.map((a) => (
                  <button key={a.objectId} type="button" className="pro-library-item" aria-pressed={cur.met === a.objectId} title={`${a.title}${a.artist ? '／' + a.artist : ''}（${a.date}）`}
                    onClick={() => setEdit(element, { met: a.objectId, src: undefined }, 'src')}>
                    <img src={thumbUrl(artImg(a.objectId).url)} alt={a.title} loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {imgErr && <p className="note" role="alert">{imgErr}</p>}
          {pic && cur.met && !cur.src && (() => {
            const a = ARTWORKS.find((x) => x.objectId === cur.met);
            return a ? <p className="note">換成館藏作品「{a.title}」{a.artist ? `（${a.artist}）` : ''}，大都會博物館 CC0。</p> : null;
          })()}
          {pic && cur.src && <p className="note">替換為「{cur.src.name ?? '自選圖片'}」（{cur.src.w}×{cur.src.h} px）。請確認圖片授權，並在印前檢查看解析度。</p>}
          <div className="pro-actions">
            {!art && !shape && curEl?.field && (
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => dispatchEvent(new CustomEvent('cover:pick-field', { detail: curEl.field }))}>編輯文字內容</button>
            )}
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
      {project.style.template !== 'classic' && <CustomMasters project={project} />}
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
  // 調整存在母版 ID 下（文衡的書稿模板是 classic，調整存在 pcm-wenheng），另存與套用都要用同一個鍵
  const editKey = (tpl: string) => masterForTemplate(tpl)?.id ?? tpl;
  const saveAs = () => {
    const n = name.trim() || `${base.name}（自訂）`;
    const c = add({ name: n, base: id, palette: { ...project.style.palette }, edits: project.style.coverEdits?.[editKey(id)] ?? {}, noArt: !!project.style.coverNoArt });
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
                  if (Object.keys(c.edits).length) all[editKey(c.base)] = structuredClone(c.edits);
                  else delete all[editKey(c.base)];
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

