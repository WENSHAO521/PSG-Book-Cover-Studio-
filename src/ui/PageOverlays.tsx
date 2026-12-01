import { useEffect, useState } from 'react';
import { chapterTitle } from '../core/interior';
import type { Interior, PageOverlay, Project } from '../core/types';
import { OVERLAY_SCOPES, overlayPPI } from '../interior/overlays';
import { Field, RangeInput, TextInput } from './fields';
import { Fold } from './Fold';
import { readInteriorImage } from './interiorFiles';
import { setEditingOverlay, useEditingOverlay } from './overlayEdit';

type EditInterior = (key: string, recipe: (it: Interior, p: Project) => void) => void;

const SIDES: [PageOverlay['side'], string][] = [['both', '左右頁都放'], ['recto', '只放奇數頁'], ['verso', '只放偶數頁']];

function newOverlay(imageId: string): PageOverlay {
  return { id: `ov-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, imageId, scope: 'opening', side: 'both', x: 50, y: 50, width: 60, opacity: 100, layer: 'below', mirror: true };
}

function scopeText(o: PageOverlay, interior: Interior): string {
  const label = OVERLAY_SCOPES.find(([v]) => v === o.scope)?.[1] ?? '';
  if (o.scope === 'chapter') {
    const c = interior.chapters.find((x) => x.id === o.chapter);
    return c ? `「${chapterTitle(c.md) || '未命名'}」${o.chapterPages === 'all' ? '每一頁' : '章首頁'}` : '指定章節（未選）';
  }
  if (o.scope === 'pages') return o.pages?.trim() ? `第 ${o.pages.trim()} 頁` : '指定頁碼（未填）';
  return label;
}

function Choice<T extends string>({ name, label, value, options, onChange }: { name: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <Field name={name} label={label}>
      {() => (
        <div className="segmented segmented-wrap" role="radiogroup" aria-label={label}>
          {options.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={value === v} className="segment" onClick={() => onChange(v)}>{t}</button>)}
        </div>
      )}
    </Field>
  );
}

/**
 * 頁面圖片：獨立放在頁面上的圖，不佔版面、不推動文字。可套用到章首頁、正文頁、每一頁、編首頁、書前頁、指定章或指定頁碼，
 * 位置與大小以頁面百分比記錄；預覽上可以直接拖曳。
 */
export function PageOverlayPanel({ interior, volume, trimWidth, trimHeight, edit }: { interior: Interior; volume: number; trimWidth: number; trimHeight: number; edit: EditInterior }) {
  const list = interior.overlays ?? [];
  const editing = useEditingOverlay();
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState('');
  // 離開版式分頁時結束拖曳模式
  useEffect(() => () => setEditingOverlay(null), []);
  const current = list.find((o) => o.id === editing);
  const set = (id: string, patch: Partial<PageOverlay>) => edit(`overlays.${id}`, (it) => {
    const o = it.overlays?.find((x) => x.id === id);
    if (o) Object.assign(o, patch);
  });
  const add = (imageId: string) => {
    const o = newOverlay(imageId);
    edit('overlays.add', (it) => { (it.overlays ??= []).push(o); });
    setEditingOverlay(o.id);
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const im = await readInteriorImage(f);
      const o = newOverlay(im.id);
      edit('overlays.add', (it) => { it.images.push(im); (it.overlays ??= []).push(o); });
      setEditingOverlay(o.id);
    } finally {
      setBusy(false);
    }
  };
  const chapters = interior.chapters.filter((c) => c.volume === volume);
  return (
    <Fold id="layout.overlays" title={<>頁面圖片{list.length > 0 && <span className="tab-count num">{list.length}</span>}</>} defaultOpen={list.length > 0}>
      <p className="field-hint">獨立放在頁面上的圖，可以放在扉頁、目錄、編首頁、章首頁、序與後記、正文或指定頁，例如裝飾圖、頁角圖案、浮水印、滿版底圖。不佔版面，文字照常排；空白頁不放。</p>
      {list.length > 0 && (
        <ul className="ov-list" role="list">
          {list.map((o) => {
            const img = interior.images.find((i) => i.id === o.imageId);
            const open = o.id === editing;
            return (
              <li key={o.id} className={`ov-item${open ? ' is-open' : ''}${o.hidden ? ' is-hidden' : ''}`}>
                <button type="button" className="ov-head" aria-expanded={open} onClick={() => setEditingOverlay(open ? null : o.id)}>
                  {img ? <img src={img.src} alt="" /> : <span className="ov-missing">缺圖</span>}
                  <span className="ov-name">{img?.name ?? '圖片已刪除'}<small>{scopeText(o, interior)}{o.hidden ? '（已隱藏）' : ''}</small></span>
                </button>
                <div className="ov-actions">
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => set(o.id, { hidden: !o.hidden })}>{o.hidden ? '顯示' : '隱藏'}</button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => {
                    const copy = { ...o, id: newOverlay(o.imageId).id };
                    edit('overlays.add', (it) => { const l = (it.overlays ??= []); l.splice(l.findIndex((x) => x.id === o.id) + 1, 0, copy); });
                    setEditingOverlay(copy.id);
                  }}>複製</button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => {
                    if (open) setEditingOverlay(null);
                    edit('overlays.remove', (it) => { it.overlays = (it.overlays ?? []).filter((x) => x.id !== o.id); if (!it.overlays.length) delete it.overlays; });
                  }}>刪除</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Field name="layout.overlays.add" label="加一張圖" hint="從圖片庫選，或上傳新圖（PNG、JPG、SVG）。">
        {(id) => (
          <div className="btn-row">
            <select id={id} className="input" value={pick} onChange={(e) => { if (e.target.value) add(e.target.value); setPick(''); }}>
              <option value="">從圖片庫選…</option>
              {interior.images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
            <label className="btn btn-outline btn-sm">
              {busy ? '讀取中…' : '上傳圖片'}
              <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
        )}
      </Field>
      {current && <OverlayEditor o={current} interior={interior} chapters={chapters} trimWidth={trimWidth} trimHeight={trimHeight} set={(patch) => set(current.id, patch)} />}
    </Fold>
  );
}

function OverlayEditor({ o, interior, chapters, trimWidth, trimHeight, set }: {
  o: PageOverlay; interior: Interior; chapters: Interior['chapters']; trimWidth: number; trimHeight: number; set: (patch: Partial<PageOverlay>) => void;
}) {
  const img = interior.images.find((i) => i.id === o.imageId);
  // 寬度 100% 時圖片高度佔頁高的百分比
  const hAtFull = img ? (100 * trimWidth * img.height) / (img.width * trimHeight) : 100;
  const presets: [string, Partial<PageOverlay>][] = [
    ['滿版', { x: 50, y: 50, width: Math.min(400, Math.ceil(Math.max(100, (100 * 100) / hAtFull))) }],
    ['上半頁', { x: 50, y: Math.min(50, hAtFull / 2), width: 100 }],
    ['下半頁', { x: 50, y: Math.max(50, 100 - hAtFull / 2), width: 100 }],
    ['置中', { x: 50, y: 50, width: 50 }],
    ['外側頁角', { x: 85, y: 12, width: 22, mirror: true }],
  ];
  const ppi = img ? overlayPPI(o, img, trimWidth) : 0;
  const mm = Math.round((trimWidth * o.width) / 100);
  return (
    <div className="ov-editor">
      <p className="note">在右邊預覽上直接拖曳圖片可以移動，拖圖片右下角可以調大小。</p>
      <Field name="layout.overlays.image" label="圖片">
        {(id) => (
          <select id={id} className="input" value={o.imageId} onChange={(e) => set({ imageId: e.target.value })}>
            {!img && <option value={o.imageId}>（圖片已刪除）</option>}
            {interior.images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        )}
      </Field>
      <Field name="layout.overlays.scope" label="放在哪些頁">
        {(id) => (
          <select id={id} className="input" value={o.scope} onChange={(e) => {
            const scope = e.target.value as PageOverlay['scope'];
            set({ scope, ...(scope === 'chapter' && !o.chapter && chapters[0] ? { chapter: chapters[0].id } : {}) });
          }}>
            {OVERLAY_SCOPES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        )}
      </Field>
      {o.scope === 'chapter' && (
        <>
          <Field name="layout.overlays.chapter" label="章節">
            {(id) => (
              <select id={id} className="input" value={o.chapter ?? ''} onChange={(e) => set({ chapter: e.target.value || undefined })}>
                <option value="">（未選）</option>
                {chapters.map((c) => <option key={c.id} value={c.id}>{chapterTitle(c.md) || '未命名章節'}</option>)}
              </select>
            )}
          </Field>
          <Choice name="layout.overlays.chapterPages" label="本章哪些頁" value={o.chapterPages ?? 'opening'} options={[['opening', '只放章首頁'], ['all', '本章每一頁']]} onChange={(v) => set({ chapterPages: v })} />
        </>
      )}
      {o.scope === 'pages' && (
        <TextInput name="layout.overlays.pages" label="頁碼" value={o.pages ?? ''} onChange={(v) => set({ pages: v })} placeholder="例如 3, 12-15, iii" mono
          hint="填頁面上印的頁碼，逗號分隔，可寫區間；羅馬數字頁碼也可以。#5 表示本冊第 5 張（不論頁碼）。" />
      )}
      <Choice name="layout.overlays.side" label="左右頁" value={o.side} options={SIDES} onChange={(v) => set({ side: v })} />
      <Choice name="layout.overlays.layer" label="和文字的上下關係" value={o.layer} options={[['below', '在文字下方'], ['above', '蓋在文字上方']]} onChange={(v) => set({ layer: v })} />
      <Field name="layout.overlays.preset" label="快速擺放">
        {() => (
          <div className="btn-row">
            {presets.map(([t, patch]) => <button key={t} type="button" className="btn btn-outline btn-sm" onClick={() => set(patch)}>{t}</button>)}
          </div>
        )}
      </Field>
      <RangeInput name="layout.overlays.width" label="大小（頁寬）" value={o.width} min={5} max={Math.max(200, o.width)} step={1} onChange={(v) => set({ width: v })} hint={`寬約 ${mm} mm，高度照原圖比例`} />
      <RangeInput name="layout.overlays.x" label="左右位置（中心點）" value={o.x} min={0} max={100} step={1} onChange={(v) => set({ x: v })} hint="0 是頁面左緣，100 是右緣" />
      <RangeInput name="layout.overlays.y" label="上下位置（中心點）" value={o.y} min={0} max={100} step={1} onChange={(v) => set({ y: v })} hint="0 是頁面上緣，100 是下緣" />
      <RangeInput name="layout.overlays.opacity" label="不透明度" value={o.opacity} min={5} max={100} onChange={(v) => set({ opacity: v })} />
      <label className="toggle">
        <input type="checkbox" checked={o.mirror} onChange={(e) => set({ mirror: e.target.checked })} />
        偶數頁左右對調（放在外側的圖，左右頁都在外側）
      </label>
      {img && (
        <p className={`note${ppi < 300 ? ' is-warn' : ''}`}>
          {img.width} × {img.height} 像素印成約 {mm} mm 寬，約 {ppi} ppi
          {ppi < 300 ? `。印刷建議 300 ppi 以上，請縮小圖片或換至少 ${Math.ceil((mm / 25.4) * 300)} 像素寬的圖。` : '，足夠印刷。'}
        </p>
      )}
    </div>
  );
}
