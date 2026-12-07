import { isPaletteId, PALETTES } from '../../../src/interior/palettes';
/**
 * 正文模板 3.0 設計樣張：用正式組版引擎即時排出標準樣稿。
 * 這裡看到的頁面與「正文排版」預覽、列印 PDF 使用同一份標記與同一份 CSS。
 * 改 template.css 存檔後自動重排（行距、字級改變會重新分頁）。
 */
import '../../../src/styles/fonts.css';
import '../../../src/interior/interior.css';
import '../../../src/interior/masters/masters.css';
import '../../../src/styles/colophon.css';
import '../../../src/interior/design/styles';
import './design.css';
import { CATALOG, SERIES, SPECS } from '../../../src/interior/masters';
import { DESIGN_META } from '../../../src/interior/design';
import { createProject } from '../../../src/core/project';
import { createChapter, defaultInterior, layoutFor } from '../../../src/core/interior';
import { Measurer, bookClass, bookLang, bookVars, loadFonts, paginateChapterAsync, prepareChapter, type ChapterLayout } from '../../../src/interior/engine';
import { chapterNumbers } from '../../../src/interior/useTypeset';
import { loadMathFonts } from '../../../src/interior/math';
import { composeVolume, pageHTML, type ComposedPage } from '../../../src/interior/compose';
import { SAMPLE_CH1, SAMPLE_CH2, SAMPLE_FIGURE, SAMPLE_FIGURE_SRC, SAMPLE_PART, SAMPLE_PREFACE, SAMPLE_REFS, SAMPLE_AFTERWORD } from './sample';
import { intlSample } from './sampleIntl';
import { applyBookLanguage, isBookLanguage, scriptTypography } from './intl';

const id = document.querySelector<HTMLMetaElement>('meta[name="psg-template"]')?.content ?? new URLSearchParams(location.search).get('t') ?? 'psg-cn-gb';
const entry = CATALOG.find((c) => c.id === id);
const app = document.querySelector<HTMLElement>('#app')!;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const query = new URLSearchParams(location.search);

if (!entry) {
  app.textContent = '找不到母版：' + id;
  throw new Error('unknown template ' + id);
}
const meta = DESIGN_META[id];
const spec = SPECS[id]!;
const series = SERIES.find((s) => s.id === entry.series)?.name ?? '';
document.title = entry.name + ' · 正文設計樣張';

app.innerHTML = `<header class="ds-head">
  <p class="ds-crumb"><a href="../">正文模板 3.0</a> · ${esc(series)} · ${String(entry.no).padStart(2, '0')}</p>
  <h1>${esc(entry.name)} <small>${esc(entry.en)}</small></h1>
  <p class="ds-char">${esc(meta?.character || entry.concept)}</p>
  <p class="ds-spec" id="ds-spec"></p>
  <div class="ds-tools">
    <label><input type="checkbox" id="mono"> 灰階</label>
    <label><input type="checkbox" id="noart"> 關閉插畫</label>
    <label>方向 <select id="dir"><option value="">母版預設</option><option value="h">橫排</option><option value="v">直排</option></select></label>
    <label>欄數 <select id="cols"><option value="">母版預設</option><option value="1">單欄</option><option value="2">雙欄</option></select></label>
    <label>配色 <select id="palette">${PALETTES.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
    <label><input type="checkbox" id="single"> 單頁</label>
    <label>縮放 <select id="zoom"><option value="0.6">60%</option><option value="0.8" selected>80%</option><option value="1">100%</option><option value="1.5">150%</option></select></label>
    <span class="ds-status" id="status" role="status"></span>
  </div>
</header>
<main id="out" class="ds-out"></main>`;

