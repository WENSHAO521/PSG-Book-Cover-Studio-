import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createChapter, defaultBib, defaultInterior, layoutFor } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { parseReferences } from '../src/interior/cite';
import { buildEpub, xhtmlFix } from '../src/interior/epub';
import { SAMPLE_CHAPTERS } from '../src/interior/sample';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function sampleBook(vertical = false) {
  const p = createProject('sample');
  const it = defaultInterior('sc');
  it.chapters = SAMPLE_CHAPTERS.map((md) => createChapter(md, 0));
  it.chapters.push(createChapter('# 第二章 引用\n\n正文引用[@smith2019, p. 3]与注释[^a]。\n\n![图说](fig-1-1.png)\n\n[^a]: 注释内容。', 0));
  it.images = [{ id: 'i1', name: 'fig-1-1.png', src: PNG, width: 1, height: 1 }];
  it.bib = { ...defaultBib('sc'), entries: await parseReferences('@article{smith2019, author={Smith, John}, title={Policy}, journal={J}, year={2019}}', 'sc') };
  if (vertical) it.layout = { ...it.layout, direction: 'vertical' };
  p.interior = it;
  return p;
}

describe('EPUB 3', () => {
  it('packages chapters, notes, images, citations and navigation', async () => {
    const p = await sampleBook();
    const r = await buildEpub({ project: p, interior: p.interior!, volume: 0, cover: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') });
    if (process.env.EPUB_OUT) (await import('fs')).writeFileSync(process.env.EPUB_OUT, r.bytes);
    expect(r.images).toBe(1);
    expect(r.notes).toBeGreaterThan(0);
    const zip = await JSZip.loadAsync(r.bytes);
    const names = Object.keys(zip.files);
    expect(names[0]).toBe('mimetype');
    expect(await zip.file('mimetype')!.async('string')).toBe('application/epub+zip');
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('<dc:language>zh-Hans</dc:language>');
    expect(opf).toContain('properties="cover-image"');
    expect(opf).toContain('dcterms:modified">2026-01-01T00:00:00Z');
    const nav = await zip.file('OEBPS/nav.xhtml')!.async('string');
    expect(nav).toContain('epub:type="toc"');
    const chapters = names.filter((n) => /text\/ch\d+\.xhtml$/.test(n));
    const texts = await Promise.all(chapters.map((n) => zip.file(n)!.async('string')));
    const last = texts.find((t) => t.includes('<h1>引用</h1>'))!;
    expect(last).toContain('epub:type="noteref"');
    expect(last).toContain('<sup>[1]</sup>');
    expect(last).toMatch(/<img src="\.\.\/images\/img-001\.png"[^>]*\/>/);
    // 範例已有「参考文献」章：書目接在那一章，不另開一章
    const bibs = texts.filter((t) => t.includes('doc-bibliography'));
    expect(bibs).toHaveLength(1);
    expect(bibs[0]).toContain('Smith J');
  });
  it('sets right-to-left page progression for vertical books', async () => {
    const p = await sampleBook(true);
    const r = await buildEpub({ project: p, interior: p.interior!, volume: 0 });
    const zip = await JSZip.loadAsync(r.bytes);
    expect(await zip.file('OEBPS/content.opf')!.async('string')).toContain('page-progression-direction="rtl"');
    expect(await zip.file('OEBPS/style.css')!.async('string')).toContain('writing-mode: vertical-rl');
  });
  it('keeps a selected light body weight in reflowable EPUB styles', async () => {
    const p = await sampleBook();
    const interior = p.interior!;
    interior.layout = { ...layoutFor('psg-qingxu'), masterRevision: 2 };
    const r = await buildEpub({ project: p, interior, volume: 0 });
    const zip = await JSZip.loadAsync(r.bytes);
    const css = await zip.file('OEBPS/style.css')!.async('string');
    expect(css).toMatch(/body \{[^}]+font-weight: 300;/);
    expect(css).not.toContain('column-gap');
  });
  it('turns layout HTML into XHTML', () => {
    expect(xhtmlFix('<p>a<br>b<span class="ip-ix" data-ix="x"></span><img src="a.png" alt=""></p>')).toBe('<p>a<br/>b<img src="a.png" alt=""/></p>');
  });
});

describe('EPUB 章名公式', () => {
  it('章名裡的公式換成 MathML，不留 $ 原文；目錄仍用純文字', async () => {
    const p = createProject('blank');
    const it2 = defaultInterior('tc');
    it2.chapters = [createChapter('# 第一章 關於 $E=mc^2$\n\n正文。', 0)];
    p.interior = it2;
    const r = await buildEpub({ project: p, interior: it2, volume: 0, cover: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') });
    const zip = await JSZip.loadAsync(r.bytes);
    const name = Object.keys(zip.files).find((n) => /text\/ch\d+\.xhtml$/.test(n))!;
    const xh = await zip.file(name)!.async('string');
    const h1 = /<h1>([\s\S]*?)<\/h1>/.exec(xh)![1]!;
    expect(h1).toContain('<math');
    expect(h1).not.toContain('$');
    expect(h1).not.toContain('katex-html');
    const nav = await zip.file('OEBPS/nav.xhtml')!.async('string');
    expect(nav).toContain('E=mc^2');
    expect(nav).not.toContain('<math');
  });
});

describe('EPUB special matter navigation',()=>{
  it('keeps preliminary matter in the contents but starts reading at the first actual body section',async()=>{
    const p=createProject('blank'),interior=defaultInterior('tc');
    interior.chapters=[
      createChapter('# 序言：作者的話\n\n書前原文。'),
      createChapter('# 導論：研究背景\n\n正文導論。'),
      createChapter('# 制度研究\n\n正文第一章。'),
      createChapter('# 跋文\n\n書後原文。'),
    ];
    const result=await buildEpub({project:p,interior,volume:0});
    const zip=await JSZip.loadAsync(result.bytes);
    const nav=await zip.file('OEBPS/nav.xhtml')!.async('string');
    const preface=await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    const intro=await zip.file('OEBPS/text/ch002.xhtml')!.async('string');
    const body=await zip.file('OEBPS/text/ch003.xhtml')!.async('string');
    const after=await zip.file('OEBPS/text/ch004.xhtml')!.async('string');
    expect(preface).toContain('epub:type="frontmatter foreword"');
    expect(intro).toContain('epub:type="bodymatter introduction"');
    expect(intro).not.toContain('class="ch-num"');
    expect(body).toContain('第一章');
    expect(after).toContain('epub:type="backmatter afterword"');
    expect(nav).toContain('href="text/ch001.xhtml"');
    expect(nav).toContain('epub:type="bodymatter" href="text/ch002.xhtml"');
  });
  it('does not invent a bodymatter landmark for a volume with only preliminary matter',async()=>{
    const p=createProject('blank'),interior=defaultInterior('tc');
    interior.chapters=[createChapter('# 前言\n\n原文。')];
    const result=await buildEpub({project:p,interior,volume:0});
    const zip=await JSZip.loadAsync(result.bytes);
    const nav=await zip.file('OEBPS/nav.xhtml')!.async('string');
    expect(nav).not.toContain('epub:type="bodymatter"');
    expect(nav).toContain('href="text/ch001.xhtml"');
  });
});
