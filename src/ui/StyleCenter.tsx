import { ColorControl } from './fields';
import { memo, useEffect, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { layoutFor } from '../core/interior';
import type { InteriorLayout } from '../core/types';
import { bookClass, bookLang, bookVars, PX_PER_MM, usesMasterOpening } from '../interior/engine';
import { openingDecoHTML } from '../interior/masters';
import { PALETTE_GROUPS, PALETTES, paletteOf, resolvedPalette } from '../interior/palettes';
import { SPECS } from '../interior/masters';
import { COLOR_LABEL, TEMPLATE_CATEGORIES, TEMPLATE_REGISTRY, templateInfo, type TemplateInfo } from '../interior/registry';
import { interiorTemplate } from '../interior/templates';

/** 模板縮圖的示意內頁：章首加幾段正文，縮小後看得出版心、欄數與字面灰度（不是一片空白）。 */
const MINI_HTML = (script: 'sc' | 'tc', deco = '') => {
  const t = script === 'tc';
  const head = `<header class="ip-chead kind-body"><p class="ip-cnum"><span class="ip-cnum-t">第一章</span><span class="ip-cnum-n">01</span></p><h1 class="ip-ctitle">${t ? '轉化鏈分析' : '转化链分析'}</h1><span class="ip-corn"></span></header>`;
  const p1 = `<p class="ip-p">${t ? '改革開放以來，中國通過五年規劃持續設定國家發展目標，並以財政、金融、土地與人才等資源加以支撐。然而目標與成效之間並非自動銜接。' : '改革开放以来，中国通过五年规划持续设定国家发展目标，并以财政、金融、土地与人才等资源加以支撑。然而目标与成效之间并非自动衔接。'}</p>`;
  const p2 = `<p class="ip-p">${t ? '本章把這一現象稱為轉化缺口，並嘗試從制度供給、組織能力與回饋機制三個維度（<span class="ip-pa">institution, capacity, feedback</span>）加以刻畫。' : '本章把这一现象称为转化缺口，并尝试从制度供给、组织能力与反馈机制三个维度（<span class="ip-pa">institution, capacity, feedback</span>）加以刻画。'}</p>`;
  const h2 = `<h3 class="ip-h ip-h2"><span class="ip-ht">${t ? '問題的提出' : '问题的提出'}</span></h3>`;
  const body = h2 + (p1 + p2).repeat(4);
  return `<div class="ip-page is-recto kind-opening${deco ? ' has-deco' : ''}">${deco}<div class="ip-body"><div class="ip-span">${head}</div><div class="ip-cols"><div class="ip-frame">${body}</div></div></div><div class="ip-folio"><span>1</span></div></div>`;
};

/** 量測元素的內容寬度（容器變寬變窄時跟著更新）。 */
function useContentWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

type Size = { width: number; height: number };

/** 模板縮圖：用模板真正的欄數與目前分冊的開本，縮放比例由可用寬度與開本比例決定。 */
const TemplateThumb = memo(function TemplateThumb({ id, script, size, maxH }: { id: string; script: 'sc' | 'tc'; size: Size; maxH: number }) {
  const l: InteriorLayout = layoutFor(id, script);
  const [slot, slotW] = useContentWidth<HTMLSpanElement>();
  const pageW = size.width * PX_PER_MM;
  const pageH = size.height * PX_PER_MM;
  const scale = slotW > 0 ? Math.min(slotW / pageW, maxH / pageH) : 0;
  return (
    <span ref={slot} className="ip-tpl-slot" style={{ aspectRatio: `${size.width} / ${size.height}`, maxHeight: maxH }}>
      {scale > 0 && (
        <span className="ip-tpl-thumb" style={{ width: pageW * scale, height: pageH * scale }}>
          <span className={bookClass(l)} lang={bookLang(l)} style={{ ...(bookVars(l, size) as CSSProperties), transform: `scale(${scale})` } as CSSProperties}
            dangerouslySetInnerHTML={{ __html: MINI_HTML(script, usesMasterOpening(l) ? openingDecoHTML(l.template, 1) : '') }} />
        </span>
      )}
    </span>
  );
}, (a, b) => a.id === b.id && a.script === b.script && a.size.width === b.size.width && a.size.height === b.size.height && a.maxH === b.maxH);

export function TemplateCard({ id, script, size, current, onPick, maxH = 180 }: { id: string; script: 'sc' | 'tc'; size: Size; current: boolean; onPick: () => void; maxH?: number }) {
  const t = interiorTemplate(id);
  return (
    <button type="button" role="radio" aria-checked={current} className="gallery-item ip-tpl" onClick={onPick} title={t.note}>
      <TemplateThumb id={id} script={script} size={size} maxH={maxH} />
      <span className="gallery-name">{t.name}</span>
    </button>
  );
}

const catName = (t: TemplateInfo) => TEMPLATE_CATEGORIES.find((c) => c.id === t.category)!.name;

export type ColorChoice = { palette?: string; accentColor?: string; accentColor2?: string };

/** 配色：每款模板保留版式，只換主色、淺色底與色塊；可選預設色、漸變，或自訂顏色。 */
export function PaletteRow({ layout, onColors }: { layout: InteriorLayout; onColors: (c: ColorChoice) => void }) {
  const custom = !!layout.accentColor;
  const cur = custom ? undefined : paletteOf(layout.palette) ?? PALETTES[0]!;
  const original = SPECS[layout.template]?.accent ?? '#888888';
  const resolved = resolvedPalette(layout);
  const a1 = resolved.accent ?? original;
  const [a2, setA2] = useState(resolved.accent2 ?? '#d08a1e');
  const gradient = custom && !!layout.accentColor2;
  return (
    <div className="tpl-palette" role="group" aria-label="正文配色">
      <p className="tpl-palette-head"><span className="tpl-palette-label">配色</span><span className="muted">{custom ? (gradient ? '自訂漸變' : '自訂顏色') : cur!.name}</span></p>
      {PALETTE_GROUPS.map((g) => (
        <div key={g.id} className="tpl-palette-group" role="radiogroup" aria-label={g.name}>
          <span className="tpl-palette-gname">{g.name}</span>
          {PALETTES.filter((p) => p.group === g.id).map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={!custom && p.id === cur!.id} aria-label={p.name} title={p.note ? `${p.name}：${p.note}` : p.name}
              className={`tpl-palette-dot${p.id === 'mono' ? ' is-mono' : ''}`}
              style={{ '--dot': p.accent2 ? `linear-gradient(135deg, ${p.accent}, ${p.accent2})` : (p.accent ?? original) } as CSSProperties}
              onClick={() => onColors({ palette: p.id === 'default' ? undefined : p.id })} />
          ))}
        </div>
      ))}
      <div className="ui-color-section">
        <div className="ui-color-section-head">
          <span>自訂主色</span>
          {custom && <button type="button" className="btn btn-quiet btn-sm" onClick={() => onColors({ palette: layout.palette })}>恢復預設</button>}
        </div>
        <ColorControl label="自訂主色" value={a1} onChange={v => onColors({ palette: layout.palette, accentColor: v, ...(gradient ? { accentColor2: layout.accentColor2 } : {}) })} />
        <label className="tpl-palette-pick">
          <input type="checkbox" checked={gradient} onChange={e => onColors({ palette: layout.palette, accentColor: a1, ...(e.target.checked ? { accentColor2: a2 } : {}) })} />
          使用漸變
        </label>
        {gradient && <>
          <span className="ui-color-section-label">漸變終色</span>
          <ColorControl label="漸變終色" value={layout.accentColor2 ?? a2}
            onChange={v => { setA2(v); onColors({ palette: layout.palette, accentColor: a1, accentColor2: v }); }} />
          <div className="ui-color-gradient-preview" aria-label="漸變效果" style={{ background: `linear-gradient(90deg, ${a1}, ${layout.accentColor2 ?? a2})` }} />
        </>}
      </div>
      <p className="note">文字用主色；漸變用在章號底、豎條、圓點、膠囊標籤與章題線等色塊。法式純排、英倫古典這類沒有色塊的模板只看得到主色。</p>
    </div>
  );
}

