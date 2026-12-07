import { useState, type ReactNode } from 'react';
import { CHAPTER_SIZE, CHAPTER_STYLE_KINDS, chapterStyleDefaults } from '../core/interior';
import type { ChapterStyle, Interior, Project } from '../core/types';
import { chapterStyleFrame, chapterStyleForcesDedicated, IMAGE_STYLES } from '../interior/chapterStyle';
import { artPPI, isMasterId, masterHeadSizes } from '../interior/masters';
import { Field, HexInput, NumberInput, RangeInput } from './fields';
import { readInteriorImage } from './interiorFiles';

type EditInterior = (key: string, recipe: (it: Interior, p: Project) => void) => void;

const LABEL: Record<ChapterStyle['kind'], string> = {
  center: '置中',
  left: '靠左長線',
  number: '大號章號',
  band: '切口色帶',
  'image-top': '頂部圖片',
  'image-bottom': '底部圖片',
  'image-side': '側邊圖片',
  background: '滿版底圖',
  block: '大面積色塊',
};

/** 樣式按鈕上的小示意圖 */
function Thumb({ kind }: { kind: ChapterStyle['kind'] }) {
  return (
    <span className={`cs-thumb cs-thumb-${kind}`} aria-hidden="true">
      <i className="t-img" /><i className="t-no" /><i className="t-title" /><i className="t-rule" />
    </span>
  );
}

/**
 * 章首樣式：用模板章首，或換成通用章首樣式（任何模板都能用），可換圖、調圖片大小與透明度、章名對齊與高度。
 */
