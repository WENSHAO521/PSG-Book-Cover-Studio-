import '../src/styles/fonts.css';
import './masters.css';
import { CATALOG, SERIES, type CatalogEntry } from './catalog';
import { SPECS, type MasterSpec } from './specs';
import { inkLandscape, plumBranch, waveEngraving, nebula, skyline, leafPlate, specimenPlate, dunhuangPlate, abstractWork, artLayer } from './paint';
import { patternBand, rubbing, hall, gate, bamboo, leafCluster, dotMatrix, isoCube, flowLines, arcs, gridBlock, worldDots, globe, softRidges } from './paint2';
import { PARAS, QUOTE, QUOTE_SRC, NOTES, TOC, TABLE } from './content';
import { seal, huizhouElevation, caisson, chartRose, starChart, abstractComposition, sampleChart, } from './art';

/* ---------------- 版面幾何 ---------------- */

const PT = 25.4 / 72; // 1 pt = 0.3528 mm
type Side = 'verso' | 'recto';

interface Geo {
  W: number; H: number;
  /** 正文主欄寬（mm，按整字數取整） */
  mainW: number;
  chars: number;
  lines: number;
  colW?: number;
  colChars?: number;
}

export function geometry(s: MasterSpec): Geo {
  const [W, H] = s.trim;
  const TW = W - s.m.i - s.m.o;
  const size = s.body.size;
  let avail = TW;
  if (s.cols === 'side' || s.cols === 'aside') avail = TW - (s.sideW ?? 0) - (s.gutter ?? 0);
  const g: Geo = { W, H, mainW: 0, chars: 0, lines: Math.floor((H - s.m.t - s.m.b) / (s.body.lead * PT)) };
  if (s.cols === 2) {
    const cw = (TW - (s.gutter ?? 6)) / 2;
    g.colChars = Math.floor(cw / (size * PT));
    g.colW = g.colChars * size * PT;
    g.mainW = g.colW * 2 + (s.gutter ?? 6);
    g.chars = g.colChars;
  } else {
    g.chars = Math.floor(avail / (size * PT));
    g.mainW = g.chars * size * PT;
  }
  return g;
}

const FONT: Record<string, string> = {
  serif: "'QJ Latin Serif', 'Noto Serif TC', 'Noto Serif SC', serif",
  'serif-light': "'QJ Latin Serif', 'Noto Serif TC', 'Noto Serif SC', serif",
  sans: "'QJ Latin Sans', 'Noto Sans TC', 'Noto Sans SC', sans-serif",
  kai: "'QJ Latin Serif', 'LXGW WenKai TC', 'Noto Serif TC', serif",
};

