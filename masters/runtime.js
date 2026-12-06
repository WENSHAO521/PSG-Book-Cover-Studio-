import '../src/styles/fonts.css';
import '../src/interior/interior.css';
import '../src/interior/masters/masters.css';
import '../src/interior/design/styles';
import './runtime.css';
import { CATALOG, PILOT, SERIES, SPECS, openingOf } from '../src/interior/masters';
import { createProject } from '../src/core/project';
import { createChapter, defaultInterior, layoutFor } from '../src/core/interior';
import { Measurer, bookClass, bookLang, bookVars, loadFonts, marginGrid, caseGrid, asymmetricGrid, modularGrid, baselineEnabled, paginateChapterAsync, prepareChapter } from '../src/interior/engine';
import { composeVolume, pageHTML } from '../src/interior/compose';
const app = document.querySelector('#app');
const query = new URLSearchParams(location.search);
const initial = CATALOG.find(c => c.id === query.get('master')) ?? CATALOG[0];
let selected = initial.id;
let ticket = 0;
const esc = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// A uniform fixture, not purported research or real data. All page numbers and placement
// are derived from the production engine, not from a second layout or manually typed folios.
const paragraph = '學術出版的核心在於清楚地組織論點、證據及來源，並維持讀者在跨頁閱讀時的連續性。不同出版類型對閱讀密度、圖表及注釋的需求各異。The evidence should remain readable and traceable across page breaks. 本段為排印校樣文字，不構成實證研究結論。';
const componentSample = [
    "::: 政策摘要 政策文本的層次\n此處為政策摘要的排印示例。\n:::",
    "::: 法條 法條原文\n此處為示例，並非現行法條。\n:::",
    "::: 判例 裁判要旨\n此處為虛構校樣，並非真實判例。\n:::",
    "::: 史料 文獻原文\n此處為史料排印示例。\n:::",
    "::: 校勘記 版本異文\n甲本與乙本的異文記錄示例。\n:::",
    "::: 學習目標\n- 辨識研究問題。\n- 評估研究證據。\n:::",
    "::: 作品著錄 圖錄條目\n材料、尺寸及館藏編號的排印示例。\n:::"
].join('\n\n');
const structuredSample = [
    "::: 政策矩陣 制度改革分析（校樣）\n| 問題 | 政策工具 | 實施機制 | 評估 |\n| --- | --- | --- | --- |\n| 示例一 | 資訊公開 | 跨部門協調 | 可追溯性 |\n:::",
    "::: 歷史年表 虛構紀年校樣\n| 年代 | 事件 | 來源 |\n| --- | --- | --- |\n| 示例甲 | 文獻事件的排印示例 | 原稿提供 |\n:::",
    "::: 異文表 虛構校勘校樣\n| 位置 | 甲本 | 乙本 | 校記 |\n| --- | --- | --- | --- |\n| 卷一 | 治 | 理 | 尚待考證 |\n:::"
].join('\n\n');
const recordsSample = [
    "::: 研究模型 假設路徑（排印校樣）\n| 假設 | 解釋變量 | 結果變量 | 預期方向 |\n| --- | --- | --- | --- |\n| H1 | 變量 X | 變量 Y | 正向 |\n| H2 | 變量 M | 變量 Y | 待檢驗 |\n:::",
    "::: 作品資料 虛構作品著錄校樣\n| 項目 | 著錄內容 |\n| --- | --- |\n| 作品名稱 | 校樣作品 |\n| 材質 | 作者提供 |\n| 尺寸 | 作者提供 |\n| 權利聲明 | 尚待確認 |\n:::",
    "::: 版本資料 虛構版本著錄校樣\n| 欄目 | 版本記錄 | 依據 |\n| --- | --- | --- |\n| 版本 | 校樣甲本 | 原稿記錄 |\n| 來源 | 作者提供 | 待核實 |\n:::"
].join('\n\n');
const diagramSample = "::: 研究路徑圖 假設關係（非實證結果） {#proof-model}\nnode | X | 1 | 1 | 解釋變量\nnode | M | 2 | 1 | 中介變量\nnode | Y | 3 | 1 | 結果變量\nedge | X | M | H1：待檢驗\nedge | M | Y | H2：待檢驗\n:::";
const plateSample = "::: 藝術圖版 虛構作品校樣 {#art-proof}\n![合成圖形，非館藏原作](proof-spread.svg)\n| 材質 | 示意圖形 |\n| 權利 | 僅供排印校樣 |\n:::\n\n::: 史料圖版 虛構影印與校記校樣 {#source-proof}\n![合成圖形，非史料原件](proof-spread.svg)\n| 版本 | 虛構資料 |\n| 校勘記 | 尚待考證 |\n:::";
const sample = [
    '# 出版設計與研究方法', '## 第一節　問題與分析框架',
    ...Array.from({ length: 8 }, () => paragraph),
    '::: 案例 排印校樣的證據追溯\n這段是側欄測試文字，展示同一份原稿中的案例資訊。\n:::',
    '### 研究資料與文獻', '> 引文校樣：圖表、引用及注釋的讀序應與正文保持一致。',
    '注釋的編號及版面位置由正式分頁引擎計算。[^sample]',
    '[^sample]: 本註僅供母版的排印效果審查。',
    '## 第二節　比較與討論',
    '| 樣例 | 示意數值 |\n| --- | ---: |\n| A | 12 |\n| B | 20 |',
    ...Array.from({ length: 12 }, () => paragraph), '正文完整性檢核。',
].join('\n\n');
app.innerHTML = `<div class="proof-layout">
  <aside class="proof-sidebar" aria-label="母版選擇">
    ${SERIES.map(series => '<section><h2>' + esc(series.name) + '</h2>' + CATALOG.filter(c => c.series === series.id).map(c => '<button type="button" data-master="' + c.id + '"><span>' + String(c.no).padStart(2, '0') + '</span>' + esc(c.name) + '<small>' + esc(c.en) + '</small></button>').join('') + '</section>').join('')}
  </aside>
  <section class="proof-main">
    <div class="proof-toolbar">
      <label><input type="checkbox" id="uniform"> 統一開本 170 × 240 mm</label>
      <label><input type="checkbox" id="mono"> 灰階</label>
      <label><input type="checkbox" id="nodeco"> 關閉插畫</label>
      <label><input type="checkbox" id="actual"> 原尺寸（100%）</label>
      <label><input type="checkbox" id="audit"> 全頁型驗收稿</label>
      <label for="proof-compare">對照母版</label><select id="proof-compare" aria-label="對照母版"><option value="">不對照</option>${SERIES.map(series => `<optgroup label="${esc(series.name)}">${CATALOG.filter(c => c.series === series.id).map(c => `<option value="${c.id}">${String(c.no).padStart(2, "0")} ${esc(c.name)} · ${esc(c.en)}</option>`).join("")}</optgroup>`).join("")}</select>
      <label for="proof-matrix">全量矩陣</label><select id="proof-matrix"><option value="">單款／雙款</option><option value="all">全部款式</option>${SERIES.map(series => `<option value="${series.id}">${esc(series.name)}（${CATALOG.filter(c => c.series === series.id).length} 款）</option>`).join("")}</select>
    </div>
    <div id="proof-summary"></div>
    <div id="proof-status" role="status" aria-live="polite"></div>
    <div class="proof-navigator"><label for="proof-focus">頁型篩選</label><select id="proof-focus"></select><span id="proof-count" role="status" aria-live="polite"></span></div>
    <div id="proof-output"></div>
  </section>
</div>`;
const output = document.querySelector('#proof-output');
const summary = document.querySelector('#proof-summary');
const status = document.querySelector('#proof-status');
const checked = (id) => (document.querySelector('#' + id)).checked;
const focus = document.querySelector('#proof-focus');
const count = document.querySelector('#proof-count');
const compare = document.querySelector('#proof-compare');
compare.value = CATALOG.some(c => c.id === query.get('compare')) ? query.get('compare') : '';
compare.addEventListener('change', () => void renderProof());
const matrix = document.querySelector('#proof-matrix');
const matrixQuery = query.get('matrix');
matrix.value = matrixQuery === 'all' || SERIES.some(c => c.id === matrixQuery) ? matrixQuery : '';
matrix.addEventListener('change', () => {
    if (matrix.value && focus.value === 'all')
        focus.value = 'opening';
    void renderProof();
});
let priorUniform;
let priorAudit;
function syncCompare() {
    const uniform = document.querySelector('#uniform');
    const audit = document.querySelector('#audit');
    compare.disabled = !!matrix.value;
    if (matrix.value) {
        if (priorAudit === undefined)
            priorAudit = audit.checked;
        audit.checked = true;
        audit.disabled = true;
    }
    else {
        if (priorAudit !== undefined)
            audit.checked = priorAudit;
        priorAudit = undefined;
        audit.disabled = false;
    }
    if (compare.value || matrix.value) {
        if (priorUniform === undefined)
            priorUniform = uniform.checked;
        uniform.checked = true;
        uniform.disabled = true;
    }
    else {
        if (priorUniform !== undefined)
            uniform.checked = priorUniform;
        priorUniform = undefined;
        uniform.disabled = false;
    }
}
const pageFilters = [
    ['all', '所有頁面'], ['opening', '章首／編首'], ['body', '普通正文'], ['toc', '目錄'],
    ['figure', '圖版'], ['table', '表格'], ['notes', '注釋'], ['front', '扉頁與版權頁'],
    ['index', '索引'], ['blank', '空白頁'], ['overflow', '溢出提示'],
];
for (const [value, label] of pageFilters)
    focus.add(new Option(label, value));