const out = document.querySelector<HTMLElement>('#out')!;
const status = document.querySelector<HTMLElement>('#status')!;
const box = (k: string) => document.querySelector<HTMLInputElement>('#' + k)!;
for (const k of ['mono', 'noart', 'single']) {
  box(k).checked = query.has(k);
  box(k).addEventListener('change', () => (k === 'mono' || k === 'single' ? view() : void render()));
}
const zoom = document.querySelector<HTMLSelectElement>('#zoom')!;
if (query.get('zoom')) zoom.value = query.get('zoom')!;
// ?dir=h|v（舊網址 ?vertical 等同 v）與 ?cols=1|2：橫排／直排、單欄／雙欄，四種排法都能檢查
const dir = document.querySelector<HTMLSelectElement>('#dir')!;
dir.value = query.has('vertical') ? 'v' : ['h', 'v'].includes(query.get('dir') ?? '') ? query.get('dir')! : '';
const cols = document.querySelector<HTMLSelectElement>('#cols')!;
cols.value = ['1', '2'].includes(query.get('cols') ?? '') ? query.get('cols')! : '';
const palette = document.querySelector<HTMLSelectElement>('#palette')!;
if (isPaletteId(query.get('palette'))) palette.value = query.get('palette')!;
for (const s of [dir, cols, palette]) s.addEventListener('change', () => void render());
zoom.addEventListener('change', view);
function view() {
  out.classList.toggle('is-mono', box('mono').checked);
  out.classList.toggle('is-single', box('single').checked);
  out.style.setProperty('--zoom', zoom.value);
}

const kindLabel: Record<string, string> = { opening: '章首', body: '正文', toc: '目錄', 'toc-first': '目錄', blank: '空白頁', title: '書名頁', colophon: '版權頁', index: '索引', 'index-first': '索引' };
let ticket = 0;
let ownCache: Promise<{ md: string; script: 'sc' | 'tc' } | undefined> | undefined;
function ownChapter() {
  const url = query.get('md');
  if (!url || !url.startsWith('/')) return Promise.resolve(undefined);
  return (ownCache ??= fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.statusText)))).then((md) => ({
    md: md.replace(/!\[([^\]]*)\]\([^)]+\)/g, `![$1](${SAMPLE_FIGURE}){width=82%}`),
    script: (query.get('script') === 'tc' ? 'tc' : /[们这说为发]/.test(md) ? 'sc' : 'tc') as 'sc' | 'tc',
  })));
}