function vars(s: MasterSpec): string {
  const g = geometry(s);
  return [
    `--W:${g.W}mm`, `--H:${g.H}mm`, `--mt:${s.m.t}mm`, `--mb:${s.m.b}mm`, `--mi:${s.m.i}mm`, `--mo:${s.m.o}mm`,
    `--mainW:${g.mainW.toFixed(2)}mm`, `--fs:${s.body.size}pt`, `--lh:${s.body.lead}pt`,
    `--f-body:${FONT[s.body.font]}`, `--fw-body:${s.body.font === 'serif-light' ? 300 : 400}`, `--f-head:${FONT[s.head]}`,
    `--accent:${s.accent}`, `--accent2:${s.accent2 ?? s.accent}`, `--ink:${s.ink}`,
    `--sideW:${s.sideW ?? 0}mm`, `--gut:${s.gutter ?? 0}mm`,
  ].join(';');
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const br = (t: string) => esc(t).replace(/\n/g, '<br>');

/* ---------------- 頁面組件 ---------------- */

interface PageOpt {
  rh?: string; // 書眉文字（空則不印）
  folio?: string; // 頁碼（空＝暗碼）
  cls?: string;
  /** 直接放在頁面座標的內容（出血插畫、章首構圖） */
  free?: string;
  /** 版心內容 */
  body?: string;
  notes?: string;
  side?: string;
}

function page(s: MasterSpec, side: Side, o: PageOpt): string {
  const ce = CATALOG.find((c) => c.id === s.id)!;
  const rh = o.rh ? `<div class="rh">${s.rh === 'grid' && side === 'recto' ? `<span class="rh-no">${esc(s.chapter.num)}</span>` : ''}<span>${esc(o.rh)}</span>${s.folio === 'top-outer' && o.folio ? `<span class="rh-folio">${o.folio}</span>` : ''}</div>` : '';
  const folio = o.folio && s.folio !== 'top-outer' ? `<div class="folio">${o.folio}</div>` : '';
  const block = o.body !== undefined ? `<div class="blk">
      <div class="main"><div class="flow">${o.body}</div>${o.notes ? `<div class="fn">${o.notes}</div>` : ''}</div>
      ${o.side !== undefined ? `<div class="sidecol">${o.side}</div>` : ''}
    </div>` : '';
  return `<section class="page ${side} ${o.cls ?? ''} ${s.tone ?? ''} ${s.cols === 2 ? 'cols-2' : ''}" data-master="${ce.id}">${o.free ?? ''}${rh}${block}${folio}</section>`;
}

function paras(from = 0, n = PARAS.length, indentFirst = true): string {
  const out: string[] = [];
  for (let k = 0; k < n; k++) out.push(`<p${!indentFirst && k === 0 ? ' class="ni"' : ''}>${esc(PARAS[(from + k) % PARAS.length]!)}</p>`);
  return out.join('');
}
const h2 = (t: string) => `<h2>${esc(t)}</h2>`;
const h3 = (t: string) => `<h3>${esc(t)}</h3>`;
const h4 = (t: string) => (t ? `<h4>${esc(t)}</h4>` : '');
const quote = () => `<blockquote><p>${esc(QUOTE)}</p><cite>${esc(QUOTE_SRC)}</cite></blockquote>`;
const fnref = (n: number) => `<sup class="fr">${n}</sup>`;
const notes = (from: number, n: number) => `<ol start="${from + 1}">${NOTES.slice(from, from + n).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>`;
const sideNotes = (from: number, n: number) => NOTES.slice(from, from + n).map((t, k) => `<p class="mn"><b>${from + k + 1}</b>${esc(t)}</p>`).join('');

function withRef(p: string, n: number): string {
  return p.replace('。', `。${fnref(n)}`);
}

function table(caption: string, cls = ''): string {
  return `<figure class="tbl ${cls}"><figcaption><b>表 1-1</b>${esc(caption)}</figcaption>
    <table><thead><tr>${TABLE.head.map((c) => `<th>${c}</th>`).join('')}</tr></thead>
    <tbody>${TABLE.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="src">資料來源：樣張示意資料，非真實統計。</p></figure>`;
}

const CN_NUM: Record<string, string> = { 一: '01', 二: '02', 三: '03', 四: '04', 五: '05' };
function tocList(s: MasterSpec): string {
  const rows = TOC.map((e) => {
    if (e.kind === 'part') return `<li class="t-part"><span class="t">${esc(e.title)}</span></li>`;
    if (e.kind === 'ch') return `<li class="t-ch"><span class="no">${s.toc === 'grid' ? CN_NUM[e.no!.replace('第', '').replace('章', '')] ?? '' : esc(e.no!)}</span><span class="t">${esc(e.title)}</span><span class="ld"></span><span class="pg">${e.page}</span></li>`;
    if (e.kind === 'sec') return `<li class="t-sec"><span class="t">${esc(e.title)}</span><span class="ld"></span><span class="pg">${e.page}</span></li>`;
    return `<li class="t-fb"><span class="t">${esc(e.title)}</span><span class="ld"></span><span class="pg">${e.page}</span></li>`;
  });
  return `<ul class="toc toc-${s.toc}">${rows.join('')}</ul>`;
}


/** PSG 原創程序插畫：編號 → 生成器與成品尺寸（mm） */
const ARTS: Record<string, { name: string; w: number; h: number; make: (w: number, h: number) => string }> = {
  'A01-wenheng-landscape': { name: '朱墨雙色淡山', w: 170, h: 96, make: (w, h) => inkLandscape(w, h, { seed: 12, layers: 5, vermilion: '#b4473a', far: '#b9bcc0', top: 0.1, peak: 0.72 }) },
  'A17-qingxu-plum': { name: '朱色梅枝', w: 124, h: 104, make: (w, h) => plumBranch(w, h, { seed: 8 }) },
  'A41-ink-landscape-opening': { name: '水墨遠山雲霧', w: 165, h: 146, make: (w, h) => inkLandscape(w, h, { seed: 3, layers: 6, top: 0.12, base: 1.02, peak: 0.3 }) },
  'A41-ink-landscape-spread': { name: '水墨跨頁', w: 330, h: 235, make: (w, h) => inkLandscape(w, h, { seed: 27, layers: 7, top: 0.22, base: 1.0, peak: 0.22 }) },
  'A43-dunhuang-mural': { name: '敦煌紋樣原創圖版', w: 185, h: 260, make: (w, h) => dunhuangPlate(w, h) },
  'A44-maritime-wave': { name: '靛藍浪紋（雕版線）', w: 185, h: 260, make: (w, h) => waveEngraving(w, h) },
  'A45-cosmic-nebula': { name: '星雲與山脊', w: 185, h: 260, make: (w, h) => nebula(w, h) },
  'A46-urban-skyline': { name: '城市天際線', w: 200, h: 138, make: (w, h) => skyline(w, h, { seed: 41 }) },
  'A46-urban-street': { name: '街區近景', w: 166, h: 92, make: (w, h) => skyline(w, h, { seed: 77, near: true }) },
  'A47-arts-artwork': { name: '抽象作品（原創）', w: 210, h: 270, make: (w, h) => abstractWork(w, h) },
  'A48-natural-leaf': { name: '葉片與葉脈', w: 190, h: 162, make: (w, h) => leafPlate(w, h, { seed: 51 }) },
  'A48-natural-specimen': { name: '葉形標本線圖', w: 152, h: 150, make: (w, h) => specimenPlate(w, h) },
  'A02-yunzhang-band': { name: '深青回紋直條', w: 26, h: 240, make: (w, h) => patternBand(w, h, 'meander', '#d9cfb4', '#1f4e5a') },
  'A03-shuyuan-circle': { name: '圓窗淡墨山水', w: 70, h: 70, make: (w, h) => inkLandscape(w, h, { seed: 5, layers: 4, top: 0.22, base: 1.05, peak: 0.6 }) },
  'A04-jinshi-rubbing': { name: '拓片紋理條', w: 18, h: 240, make: (w, h) => rubbing(w, h) },
  'A06-gezhi-landscape': { name: '淡藍山水', w: 170, h: 70, make: (w, h) => inkLandscape(w, h, { seed: 61, layers: 4, far: '#c9d6e6', ink: '#3d6a98', top: 0.12, peak: 0.18 }) },
  'A07-boya-ridges': { name: '淡墨遠山', w: 176, h: 58, make: (w, h) => inkLandscape(w, h, { seed: 70, layers: 4, far: '#d3cfc8', ink: '#6d6a64', top: 0.1, peak: 0.55, trees: false }) },
  'A08-xueyuan-hall': { name: '學院殿堂線描', w: 128, h: 62, make: (w, h) => hall(w, h, { ink: '#1b3a6b', style: 'academy', bays: 7 }) },
  'A12-guancha-arcs': { name: '暖灰同心弧', w: 185, h: 120, make: (w, h) => arcs(w, h, ['#efe6d8', '#e6d9c4', '#dccbb0', '#cdb894'], { cx: 1.05, cy: 1.35, band: 9 }) },
  'A14-celue-grid': { name: '幾何網格與斜塊', w: 185, h: 92, make: (w, h) => gridBlock(w, h, '#2c6fb7') },
  'A15-pinggu-dots': { name: '朱色點陣', w: 92, h: 92, make: (w, h) => dotMatrix(w, h, '#b23a2a') },
  'A16-moxing-cube': { name: '線框立方體', w: 46, h: 46, make: (w, h) => isoCube(w, h, '#222831') },
  'A18-modian-landscape': { name: '淡墨遠山（墨典）', w: 150, h: 92, make: (w, h) => inkLandscape(w, h, { seed: 44, layers: 5, top: 0.15, peak: 0.4 }) },
  'A19-yaji-bamboo': { name: '墨竹', w: 72, h: 120, make: (w, h) => bamboo(w, h) },
  'A20-cangshu-band': { name: '深朱錢紋條', w: 30, h: 240, make: (w, h) => patternBand(w, h, 'coin', '#c9a45c', '#7f1d1d') },
  'A21-fengwu-landscape': { name: '山川與聚落', w: 185, h: 130, make: (w, h) => inkLandscape(w, h, { seed: 18, layers: 6, far: '#bccbc3', ink: '#2e4a3f', top: 0.1, peak: 0.62 }) },
  'A22-boya-flower': { name: '淡紫花枝', w: 110, h: 100, make: (w, h) => plumBranch(w, h, { seed: 22, blossom: '#8e7cc3', ink: '#5b5560' }) },
  'A23-shiyi-vine': { name: '米色卷草條', w: 20, h: 210, make: (w, h) => patternBand(w, h, 'vine', '#a88a5a', '#f1e9d8') },
  'A24-shilun-hall': { name: '殿堂水墨立面', w: 170, h: 78, make: (w, h) => hall(w, h, { wash: true, ink: '#2a2826' }) },
  'A26-eh-ridges': { name: '藍色淡山', w: 156, h: 60, make: (w, h) => inkLandscape(w, h, { seed: 9, layers: 4, far: '#cfd9e7', ink: '#2c4f80', top: 0.1, trees: false }) },
  'A28-ma-arcs': { name: '藍色同心弧帶', w: 170, h: 110, make: (w, h) => arcs(w, h, ['#1f4e8c', '#2a6fb0', '#5d93c9', '#a9c6e4'], { cx: 1.0, cy: 1.3, band: 8 }) },
  'A30-global-map': { name: '世界陸地點陣', w: 170, h: 66, make: (w, h) => worldDots(w, h, '#3e6d8e') },
  'A31-inter-flow': { name: '灰色流線', w: 176, h: 120, make: (w, h) => flowLines(w, h, '#5a6b7a') },
  'A32-intl-globe': { name: '線描地球', w: 92, h: 92, make: (w, h) => globe(w, h, '#3b5b7a') },
  'A33-hexu-gate': { name: '朱色鳥居', w: 64, h: 48, make: (w, h) => gate(w, h) },
  'A34-dongya-plum': { name: '朱色短梅枝', w: 100, h: 96, make: (w, h) => plumBranch(w, h, { seed: 34, scale: 0.85 }) },
  'A36-choson-hall': { name: '韓式殿堂立面', w: 170, h: 72, make: (w, h) => hall(w, h, { style: 'kr', ink: '#2a2a2a' }) },
  'A38-keji-flow': { name: '光點流線', w: 185, h: 110, make: (w, h) => flowLines(w, h, '#6fa8ff', { count: 26, amp: 8, dots: '#cfe6ff' }) },
  'A39-shengtai-leaves': { name: '綠葉疊印', w: 110, h: 100, make: (w, h) => leafCluster(w, h, ['#7fb069', '#a7c957', '#4f8a3c', '#c5d86d']) },
  'A40-zonghe-ridges': { name: '淡紫山形', w: 170, h: 80, make: (w, h) => softRidges(w, h, ['#ebe6f4', '#d6cdea', '#bcaedd', '#9b8bc8']) },
};

function art(id: string, style: string): string {
  const a = ARTS[id]!;
  return artLayer(a.make(a.w, a.h), style, id);
}


/* ---------------- 常規母版：參數化章首構圖 ---------------- */

function genericOpening(s: MasterSpec): string {
  const L = s.layout!;
  const c = s.chapter;
  const [W, H] = s.trim;
  const A = (id: string | undefined) => (id ? ARTS[id] : undefined);
  const latinLab = /^[A-Za-z]/.test(c.label);
  const lab = c.label ? `<div class="lab${latinLab ? ' lab-latin' : ''}">${esc(c.label)}${latinLab ? ` <b>${esc(c.num)}</b>` : ''}</div>` : '';
  const en = c.en ? `<div class="en">${esc(c.en)}</div>` : '';
  const extra = (c.abstract ? `<p class="abs">${esc(c.abstract)}</p>` : '') + (c.epigraph ? `<p class="epi">${br(c.epigraph)}</p>` : '');
  const title = (style: string, cls = '') => `<div class="g-title ${cls}" style="${style}">${lab}<h1>${esc(c.title)}</h1>${en}${extra}</div>`;
  const sz = L.size ?? 60;
  let free = '';
  let cls = 'opening';
  switch (L.kind) {
    case 'bottom-art':
      free = `${title(`top:34mm;left:var(--L);right:var(--R)`)}${art(L.art!, `left:0;right:0;bottom:0;height:${sz}mm`)}`;
      break;
    case 'band': {
      const band = L.band === 'art' ? art(L.art!, `left:0;top:0;bottom:0;width:${sz}mm`) : `<div class="g-band deco" style="width:${sz}mm">${L.bandText || sz < 15 || !/^\d+$/.test(c.num) ? '' : `<span class="g-band-no">${esc(c.num)}</span>`}</div>`;
      const vt = L.bandText ? `<div class="g-vtext" style="width:${sz}mm">${esc(L.bandText)}</div>` : '';
      const tail = L.band === 'solid' && L.art ? art(L.art, `right:0;bottom:0;width:${A(L.art)!.w}mm;height:${A(L.art)!.h}mm`) : '';
      free = `${band}${vt}${tail}${title(`top:40mm;left:calc(${sz}mm + 14mm);right:var(--R)`)}`;
      break;
    }
    case 'giant':
      free = `${sz > 0 && sz < 10 ? `<div class="g-strip deco" style="width:${sz}mm"></div>` : ''}<div class="g-num nf-${L.numFont ?? 'serif'}">${esc(c.num)}</div>${title(`top:84mm;left:var(--L);right:var(--R)`)}`;
      break;
    case 'object':
      free = `${art(L.art!, `left:calc(50% - ${sz / 2}mm);top:42mm;width:${sz}mm;height:${sz}mm`)}${title(`top:${42 + sz + 14}mm;left:var(--L);right:var(--R)`, 'center')}`;
      break;
    case 'split':
      free = `<div class="g-split deco" style="width:${sz}mm"><span>${esc(c.num)}</span></div>${title(`top:${H * 0.42}mm;left:calc(${sz}mm + 12mm);right:var(--R)`)}`;
      break;
    case 'dark':
      cls = 'opening dark';
      free = `${art(L.art!, `left:0;right:0;bottom:0;height:${sz}mm`)}${title(`top:40mm;left:var(--L);right:var(--R)`, 'on-dark')}`;
      break;
    case 'corner': {
      const a = A(L.art)!;
      free = `${art(L.art!, `left:0;top:0;width:${a.w}mm;height:${a.h}mm`)}${title(`top:${Math.max(a.h + 8, H * 0.5)}mm;left:calc(var(--L) + 2em);right:var(--R)`)}`;
      break;
    }
    case 'circle':
      free = `${title(`top:36mm;left:var(--L);right:var(--R)`, 'center')}<div class="g-circle deco" style="left:calc(50% - ${sz / 2}mm);top:${H - sz - 46}mm;width:${sz}mm;height:${sz}mm">${ARTS[L.art!]!.make(sz, sz)}</div>`;
      break;
    case 'disc':
      free = `<div class="g-disc deco" style="left:calc(50% - ${sz / 2}mm);top:34mm;width:${sz}mm;height:${sz}mm"></div>${title(`top:${34 + sz + 16}mm;left:var(--L);right:var(--R)`, 'center')}`;
      break;
    case 'english':
      free = `${title(`top:40mm;left:var(--L);right:var(--R)`, 'latin')}${L.art ? art(L.art, `left:0;right:0;bottom:0;height:${sz}mm`) : ''}`;
      break;
    case 'top-art': {
      const a = A(L.art)!;
      free = `${art(L.art!, `left:calc(50% - ${a.w / 2}mm);top:22mm;width:${a.w}mm;height:${a.h}mm`)}${title(`top:${22 + a.h + 20}mm;left:var(--L);right:var(--R)`)}`;
      break;
    }
    case 'torii': {
      const a = A(L.art)!;
      free = `<i class="g-vrule deco" style="left:var(--L);top:36mm;height:52mm"></i>${title(`top:36mm;left:calc(var(--L) + 7mm);right:var(--R)`)}${art(L.art!, `left:calc(50% - ${a.w / 2}mm);bottom:22mm;width:${a.w}mm;height:${a.h}mm`)}`;
      break;
    }
  }
  void W;
  return page(s, 'verso', { cls: `${cls} g-op k-${L.kind}`, free });
}

/* ---------------- 各母版：章首頁構圖 ---------------- */

function opening(s: MasterSpec): string {
  if (s.layout) return genericOpening(s);
  const c = s.chapter;
  const title = (c.titleLines ?? [c.title]).map(esc).join('<br>');
  const abs = c.abstract ? `<p class="abs">${esc(c.abstract)}</p>` : '';
  const epi = c.epigraph ? `<p class="epi">${br(c.epigraph)}</p>` : '';
  switch (s.id) {
    case 'psg-wenheng':
      return page(s, 'verso', { cls: 'opening', free: `
        <div class="op-wenheng">
          <div class="lab">${esc(c.label)}</div>
          <h1>${title}</h1>
          <i class="rule"></i>
          ${abs}
        </div>
        ${art('A01-wenheng-landscape', 'left:0;right:0;bottom:0;height:96mm')}` });
    case 'psg-jingwei': {
      const mini = TOC.filter((e) => e.kind === 'sec').slice(0, 2).concat([{ kind: 'sec', title: '第三節\u3000小結', page: '38' }]);
      return page(s, 'verso', { cls: 'opening', free: `
        <div class="op-jingwei">
          <div class="num">${esc(c.num)}</div>
          <div class="lab">${esc(c.label)}\u3000${esc(c.en ?? '')}</div>
          <h1>${title}</h1>
          ${abs}
        </div>
        <div class="op-band"><div class="band-in">
          <span class="band-h">本章內容</span>
          ${mini.map((e, k) => `<span class="band-i"><b>1.${k + 1}</b>${esc(e.title.replace(/^第.節\u3000/, ''))}<em>${e.page}</em></span>`).join('')}
        </div></div>` });
    }
    case 'psg-qingxu':
      return page(s, 'verso', { cls: 'opening', free: `
        ${art('A17-qingxu-plum', 'left:0;top:0;width:124mm;height:104mm')}
        <div class="op-qingxu">
          <div class="lab">${esc(c.label)}</div>
          <h1>${title}</h1>
          ${epi}
        </div>` });
    case 'psg-ink-landscape':
      return page(s, 'verso', { cls: 'opening', free: `
        ${art('A41-ink-landscape-opening', 'left:0;right:0;top:0;height:146mm')}
        <div class="op-ink">
          <div class="lab">${esc(c.label)}</div>
          <h1>${title}${seal('問', 6.5)}</h1>
          ${epi}
        </div>` });
    case 'psg-huizhou':
      return page(s, 'verso', { cls: 'opening', free: `
        <div class="op-huizhou-art">${huizhouElevation(146, 76)}<p class="cap">示意：五疊式馬頭牆正立面（PSG 原創線圖，尺寸為樣張示意）</p></div>
        <div class="op-huizhou">
          <div class="lab">${esc(c.label)}</div>
          <h1>${title}</h1>
          <i class="rule"></i>
          ${abs}
        </div>` });
    case 'psg-dunhuang':
      return page(s, 'verso', { cls: 'opening dark', free: `
        <div class="op-dunhuang-art">${caisson(112)}</div>
        <div class="op-dunhuang">
          <div class="lab"><i></i>${esc(c.label)}<i></i></div>
          <h1>${title}</h1>
          ${abs}
        </div>` });
    case 'psg-maritime':
      return page(s, 'verso', { cls: 'opening paper', free: `
        <div class="op-maritime-art">${chartRose(185, 260)}</div>
        <div class="op-maritime">
          <div class="lab">${esc(c.label)}</div>
          <h1>${title}</h1>
          ${abs}
        </div>` });
    case 'psg-cosmic':
      return page(s, 'verso', { cls: 'opening dark', free: `
        <div class="op-cosmic-art">${starChart(185, 260)}</div>
        <div class="op-cosmic">
          <div class="lab">${esc(c.label)} <b>${esc(c.num)}</b></div>
          <h1>${title}</h1>
          ${abs}
        </div>` });
    case 'psg-urban':
      return page(s, 'verso', { cls: 'opening', free: `
        ${art('A46-urban-skyline', 'left:0;right:0;top:0;height:138mm')}
        <div class="op-urban">
          <div class="num">${esc(c.num)}</div>
          <div class="txt"><div class="lab">${esc(c.label)}</div><h1>${title}</h1>${abs}</div>
        </div>` });
    case 'psg-creative-arts':
      return page(s, 'verso', { cls: 'opening', free: `
        <div class="op-arts-art">${abstractComposition(210, 270)}</div>
        <div class="op-arts"><div class="num">${esc(c.num)}</div><h1>${title}</h1></div>` });
    case 'psg-natural-sciences':
      return page(s, 'verso', { cls: 'opening', free: `
        ${art('A48-natural-leaf', 'left:0;right:0;top:0;height:162mm')}
        <div class="op-natural">
          <div class="lab">${esc(c.label)}</div>
          <h1>${title}</h1>
          <div class="en">${esc(c.en ?? '')}</div>
          ${abs}
        </div>` });
  }
  return '';
}

/* ---------------- 四組對頁 ---------------- */

function sideOrAside(s: MasterSpec, k: number): string | undefined {
  if (s.cols === 'side') return sideNotes(k, 2);
  if (s.cols === 'aside') return `<aside class="box"><h5>${s.asideTitle ?? `案例\u3000${s.id === 'psg-creative-arts' ? '作品並置' : '四城比較'}`}</h5><p>${esc(PARAS[3]!.slice(0, 92))}……</p><dl><dt>研究時段</dt><dd>2010–2022（示意）</dd><dt>資料</dt><dd>規劃文件、實地觀察</dd></dl></aside>`;
  return undefined;
}

function hasFootnotes(s: MasterSpec) {
  return s.cols !== 'side';
}

function spreadOpening(s: MasterSpec): string {
  const rec = page(s, 'recto', {
    rh: s.chapter.title, folio: '15',
    body: `${h2(s.sections[0])}${h3(s.sections[1])}${withRef(PARAS[0]!, 1)}`.replace(/^/, '') + paras(1, 6).replace('<p>', `<p>`) ,
    notes: hasFootnotes(s) ? notes(0, 1) : undefined,
    side: sideOrAside(s, 0),
  });
  return `<div class="spread" data-kind="opening">${opening(s)}${rec}</div>`;
}

function spreadBody(s: MasterSpec): string {
  const left = page(s, 'verso', {
    rh: s.book, folio: '22',
    body: `${paras(2, 2)}${quote()}<p>${withRef(PARAS[4]!, 2)}</p>${h3(s.sections[1].replace('一', '二').replace('1.1.1', '1.1.2'))}${paras(5, 4)}`,
    notes: hasFootnotes(s) ? notes(1, 1) : undefined,
    side: sideOrAside(s, 1),
  });
  const right = page(s, 'recto', {
    rh: s.chapter.title, folio: '23',
    body: `${h2(s.sections[0].replace('一', '二').replace('1.1', '1.2').replace('起草與討論', '修訂的脈絡'))}${h3(s.sections[1])}${h4(s.sections[2])}${paras(6, 2)}<p>${withRef(PARAS[8]!, 3)}</p>${paras(0, 3)}`,
    notes: hasFootnotes(s) ? notes(2, 1) : undefined,
    side: sideOrAside(s, 2),
  });
  return `<div class="spread" data-kind="body">${left.replace(/<p>/, '<p class="cont">')}${right}</div>`;
}

function spreadToc(s: MasterSpec): string {
  const left = page(s, 'verso', { cls: 'tocpage', folio: 'vi', free: `<div class="toc-h"><span>目錄</span><em>Contents</em></div>`, body: tocList(s) });
  const right = page(s, 'recto', { cls: 'tocpage', folio: 'vii', free: `<div class="toc-h"><span>序</span><em>Preface</em></div>`, body: `${paras(4, 2)}${paras(8, 1)}${paras(0, 3)}` });
  return `<div class="spread" data-kind="toc">${left}${right}</div>`;
}

function figureVerso(s: MasterSpec): string {
  const cap = (no: string, t: string, note = '') => `<figcaption><b>${no}</b>${esc(t)}${note ? `<span class="fig-note">${esc(note)}</span>` : ''}</figcaption>`;
  switch (s.id) {
    case 'psg-ink-landscape':
      return '';
    case 'psg-huizhou':
      return page(s, 'verso', { rh: s.book, folio: '30', body: `<figure class="plate">${huizhouElevation(Math.min(geometry(s).mainW, 116), 66)}${cap('圖 1-2', '五疊式馬頭牆正立面測繪示意', 'PSG 原創線圖；尺寸為樣張示意，非實測資料')}</figure>${paras(3, 3)}`, side: sideNotes(0, 1) });
    case 'psg-dunhuang':
      return page(s, 'verso', { cls: 'plate-page', folio: '', free: `${art('A43-dunhuang-mural', 'inset:0')}` });
    case 'psg-maritime':
      return page(s, 'verso', { cls: 'plate-page', folio: '', free: `${art('A44-maritime-wave', 'inset:0')}` });
    case 'psg-cosmic':
      return page(s, 'verso', { cls: 'plate-page dark', folio: '', free: `${art('A45-cosmic-nebula', 'inset:0')}` });
    case 'psg-urban':
      return page(s, 'verso', { rh: s.book, folio: '30', free: art('A46-urban-street', `left:${s.m.o}mm;right:${s.m.i}mm;top:${s.m.t}mm;height:92mm`), body: `<div style="height:96mm"></div>${cap('圖 1-2', '高密度街區的人行空間', '攝影式插畫，待美術提供')}${paras(4, 3)}`, side: '' });
    case 'psg-creative-arts':
      return page(s, 'verso', { cls: 'plate-page', folio: '', free: `${art('A47-arts-artwork', 'inset:0')}` });
    case 'psg-natural-sciences':
      return page(s, 'verso', { rh: s.book, folio: '30', cls: 'specimen', free: art('A48-natural-specimen', `left:${s.m.o}mm;right:${s.m.i}mm;top:${s.m.t}mm;height:150mm`), body: `<div style="height:154mm"></div>
        <div class="label-card"><div class="lc-h">標本標籤（樣張示意）</div><dl><dt>學名</dt><dd><i>Quercus</i> sp.</dd><dt>中文名</dt><dd>櫟屬一種</dd><dt>採集地</dt><dd>示意地點</dd><dt>日期</dt><dd>2026-05-12</dd><dt>編號</dt><dd>PSG-0001</dd></dl>
        <div class="scale"><i></i><span>10 mm</span></div></div>` });
    case 'psg-jingwei':
      return page(s, 'verso', { rh: s.book, folio: '30', body: `<figure class="chartfig">${sampleChart(geometry(s).mainW, 62, s.accent2!, s.accent)}${cap('圖 1-1', '樣張示意圖表：年度案件數與處理率', '資料純屬示意')}</figure>${paras(3, 4)}`, side: sideNotes(0, 1) });
    default:
      if (s.figure?.kind === 'art') { const fa = ARTS[s.figure.art]!; return page(s, 'verso', { rh: s.book, folio: '30', body: `<figure class="plate"><div class="plate-art" style="height:${s.figure.h}mm">${fa.make(geometry(s).mainW, s.figure.h)}</div>${cap('圖 1-1', s.figure.caption)}</figure>${paras(3, 4)}`, side: sideOrAside(s, 1) }); }
      return page(s, 'verso', { rh: s.book, folio: '30', body: `<figure class="chartfig">${sampleChart(geometry(s).mainW, 60, '#b9b6b0', s.accent)}${cap('圖 1-1', '樣張示意圖表：年度案件數與處理率', '資料純屬示意')}</figure>${paras(3, 4)}` });
  }
}

function spreadFigure(s: MasterSpec): string {
  if (s.id === 'psg-ink-landscape') {
    return `<div class="spread" data-kind="figure"><div class="imgspread" style="${vars(s)}">${art('A41-ink-landscape-spread', 'inset:0')}<div class="colophon-note"><p class="epi">樣張示意題跋：<br>雲山無盡，筆墨有時。</p>${seal('全景', 6)}</div></div></div>`;
  }
  const special: Record<string, string> = {
    'psg-dunhuang': `<div class="objdata"><h5>圖版 1\u3000藻井復原示意</h5><table><tr><th>編號</th><td>PSG-DH-01（樣張示意）</td></tr><tr><th>性質</th><td>PSG 原創插畫，非文物照片</td></tr><tr><th>參照</th><td>斗四套疊式藻井形制</td></tr><tr><th>尺寸</th><td>圖版 185×260 mm</td></tr></table></div>`,
    'psg-maritime': `<div class="legend"><h5>圖例</h5><ul><li><i class="lg-route"></i>主要航線</li><li><i class="lg-port"></i>港口</li><li><i class="lg-wind"></i>季風方向</li></ul></div>`,
    'psg-cosmic': `<div class="formula"><span class="eq">χ² = Σ<sub>i</sub> (O<sub>i</sub> − E<sub>i</sub>)² ⁄ E<sub>i</sub></span><span class="eqno">(1.1)</span></div>`,
    'psg-creative-arts': `<div class="objdata arts"><h5>圖 1-1</h5><dl><dt>作者</dt><dd>（待授權作品）</dd><dt>年代</dt><dd>—</dd><dt>媒材</dt><dd>—</dd><dt>尺寸</dt><dd>—</dd><dt>收藏</dt><dd>—</dd></dl></div>`,
    'psg-natural-sciences': `<div class="taxo"><h5>分類索引（樣張示意）</h5><ul><li><i>Quercus</i>\u3000櫟屬 ……… 31</li><li><i>Acer</i>\u3000槭屬 ……… 44</li><li><i>Ginkgo</i>\u3000銀杏屬 ……… 52</li></ul></div>`,
  };
  const right = page(s, 'recto', {
    rh: s.chapter.title, folio: '31',
    body: `${special[s.id] ?? ''}${table(TABLE.caption)}${paras(5, 6)}`,
    notes: hasFootnotes(s) ? notes(2, 1) : undefined,
    side: sideOrAside(s, 2),
  });
  return `<div class="spread" data-kind="figure">${figureVerso(s)}${right}</div>`;
}

/* ---------------- 頁面總裝 ---------------- */

function specTable(s: MasterSpec): string {
  const g = geometry(s);
  const fam = { serif: '思源宋體 400', 'serif-light': '思源宋體 300', sans: '思源黑體 400', kai: '霞鶩文楷' }[s.body.font];
  const head = { serif: '思源宋體 700', 'serif-light': '思源宋體', sans: '思源黑體 700', kai: '霞鶩文楷' }[s.head];
  const colDesc = s.cols === 1 ? '單欄' : s.cols === 2 ? `雙欄，欄距 ${s.gutter} mm，每欄 ${g.colChars} 字` : s.cols === 'side' ? `正文＋切口旁註欄 ${s.sideW} mm` : `主欄＋側欄 ${s.sideW} mm`;
  const rows: [string, string][] = [
    ['開本', `${s.trim[0]} × ${s.trim[1]} mm`],
    ['邊距（天／地／訂／切）', `${s.m.t} / ${s.m.b} / ${s.m.i} / ${s.m.o} mm，奇偶頁鏡像`],
    ['正文', `${fam}\u3000${s.body.size} pt ／ 行距 ${s.body.lead} pt（${(s.body.lead / s.body.size).toFixed(2)}）`],
    ['文字網格', `${g.chars} 字 × ${g.lines} 行${s.cols === 2 ? '（每欄）' : ''}；主欄寬 ${g.mainW.toFixed(1)} mm`],
    ['欄式', colDesc],
    ['標題字體', head],
    ['色彩', `${s.color}\u3000<i class="sw" style="background:${s.accent}"></i>${s.accent}${s.accent2 ? `\u3000<i class="sw" style="background:${s.accent2}"></i>${s.accent2}` : ''}`],
    ['頁碼／書眉', `${{ 'bottom-outer': '地腳切口', 'bottom-center': '地腳居中', 'top-outer': '天頭切口（與書眉同列）' }[s.folio]}；書眉 ${{ rule: '細線', quiet: '居中無線', grid: '網格對齊', none: '不印' }[s.rh]}`],
  ];
  return `<table class="spec">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>`;
}

function masterSection(ce: CatalogEntry): string {
  const s = SPECS[ce.id];
  const concept = `<figure class="concept"><img src="/masters/concept/m${String(ce.no).padStart(2, '0')}.png" alt="概念圖第 ${ce.no} 款縮圖"><figcaption>概念圖（僅供對照，不用於版面）</figcaption></figure>`;
  if (!s) {
    return `<article class="m-card planned" data-series="${ce.series}" id="${ce.id}">
      <header><span class="no">${String(ce.no).padStart(2, '0')}</span><h3>${esc(ce.name)} · ${esc(ce.sub)}</h3><span class="en">${esc(ce.en)}</span><span class="badge">待第一批審閱後製作</span></header>
      <div class="m-row">${concept}<div class="m-meta"><p><b>概念圖要點</b>\u3000${esc(ce.concept)}</p><p><b>相容入口</b>\u3000舊模板 ${ce.legacy.map((l) => `<code>${l}</code>`).join('、')} 保留不變</p></div></div>
    </article>`;
  }
  return `<article class="m-full" data-series="${ce.series}" id="${ce.id}">
    <header><span class="no">${String(ce.no).padStart(2, '0')}</span><h2>${esc(ce.name)} · ${esc(ce.sub)}</h2><span class="en">${esc(ce.en)}</span><span class="badge ok">${ce.stage === 'sample' ? '第一批' : '第二批'}樣張 · 待審閱</span></header>
    <div class="m-row">
      ${concept}
      <div class="m-meta">
        <p><b>概念圖要點</b>\u3000${esc(ce.concept)}</p>
        ${specTable(s)}
        <p><b>相容入口</b>\u3000舊模板 ${ce.legacy.map((l) => `<code>${l}</code>`).join('、')} 保留不變；新 ID <code>${ce.id}</code></p>
      </div>
      <div class="m-dec"><b>設計決策</b><ol>${s.decisions.map((d) => `<li>${esc(d)}</li>`).join('')}</ol><b>排印研究參照</b><ul>${s.refs.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
    </div>
    <div class="spreads" style="${vars(s)}">
      <h4>章首對頁</h4>${spreadOpening(s)}
      <h4>正文對頁（多級標題、引文、注釋）</h4>${spreadBody(s)}
      <h4>目錄</h4>${spreadToc(s)}
      <h4>專業圖文對頁</h4>${spreadFigure(s)}
    </div>
  </article>`;
}

function render() {
  const app = document.getElementById('app')!;
  const nav = `<nav class="filters"><button data-f="all" class="on">全部 48 款</button>${SERIES.map((x) => `<button data-f="${x.id}">${x.name}</button>`).join('')}<button data-f="sample">第一批樣張</button>
    <span class="sep"></span>
    <label><input type="checkbox" id="mono"> 黑白印刷預覽</label>
    <label><input type="checkbox" id="nodeco"> 隱藏裝飾與插畫</label>
    <label><input type="checkbox" id="paper"> 螢幕紙色</label></nav>`;
  const bySeries = SERIES.map((sr) => {
    const items = CATALOG.filter((c) => c.series === sr.id);
    return `<section class="series" data-series="${sr.id}"><h2 class="s-h"><span>${sr.no}</span>${sr.name}<em>${sr.en}</em><small>${items[0]!.no}–${items[items.length - 1]!.no}</small></h2>${items.map(masterSection).join('')}</section>`;
  }).join('');
  const assetList = `<section class="assets" id="assets"><h2 class="s-h"><span>附</span>美術資源清單<em>Asset Register</em></h2>
    <p>第一批 11 款的插畫全部為 PSG 原創程序插畫（v1）：以分形地形、可重現亂數與 SVG 濾鏡生成，不描摹任何既有作品。每幅都可替換、關閉、調透明度與裁切；若日後取得更高品質的手繪原作，可按編號直接替換。印章、測繪線圖、藻井、海圖羅盤、星圖、幾何構成另列於 <code>masters/art.ts</code>。</p>
    <table class="spec wide"><thead><tr><th>編號</th><th>名稱</th><th>成品尺寸</th><th>形式</th></tr></thead><tbody>${Object.entries(ARTS).map(([id, a]) => `<tr><td><code>${id}</code></td><td>${esc(a.name)}</td><td>${a.w}×${a.h} mm</td><td>SVG 向量＋濾鏡（印刷輸出時依成品尺寸以 ≥300 PPI 點陣化或保留向量）</td></tr>`).join('')}</tbody></table></section>`;
  app.innerHTML = `${nav}${bySeries}${assetList}`;

  document.querySelectorAll<HTMLButtonElement>('.filters button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.filters button').forEach((x) => x.classList.toggle('on', x === b));
    const fsel = b.dataset.f!;
    document.querySelectorAll<HTMLElement>('.series').forEach((sec) => { sec.hidden = !(fsel === 'all' || fsel === 'sample' || sec.dataset.series === fsel); });
    document.querySelectorAll<HTMLElement>('.m-card').forEach((c) => { c.hidden = fsel === 'sample'; });
    if (document.body.dataset.ready === '1') snapFrames();
  }));
  for (const id of ['mono', 'nodeco', 'paper']) {
    document.getElementById(id)!.addEventListener('change', (e) => document.body.classList.toggle(id, (e.target as HTMLInputElement).checked));
  }
  const q = new URLSearchParams(location.search);
  if (q.has('shot')) document.body.classList.add('shot');
  for (const id of ['mono', 'nodeco', 'paper']) if (q.has(id)) { document.body.classList.add(id); (document.getElementById(id) as HTMLInputElement).checked = true; }
}

/** 版心高度取整到行距的整數倍，避免最後一行被切半 */
function snapFrames() {
  document.querySelectorAll<HTMLElement>('.flow').forEach((el) => {
    // Hidden series have no layout box; leave them for the next snap when they become visible.
    if (!el.getClientRects().length) return;
    el.style.height = '';
    const lh = parseFloat(getComputedStyle(el).lineHeight);
    const h = el.getBoundingClientRect().height / (window.devicePixelRatio ? 1 : 1);
    const scale = el.offsetHeight ? el.getBoundingClientRect().height / el.offsetHeight : 1;
    const css = h / scale;
    if (lh > 0) el.style.height = `${Math.floor(css / lh) * lh}px`;
    el.style.flex = 'none';
  });
}

render();
document.fonts.ready.then(() => {
  snapFrames();
  document.body.dataset.ready = '1';
});