focus.value = pageFilters.some(([v]) => v === query.get('focus')) ? query.get('focus') : matrix.value ? 'opening' : 'all';
focus.addEventListener('change', applyFocus);
for (const id of ['uniform', 'mono', 'nodeco', 'actual', 'audit']) {
    const input = document.querySelector('#' + id);
    input.checked = query.has(id);
    input.addEventListener('change', () => {
        if (id === 'mono' || id === 'actual')
            applyView();
        else
            void renderProof();
    });
}
function applyView() {
    output.classList.toggle('proof-mono', checked('mono'));
    output.classList.toggle('proof-actual', checked('actual'));
}
/** Filter only already-composed leaves; preserve true indices and both leaves of
 * facing text / spread images. Never recompose for a display-only selection. */
function applyFocus() {
    const cards = Array.from(output.querySelectorAll('.proof-page'));
    const match = (card) => focus.value === 'all' || (card.dataset.proofTags ?? '').split(' ').includes(focus.value);
    let visible = 0, matched = 0;
    for (const card of cards) {
        const pair = card.parentElement?.classList.contains('proof-facing-spread') ? card.parentElement : undefined;
        const show = pair ? Array.from(pair.querySelectorAll('.proof-page')).some(match) : match(card);
        card.hidden = !show;
        if (pair)
            pair.hidden = !show;
        if (show)
            visible++;
        if (match(card))
            matched++;
    }
    for (const [value, label] of pageFilters) {
        const n = value === 'all' ? cards.length : cards.filter(c => (c.dataset.proofTags ?? '').split(' ').includes(value)).length;
        const option = Array.from(focus.options).find(o => o.value === value);
        option.textContent = label + '（' + n + '）';
    }
    for (const lane of output.querySelectorAll('.proof-lane')) {
        const leaves = Array.from(lane.querySelectorAll('.proof-page'));
        const n = leaves.filter(c => !c.hidden).length;
        let label = lane.querySelector('.proof-lane-count');
        if (!label) {
            label = document.createElement('p');
            label.className = 'proof-lane-count';
            lane.querySelector('.proof-lane-title')?.after(label);
        }
        label.textContent = '顯示 ' + n + ' / ' + leaves.length + ' 張' + (n ? '' : '；無此頁型');
    }
    count.textContent = cards.length ? ('顯示 ' + visible + ' / ' + cards.length + ' 張' + (visible > matched ? '（含完整對頁）' : '') + (matched === 0 ? '；此校樣沒有該頁型' : '')) : '';
}
function renderBook(layout, size, pages, target, representatives = false) {
    const book = document.createElement('div');
    book.className = bookClass(layout) + ' proof-book';
    book.lang = bookLang(layout);
    for (const [key, value] of Object.entries(bookVars(layout, size)))
        book.style.setProperty(key, value);
    // The proof displays real composed pages and their original indices. Hide only
    // title and copyright sheets to focus the review on the interior master.
    let spread;
    for (const [index, p] of pages.entries()) {
        if (!checked('audit') && ((p.kind === 'title' && !query.has('titles')) || p.kind === 'colophon' || p.kind === 'index' || p.kind === 'index-first'))
            continue;
        const card = document.createElement('section');
        card.className = 'proof-page';
        const label = document.createElement('div');
        label.className = 'proof-page-label';
        const kindLabel = { opening: '章首／編首', body: '正文', toc: '目錄', 'toc-first': '目錄', blank: '空白頁', title: '扉頁', colophon: '版權頁', index: '索引', 'index-first': '索引' };
        label.textContent = (p.noteContinuation ? '續注頁' : kindLabel[p.kind] ?? p.kind) + ' · ' + (p.folio || '不印頁碼') + ' · 第 ' + (index + 1) + ' 張 · ' + (p.recto ? '奇數物理頁' : '偶數物理頁') + (p.overflow ? ' · 溢出' : '');
        card.dataset.proofIndex = String(index);
        card.dataset.proofFolio = p.folio;
        card.dataset.proofKind = p.kind;
        card.append(label);
        card.insertAdjacentHTML('beforeend', pageHTML(p, index));
        const tags = [p.kind === 'toc-first' ? 'toc' : p.kind === 'index-first' ? 'index' : p.kind === 'title' || p.kind === 'colophon' ? 'front' : p.kind];
        if (card.querySelector('.ip-body .ip-fig') || p.spread)
            tags.push('figure');
        if (card.querySelector('.ip-body .ip-tbl'))
            tags.push('table');
        if (p.notes.length || p.noteContinuation || card.querySelector('.ip-note'))
            tags.push('notes');
        if (p.overflow)
            tags.push('overflow');
        card.dataset.proofTags = tags.join(' ');
        if ((p.facing === 'source' && pages[index + 1]?.facing === 'translation') || (p.spread === 'left' && pages[index + 1]?.spread === 'right')) {
            spread = document.createElement('section');
            spread.className = 'proof-facing-spread';
            spread.setAttribute('aria-label', p.spread ? '跨頁圖片' : '原文與譯文對頁');
            book.append(spread);
            spread.append(card);
        }
        else if ((p.facing === 'translation' || p.spread === 'right') && spread) {
            spread.append(card);
            spread = undefined;
        }
        else {
            spread = undefined;
            book.append(card);
        }
    }
    if (representatives) {
        // Select actual composed leaves, not a separate thumbnail layout.
        // A leaf may represent several categories; retain its physical index once.
        const cards = Array.from(book.querySelectorAll('.proof-page'));
        const keep = new Set();
        for (const [tag] of pageFilters) {
            if (tag === 'all')
                continue;
            const first = cards.find(card => (card.dataset.proofTags ?? '').split(' ').includes(tag));
            if (first) {
                keep.add(first);
                if (first.parentElement?.classList.contains('proof-facing-spread')) {
                    for (const partner of first.parentElement.querySelectorAll('.proof-page'))
                        keep.add(partner);
                }
            }
        }
        for (const card of cards)
            if (!keep.has(card))
                card.remove();
        for (const pair of book.querySelectorAll('.proof-facing-spread'))
            if (!pair.children.length)
                pair.remove();
    }
    target.replaceChildren(book);
}
async function renderProof() {
    const current = ++ticket;
    delete output.dataset.master;
    delete document.body.dataset.ready;
    syncCompare();
    const primary = CATALOG.find(c => c.id === selected);
    const matrixActive = !!matrix.value;
    const secondary = matrixActive ? undefined : CATALOG.find(c => c.id === compare.value);
    const comparing = !!secondary || matrixActive;
    const masters = matrixActive ? CATALOG.filter(c => matrix.value === 'all' || c.series === matrix.value) : secondary ? [primary, secondary] : [primary];
    output.classList.toggle('proof-comparing', !!secondary);
    output.classList.toggle('proof-matrix', matrixActive);
    delete output.dataset.compare;
    delete output.dataset.matrix;
    delete output.dataset.matrixCount;
    delete output.dataset.matrixErrors;
    summary.replaceChildren();
    output.replaceChildren();
    applyFocus();
    status.textContent = '正在使用正式組版引擎生成校樣…';
    const panes = [];
    const reports = [];
    let errors = 0;
    if (matrixActive) {
        const note = document.createElement('p');
        note.className = 'proof-comparison-note';
        note.textContent = '全量矩陣：同一全頁型驗收稿、170 × 240 mm、同縮放。每種頁型選第一張實際組版頁，保留原頁碼；完整稿件請開啟單款校樣。';
        summary.append(note);
        applyView();
    }
    for (const master of masters) {
        if (current !== ticket)
            return;
        if (matrixActive)
            status.textContent = '生成校樣 ' + (panes.length + 1) + ' / ' + masters.length + ' · ' + master.name;
        const spec = SPECS[master.id];
        if (!spec) {
            status.textContent = '缺少母版規格';
            return;
        }
        document.querySelectorAll('[data-master]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.master === selected)));
        const size = checked('uniform') ? { width: 170, height: 240 } : { width: spec.trim[0], height: spec.trim[1] };
        const layout = layoutFor(master.id, 'tc');
        if (checked('nodeco'))
            layout.art = { mode: 'off', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' };
        const artSlot = openingOf(master.id)?.art;
        const medium = artSlot ? '公版館藏圖版（可換）' : '純排印構成';
        const asym = asymmetricGrid(layout, size);
        const modular = modularGrid(layout, size);
        const gridLabel = modular?.ok ? '十二軌道（8＋4）' : modular ? '等寬雙欄（開本不足）' : asym?.ok ? '7:5 不等寬雙欄' : asym ? '等寬雙欄（開本不足）' : layout.columns + ' 個正文流欄';
        const description = document.createElement('section');
        description.className = 'proof-master-description';
        description.innerHTML = '<h2>' + esc(master.name) + ' · ' + esc(master.en) + '</h2><p>' + size.width + ' × ' + size.height + ' mm · ' + esc(gridLabel) + (baselineEnabled(layout) ? ' · 行盒網格試作' : '') + ' · ' + esc(medium) + '</p><p class="proof-intent">美術規劃：' + esc(master.concept) + (spec.cols === 'side' ? (marginGrid(layout, size)?.ok ? '；切口旁註已接入（長注使用獨立續注頁）' : '；目前開本採頁下注') : spec.cols === 'aside' ? (caseGrid(layout, size)?.ok ? '；案例側欄已接入（長區塊保留正文）' : '；目前開本採正文案例') : '') + '</p>';
        if (!matrixActive)
            summary.append(description);
        const parallelSample = '\n\n::: parallel\nComparative research requires the evidence and interpretation to be clearly distinguished.\n::: translation\n比較研究應明確區分證據與解釋。\n:::\n\n::: parallel\nA parallel edition preserves the order of the original and translated texts.\n::: translation\n對照版本保留原文與譯文的閱讀順序。\n:::';
        const facingSample = '\n\n::: facing\nA facing-page edition presents the original text and its translation on separate leaves.\n::: translation\n對頁版本在左右兩張頁面分別呈現原文與譯文。\n:::';
        const useSpread = !comparing && PILOT.spread.includes(master.id);
        const proofSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="800"><rect width="2400" height="800" fill="#e9e1d0"/><path d="M0 600Q600 100 1200 400T2400 200V800H0Z" fill="#426d82"/><path d="M0 400Q600 700 1200 400T2400 600" fill="none" stroke="#a77c48" stroke-width="18"/></svg>';
        const images = (useSpread || checked('audit') || query.has('components')) ? [{ id: 'proof-spread', name: 'proof-spread.svg', src: 'data:image/svg+xml,' + encodeURIComponent(proofSvg), width: 2400, height: 800 }] : [];
        const spreadSample = '\n\n![跨頁裁切幾何示意（非館藏藝術原圖）](proof-spread.svg){spread=true}';
        const auditSample = checked('audit') ? '\n\n## 圖版與索引校樣\n\n[[制度]]與[[出版]]為索引測試詞。\n\n![統一圖版（合成圖形，非實證資料）](proof-spread.svg){width=75%}\n\n圖版後正文完整性檢核。' : '';
        const chapter = createChapter(sample + auditSample + (query.has('components') ? '\n\n' + componentSample + '\n\n' + structuredSample + '\n\n' + recordsSample + '\n\n' + diagramSample + '\n\n' + plateSample : '') + (!comparing && PILOT.facing.includes(master.id) ? parallelSample + facingSample : '') + (useSpread ? spreadSample : ''), 0, 'body');
        const defaults = defaultInterior('tc');
        const interior = { ...defaults, layout, chapters: [chapter], images, front: { ...defaults.front, ...(query.has('titles') || checked('audit') ? { halfTitle: true, seriesTitle: '學術出版校樣叢書' } : {}) } };
        const prepared = prepareChapter(chapter, 1, layout, images);
        let measurer;
        try {
            await loadFonts(layout, prepared.text);
            if (current !== ticket)
                return;
            measurer = new Measurer(layout, size);
            const result = await paginateChapterAsync(prepared, measurer, layout, images, () => current === ticket);
            if (!result || current !== ticket)
                return;
            const volume = composeVolume({ project: createProject('blank'), interior, volume: 0, chapters: [prepared], layouts: new Map([[chapter.id, result]]), startPage: 1, measurer, ...(checked('audit') ? { index: { include: true, refs: [] } } : {}) });
            if (current !== ticket)
                return;
            const pane = document.createElement('section');
            pane.className = 'proof-lane';
            pane.dataset.proofMaster = master.id;
            pane.dataset.trim = size.width + 'x' + size.height;
            pane.dataset.fixture = comparing ? 'shared' : master.id;
            const content = document.createElement('div');
            content.className = 'proof-lane-content';
            renderBook(layout, size, volume.pages, content, matrixActive);
            const title = document.createElement('h3');
            title.className = 'proof-lane-title';
            title.textContent = master.name + ' · ' + master.en + ' · ' + volume.pages.length + ' 張';
            pane.dataset.totalPages = String(volume.pages.length);
            pane.dataset.warnings = String(volume.warnings.length);
            pane.append(title, content);
            if (matrixActive) {
                const open = document.createElement('button');
                open.type = 'button';
                open.className = 'proof-open-single';
                open.dataset.openMaster = master.id;
                open.textContent = '查看完整校樣';
                title.after(open);
            }
            panes.push(pane);
            reports.push(master.name + '：' + volume.pages.length + ' 張（含未顯示書前頁），' + volume.warnings.length + ' 項排版提示');
            if (volume.warnings.length) {
                const notes = document.createElement('details');
                const label = document.createElement('summary');
                label.textContent = '查看排版提示';
                const list = document.createElement('ul');
                for (const warning of volume.warnings) {
                    const item = document.createElement('li');
                    item.textContent = warning;
                    list.append(item);
                }
                notes.append(label, list);
                pane.append(notes);
            }
            if (matrixActive) {
                output.append(pane);
                applyFocus();
            }
        }
        catch (error) {
            if (current !== ticket)
                return;
            if (!matrixActive) {
                status.textContent = '校樣生成失敗：' + String(error);
                return;
            }
            errors++;
            const failed = document.createElement('section');
            failed.className = 'proof-lane proof-error';
            failed.dataset.proofMaster = master.id;
            failed.dataset.error = 'true';
            const title = document.createElement('h3');
            title.textContent = master.name + ' · 校樣生成失敗';
            const reason = document.createElement('p');
            reason.textContent = String(error);
            failed.append(title, reason);
            panes.push(failed);
            output.append(failed);
        }
        finally {
            measurer?.destroy();
        }
    }
    if (current !== ticket)
        return;
    if (secondary) {
        const note = document.createElement('p');
        note.className = 'proof-comparison-note';
        note.textContent = '同稿 · 170 × 240 mm · 同縮放；專項跨頁素材不加入對照稿。各自實際分頁，不作逐頁內容對齊。';
        summary.prepend(note);
    }
    if (!matrixActive)
        output.replaceChildren(...panes);
    applyView();
    applyFocus();
    status.textContent = matrixActive ? '全量校樣完成 · ' + (panes.length - errors) + ' / ' + masters.length + ' 款 · ' + errors + ' 款生成失敗；各款保留實際總頁數及提示。' : '正式組版完成 · ' + reports.join('；');
    output.dataset.master = primary.id;
    if (matrixActive) {
        output.dataset.matrix = matrix.value;
        output.dataset.matrixCount = String(panes.length);
        output.dataset.matrixErrors = String(errors);
    }
    if (secondary)
        output.dataset.compare = secondary.id;
    document.body.dataset.ready = '1';
}
app.addEventListener('click', event => {
    const open = event.target.closest('button[data-open-master]');
    if (open?.dataset.openMaster) {
        selected = open.dataset.openMaster;
        matrix.value = '';
        compare.value = '';
        focus.value = 'all';
        void renderProof();
        return;
    }
    const button = event.target.closest('button[data-master]');
    if (!button?.dataset.master)
        return;
    selected = button.dataset.master;
    if (matrix.value) {
        matrix.value = '';
        compare.value = '';
        focus.value = 'all';
    }
    delete output.dataset.master;
    delete document.body.dataset.ready;
    void renderProof();
});
void renderProof();
