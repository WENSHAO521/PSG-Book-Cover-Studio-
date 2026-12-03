import { DialogHeader } from './DialogHeader';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { layoutFor } from '../core/interior';
import type { InteriorLayout } from '../core/types';
import { bookClass, bookLang, bookVars, PX_PER_MM, usesMasterOpening } from '../interior/engine';
import { openingDecoHTML } from '../interior/masters';
import { PALETTE_GROUPS, PALETTES, paletteOf, resolvedPalette } from '../interior/palettes';
import { SPECS } from '../interior/masters';
import { COLOR_LABEL, filterTemplates, TEMPLATE_CATEGORIES, TEMPLATE_REGISTRY, templateInfo, type ColorMode, type TemplateFilter, type TemplateInfo } from '../interior/registry';
import { interiorTemplate } from '../interior/templates';
import { Icon } from './fields';
import { COMMON_TEMPLATES, useTemplatePrefs } from './templatePrefs';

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
function useContentWidth<T extends HTMLElement>(): [RefObject<T>, number] {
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

function FavButton({ id, name }: { id: string; name: string }) {
  const on = useTemplatePrefs((s) => s.favorites.includes(id));
  const toggle = useTemplatePrefs((s) => s.toggleFavorite);
  return (
    <button type="button" className={`icon-btn tpl-fav${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={on ? `取消收藏${name}` : `收藏${name}`} title={on ? '取消收藏' : '收藏'} onClick={() => toggle(id)}>
      <Icon name="star" />
    </button>
  );
}

/**
 * 正文版式的樣式中心：側欄只放目前模板、最近使用（或常用）與收藏；
 * 全部 10 款正文模板（十國版式）在「瀏覽全部模板」對話框裡，可依系列、欄數、色彩篩選，搜尋、收藏與並排比較。
 */
export type ColorChoice = { palette?: string; accentColor?: string; accentColor2?: string };

/** 配色：每款模板保留版式，只換主色、淺色底與色塊；可選預設色、漸變，或自訂顏色。 */
function PaletteRow({ layout, onColors }: { layout: InteriorLayout; onColors: (c: ColorChoice) => void }) {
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
      <div className="tpl-palette-group tpl-palette-custom">
        <span className="tpl-palette-gname">自訂</span>
        <label className="tpl-palette-pick" title="自訂主色">
          <input type="color" className="swatch" aria-label="自訂主色" value={a1}
            onChange={(e) => onColors({ palette: layout.palette, accentColor: e.target.value, ...(gradient ? { accentColor2: layout.accentColor2 } : {}) })} />
          主色
        </label>
        <label className="tpl-palette-pick">
          <input type="checkbox" checked={gradient} onChange={(e) => onColors({ palette: layout.palette, accentColor: a1, ...(e.target.checked ? { accentColor2: a2 } : {}) })} />
          漸變到
        </label>
        <input type="color" className="swatch" aria-label="漸變終色" value={layout.accentColor2 ?? a2} disabled={!gradient}
          onChange={(e) => { setA2(e.target.value); onColors({ palette: layout.palette, accentColor: a1, accentColor2: e.target.value }); }} />
        {custom && <button type="button" className="btn btn-quiet btn-sm" onClick={() => onColors({ palette: layout.palette })}>取消自訂</button>}
      </div>
      <p className="note">文字用主色；漸變用在章號底、豎條、圓點、膠囊標籤與章題線等色塊。法式純排、英倫古典這類沒有色塊的模板只看得到主色。</p>
    </div>
  );
}

export function TemplatePicker({ layout, size, onPick, onReset, onColors, differs }: { layout: InteriorLayout; size: Size; onPick: (id: string) => void; onReset: () => void; onColors?: (c: ColorChoice) => void; differs: boolean }) {
  const [browsing, setBrowsing] = useState(false);
  const { favorites, recent, used } = useTemplatePrefs();
  const cur = templateInfo(interiorTemplate(layout.template));
  const pick = (id: string) => {
    used(id);
    onPick(id);
  };
  const recentIds = recent.filter((id) => id !== cur.id && TEMPLATE_REGISTRY.some((t) => t.id === id)).slice(0, 6);
  const quick = recentIds.length ? recentIds : COMMON_TEMPLATES.filter((id) => id !== cur.id).slice(0, 6);
  const favIds = favorites.filter((id) => TEMPLATE_REGISTRY.some((t) => t.id === id));
  return (
    <>
      <div className="tpl-current">
        <TemplateCard id={cur.id} script={layout.script} size={size} current onPick={() => setBrowsing(true)} maxH={150} />
        <div className="tpl-current-info">
          <p className="tpl-current-name">
            <span>{cur.name}</span>
            <FavButton id={cur.id} name={cur.name} />
          </p>
          <p className="muted tpl-meta">{String(cur.no).padStart(2, '0')}・{cur.sub}・{catName(cur)}・{cur.columns === 2 ? '雙欄' : '單欄'}・{COLOR_LABEL[cur.color]}{layout.direction === 'vertical' ? '・直排' : ''}</p>
          <p className="note">{cur.note}</p>
          {onColors && <PaletteRow layout={layout} onColors={onColors} />}
          <div className="tpl-current-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setBrowsing(true)}>瀏覽全部 {TEMPLATE_REGISTRY.length} 款母版</button>
            {differs && <button type="button" className="btn btn-quiet btn-sm" onClick={onReset}>恢復模板預設值</button>}
          </div>
        </div>
      </div>
      <QuickRow label={recentIds.length ? '最近使用' : '常用'} ids={quick} layout={layout} size={size} onPick={pick} />
      {favIds.length > 0 && <QuickRow label="收藏" ids={favIds.filter((id) => id !== cur.id)} layout={layout} size={size} onPick={pick} />}
      <p className="note">換模板會把下方設定換成該模板的預設值（配色保留），可以復原。</p>
      {browsing && <TemplateBrowser layout={layout} size={size} onPick={(id) => { pick(id); setBrowsing(false); }} onClose={() => setBrowsing(false)} />}
    </>
  );
}

function QuickRow({ label, ids, layout, size, onPick }: { label: string; ids: string[]; layout: InteriorLayout; size: Size; onPick: (id: string) => void }) {
  if (!ids.length) return null;
  return (
    <div className="ip-gallery-group">
      <p className="ip-gallery-label">{label}</p>
      <div className="gallery ip-gallery" role="radiogroup" aria-label={`${label}的版式模板`}>
        {ids.map((id) => (
          <TemplateCard key={id} id={id} script={layout.script} size={size} current={id === layout.template} onPick={() => onPick(id)} maxH={120} />
        ))}
      </div>
    </div>
  );
}

type Cat = NonNullable<TemplateFilter['category']>;
const COMPARE_MAX = 3;

const NUMBERING: Record<string, string> = { cn: '第一章', arabic: '第 1 章', en: 'Chapter 1', none: '不編號' };
const RUNNING: Record<string, string> = { both: '左書名右章名', chapter: '都用章名', none: '無' };
const FOLIO: Record<string, string> = { 'bottom-outer': '下方外側', 'bottom-center': '下方置中', 'top-outer': '上方外側' };
const FONT: Record<string, string> = { serif: '宋體', sans: '黑體', kai: '楷體' };

const COMPARE_ROWS: [string, (t: TemplateInfo) => string][] = [
  ['分類', catName],
  ['適用', (t) => t.kinds.join('、')],
  ['系列與編號', (t) => `${catName(t)}・${String(t.no).padStart(2, '0')} ${t.sub}`],
  ['欄數', (t) => (t.columns === 2 ? '雙欄' : '單欄')],
  ['章首插畫', (t) => (t.art ? `${t.art}（可替換、可關閉）` : '排印構圖，無插畫')],
  ['正文／標題字體', (t) => `${FONT[t.defaults.bodyFont]}／${FONT[t.defaults.headFont]}`],
  ['字號與行距', (t) => `${t.defaults.fontSize} pt・${t.defaults.leading} 倍`],
  ['天頭／地腳／訂口／切口', (t) => `${t.defaults.marginTop}／${t.defaults.marginBottom}／${t.defaults.marginInner}／${t.defaults.marginOuter} mm`],
  ['章號', (t) => NUMBERING[t.defaults.chapterNumbering] ?? ''],
  ['小標編號', (t) => (t.defaults.headingNumbers ? '自動編號' : '不編號')],
  ['書眉', (t) => RUNNING[t.defaults.runningHead] ?? ''],
  ['頁碼', (t) => FOLIO[t.defaults.folio] ?? ''],
  ['色彩', (t) => COLOR_LABEL[t.color]],
  ['建議開本', (t) => t.trims.map(([w, h]) => `${w}×${h}`).join('、') + ' mm'],
];

export function TemplateBrowser({ layout, size, onPick, onClose }: { layout: InteriorLayout; size: Size; onPick: (id: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const { favorites, recent } = useTemplatePrefs();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<Cat>('all');
  const [columns, setColumns] = useState<'' | '1' | '2'>('');
  const [color, setColor] = useState<'' | ColorMode>('');
  const [compare, setCompare] = useState<string[]>([]);
  const [large, setLarge] = useState(false);
  const list = useMemo(
    () => filterTemplates(TEMPLATE_REGISTRY, { q, category, columns: columns ? (Number(columns) as 1 | 2) : undefined, color: color || undefined }, favorites, recent),
    [q, category, columns, color, favorites, recent],
  );
  const count = (c: Cat) => filterTemplates(TEMPLATE_REGISTRY, { category: c }, favorites, recent).length;
  const cats: [Cat, string][] = [['all', '全部'], ['favorites', '收藏'], ['recent', '最近使用'], ...TEMPLATE_CATEGORIES.map((c) => [c.id, c.name] as [Cat, string])];
  const toggleCompare = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= COMPARE_MAX ? c : [...c, id]));
  const compared = compare.map((id) => TEMPLATE_REGISTRY.find((t) => t.id === id)!).filter(Boolean);
  const reset = () => { setQ(''); setCategory('all'); setColumns(''); setColor(''); };
  return (
    <dialog ref={ref} className="dialog dialog-wide tpl-browser" aria-labelledby="tpl-browser-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="tpl-browser-title" title="PSG 編輯母版" closeLabel="關閉" onClose={() => ref.current?.close()} />
        <div className="tpl-filters">
          <input className="input" type="search" placeholder="搜尋名稱、適用類型，例如：法律、敦煌、雙欄、Collegiate" aria-label="搜尋模板" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="tpl-filter">欄數
            <select className="input" value={columns} onChange={(e) => setColumns(e.target.value as typeof columns)}>
              <option value="">全部</option><option value="1">單欄</option><option value="2">雙欄</option>
            </select>
          </label>
          <label className="tpl-filter">色彩
            <select className="input" value={color} onChange={(e) => setColor(e.target.value as typeof color)}>
              <option value="">全部</option>
              {(Object.keys(COLOR_LABEL) as ColorMode[]).map((c) => <option key={c} value={c}>{COLOR_LABEL[c]}</option>)}
            </select>
          </label>
        </div>
        <div className="tpl-cats chip-row" role="group" aria-label="模板分類">
          {cats.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={category === id} className="chip" onClick={() => setCategory(id)}>
              {name}<span className="num muted"> {count(id)}</span>
            </button>
          ))}
        </div>
        <div className="tpl-results-bar">
          <p className="muted tpl-count" aria-live="polite">{list.length} 款{compare.length > 0 ? `・已選 ${compare.length} 款比較（最多 ${COMPARE_MAX} 款）` : '・勾選「比較」可並排看兩三款的規格'}</p>
          <div className="tpl-view-switch" role="group" aria-label="母版預覽尺寸">
            <button type="button" className="btn btn-quiet btn-sm" aria-pressed={!large} onClick={() => setLarge(false)}>標準</button>
            <button type="button" className="btn btn-quiet btn-sm" aria-pressed={large} onClick={() => setLarge(true)}>大圖</button>
          </div>
          {compare.length > 0 && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setCompare([])}>清除比較</button>}
        </div>
        {list.length === 0 ? (
          <div className="tpl-empty">
            <p>沒有符合條件的模板。</p>
            <button type="button" className="btn btn-quiet btn-sm" onClick={reset}>清除篩選</button>
          </div>
        ) : (
          <div className={`tpl-grid${large ? ' is-large' : ''}`} role="radiogroup" aria-label="版式模板">
            {list.map((t) => (
              <div key={t.id} className="tpl-cell">
                <TemplateCard id={t.id} script={layout.script} size={size} current={t.id === layout.template} onPick={() => onPick(t.id)} maxH={large ? 260 : 170} />
                <p className="tpl-cell-meta muted">{String(t.no).padStart(2, '0')}・{t.sub}・{catName(t)}</p>
                <div className="tpl-cell-actions">
                  <FavButton id={t.id} name={t.name} />
                  <label className="tpl-compare">
                    <input type="checkbox" aria-label={`比較${t.name}`} checked={compare.includes(t.id)} disabled={!compare.includes(t.id) && compare.length >= COMPARE_MAX} onChange={() => toggleCompare(t.id)} />
                    比較
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
        {compared.length >= 2 && (
          <section className="tpl-compare-view" aria-labelledby="tpl-compare-title">
            <h3 id="tpl-compare-title">並排比較</h3>
            <div className="table-scroll">
              <table className="tpl-compare-table">
                <thead>
                  <tr>
                    <th scope="col"><span className="visually-hidden">項目</span></th>
                    {compared.map((t) => (
                      <th key={t.id} scope="col">
                        <TemplateThumb id={t.id} script={layout.script} size={size} maxH={200} />
                        <span className="tpl-compare-name">{t.name}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map(([k, f]) => (
                    <tr key={k}>
                      <th scope="row">{k}</th>
                      {compared.map((t) => <td key={t.id}>{f(t)}</td>)}
                    </tr>
                  ))}
                  <tr>
                    <th scope="row"><span className="visually-hidden">套用</span></th>
                    {compared.map((t) => (
                      <td key={t.id}><button type="button" className="btn btn-outline btn-sm" onClick={() => onPick(t.id)}>套用{t.name}</button></td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </dialog>
  );
}
