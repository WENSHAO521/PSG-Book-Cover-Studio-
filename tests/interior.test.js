import { describe, expect, it } from 'vitest';
import { chapterTitle, defaultInterior, findImage, guessKind, specialChapterRole, createChapter, imageKey, isUnnumbered, parseInterior, splitMarkdown, splitOwnNumber, wordCount } from '../src/core/interior';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { parseChapter, parseInline, runsText } from '../src/interior/markdown';
import { blockHTML, cnNumber, headingLabel, roman, sliceRuns, tableColumnWidths, tableFontPt, unitCount } from '../src/interior/render';
import { chapterNumbers, volumeChapters } from '../src/interior/useTypeset';
describe('markdown chapters', () => {
    it('splits a file into chapters at each level-one heading, ignoring code fences and front matter', () => {
        const md = '---\ntitle: x\n---\n前置文字\n\n# 序\n\n內容\n\n```\n# 不是標題\n```\n\n# 第一章 開端\n\n正文';
        const parts = splitMarkdown(md);
        expect(parts).toHaveLength(2);
        expect(chapterTitle(parts[0])).toBe('序');
        expect(parts[0]).toContain('前置文字');
        expect(parts[0]).toContain('# 不是標題');
        expect(chapterTitle(parts[1])).toBe('第一章 開端');
    });
    it('uses the file name when there is no heading', () => {
        expect(chapterTitle(splitMarkdown('只有正文', '後記')[0])).toBe('後記');
    });
    it('guesses front and back matter from the title', () => {
        expect(guessKind('前言')).toBe('front');
        expect(guessKind('自序')).toBe('front');
        expect(guessKind('参考文献')).toBe('back');
        expect(guessKind('附錄一')).toBe('back');
        expect(guessKind('第一章 緒論')).toBe('body');
    });
    it('keeps the author’s own chapter number and skips numbering for introductions', () => {
        expect(splitOwnNumber('第一章 文献概述')).toEqual({ label: '第一章', title: '文献概述' });
        expect(splitOwnNumber('Chapter 3: Methods')).toEqual({ label: 'Chapter 3', title: 'Methods' });
        expect(splitOwnNumber('第一章')).toBeNull();
        expect(isUnnumbered('绪论')).toBe(true);
        expect(isUnnumbered('绪论与方法')).toBe(false);
    });
    it('counts CJK characters and Latin words', () => {
        expect(wordCount('# 標題\n\n中文 **粗體** and some words.[^1]\n\n[^1]: 注')).toBe(2 + 2 + 2 + 3 + 1);
    });
});
describe('markdown blocks', () => {
    const md = `# 第一章 轉化鏈

> 題詞一句。

## 問題的提出

第一段，含注釋[^1]與*強調*，
換行接續。

![示意圖](images/Fig-1.PNG){width=60%}

表 1 指標

| 環節 | 指標 |
| :--- | ---: |
| 目標 | 量化 |
| 資源 | 投入 |

- 甲
  - 乙
1. 一
2. 二

***

<!-- pagebreak -->

[^1]: 注釋內容。
`;
    const ch = parseChapter(md);
    it('reads the title, epigraph and headings', () => {
        expect(ch.titleText).toBe('第一章 轉化鏈');
        expect(ch.blocks[0]).toMatchObject({ type: 'para', role: 'epigraph' });
        expect(ch.blocks[1]).toMatchObject({ type: 'heading', level: 2 });
    });
    it('keeps a single Enter as a line break and parses inline marks and footnotes', () => {
        const p = ch.blocks[2];
        expect(p.type).toBe('para');
        if (p.type !== 'para')
            return;
        expect(p.runs.filter((r) => r.br)).toHaveLength(1);
        expect(p.runs.filter((r) => !r.br).map((r) => r.t).join('')).toBe('第一段，含注釋與強調，換行接續。');
        expect(p.runs.some((r) => r.fn === '1')).toBe(true);
        expect(p.runs.some((r) => r.i && r.t === '強調')).toBe(true);
        expect(runsText(ch.notes.get('1'))).toBe('注釋內容。');
    });
    it('reads figures with width, tables with captions and alignment, lists, rules and page breaks', () => {
        const types = ch.blocks.map((b) => b.type);
        expect(types).toEqual(['para', 'heading', 'para', 'figure', 'table', 'para', 'para', 'para', 'para', 'rule', 'pagebreak']);
        expect(ch.blocks[3]).toMatchObject({ type: 'figure', src: 'images/Fig-1.PNG', width: 60 });
        const t = ch.blocks[4];
        if (t.type !== 'table')
            throw new Error('not a table');
        expect(runsText(t.caption)).toBe('指標');
        expect(t.align).toEqual(['left', 'right']);
        expect(t.rows).toHaveLength(2);
        expect(ch.blocks.slice(5, 9).map((b) => (b.type === 'para' ? [b.marker, b.depth] : null))).toEqual([['•', 0], ['◦', 1], ['1.', 0], ['2.', 0]]);
    });
    it('turns each extra blank line into an empty line, also inside ::: right', () => {
        const c = parseChapter('# t\n\n正文。\n\n::: right\n\n\n宋成文　吳夢舟\n\n\n\n2026年10月\n:::\n\n下一段\n第二行');
        expect(c.blocks.map((b) => (b.type === 'para' ? b.role ?? '' : b.type))).toEqual(['', 'blank', 'right', 'blank', 'blank', 'right', '']);
        const last = c.blocks[6];
        expect(last.type === 'para' && last.runs.some((r) => r.br)).toBe(true);
        // 章首、區塊結尾的空行不留白
        expect(parseChapter('# t\n\n\n\n正文\n\n\n').blocks).toHaveLength(1);
    });
    it('keeps epigraphs and box headers across extra blank lines', () => {
        const e = parseChapter('# t\n\n> 第一段\n>\n>\n> 第二段\n\n正文');
        expect(e.blocks.map((b) => (b.type === 'para' ? b.role ?? '' : b.type))).toEqual(['epigraph', 'blank', 'epigraph', '']);
        const t = parseChapter('# t\n\n::: 定理 中值定理\n\n\n內容。\n\n\n第二段。\n\n\n:::');
        const paras = t.blocks.filter((b) => b.type === 'para');
        expect(paras.map((b) => (b.type === 'para' ? [b.role ?? '', !!b.box?.first, !!b.box?.last, !!b.box?.title] : null))).toEqual([['', true, false, true], ['blank', false, false, false], ['', false, true, false]]);
    });
    it('treats a paragraph starting with 表 as text unless it looks like a caption', () => {
        const c = parseChapter('# t\n\n表明了一個觀點。\n\n| a | b |\n| - | - |\n| 1 | 2 |');
        expect(c.blocks[0]).toMatchObject({ type: 'para' });
        expect(c.blocks[1]).toMatchObject({ type: 'table' });
    });
    it('supports inline notes, links, sup and escapes', () => {
        const ctx = { notes: new Map(), inlineCount: { n: 0 } };
        const runs = parseInline('見[連結](http://x)^[行內注] 與 H~2~O、x^2^、\\*不是強調\\*', ctx);
        expect(runsText(runs)).toBe('見連結 與 H2O、x2、*不是強調*');
        expect(ctx.notes.size).toBe(1);
        expect(runs.find((r) => r.sub)?.t).toBe('2');
    });
});
describe('rendering helpers', () => {
    it('writes Chinese and Roman numerals', () => {
        expect([1, 10, 11, 20, 21, 105, 110].map(cnNumber)).toEqual(['一', '十', '十一', '二十', '二十一', '一百零五', '一百一十']);
        expect([1, 4, 9, 14, 40].map(roman)).toEqual(['i', 'iv', 'ix', 'xiv', 'xl']);
    });
    it('numbers headings in the Chinese or decimal style', () => {
        expect(headingLabel(3, [2], 2, 'cn', 'tc')).toBe('第二節');
        expect(headingLabel(3, [2, 1], 3, 'cn', 'sc')).toBe('一、');
        expect(headingLabel(3, [2, 1, 4], 4, 'cn', 'sc')).toBe('（四）');
        expect(headingLabel(3, [2, 1], 3, 'en', 'sc')).toBe('3.2.1');
    });
    it('slices runs by character, keeping footnote markers atomic', () => {
        const runs = parseInline('甲乙**丙丁**[^a]戊');
        expect(unitCount(runs)).toBe(6);
        expect(runsText(sliceRuns(runs, 1, 3))).toBe('乙丙');
        expect(sliceRuns(runs, 4, 5)[0]?.fn).toBe('a');
    });
    it('escapes text and marks continued paragraphs and tables', () => {
        const ctx = { images: [], script: 'tc', en: false, label: () => '①' };
        const p = parseChapter('# t\n\n<script>x</script>a<b>粗</b>').blocks[0];
        expect(blockHTML(p, ctx)).not.toContain('<script>');
        expect(blockHTML(p, ctx, 1, Infinity, true)).toContain('ip-cont');
        const t = parseChapter('# t\n\n| a |\n| - |\n| 1 |\n| 2 |').blocks[0];
        if (t.type === 'table')
            t.label = '表 1-1';
        expect(blockHTML(t, ctx, 1, 2, true)).toContain('表 1-1（續）');
        const fig = parseChapter('# t\n\n![說明](missing.png)').blocks[0];
        expect(blockHTML(fig, ctx)).toContain('缺圖');
    });
});
describe('interior data', () => {
    it('matches images by file name regardless of folder and case', () => {
        const images = [{ id: '1', name: 'Fig-1.png', src: '', width: 1, height: 1 }];
        expect(imageKey('./images/FIG-1.png?x=1')).toBe('fig-1.png');
        expect(findImage(images, 'images/fig-1.PNG')?.id).toBe('1');
        expect(findImage(images, 'fig-1')?.id).toBe('1');
        expect(findImage(images, 'fig-2.png')).toBeUndefined();
    });
    it('survives a project file round trip and drops invalid values', () => {
        const p = createProject('sample');
        p.volumes.push({ ...p.volumes[0], id: 'v2' });
        const it = defaultInterior('tc');
        it.chapters.push({ id: 'c1', kind: 'body', volume: 1, md: '# 一' });
        it.images.push({ id: 'i1', name: 'a.png', src: 'data:image/png;base64,AAAA', width: 10, height: 10 });
        it.paging.v2 = { startPage: null };
        it.layout.columns = 2;
        p.interior = it;
        const back = parseProject(serializeProject(p));
        expect(back.interior).toEqual(it);
        const bad = parseInterior({ layout: { fontSize: 99, template: 'nope', columns: 3 }, chapters: [{ md: 'x', volume: 7 }], images: [{ src: 'javascript:alert(1)' }] }, 'sc', 2);
        expect(bad.layout.template).toBe('psg-cn-gb');
        expect(bad.layout.fontSize).toBe(10);
        expect(bad.chapters[0].volume).toBe(1);
        expect(bad.images).toHaveLength(0);
        expect(parseProject(serializeProject(createProject('blank'))).interior).toBeUndefined();
    });
    it('orders chapters by kind within a volume and numbers body chapters across volumes', () => {
        const it = defaultInterior();
        const add = (id, kind, volume, title) => it.chapters.push({ id, kind, volume, md: `# ${title}` });
        add('a', 'back', 0, '後記');
        add('b', 'body', 0, '緒論');
        add('c', 'body', 0, '甲');
        add('d', 'front', 0, '序');
        add('e', 'body', 1, '乙');
        expect(volumeChapters(it, 0).map((c) => c.id)).toEqual(['d', 'b', 'c', 'a']);
        const n = chapterNumbers(it, 2);
        expect([n.get('b'), n.get('c'), n.get('e')]).toEqual([undefined, 1, 2]);
    });
});
describe('find, replace and page jump', () => {
    it('finds plain text with escaping, case options and regex groups', async () => {
        const { findPattern, countMatches, replaceMatches, matchContext } = await import('../src/core/interior');
        const plain = findPattern('a.b', { matchCase: false, regex: false });
        expect(countMatches('a.b A.B axb', plain)).toBe(2);
        expect(replaceMatches('a.b A.B', plain, '$1', false)).toBe('$1 $1');
        const cased = findPattern('a.b', { matchCase: true, regex: false });
        expect(countMatches('a.b A.B', cased)).toBe(1);
        const rx = findPattern('(\\d+)年', { matchCase: false, regex: true });
        expect(replaceMatches('2024年與2025年', rx, '$1 年', true)).toBe('2024 年與2025 年');
        expect(findPattern('a*', { matchCase: false, regex: true })).toBeNull();
        expect(findPattern('(', { matchCase: false, regex: true })).toBeNull();
        expect(matchContext('前文前文關鍵詞後文', findPattern('關鍵詞', { matchCase: false, regex: false }))[0]).toEqual({ before: '前文前文', match: '關鍵詞', after: '後文' });
    });
    it('jumps by printed folio first, then by sheet number', async () => {
        const { findPageIndex } = await import('../src/interior/compose');
        const pages = ['', 'ii', 'iii', '1', '2', '3'].map((folio) => ({ folio }));
        expect(findPageIndex(pages, 'iii')).toBe(2);
        expect(findPageIndex(pages, '2')).toBe(4);
        expect(findPageIndex(pages, '第 3 頁')).toBe(5);
        expect(findPageIndex(pages, '#2')).toBe(1);
        expect(findPageIndex(pages, '6')).toBe(5);
        expect(findPageIndex(pages, '99')).toBe(-1);
    });
});
describe('review fixes', () => {
    it('rejects image data URLs with anything after the base64 payload', () => {
        const it = parseInterior({ images: [
                { id: 'a', name: 'a.png', src: 'data:image/png;base64,AAAA" onerror="alert(1)', width: 1, height: 1 },
                { id: 'b', name: 'b.png', src: 'data:image/png;base64,AAAA', width: 1, height: 1 },
            ] }, 'sc', 1);
        expect(it.images.map((i) => i.id)).toEqual(['b']);
    });
    it('keeps footnote-like lines inside code fences', () => {
        const c = parseChapter('# t\n\n正文[^1]\n\n```\n[^1]: literal\n```\n\n[^1]: 真注釋');
        const code = c.blocks.find((b) => b.type === 'code');
        expect(code && code.type === 'code' ? code.lines : []).toEqual(['[^1]: literal']);
        expect(runsText(c.notes.get('1'))).toBe('真注釋');
    });
    it('drops note markers from a repeated table header on continuation pages', () => {
        const t = parseChapter('# t\n\n| 項目[^h] |\n| - |\n| 1 |\n| 2 |\n\n[^h]: 注').blocks[0];
        const ctx = { images: [], script: 'tc', en: false, label: () => '①' };
        expect(blockHTML(t, ctx, 0, 1)).toContain('ip-fnref');
        expect(blockHTML(t, ctx, 1, 2, true)).not.toContain('ip-fnref');
    });
    it('keeps chapters with their volume when volumes are added, moved or removed', async () => {
        const { remapChapterVolumes } = await import('../src/core/interior');
        const p = createProject('sample');
        p.volumes = ['a', 'b', 'c'].map((id) => ({ ...p.volumes[0], id }));
        const it = defaultInterior();
        it.chapters = [0, 1, 2].map((v) => ({ id: `c${v}`, kind: 'body', volume: v, md: '# x' }));
        p.interior = it;
        let before = p.volumes.map((v) => v.id);
        p.volumes = [p.volumes[2], p.volumes[0], p.volumes[1]];
        remapChapterVolumes(p, before);
        expect(it.chapters.map((c) => c.volume)).toEqual([1, 2, 0]);
        before = p.volumes.map((v) => v.id);
        p.volumes.splice(1, 1); // 刪掉 a
        remapChapterVolumes(p, before);
        expect(it.chapters.map((c) => c.volume)).toEqual([0, 1, 0]);
    });
});
describe('body tables', () => {
    const table = (md) => {
        const b = parseChapter(md).blocks.find((x) => x.type === 'table');
        if (b?.type !== 'table')
            throw new Error('no table');
        return b;
    };
    const md = '| 地區 | 年份 | 說明 |\n| --- | --- | --- |\n| 北京 | 2020 | 城鄉居民基本養老保險覆蓋率持續提升，財政補助標準逐年提高 |\n| 黑龍江省 | 2021 | 恢復增長 |';
    const ctx = { images: [], script: 'tc', en: false, label: () => '' };
    it('sets table text one size below the body (0.86×), never below 7.5pt', () => {
        expect(tableFontPt(10.5)).toBeCloseTo(9.03);
        expect(tableFontPt(12)).toBeCloseTo(10.32);
        expect(tableFontPt(8)).toBe(7.5);
    });
    it('turns 注／資料來源 paragraphs right after a table into table notes under the last slice', () => {
        const b = table(`${md}\n\n資料來源：國家統計局。\n\n注：2021 年起口徑調整。\n\n下一段正文。`);
        expect(b.note?.map((n) => n.map((r) => r.t).join(''))).toEqual(['資料來源：國家統計局。', '注：2021 年起口徑調整。']);
        const blocks = parseChapter(`${md}\n\n資料來源：國家統計局。\n\n下一段正文。`).blocks;
        expect(blocks.map((x) => x.type)).toEqual(['table', 'para']);
        expect(blockHTML(b, ctx)).toContain('<div class="ip-tnote"><p>資料來源：國家統計局。</p>');
        expect(blockHTML(b, ctx, 0, 1)).not.toContain('ip-tnote');
        // 不是緊接在表格後面的「注：」照常是正文
        expect(parseChapter('正文。\n\n注：說明。').blocks[0]?.type).toBe('para');
    });
    it('turns every number in a vertical table sideways, so years and decimals match', () => {
        const b = table('| 年份 | 值 |\n| --- | --- |\n| 2021 | 12.35 |\n| 合計 | 共 2021 項 |');
        const html = blockHTML(b, { ...ctx, vertical: true });
        expect(html).toContain('<td class="ip-nw ip-num"><span class="ip-up">2021</span></td>');
        expect(html).not.toContain('ip-num"><span>共');
        expect(html).toMatch(/<td class="ip-nw">共 ?<span class="ip-up">2021<\/span>/);
    });
    it('keeps short columns on one line and gives the long column the rest', () => {
        const b = table(md);
        const { short, longMin } = tableColumnWidths(b, 40);
        expect(short[0]).toBe(4);
        expect(short[1]).toBeCloseTo(2.2);
        expect(short[2]).toBeNull();
        expect(longMin).toBe(8);
        const html = blockHTML(b, { ...ctx, tableMeasure: 40 });
        expect(html).toContain('<td class="ip-nw">黑龍江省</td>');
        expect(html).toContain('min-inline-size:8.05em');
    });
    it('halves the widest Chinese short column when the table is too wide, but keeps two characters a line', () => {
        const b = table(md);
        const { short, longMin } = tableColumnWidths(b, 9);
        expect(short[0]).toBe(2);
        expect(short[1]).toBeCloseTo(2.2); // 數字不會從中間斷，不縮
        expect(longMin).toBe(0);
        const html = blockHTML(b, { ...ctx, tableMeasure: 9 });
        expect(html).toContain('<td><div class="ip-cm" style="min-inline-size:2.05em">黑龍江省</div></td>');
        expect(html).toContain('<td class="ip-nw">北京</td>');
    });
    it('lets short Latin phrases wrap at spaces when the table is too wide', () => {
        const b = table('| A | B | C | D | E |\n| --- | --- | --- | --- | --- |\n| Very high | Very high | Very high | Very high | Very high |');
        const { short } = tableColumnWidths(b, 20);
        expect(short.every((t) => t != null && t <= 3)).toBe(true);
        expect(blockHTML(b, { ...ctx, tableMeasure: 20 })).not.toContain('<td class="ip-nw">');
    });
});
describe('對齊區塊', () => {
    it('::: right 裡的段落靠右，::: center 置中，區塊外不受影響', () => {
        const md = '# 前言\n\n正文。\n\n::: right\n宋成文　吴梦舟\n\n2026年10月\n:::\n\n::: {.center}\n置中\n:::\n\n後文。';
        const { blocks } = parseChapter(md);
        const roles = blocks.map((b) => (b.type === 'para' ? `${runsText(b.runs)}:${b.role ?? ''}` : b.type));
        expect(roles).toEqual(['正文。:', '宋成文　吴梦舟:right', '2026年10月:right', '置中:center', '後文。:']);
    });
});
describe('稿件自編表號', () => {
    it('認得「表结-1」，自編表號的章裡無表題的表格不自動編號', () => {
        const md = '# 結語\n\n表结-1　各章斷點\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n> | c | d |\n> |---|---|\n> | 3 | 4 |\n';
        const tables = parseChapter(md).blocks.filter((b) => b.type === 'table');
        expect(tables.map((t) => (t.type === 'table' ? [t.own, runsText(t.caption)] : null))).toEqual([['表结-1', '各章斷點'], ['', '']]);
    });
});
describe('對齊區塊邊界', () => {
    it('區塊裡的 --- 不當 front matter，程式碼裡的 ::: 不當結尾', () => {
        const a = parseChapter('# 序\n\n::: center\n---\n作者: 甲\n---\n:::').blocks;
        expect(a.some((b) => (b.type === 'para' || b.type === 'heading') && runsText(b.runs).includes('作者'))).toBe(true);
        const b = parseChapter('# 序\n\n::: right\n```\n:::\n```\n\n署名\n:::\n\n後文').blocks;
        expect(b.map((x) => (x.type === 'para' ? `${runsText(x.runs)}:${x.role ?? ''}` : x.type))).toEqual(['code', '署名:right', '後文:']);
        const c = parseChapter('# 序\n\n::: right\n<!--\n```\n-->\n署名\n:::\n\n後文').blocks;
        expect(c.map((x) => (x.type === 'para' ? `${runsText(x.runs)}:${x.role ?? ''}` : x.type))).toEqual(['署名:right', '後文:']);
    });
});
describe('R6 special matter identity', () => {
    it('recognizes explicit headings but not ordinary words with similar prefixes', () => {
        expect(specialChapterRole('序言：研究背景')).toBe('foreword');
        expect(specialChapterRole('序列分析')).toBeUndefined();
        expect(specialChapterRole('绪论与方法')).toBeUndefined();
        expect(specialChapterRole('Introduction: Scope')).toBe('introduction');
        expect(specialChapterRole('附錄一')).toBe('appendix');
        expect(specialChapterRole('Acknowledgements')).toBe('acknowledgements');
        expect(guessKind('導論：研究問題')).toBe('body');
        expect(guessKind('結語')).toBe('body');
        expect(guessKind('跋文')).toBe('back');
        expect(guessKind('獻詞')).toBe('front');
        expect(isUnnumbered('結論：制度研究')).toBe(true);
        expect(isUnnumbered('第一章 導論')).toBe(false);
    });
    it('respects explicit placement and preserves it on project round trip', () => {
        const p = createProject('sample'), it = defaultInterior('tc');
        it.chapters = [createChapter('# 導論', 0, 'front'), createChapter('# 致謝', 0, 'back'), createChapter('# 序列分析', 0)];
        p.interior = it;
        expect(parseProject(serializeProject(p)).interior?.chapters.map(c => c.kind)).toEqual(['front', 'back', 'body']);
    });
});
describe('part folios in contents', () => {
    it('preserves independent explicit settings without changing older project defaults', () => {
        const p = createProject('blank');
        p.interior = defaultInterior('tc');
        expect(p.interior.front.tocPartFolio).toBeUndefined();
        expect(p.interior.front.setTocPartFolio).toBeUndefined();
        p.interior.front.tocPartFolio = false;
        p.interior.front.setTocPartFolio = true;
        const restored = parseProject(serializeProject(p));
        expect(restored.interior?.front.tocPartFolio).toBe(false);
        expect(restored.interior?.front.setTocPartFolio).toBe(true);
        p.interior.front.tocPartFolio = true;
        p.interior.front.setTocPartFolio = false;
        const reverse = parseProject(serializeProject(p));
        expect(reverse.interior?.front.tocPartFolio).toBe(true);
        expect(reverse.interior?.front.setTocPartFolio).toBe(false);
        delete p.interior.front.tocPartFolio;
        delete p.interior.front.setTocPartFolio;
        const legacy = parseProject(serializeProject(p));
        expect(legacy.interior?.front.tocPartFolio).toBeUndefined();
        expect(legacy.interior?.front.setTocPartFolio).toBeUndefined();
    });
});
describe('legacy introduction folio classification', () => {
    it('migrates legacy front introductions, but keeps prefaces and explicit overrides', () => {
        const titles = ['導言', '导言：研究背景', '導論', '緒論', '引言', 'Introduction: Scope'];
        const chapters = [...titles.map((title, i) => ({ id: 'intro' + i, kind: 'front', volume: 0, md: '# ' + title + '\n\n正文' })),
            { id: 'preface', kind: 'front', volume: 0, md: '# 前言' },
            { id: 'manual', kind: 'front', kindManual: true, volume: 0, md: '# 導言' },
            { id: 'body', kind: 'body', volume: 0, md: '# 第一章' }];
        const result = parseInterior({ chapters }, 'tc', 1);
        expect(result.chapters.map(c => c.kind)).toEqual([...titles.map(() => 'body'), 'front', 'front', 'body']);
        expect(result.chapters.find(c => c.id === 'manual')?.kindManual).toBe(true);
        expect(result.chapters[0]?.md).toBe(chapters[0]?.md);
        expect(createChapter('# 導言').kind).toBe('body');
        expect(createChapter('# 導言', 0, 'front').kindManual).toBe(true);
    });
});