/**
 * 正文版式模板：上方是目前模板與配色，下方依系列直接列出全部模板（十國版式＋宋韻圖文），按一下就換。
 */
export function TemplatePicker({ layout, size, onPick, onReset, onColors, onTrim, differs }: { layout: InteriorLayout; size: Size; onPick: (id: string) => void; onReset: () => void; onColors?: (c: ColorChoice) => void; onTrim?: (width: number, height: number) => void; differs: boolean }) {
  const cur = templateInfo(interiorTemplate(layout.template));
  const trim = cur.trims[0];
  const trimDiffers = !!trim && (trim[0] !== size.width || trim[1] !== size.height);
  return (
    <>
      <div className="tpl-current">
        <TemplateCard id={cur.id} script={layout.script} size={size} current onPick={() => undefined} maxH={150} />
        <div className="tpl-current-info">
          <p className="tpl-current-name"><span>{cur.name}</span></p>
          <p className="muted tpl-meta">{String(cur.no).padStart(2, '0')}・{cur.sub}・{catName(cur)}・{cur.columns === 2 ? '雙欄' : '單欄'}・{COLOR_LABEL[cur.color]}{layout.direction === 'vertical' ? '・直排' : ''}</p>
          <p className="note">{cur.note}</p>
          {trim && (
            <p className="note tpl-trim">
              原設計開本 <span className="num">{trim[0]} × {trim[1]} mm</span>{trimDiffers ? <>，這本書是 <span className="num">{size.width} × {size.height} mm</span>。</> : '，和這本書相同。'}
              {trimDiffers && onTrim && <button type="button" className="btn btn-quiet btn-sm" onClick={() => onTrim(trim[0], trim[1])}>改用原設計開本</button>}
            </p>
          )}
          {differs && (
            <div className="tpl-current-actions">
              <button type="button" className="btn btn-quiet btn-sm" onClick={onReset}>恢復模板預設值</button>
            </div>
          )}
        </div>
      </div>
      {onColors && <div className="tpl-palette-wrap"><PaletteRow layout={layout} onColors={onColors} /></div>}
      {TEMPLATE_CATEGORIES.map((c) => (
        <div key={c.id} className="ip-gallery-group">
          <p className="ip-gallery-label">{c.name}</p>
          <div className="gallery ip-gallery" role="radiogroup" aria-label={`${c.name}的版式模板`}>
            {TEMPLATE_REGISTRY.filter((t) => t.category === c.id).map((t) => (
              <TemplateCard key={t.id} id={t.id} script={layout.script} size={size} current={t.id === layout.template} onPick={() => onPick(t.id)} maxH={120} />
            ))}
          </div>
        </div>
      ))}
      <p className="note">換模板會把下方設定換成該模板的預設值（配色保留），可以復原。</p>
    </>
  );
}
