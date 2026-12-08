// @vitest-environment jsdom
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor, parseInterior, splitMarkdown } from '../src/core/interior';
import { compareImport, planImport } from '../src/core/importPlan';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { cleanupPolicy } from '../src/interior/fidelity';
import { parseChapter, parseInline } from '../src/interior/markdown';
import { blockHTML, blockNoteIds, runsHTML, sliceRuns, unitChars, unitCount } from '../src/interior/render';
import { chapterHeadHTML, prepareChapter } from '../src/interior/engine';
import { auditPlainSource, hunksOf, renderedText, sourceDiff } from '../src/interior/sourceDiff';
import { INTERIOR_TEMPLATES } from '../src/interior/templates';
import { buildEpub } from '../src/interior/epub';

const textOf = (html: string) => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el.textContent ?? '';
};
const text = (runs: ReturnType<typeof parseInline>) => unitChars(runs).join('');

describe('manuscript fidelity', () => {
  it('imports original characters and line endings in order, including a preface and YAML', () => {
    const md = '---\r\ntitle: 範例\r\n---\r\n前言  \r\n\r\n# 第一章\r\n\r\n　　甲  乙\u00a0。\r\n\r\n# 第二章\r\n\tend  \r\n';
    const chunks = splitMarkdown(md, '範例');
    expect(chunks.join('')).toBe(md);
    const sources = [{ name: '範例.md', md }];
    const planned = planImport(sources, {});
    expect(planned.map((p) => p.md).join('')).toBe(md);
    expect(compareImport(sources, planned).identical).toBe(true);
    const changed = planned.map((p, i) => i ? p : { ...p, md: p.md.replace('前言  ', '前言 ') });
    expect(compareImport(sources, changed).identical).toBe(false);
    expect(compareImport([{ name: 'x', md: 'a b' }], [{ md: 'ab ' }]).identical).toBe(false);
    expect(compareImport([{ name: 'x', md: '```\n## code\n```' }], [{ md: '```\n# code\n```' }]).identical).toBe(false);
    const noHeading = planImport([{ name: '無題.md', md: '  原文\r\n' }], {})[0]!;
    expect(noHeading.md).toBe('  原文\r\n');
    expect(noHeading.importTitle).toBe('無題');
  });

  it('keeps authored spaces, tabs, line breaks, quotes and extra blank lines', () => {
    const first = '　　甲  乙\u00a0X\u202fY\u2009Z  ';
    const second = '  second\t line';
    const p = parseChapter(`# 題\n\n${first}\n${second}\n\n\n>   引文  \n> 下一行\n\n\n結尾`);
    const paras = p.blocks.filter((b) => b.type === 'para');
    expect(paras[0]!.type === 'para' && text(paras[0]!.runs)).toBe(`${first}\n${second}`);
    const quote = paras.find((b) => b.type === 'para' && (b.role === 'quote' || b.role === 'epigraph'))!;
    expect(quote.type === 'para' && text(quote.runs)).toBe('  引文  \n下一行');
    expect(paras.filter((b) => b.type === 'para' && b.role === 'blank')).toHaveLength(2);
    expect(parseInline('C:\\Books\\draft').map((r) => r.t).join('')).toBe('C:\\Books\\draft');
  });

  it('preserves table cell alignment spaces, code tabs and author indentation', () => {
    const parsed = parseChapter('# T\n\n  indent\n\n|  A  | B\u00a0 |\n| --- | --- |\n| x  |  y |\n\n```\n\tcode  \n```');
    const para = parsed.blocks.find((b) => b.type === 'para' && !b.role)!;
    const table = parsed.blocks.find((b) => b.type === 'table')!;
    const code = parsed.blocks.find((b) => b.type === 'code')!;
    expect(para.type === 'para' && text(para.runs)).toBe('  indent');
    expect(blockHTML(para, { images: [], script: 'tc', en: false, label: () => '*' })).toContain('ip-authored-indent');
    expect(table.type === 'table' && table.head?.map(text)).toEqual([' A ', 'B\u00a0']);
    expect(table.type === 'table' && table.rows[0]!.map(text)).toEqual(['x ', ' y']);
    expect(code.type === 'code' && code.lines).toEqual(['\tcode  ']);
    const reference = prepareChapter(createChapter('# 參考文獻\n\n  作者  書名'), 0, layoutFor('psg-cn-gb', 'tc'), []).blocks[0]!;
    expect(blockHTML(reference, { images: [], script: 'tc', en: false, label: () => '*' })).toContain('ip-ref ip-authored-indent');
  });

  it('retains authored blank lines inside a box and between list items', () => {
    const parsed = parseChapter('# 題\n\n::: 定理\n\n\n內容\n\n\n:::\n\n- 一\n  \n- 二');
    const blanks = parsed.blocks.filter((b) => b.type === 'para' && b.role === 'blank');
    expect(blanks).toHaveLength(4);
    expect(blanks.some((b) => b.type === 'para' && text(b.runs) === '  ')).toBe(true);
  });

  it('preserves additional spaces in an explicit box title', () => {
    const parsed = parseChapter('# 題\n\n::: 定理  標題　 \n內容\n:::');
    const first = parsed.blocks.find((b) => b.type === 'para' && b.box?.first);
    expect(first?.type === 'para' && first.box?.title?.map((r) => r.t).join('')).toBe(' 標題　 ');
  });

  it('separates mode, punctuation, whitespace and visual spacing', () => {
    const md = '# 題\n\n　　甲  乙, X\u00a0Y。';
    const chapter = createChapter(md);
    const base = layoutFor('psg-cn-gb', 'tc');
    expect(cleanupPolicy({ ...base, punct: true, normalizeWhitespace: true }).punct).toBe(false);
    const faithful = prepareChapter(chapter, 1, { ...base, punct: true, normalizeWhitespace: true }, []);
    const p = faithful.blocks.find((b) => b.type === 'para' && !b.role)!;
    expect(p.type === 'para' && text(p.runs)).toBe('　　甲  乙, X\u00a0Y。');
    const punct = prepareChapter(chapter, 1, { ...base, manuscriptMode: 'standard', punct: true, normalizeWhitespace: false }, []);
    const pp = punct.blocks.find((b) => b.type === 'para' && !b.role)!;
    expect(pp.type === 'para' && text(pp.runs)).toBe('　　甲  乙， X\u00a0Y。');
    const spaces = prepareChapter(chapter, 1, { ...base, manuscriptMode: 'standard', punct: false, normalizeWhitespace: true }, []);
    const sp = spaces.blocks.find((b) => b.type === 'para' && !b.role)!;
    expect(sp.type === 'para' && text(sp.runs)).toContain('甲 乙, X\u00a0Y。');
    expect(chapter.md).toBe(md);
    const html = runsHTML(parseInline('甲ABC  乙'), undefined, true, { paren: false, space: true });
    expect(textOf(html)).toBe('甲ABC  乙');
    expect(html).toContain('ip-auto-gap');
  });

  it('preserves all units when a paragraph is cut across frames', () => {
    const runs = parseChapter('# T\n\n甲  乙\u00a0丙\n  第二行 “引號” 🙂').blocks[0]!;
    if (runs.type !== 'para') throw new Error('not a paragraph');
    const expected = text(runs.runs);
    for (let cut = 0; cut <= unitCount(runs.runs); cut++) {
      expect(text(sliceRuns(runs.runs, 0, cut)) + text(sliceRuns(runs.runs, cut, Infinity))).toBe(expected);
    }
    expect(textOf(runsHTML(runs.runs, undefined, true))).toContain('“引號”');
  });

  it('keeps defaults and choices across project reloads and reports whitespace changes', () => {
    const project = createProject('sample');
    project.interior = defaultInterior('tc');
    expect(project.interior.layout.manuscriptMode).toBe('faithful');
    project.interior.layout = { ...project.interior.layout, manuscriptMode: 'standard', punct: false, normalizeWhitespace: true };
    const reopened = parseProject(serializeProject(project));
    expect(reopened.interior!.layout).toMatchObject({ manuscriptMode: 'standard', normalizeWhitespace: true });
    expect(parseInterior({ layout: {} }, 'tc', 1)!.layout.manuscriptMode).toBe('faithful');
    const diff = sourceDiff(createChapter('# T\n\n甲  乙'), reopened.interior!.layout, 1);
    expect(diff.hunks.some((h) => h.kind === 'layout' && h.before.includes(' '))).toBe(true);
    expect(hunksOf('甲  乙\n丙', renderedText('<span>甲 乙<br>丙</span>'), '正文')).toMatchObject([{ kind: 'layout', before: ' ', after: '' }]);
    expect(sourceDiff(createChapter('# 題\n\n甲  English\n  次行'), { ...layoutFor('psg-cn-gb', 'tc'), direction: 'vertical' }, 1).hunks).toEqual([]);
  });

  it('checks plain source lines independently of parsed content', () => {
    const md = '# 章\n\n甲  乙\n\n```\nnot a heading\n```';
    const parsed = parseChapter(md);
    expect(auditPlainSource(md, parsed)).toEqual([]);
    const para = parsed.blocks.find((b) => b.type === 'para' && !b.role);
    if (!para || para.type !== 'para') throw new Error('missing paragraph');
    para.runs = [{ t: '甲 乙' }];
    expect(auditPlainSource(md, parsed)).toMatchObject([{ kind: 'layout', where: '原稿第 3 行（解析）', before: ' ', after: '' }]);
    const punct = parseChapter('# 章\n\n甲，乙');
    const line = punct.blocks.find((b) => b.type === 'para' && !b.role);
    if (!line || line.type !== 'para') throw new Error('missing paragraph');
    line.runs = [{ t: '甲乙' }];
    expect(auditPlainSource('# 章\n\n甲，乙', punct)).toMatchObject([{ kind: 'punct', before: '，', after: '' }]);
  });

  it.each(INTERIOR_TEMPLATES.map((t) => t.id))('keeps authored text with master %s', (template) => {
    const md = '# 第一章  題名\n\n  中  文\u00a0English\n  العربية 한국어 日本語';
    for (const [language, direction] of [['zh-Hant', 'horizontal'], ['zh-Hant', 'vertical'], ['ja', 'vertical'], ['ko', 'horizontal'], ['en', 'horizontal'], ['ar', 'horizontal']] as const) {
      const layout = { ...layoutFor(template, 'tc'), language, direction, chapterNumbering: 'none' as const, headingNumbers: false };
      const prepared = prepareChapter(createChapter(md), 1, layout, []);
      const para = prepared.blocks.find((b) => b.type === 'para' && !b.role)!;
      expect(para.type === 'para' && text(para.runs)).toBe('  中  文\u00a0English\n  العربية 한국어 日本語');
      expect(textOf(chapterHeadHTML(prepared, direction === 'vertical'))).toContain('第一章  題名');
    }
  });

  it('keeps unnumbered figure caption spaces', () => {
    const parsed = parseChapter('# T\n\n![  圖  說　](image.png)');
    const figure = parsed.blocks.find((b) => b.type === 'figure');
    expect(figure?.type === 'figure' && text(figure.caption)).toBe('  圖  說　');
    expect(figure?.type === 'figure' && figure.alt).toBe('  圖  說　');
  });

  it('keeps numbered figure and table captions exactly once', () => {
    const md = '# 題\n\n![圖 2　圖說  ](photo.png)\n\n表1  標題  \n\n| a | b |\n|---|---|\n| 1 | 2 |';
    const chapter = prepareChapter(createChapter(md), 1, layoutFor('psg-cn-gb', 'tc'), []);
    const figure = chapter.blocks.find((b) => b.type === 'figure');
    const table = chapter.blocks.find((b) => b.type === 'table');
    if (!figure || figure.type !== 'figure' || !table || table.type !== 'table') throw new Error('missing figure or table');
    const ctx = { images: [], script: 'tc' as const, en: false, label: () => '*' };
    expect(figure.own).toBe('圖 2');
    expect(table.own).toBe('表1');
    expect(textOf(blockHTML(figure, ctx))).toContain('圖 2　圖說  ');
    const holder = document.createElement('div');
    holder.innerHTML = blockHTML(table, ctx);
    expect(holder.querySelector('.ip-tcap')?.textContent).toBe('表1  標題  ');
  });

  it('keeps an authored heading number and the spaces following it', () => {
    for (const manuscriptMode of ['faithful', 'standard'] as const) {
      const layout = { ...layoutFor('psg-cn-gb', 'tc'), manuscriptMode, punct: false, normalizeWhitespace: false };
      const prepared = prepareChapter(createChapter('# 第一章  章題\n\n## 第一節 　標題  '), 1, layout, []);
      const heading = prepared.blocks.find((b) => b.type === 'heading');
      if (!heading || heading.type !== 'heading') throw new Error('missing heading');
      const ctx = { images: [], script: 'tc' as const, en: false, label: () => '*' };
      expect(textOf(blockHTML(heading, ctx))).toBe('第一節 　標題  ');
      expect(textOf(chapterHeadHTML(prepared))).toContain('第一章  章題');
    }
  });

  it('keeps note references and their surrounding spaces in section headings', () => {
    const parsed = parseChapter('# 題\n\n## 小標  [^n]  次標\n\n[^n]: 注  釋');
    const heading = parsed.blocks.find((b) => b.type === 'heading');
    if (!heading || heading.type !== 'heading') throw new Error('missing heading');
    expect(blockNoteIds(heading)).toEqual(['n']);
    const html = blockHTML(heading, { images: [], script: 'tc', en: false, label: () => '1' });
    expect(html).toContain('小標  ');
    expect(html).toContain('<sup class="ip-fnref">1</sup>  次標');
    expect(text(parsed.notes.get('n')!)).toBe('注  釋');
  });

  it('uses the same preserved paragraph in EPUB', async () => {
    const project = createProject('sample');
    const interior = defaultInterior('tc');
    interior.layout = { ...interior.layout, language: 'zh-Hant', chapterNumbering: 'none', headingNumbers: false };
    const source = '# 題\n\n　　甲  乙\u00a0X\n  次行\n\n\n再一段';
    interior.chapters = [createChapter(source)];
    const result = await buildEpub({ project, interior, volume: 0 });
    const zip = await JSZip.loadAsync(result.bytes);
    const html = await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    const doc = new DOMParser().parseFromString(html, 'application/xhtml+xml');
    const para = doc.querySelector('.ip-p:not(.ip-blank)')!;
    expect(para.textContent).toBe('　　甲  乙\u00a0X  次行');
    expect(para.querySelectorAll('br')).toHaveLength(1);
    expect(doc.querySelectorAll('.ip-blank')).toHaveLength(1);
    expect(await zip.file('OEBPS/style.css')!.async('string')).toContain('break-spaces');
    expect(interior.chapters[0]!.md).toBe(source);
  });

  it('retains chapter and section note references in EPUB in source order', async () => {
    const project = createProject('sample');
    const interior = defaultInterior('tc');
    interior.chapters = [createChapter('# 章  [^a]\n\n## 節  [^b]\n\n文字\n\n[^a]: 章  注\n[^b]: 節  注')];
    const result = await buildEpub({ project, interior, volume: 0 });
    const zip = await JSZip.loadAsync(result.bytes);
    const html = await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    const doc = new DOMParser().parseFromString(html, 'application/xhtml+xml');
    expect(doc.querySelector('h1 a')?.getAttribute('href')).toBe('#fn-1');
    expect(doc.querySelector('h3 a')?.getAttribute('href')).toBe('#fn-2');
    expect(doc.querySelector('#fn-1')?.textContent).toContain('章  注');
    expect(doc.querySelector('#fn-2')?.textContent).toContain('節  注');
  });
});
