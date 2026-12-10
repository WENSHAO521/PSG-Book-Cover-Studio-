import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chapterStyleDefaults, createChapter, defaultBib, defaultInterior } from '../src/core/interior';
import { createProject, createVolume, parseProject, serializeProject } from '../src/core/project';
import { emptySupplementalRight, linkedRightsErrors, publishingOutputErrors } from '../src/core/publishingRules';
import { parseReferences } from '../src/interior/cite';
import { buildEpub, xhtmlFix } from '../src/interior/epub';
import { formatSpan } from '../src/interior/inlineFormat';
import { SAMPLE_CHAPTERS } from '../src/interior/sample';
import { COLOPHON_MASTERS } from '../src/core/colophonMasters';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPEG = new Uint8Array(readFileSync('src/cover/masters/art/met-49393.jpg'));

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
  it('keeps manuscript local formats in the packaged XHTML', async () => {
    const p = await sampleBook();
    p.interior!.chapters.push(createChapter('# 局部文字格式\n\n' + formatSpan('中文 English 한국어 日本語', {font:'noto-serif-tc',size:14,color:'#9b2335',underline:true,strike:true}), 0));
    const r = await buildEpub({project:p,interior:p.interior!,volume:0,uuid:'00000000-0000-4000-8000-000000000000',now:new Date('2026-01-01T00:00:00Z')});
    const zip = await JSZip.loadAsync(r.bytes);
    const chapters = await Promise.all(Object.keys(zip.files).filter(n => /text\/ch\d+\.xhtml$/.test(n)).map(n => zip.file(n)!.async('string')));
    const html = chapters.find(t => t.includes('中文 English 한국어 日本語'))!;
    expect(html).toContain('font-size:14pt');
    expect(html).toContain('color:#9b2335');
    expect(html).toContain('Noto Serif TC');
    expect(html).toContain('<s><u>中文 English 한국어 日本語</u></s>');
    expect(r.fontWarnings).toHaveLength(1);
    // Package boundary test with an injected collector. Actual WOFF2 loading
    // is exercised separately by the browser integration test.
    const withFonts = await buildEpub({project:p,interior:p.interior!,volume:0,collectFonts:async chapters => {
      expect(chapters.join('')).toContain('Noto Serif TC');
      return {assets:[{name:'fonts/inline-1.woff2',bytes:new Uint8Array([119,79,70,50]),css:'@font-face{font-family:"Noto Serif TC";src:url("fonts/inline-1.woff2") format("woff2");}'}],licenses:[{name:'noto-serif-tc.txt',text:'fixture license'}],warnings:[]};
    }});
    const packed = await JSZip.loadAsync(withFonts.bytes);
    expect(await packed.file('OEBPS/content.opf')!.async('string')).toContain('href="fonts/inline-1.woff2" media-type="font/woff2"');
    expect(await packed.file('OEBPS/style.css')!.async('string')).toContain('url("fonts/inline-1.woff2")');
    expect(packed.file('OEBPS/fonts/inline-1.woff2')).not.toBeNull();
    expect(packed.file('META-INF/psg-font-licenses/noto-serif-tc.txt')).not.toBeNull();
    expect(withFonts.fontWarnings).toEqual([]);
  });
  it('packages chapters, notes, images, citations and navigation', async () => {
    const p = await sampleBook();
    const r = await buildEpub({ project: p, interior: p.interior!, volume: 0, cover: JPEG, uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') });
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
    const last = texts.find((t) => t.includes('<h1>第二章 引用</h1>'))!;
    expect(last).toContain('epub:type="noteref"');
    expect(last).toContain('<sup>[1]</sup>');
    expect(last).toMatch(/<img src="\.\.\/images\/img-001\.png"[^>]*\/>/);
    // 範例已有「参考文献」章：書目接在那一章，不另開一章
    const bibs = texts.filter((t) => t.includes('doc-bibliography'));
    expect(bibs).toHaveLength(1);
    expect(bibs[0]).toContain('Smith J');
  });
  it('publishes confirmed rights at their linked chapter and image in EPUB', async () => {
    const project = await sampleBook();
    const chapter = project.interior!.chapters.at(-1)!;
    const chapterRight = {
      ...emptySupplementalRight('chapter-credit'), subject: 'Second chapter', holder: 'Author', basis: 'Private agreement',
      publicText: 'Chapter © Author <2027>', confirmed: true, target: { kind: 'chapter' as const, id: chapter.id },
    };
    const figureRight = {
      ...emptySupplementalRight('figure-credit'), subject: 'Figure', holder: 'Artist', basis: 'Private licence',
      publicText: 'Figure © Artist', confirmed: true, medium: 'epub' as const, target: { kind: 'image' as const, id: 'i1' },
    };
    const printOnly = { ...figureRight, id: 'print', medium: 'print' as const, publicText: 'Print credit' };
    project.content.colophon.rights.supplemental = [chapterRight, figureRight, printOnly];
    const reopened = parseProject(serializeProject(project));
    const epub = await buildEpub({ project: reopened, interior: reopened.interior!, volume: 0 });
    const zip = await JSZip.loadAsync(epub.bytes);
    const chapters = await Promise.all(Object.keys(zip.files).filter((name) => /text\/ch\d+\.xhtml$/.test(name)).map((name) => zip.file(name)!.async('string')));
    const body = chapters.find((text) => text.includes('Chapter © Author'))!;
    expect(body).toMatch(/<header[^>]*>[^]*Chapter © Author &lt;2027&gt;<\/span><\/header>/);
    expect(body).toMatch(/<figcaption>[^]*Figure © Artist<\/span><\/figcaption>/);
    expect(chapters.join('')).not.toMatch(/Private agreement|Private licence|Print credit/);
    const colophon = await zip.file('OEBPS/text/colophon.xhtml')!.async('string');
    expect(colophon).not.toMatch(/Chapter © Author|Figure © Artist/);
    reopened.interior!.images = [];
    await expect(buildEpub({ project: reopened, interior: reopened.interior!, volume: 0 })).rejects.toThrow('找不到權利聲明的章節或插圖');
  });

  it('uses the EPUB product ISBN and retains the print ISBN as a source only', async () => {
    const project = await sampleBook();
    project.volumes[0]!.isbn = '978-7-01-026817-0';
    project.volumes[0]!.epubIsbn = '978-1-108-94808-1';
    // 格式有效不等於正式獲配：輸出前須確認 EPUB 書號已獲配
    project.content.colophon.isbnRecords = [{ isbn: '9781108948081', product: 'epub', volumeId: project.volumes[0]!.id, agency: '測試編配機構', registrant: '測試出版者', title: '', date: '2026-12-01', evidence: '', confirmed: true }];
    const options = { project, interior: project.interior!, volume: 0 };
    const result = await buildEpub(options);
    const zip = await JSZip.loadAsync(result.bytes);
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('<dc:identifier id="uid">urn:isbn:9781108948081</dc:identifier>');
    expect(opf).toContain('<dc:source>urn:isbn:9787010268170</dc:source>');
    const colophon = await zip.file('OEBPS/text/colophon.xhtml')!.async('string');
    expect(colophon).toContain('978-1-108-94808-1');
    expect(colophon).not.toContain('978-7-01-026817-0');
    project.volumes[0]!.epubIsbn = '9787010268170';
    await expect(buildEpub(options)).rejects.toThrow('EPUB ISBN 須與印刷版 ISBN 分開編配。');
  });

  it('requires image attribution only in volumes that render the linked image', async () => {
    const project = createProject('blank');
    project.volumes.push(createVolume());
    const interior = defaultInterior();
    interior.images = [{ id: 'i1', name: 'map.png', src: PNG, width: 1, height: 1 }];
    interior.chapters = [
      createChapter('# 上冊\n\n正文。\n\n~~~md\n![示例](map.png)\n~~~', 0),
      createChapter('# 下冊\n\n![地圖](images/MAP.PNG)', 1),
    ];
    const col = project.content.colophon;
    col.rights.supplemental = [{
      ...emptySupplementalRight('map'), subject: '地圖', publicText: '圖片來源：作者',
      target: { kind: 'image', id: 'i1' },
    }];
    expect(linkedRightsErrors(col, interior, 'print', 1)).toEqual(['請確認章節或插圖的權利聲明：地圖']);
    await expect(buildEpub({ project, interior, volume: 0 })).resolves.toHaveProperty('images', 0);
    await expect(buildEpub({ project, interior, volume: 1 })).rejects.toThrow('請確認章節或插圖的權利聲明：地圖');
  });

  it('checks custom chapter-opening artwork only where the layout uses it', () => {
    const project = createProject('blank');
    const interior = defaultInterior();
    interior.images = [{ id: 'art', name: 'opening.png', src: PNG, width: 1, height: 1 }];
    interior.chapters = [
      { ...createChapter('# 編首', 0), role: 'part' },
      createChapter('# 第一章\n\n正文。', 1),
    ];
    interior.layout = { ...interior.layout, template: 'psg-kr-essay', direction: 'horizontal', chapterOpening: 'dedicated',
      art: { mode: 'custom', imageId: 'art', fit: 'cover', opacity: 100, scale: 100, x: 0, y: 0 } };
    const col = project.content.colophon;
    const right = {
      ...emptySupplementalRight('opener'), subject: '章首插畫', holder: '作者', basis: '出版授權',
      publicText: '插畫來源：作者', target: { kind: 'image' as const, id: 'art' },
    };
    col.rights.supplemental = [right];
    expect(linkedRightsErrors(col, interior, 'print', 1)).toEqual(['請確認章節或插圖的權利聲明：章首插畫']);
    // EPUB 也把章首插畫放進章首，同樣要確認權利
    expect(linkedRightsErrors(col, interior, 'epub', 1)).toEqual(['請確認章節或插圖的權利聲明：章首插畫']);
    interior.layout.template = 'psg-fr-gallimard';
    expect(linkedRightsErrors(col, interior, 'print', 1)).toEqual([]);
    interior.layout.template = 'psg-kr-essay';
    right.confirmed = true;
    expect(linkedRightsErrors(col, interior, 'print', 1)).toEqual([]);
  });

  it('packages horizontal chapter-opening images, not only figures', async () => {
    const chapterText = async (r: { bytes: Uint8Array }, title: string) => {
      const zip = await JSZip.loadAsync(r.bytes);
      const names = Object.keys(zip.files).filter((n) => /text\/ch\d+\.xhtml$/.test(n));
      const texts = await Promise.all(names.map((n) => zip.file(n)!.async('string')));
      return { zip, html: texts.find((t) => t.includes(title)) ?? '' };
    };
    const project = createProject('blank');
    const interior = defaultInterior();
    interior.images = [
      { id: 'shared', name: 'opening.png', src: PNG, width: 1, height: 1 },
      { id: 'own', name: 'own.png', src: PNG, width: 1, height: 1 },
    ];
    interior.chapters = [createChapter('# 第一章 共用\n\n正文。', 0), { ...createChapter('# 第二章 本章\n\n正文。', 0), opts: { art: 'own' } }];
    // 通用章首樣式（頂部圖片）
    interior.layout = { ...interior.layout, direction: 'horizontal', chapterStyle: { ...chapterStyleDefaults('image-top'), imageId: 'shared' } };
    let r = await buildEpub({ project, interior, volume: 0 });
    expect(r.images).toBe(2);
    let first = await chapterText(r, '共用');
    expect(first.html).toMatch(/<figure class="opening-art"><img src="\.\.\/images\/img-\d+\.png" alt=""\/><\/figure><header/);
    const opf = await first.zip.file('OEBPS/content.opf')!.async('string');
    expect(opf.match(/media-type="image\/png"/g)).toHaveLength(2);
    // 底部圖片構圖：圖放在章名之後
    interior.layout.chapterStyle = { ...chapterStyleDefaults('image-bottom'), imageId: 'shared' };
    r = await buildEpub({ project, interior, volume: 0 });
    first = await chapterText(r, '共用');
    expect(first.html).toMatch(/<\/header><figure class="opening-art">/);
    // 母版章首的自訂插畫
    delete interior.layout.chapterStyle;
    interior.layout = { ...interior.layout, template: 'psg-kr-essay', chapterOpening: 'dedicated', art: { mode: 'custom', imageId: 'shared', fit: 'cover', opacity: 100, scale: 100, x: 0, y: 0 } };
    r = await buildEpub({ project, interior, volume: 0 });
    expect(r.images).toBe(2);
    // 母版沒有插畫框時，紙本不印，電子書也不放
    interior.layout.template = 'psg-fr-gallimard';
    r = await buildEpub({ project, interior, volume: 0 });
    expect(r.images).toBe(0);
    expect((await chapterText(r, '共用')).html).not.toContain('opening-art');
  });

  it('allows EPUB export while the print edition rights record is incomplete', async () => {
    const project = await sampleBook();
    const col = project.content.colophon;
    col.jurisdiction = 'HK';
    col.rights.editionHolder = 'Pending print rights holder';
    col.rights.editionYear = '';
    // An empty override now follows the publication date or current year.
    expect(publishingOutputErrors(col, 'print')).toEqual([]);
    // An explicitly invalid year still blocks print, but not EPUB.
    col.rights.editionYear = 'invalid';
    expect(publishingOutputErrors(col, 'print')).toContain('輸出前請補齊出版版本權利人及有效的四位數首次出版年份。');
    await expect(buildEpub({ project, interior: project.interior!, volume: 0 })).resolves.toHaveProperty('bytes');
    // Clearing the override restores automatic year synchronization.
    col.rights.editionYear = '';
    expect(publishingOutputErrors(col, 'print')).toEqual([]);
  });

  it('rejects matching EPUB ISBNs across volumes regardless of separators', async () => {
    const project = await sampleBook();
    project.volumes.push(createVolume());
    project.volumes[0]!.epubIsbn = '978-1-108-94808-1';
    project.volumes[1]!.epubIsbn = '9781108948081';
    const interior = project.interior!;
    await expect(buildEpub({ project, interior, volume: 0 })).rejects.toThrow('EPUB ISBN 與其他分冊重複');
    await expect(buildEpub({ project, interior, volume: 1 })).rejects.toThrow('EPUB ISBN 與其他分冊重複');
  });

  it('sets right-to-left page progression for vertical books', async () => {
    const p = await sampleBook(true);
    const r = await buildEpub({ project: p, interior: p.interior!, volume: 0 });
    const zip = await JSZip.loadAsync(r.bytes);
    expect(await zip.file('OEBPS/content.opf')!.async('string')).toContain('page-progression-direction="rtl"');
    expect(await zip.file('OEBPS/style.css')!.async('string')).toContain('writing-mode: vertical-rl');
  });
  it('sets right-to-left direction and page progression for Arabic books', async () => {
    const p = await sampleBook();
    p.interior!.layout.language = 'ar';
    const r = await buildEpub({ project: p, interior: p.interior!, volume: 0 });
    const zip = await JSZip.loadAsync(r.bytes);
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('page-progression-direction="rtl"');
    expect(opf).toContain('dir="rtl"');
    expect(await zip.file('OEBPS/nav.xhtml')!.async('string')).toContain('dir="rtl"');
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
    const r = await buildEpub({ project: p, interior: it2, volume: 0, cover: JPEG, uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') });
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

describe('EPUB 貢獻者元數據', () => {
  it('主要創作者用 dc:creator，其他角色用 dc:contributor，並附 MARC relator', async () => {
    const p = await sampleBook();
    p.content.contributors = [
      { id: 'w', kind: 'person', name: '王亞南', romanized: 'Wang, Yanan', bio: '', roles: [{ role: 'author' }] },
      { id: 's', kind: 'person', name: '宋成文', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }] },
      { id: 't', kind: 'person', name: 'Jane Doe', bio: '', roles: [{ role: 'translator' }] },
    ];
    const r = await buildEpub({ project: p, interior: p.interior!, volume: 0, uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') });
    const zip = await JSZip.loadAsync(r.bytes);
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('<dc:creator id="au0">王亞南</dc:creator>');
    expect(opf).toContain('<meta refines="#au0" property="role" scheme="marc:relators">aut</meta>');
    expect(opf).toContain('<meta refines="#au0" property="file-as">Wang, Yanan</meta>');
    expect(opf).toContain('<dc:contributor id="ctb1">宋成文</dc:contributor>');
    expect(opf).toMatch(/refines="#ctb1" property="role" scheme="marc:relators">(edt|aui|win)</);
    expect(opf).toContain('<meta refines="#ctb2" property="role" scheme="marc:relators">trl</meta>');
    const title = await zip.file('OEBPS/text/title.xhtml')!.async('string');
    expect(title).toContain('王亞南');
    expect(title).toContain('宋成文');
  });
});

it('packages every professional master without changing copyright XHTML content', async () => {
  const p = await sampleBook();
  const options = { project: p, interior: p.interior!, volume: 0 };
  p.content.colophon.layout.master = 'cp01';
  const plain = await JSZip.loadAsync((await buildEpub(options)).bytes);
  const original = await plain.file('OEBPS/text/colophon.xhtml')!.async('string');
  for (const master of COLOPHON_MASTERS) {
    p.content.colophon.layout.master = master.id;
    const styled = await JSZip.loadAsync((await buildEpub(options)).bytes);
    const html = await styled.file('OEBPS/text/colophon.xhtml')!.async('string');
    expect(html).toContain('class="colophon cp-master-' + master.id + '"');
    expect(html.replace('colophon cp-master-' + master.id, 'colophon cp-master-cp01')).toBe(original);
    const css = await styled.file('OEBPS/style.css')!.async('string');
    expect(css).toContain('Active colophon master: ' + master.id);
    expect(css).toContain('.colophon.cp-master-' + master.id);
    expect(css).toContain('th { white-space: normal; word-break: keep-all; overflow-wrap: anywhere; }');
  }
}, 60_000);

it('uses the same prose classification in the packaged copyright page without changing wording', async () => {
  const p = await sampleBook();
  const options = {project:p,interior:p.interior!,volume:0};
  p.content.colophon.layout.alignment = 'justify';
  const justified = await JSZip.loadAsync((await buildEpub(options)).bytes);
  p.content.colophon.layout.alignment = 'start';
  const natural = await JSZip.loadAsync((await buildEpub(options)).bytes);
  const a = await justified.file('OEBPS/text/colophon.xhtml')!.async('string');
  const b = await natural.file('OEBPS/text/colophon.xhtml')!.async('string');
  expect(a).toContain('class="cp-prose"');
  expect(a.replaceAll(' class="cp-prose"','')).toBe(b);
  expect(await justified.file('OEBPS/style.css')!.async('string')).toContain('text-align: justify; text-align-last: start');
}, 60_000);

it('applies CP06 natural alignment in EPUB while preserving the default centered record', async () => {
  const p = await sampleBook();
  const options = {project:p,interior:p.interior!,volume:0};
  p.content.colophon.layout.master = 'cp06';
  p.content.colophon.layout.alignment = 'start';
  const natural = await JSZip.loadAsync((await buildEpub(options)).bytes);
  expect(await natural.file('OEBPS/style.css')!.async('string')).toContain('.colophon.cp-master-cp06 tr { text-align: start; }');
  p.content.colophon.layout.alignment = 'master';
  const centered = await JSZip.loadAsync((await buildEpub(options)).bytes);
  expect(await centered.file('OEBPS/style.css')!.async('string')).toContain('.colophon.cp-master-cp06 tr { text-align: center; }');
}, 60_000);

it('does not bypass the publication gate through a separately supplied EPUB interior',async()=>{
  const p=await sampleBook();
  const separate=defaultInterior('sc');
  separate.layout.fontSlots={titlePage:{font:'online:s:test-serif:1.0.0',onlinePin:{integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)}}};
  await expect(buildEpub({project:p,interior:separate,volume:0})).rejects.toThrow(/固定版本線上字體/);
});