async function render() {
  const mine = ++ticket;
  delete document.body.dataset.ready;
  status.textContent = '排版中…';
  // ?md=<同源網址>：改排作者自己的一章（例如 /@fs/… 的本機檔案），圖片暫以示例圖代替
  const own = await ownChapter();
  const layout = layoutFor(id, own?.script ?? 'tc');
  // ?lang=<語言>：以該語言的驗收樣稿排版（語言排印規則與模板美術分離）；?long=N 重複章節內容 N 倍；?trim=寬x高 換開本
  const lang = query.get('lang');
  const intl = lang && isBookLanguage(lang) && lang !== 'zh-Hant' ? lang : undefined;
  if (dir.value) layout.direction = dir.value === 'v' ? 'vertical' : 'horizontal';
  if (cols.value) layout.columns = cols.value === '2' ? 2 : 1;
  if (palette.value !== 'default') layout.palette = palette.value;
  if (box('noart').checked) layout.art = { mode: 'off', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' };
  const trim = /^(\d{2,3})x(\d{2,3})$/.exec(query.get('trim') ?? '');
  const size = trim ? { width: Number(trim[1]), height: Number(trim[2]) } : { width: spec.trim[0], height: spec.trim[1] };
  const long = Math.max(1, Math.min(8, Number(query.get('long')) || 1));
  const txt = intl ? intlSample(intl, long) : undefined;
  const rep = (s: string) => {
    if (long < 2 || txt) return s;
    const body = s.split('\n').filter((l) => !/^#\s/.test(l)).join('\n');
    return [s, ...Array.from({ length: long - 1 }, () => body)].join('\n\n');
  };
  const images = [{ id: 'design-figure', name: SAMPLE_FIGURE, src: SAMPLE_FIGURE_SRC, width: 1800, height: 1000 }];
  const chapters = own ? [createChapter(own.md, 0, 'body')] : txt ? [
    createChapter(txt.preface, 0, 'front'),
    createChapter(txt.part, 0, 'body'),
    createChapter(txt.ch1, 0, 'body'),
    createChapter(txt.ch2, 0, 'body'),
    createChapter(txt.refs, 0, 'back'),
    createChapter(txt.afterword, 0, 'back'),
  ] : [
    createChapter(SAMPLE_PREFACE, 0, 'front'),
    createChapter(SAMPLE_PART, 0, 'body'),
    createChapter(rep(SAMPLE_CH1), 0, 'body'),
    createChapter(rep(SAMPLE_CH2), 0, 'body'),
    createChapter(SAMPLE_REFS, 0, 'back'),
    createChapter(SAMPLE_AFTERWORD, 0, 'back'),
  ];
  const defaults = defaultInterior('tc');
  const interior = { ...defaults, layout, chapters, images, front: { ...defaults.front, halfTitle: true } };
  if (intl) {
    applyBookLanguage(interior, intl);
    if (!scriptTypography(intl).vertical) layout.direction = 'horizontal';
  }
  const numbers = chapterNumbers(interior, 1);
  const prepared = chapters.map((c) => prepareChapter(c, numbers.get(c.id) ?? 0, layout, images));
  let m: Measurer | undefined;
  try {
    await loadFonts(layout, prepared.map((p) => p.text).join('') + '目錄參考文獻序第一二三四五六七八九十章節編');
    await loadMathFonts();
    if (mine !== ticket) return;
    m = new Measurer(layout, size);
    const layouts = new Map<string, ChapterLayout>();
    for (const p of prepared) {
      const r = await paginateChapterAsync(p, m, layout, images, () => mine === ticket);
      if (!r || mine !== ticket) return;
      layouts.set(p.id, r);
    }
    const project = createProject('sample');
    Object.assign(project.content, { titleLine1: '版面的結構', titleConnector: '', titleLine2: '', subtitle: '書籍設計與學術論證', authorRole: '著', publisherZh: '全景印務示例出版社',
      authors: [{ id: 'a1', name: '王明遠', bio: '' }] });
    if (txt) Object.assign(project.content, { titleLine1: txt.ch1.split('\n')[0]!.replace(/^#\s*/, ''), subtitle: '' });
    const vol = composeVolume({ project, interior, volume: 0, chapters: prepared, layouts, startPage: 1, measurer: m });
    if (mine !== ticket) return;
    draw(layout, size, vol.pages);
    const leading = (layout.leading * layout.fontSize).toFixed(1);
    document.querySelector('#ds-spec')!.textContent = `${size.width} × ${size.height} mm · 正文 ${layout.fontSize} pt／行距 ${leading} pt · 天頭 ${layout.marginTop}、地腳 ${layout.marginBottom}、訂口 ${layout.marginInner}、切口 ${layout.marginOuter} mm · ${layout.columns === 2 ? '雙欄' : '單欄'} · ${meta?.status === 'v3' ? '3.0 新版' : '舊版樣式（待重新設計）'}`;
    status.textContent = `共 ${vol.pages.length} 頁${vol.warnings.length ? ' · ' + vol.warnings.length + ' 項排版提示' : ''}`;
    document.body.dataset.ready = '1';
  } catch (e) {
    status.textContent = '排版失敗：' + String(e);
    throw e;
  } finally {
    m?.destroy();
  }
}

function draw(layout: ReturnType<typeof layoutFor>, size: { width: number; height: number }, pages: ComposedPage[]) {
  const book = document.createElement('div');
  book.className = bookClass(layout) + ' ds-book';
  book.lang = bookLang(layout);
  book.dataset.template = id;
  for (const [k, v] of Object.entries(bookVars(layout, size))) book.style.setProperty(k, v);
  // 對頁：第 1 頁單獨（右頁），之後兩兩成對（左頁＋右頁）；直排書左右對調
  const vertical = layout.direction === 'vertical' || book.classList.contains('is-rtl');
  let spread: HTMLElement | undefined;
  pages.forEach((p, i) => {
    const leaf = document.createElement('figure');
    leaf.className = 'ds-leaf';
    leaf.dataset.kind = p.kind;
    leaf.dataset.index = String(i);
    leaf.innerHTML = pageHTML(p, i) + `<figcaption>${esc(kindLabel[p.kind] ?? p.kind)} · ${p.folio || '暗碼'}</figcaption>`;
    if (i % 2 === 1 || i === 0) {
      spread = document.createElement('div');
      spread.className = 'ds-spread' + (vertical ? ' is-rtl' : '');
      book.append(spread);
    }
    spread!.append(leaf);
  });
  out.replaceChildren(book);
  view();
}

view();
void render();
if (import.meta.hot) import.meta.hot.on('vite:afterUpdate', () => void render());