export function ChapterStyleSettings({ interior, size, edit, children, hidePicker }: { interior: Interior; size: { width: number; height: number }; edit: EditInterior; children?: ReactNode; hidePicker?: boolean }) {
  const l = interior.layout;
  const cs = l.chapterStyle;
  const [busy, setBusy] = useState(false);
  if (l.direction === 'vertical') return null;
  const set = (patch: Partial<ChapterStyle>) => edit('layout.chapterStyle', (it) => {
    if (it.layout.chapterStyle) Object.assign(it.layout.chapterStyle, patch);
  });
  const choose = (kind: ChapterStyle['kind'] | 'master') => edit('layout.chapterStyle', (it) => {
    if (kind === 'master') { delete it.layout.chapterStyle; return; }
    const prev = it.layout.chapterStyle;
    // 換構圖時保留已選的圖片與顏色
    it.layout.chapterStyle = { ...chapterStyleDefaults(kind), ...(prev?.imageId ? { imageId: prev.imageId } : {}), ...(prev?.color ? { color: prev.color } : {}) };
  });
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const im = await readInteriorImage(f);
      edit('layout.chapterStyle', (it) => {
        it.images.push(im);
        if (it.layout.chapterStyle) it.layout.chapterStyle.imageId = im.id;
      });
    } finally {
      setBusy(false);
    }
  };
  const img = cs?.imageId ? interior.images.find((i) => i.id === cs.imageId) : undefined;
  const frame = cs ? chapterStyleFrame(cs, size) : undefined;
  const ppi = img && frame ? artPPI(img, frame, cs!.fit) : null;
  const sizes = isMasterId(l.template) ? masterHeadSizes(l.template) : { label: 10.5, title: 20 };
  const usesImage = cs && (IMAGE_STYLES.has(cs.kind) || cs.kind === 'band');
  // 嵌在章首樣式挑選器裡時不再另起一組，只加小標題
  const Wrap = hidePicker ? 'div' : 'fieldset';
  return (
    <Wrap className={hidePicker ? 'es-after' : 'group'}>
      {hidePicker ? <p className="field-label es-sub">章首細項</p> : <legend className="group-title">章首</legend>}
      {!hidePicker && <div className="cs-picker" role="radiogroup" aria-label="章首樣式">
        <button type="button" role="radio" aria-checked={!cs} className="cs-option" onClick={() => choose('master')}>
          <span className="cs-thumb cs-thumb-master" aria-hidden="true">模板</span>
          <span>模板章首</span>
        </button>
        {CHAPTER_STYLE_KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={cs?.kind === k} className="cs-option" onClick={() => choose(k)}>
            <Thumb kind={k} />
            <span>{LABEL[k]}</span>
          </button>
        ))}
      </div>}
      {!cs ? (
        <>
          <p className="field-hint">{hidePicker ? '目前用母版設計的章首。在上面選任一款就換成該款，換母版時照樣保留。' : '目前用模板設計的章首。選任一樣式就換成通用章首，換模板時照樣保留；正文、書眉與其他頁仍是模板的設計。'}</p>
          {children}
        </>
      ) : (
        <>
          <p className="field-hint">套用到正文各章的章首頁，也可以勾選套用到編首頁、序與後記。換模板時這裡的設定會保留。</p>
          <label className="toggle">
            <input type="checkbox" checked={!!cs.parts} onChange={(e) => set({ parts: e.target.checked || undefined })} />
            也套用到編首頁
          </label>
          <label className="toggle">
            <input type="checkbox" checked={!!cs.matter} onChange={(e) => set({ matter: e.target.checked || undefined })} />
            也套用到序、前言、後記、參考文獻等書前書後章首
          </label>
          {chapterStyleForcesDedicated(cs.kind) ? (
            <p className="note">這個樣式的圖片會佔到正文位置，所以章首頁獨佔一頁，正文從下一頁開始。</p>
          ) : (
            <div className="segmented segmented-wrap" role="radiogroup" aria-label="章首起排">
              <button type="button" role="radio" aria-checked={!cs.dedicated} className="segment" onClick={() => set({ dedicated: false })}>章名下接正文</button>
              <button type="button" role="radio" aria-checked={cs.dedicated} className="segment" onClick={() => set({ dedicated: true })}>章首頁獨佔一頁</button>
            </div>
          )}
          {usesImage && (
            <>
              <Field name="layout.chapterStyle.image" label={cs.kind === 'band' ? '色帶裡的圖片（可不選）' : '圖片'} hint="每章章首頁用同一張；PNG、JPG 或 SVG。">
                {(id) => (
                  <div className="btn-row">
                    <select id={id} className="input" value={cs.imageId ?? ''} onChange={(e) => set({ imageId: e.target.value || undefined })}>
                      <option value="">（未選）</option>
                      {interior.images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                    <label className="btn btn-outline btn-sm">
                      {busy ? '讀取中…' : '上傳圖片'}
                      <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  </div>
                )}
              </Field>
              {!img && cs.kind !== 'band' && <p className="note is-warn">還沒選圖片，章首頁先只排章名。</p>}
              {img && frame && ppi !== null && (
                <p className={`note${ppi < 300 ? ' is-warn' : ''}`}>
                  {img.width} × {img.height} 像素印成約 {Math.round(frame.w)} × {Math.round(frame.h)} mm，約 {ppi} ppi{ppi < 300 ? '。印刷建議 300 ppi 以上。' : '，足夠印刷。'}
                </p>
              )}
              {cs.kind !== 'background' && (
                <RangeInput name="layout.chapterStyle.imageSize" label={cs.kind === 'image-side' || cs.kind === 'band' ? '寬度（頁寬）' : '高度（頁高）'} value={cs.imageSize} min={5} max={cs.kind === 'image-side' || cs.kind === 'band' ? 60 : 90} step={1} onChange={(v) => set({ imageSize: v })} />
              )}
              {img && (
                <>
                  <RangeInput name="layout.chapterStyle.opacity" label="圖片不透明度" value={cs.opacity} min={5} max={100} onChange={(v) => set({ opacity: v })} />
                  <div className="segmented segmented-wrap" role="radiogroup" aria-label="圖片放法">
                    <button type="button" role="radio" aria-checked={cs.fit === 'cover'} className="segment" onClick={() => set({ fit: 'cover' })}>填滿裁切</button>
                    <button type="button" role="radio" aria-checked={cs.fit === 'contain'} className="segment" onClick={() => set({ fit: 'contain' })}>完整顯示</button>
                  </div>
                </>
              )}
            </>
          )}
          <Field name="layout.chapterStyle.align" label="章名對齊">
            {() => (
              <div className="segmented" role="radiogroup" aria-label="章名對齊">
                {([['left', '靠左'], ['center', '置中'], ['right', '靠右']] as const).map(([v, t]) => (
                  <button key={v} type="button" role="radio" aria-checked={cs.align === v} className="segment" onClick={() => set({ align: v })}>{t}</button>
                ))}
              </div>
            )}
          </Field>
          <RangeInput name="layout.chapterStyle.top" label="章名高度（距頁頂）" value={cs.top} min={5} max={85} step={1} onChange={(v) => set({ top: v })}
            hint={cs.kind === 'image-top' ? '至少排在圖片下方' : undefined} />
          <div className="field-pair">
            <NumberInput name="layout.chapterLabelSize" label="章號字號" unit="pt" value={l.chapterLabelSize ?? sizes.label} step={0.5} min={CHAPTER_SIZE.label.min} max={CHAPTER_SIZE.label.max}
              onChange={(v) => edit('layout.chapterLabelSize', (it) => { it.layout.chapterLabelSize = v; })} />
            <NumberInput name="layout.chapterTitleSize" label="章名字號" unit="pt" value={l.chapterTitleSize ?? sizes.title} step={0.5} min={CHAPTER_SIZE.title.min} max={CHAPTER_SIZE.title.max}
              onChange={(v) => edit('layout.chapterTitleSize', (it) => { it.layout.chapterTitleSize = v; })} />
          </div>
          <label className="toggle">
            <input type="checkbox" checked={cs.rule} onChange={(e) => set({ rule: e.target.checked })} />
            章名下方加線
          </label>
          <Field name="layout.chapterStyle.color" label="重點色（線、色帶、大號章號）">
            {(id) => (
              <div className="btn-row">
                <input id={id} type="color" className="cs-color" value={cs.color ?? '#8a2b22'} onChange={(e) => set({ color: e.target.value })} />
                <HexInput label="重點色" value={cs.color ?? '#8a2b22'} onChange={(v) => set({ color: v })} />
                {cs.color && <button type="button" className="btn btn-quiet btn-sm" onClick={() => edit('layout.chapterStyle', (it) => { delete it.layout.chapterStyle?.color; })}>用模板重點色</button>}
              </div>
            )}
          </Field>
        </>
      )}
    </Wrap>
  );
}
