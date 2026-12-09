// @vitest-environment jsdom
import { applyStyle, setStyleProp } from '../src/interior/styles';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { colophonText } from '../src/core/colophon';
import { buildEpub, epubManuscriptCss, xhtmlFix } from '../src/interior/epub';
import { epubChapterPreview } from '../src/interior/epubPreview';
import { jpegSize } from '../src/interior/epubAssets';
import { checkEpub } from '../src/interior/epubCheck';
import { readEpubColophonPreview } from '../src/interior/epubColophonPreview';

const COVER = new Uint8Array(readFileSync('src/cover/masters/art/met-49393.jpg'));
const UUID = '00000000-0000-4000-8000-000000000000';

async function book(language: 'zh-Hant' | 'ja' | 'ko' | 'en' | 'ar', vertical = false) {
  const project = createProject('blank');
  project.content.titleLine1 = 'Test 書名';
  project.content.colophon.language2 = 'en';
  const interior = defaultInterior('tc');
  interior.layout.language = language;
  interior.layout.direction = vertical ? 'vertical' : 'horizontal';
  interior.chapters = [createChapter('# One 第一章\n\nText 內容[^a].\n\n[^a]: An endnote.')];
  const result = await buildEpub({ project, interior, volume: 0, cover: COVER, uuid: UUID, now: new Date('2026-01-01T00:00:00Z') });
  if (process.env.EPUB_MATRIX_DIR) writeFileSync(join(process.env.EPUB_MATRIX_DIR, `${language}${vertical ? '-vertical' : ''}.epub`), result.bytes);
  return { result, zip: await JSZip.loadAsync(result.bytes) };
}

describe('EPUB 封面及完整性', () => {
  it.each([
    ['zh-Hant', true, true],
    ['ja', true, true],
    ['ko', false, false],
    ['en', false, false],
    ['ar', false, true],
  ] as const)('隔離 %s 的封面與正文閱讀方向', async (language, vertical, rtlProgression) => {
    const { result, zip } = await book(language, vertical);
    const cover = await zip.file('OEBPS/text/cover.xhtml')!.async('string');
    const css = await zip.file('OEBPS/cover.css')!.async('string');
    const bodyCss = await zip.file('OEBPS/style.css')!.async('string');
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    const size = jpegSize(COVER)!;
    expect(cover).toContain(`width=${size.width},height=${size.height}`);
    expect(cover).toContain('../cover.css');
    expect(cover).not.toContain('../style.css');
    expect(cover).not.toContain('vrtl');
    expect(css).toContain('width: auto; height: auto');
    expect(css).not.toContain('writing-mode');
    expect(opf).toContain('rendition:layout-pre-paginated rendition:page-spread-center');
    expect(opf.includes('page-progression-direction="rtl"')).toBe(rtlProgression);
    expect(bodyCss.includes('writing-mode: vertical-rl')).toBe(vertical);
    expect((await checkEpub(result.bytes)).errors).toEqual([]);
    const colophon = await zip.file('OEBPS/text/colophon.xhtml')!.async('string');
    expect(colophon).toContain('xml:lang="en"');
    const chapter = await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    expect(chapter).toContain('epub:type="noteref"');
    expect(chapter).toContain('role="doc-backlink"');
  });

  it('保留自訂章節錨點，避免自動 ID 撞名，且目錄通過 EPUB 完整性檢查', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    interior.chapters = [createChapter([
      '# Title',
      '## Automatic',
      '## Section {#sec}',
      '### Nested {#節&50%}',
      '## Reserved {#h1}',
      '## Another automatic',
    ].join('\n\n'))];
    const result = await buildEpub({ project, interior, volume: 0, cover: COVER });
    expect((await checkEpub(result.bytes)).errors).toEqual([]);
    const zip = await JSZip.loadAsync(result.bytes);
    const chapter = new DOMParser().parseFromString(await zip.file('OEBPS/text/ch001.xhtml')!.async('string'), 'application/xml');
    const nav = new DOMParser().parseFromString(await zip.file('OEBPS/nav.xhtml')!.async('string'), 'application/xml');
    const headings = [...chapter.getElementsByTagNameNS('*', 'h3'), ...chapter.getElementsByTagNameNS('*', 'h4')];
    expect(headings.map((heading) => heading.getAttribute('id'))).toEqual(['h2', 'sec', 'h1', 'h3', '節&50%']);
    const links = [...nav.getElementsByTagNameNS('*', 'a')].map((a) => a.getAttribute('href'));
    for (const heading of headings) {
      const id = heading.getAttribute('id')!;
      expect(links).toContain('text/ch001.xhtml#' + encodeURIComponent(id));
    }
  });

  it('註釋不在 EPUB 正文產生虛假空行，但保留原稿刻意的空行及雙向注釋連結', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    const md = '# 四\n\n甲[^a]。\n\n[^a]: 整理者註。\n\n乙。\n\n\n丙。';
    interior.chapters = [createChapter(md)];
    const result = await buildEpub({ project, interior, volume: 0, cover: COVER });
    const zip = await JSZip.loadAsync(result.bytes);
    const doc = new DOMParser().parseFromString(await zip.file('OEBPS/text/ch001.xhtml')!.async('string'), 'application/xml');
    const blank = [...doc.getElementsByTagNameNS('*', 'p')].filter((p) => (p.getAttribute('class') ?? '').split(/\s+/).includes('ip-blank'));
    expect(blank).toHaveLength(1);
    expect(blank[0]!.previousElementSibling?.textContent).toContain('乙。');
    expect(blank[0]!.nextElementSibling?.textContent).toContain('丙。');
    expect(doc.querySelector('[role="doc-noteref"]')).not.toBeNull();
    expect(doc.querySelector('[role="doc-backlink"]')).not.toBeNull();
    expect(interior.chapters[0]!.md).toBe(md);
    expect((await checkEpub(result.bytes)).errors).toEqual([]);
  });

  it('preserves authored chapter and figure anchors and manuscript spacing in packaged XHTML', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    Object.assign(interior.layout, { language: 'zh-Hant', direction: 'horizontal', manuscriptMode: 'faithful', autospace: false, indent: false, justify: false, fontSize: 15, leading: 1.8, origPages: true, bodyFont: 'sans', headFont: 'serif' });
    const md = ['# 第一章  標題 {#h1}', '## 次標題', '　甲  乙\n丙', '', '丁[[原頁::12]]。', '![圖說](photo.jpg){#fig-one width=70%}'].join('\n\n');
    interior.images = [{ id: 'photo', name: 'photo.jpg', src: 'data:image/jpeg;base64,' + Buffer.from(COVER).toString('base64'), width: 600, height: 800 }];
    interior.chapters = [createChapter(md)];
    const result = await buildEpub({ project, interior, volume: 0, cover: COVER });
    const zip = await JSZip.loadAsync(result.bytes);
    const doc = new DOMParser().parseFromString(await zip.file('OEBPS/text/ch001.xhtml')!.async('string'), 'application/xml');
    expect(doc.getElementById('h1')?.localName).toBe('header');
    expect(doc.getElementById('h2')?.localName).toBe('h3');
    expect(doc.getElementById('fig-one')?.localName).toBe('figure');
    const para = [...doc.getElementsByTagNameNS('*', 'p')].find(p => p.textContent?.includes('甲  乙'));
    expect(para?.textContent).toBe('　甲  乙丙');
    expect(para?.getElementsByTagNameNS('*', 'br')).toHaveLength(1);
    expect(doc.querySelector('.ip-origp')?.textContent).toBe('〔原12〕');
    const css = await zip.file('OEBPS/style.css')!.async('string');
    expect(css).toContain('font-size: 125%');
    expect(css).toContain('text-indent: 0; text-align: start');
    expect(interior.chapters[0]!.md).toBe(md);
    expect((await checkEpub(result.bytes)).errors).toEqual([]);
  });

  it('projects resolved flow settings without imposing fixed pages', () => {
    const layout = defaultInterior('tc').layout;
    Object.assign(layout, { language: 'zh-Hant', fontSize: 12, leading: 1.8, indent: true, justify: true });
    const css = epubManuscriptCss(layout);
    expect(css).toContain('font-size: 100%');
    expect(css).toContain('line-height: 1.8');
    expect(css).toContain('text-indent: 2em; text-align: justify');
    expect(css).toContain('.ip-authored-indent');
    expect(css).toContain('white-space: break-spaces');
    expect(css).not.toContain('position: absolute');
    expect(xhtmlFix('<span class="ip-origp">12</span>')).toBe('');
    expect(xhtmlFix('<span class="ip-origp">12</span>', false, true)).toBe('<span class="ip-origp">〔原12〕</span>');
  });

  it('exports vertical editorial typography as reflow-safe classes', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    interior.layout.language = 'zh-Hant';
    interior.layout.direction = 'vertical';
    interior.chapters = [createChapter('# 標題\n\n## 節標題\n\n正文。')];
    applyStyle(interior, { level: 'book' }, 'chapter', 'CH-08');
    applyStyle(interior, { level: 'book' }, 'section', 'SEC-03');
    applyStyle(interior, { level: 'book' }, 'character', 'CHR-03');
    const result = await buildEpub({ project, interior, volume: 0, cover: COVER });
    const zip = await JSZip.loadAsync(result.bytes);
    const chapter = await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    const css = await zip.file('OEBPS/style.css')!.async('string');
    expect(chapter).toContain('es-CH-08');
    expect(chapter).toContain('es-SEC-03');
    expect(chapter).toContain('es-character-CHR-03');
    expect(css).toContain('.vrtl .ch-head.es-CH-08');
    expect(css).toContain('.vrtl .ip-h.es-SEC-03');
    expect((await checkEpub(result.bytes)).errors).toEqual([]);
  });

  it('compares source content with the actual ZIP, and rejects deleted or changed content', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    interior.layout.autospace = false;
    interior.chapters = [createChapter('# 第一章  原稿\n\n　甲  乙[^a]\n丙\n\n\n丁。\n\n[^a]: 注釋  內容。')];
    const result = await buildEpub({ project, interior, volume: 0, cover: COVER });
    expect((await checkEpub(result.bytes, true, result.audit)).errors).toEqual([]);
    const zip = await JSZip.loadAsync(result.bytes);
    const path = 'OEBPS/text/ch001.xhtml';
    const original = await zip.file(path)!.async('string');
    zip.file(path, original.replace('甲  乙', '甲乙'));
    const changed = await zip.generateAsync({type:'uint8array'});
    expect((await checkEpub(changed, true, result.audit)).errors.join(' ')).toContain('文字或空白不一致');
    zip.file(path, original.replace('注釋  內容', '注釋內容'));
    expect((await checkEpub(await zip.generateAsync({type:'uint8array'}), true, result.audit)).errors.join(' ')).toContain('注釋文字不一致');
    zip.file(path, original.replace(/<p class="ip-p[^"]*"[^>]*>丁。<\/p>/, ''));
    expect((await checkEpub(await zip.generateAsync({type:'uint8array'}), true, result.audit)).errors.join(' ')).toContain('正文區塊數量不一致');
  });


  it('audits repeated note targets and text around inline math in the actual EPUB package', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    interior.layout.autospace = false;
    interior.chapters = [createChapter('# 原稿\n\n甲[^a] 行內 $x$ 公式之後[^a] 乙[^b]。\n\n[^a]: 第一條注釋。\n\n[^b]: 第二條注釋。')];
    const result = await buildEpub({ project, interior, volume: 0, cover: COVER });
    expect((await checkEpub(result.bytes, true, result.audit)).errors).toEqual([]);
    const zip = await JSZip.loadAsync(result.bytes);
    const path = result.audit[0]!.path;
    const original = await zip.file(path)!.async('string');
    const doc = new DOMParser().parseFromString(original, 'application/xml');
    expect(Array.from(doc.querySelectorAll('a[role="doc-noteref"]'), a => a.getAttribute('href'))).toEqual(['#fn-1','#fn-1','#fn-2']);
    expect(doc.querySelector('.ip-mi math')).not.toBeNull();
    const mutations = [
      ['href="#fn-1"', 'href="#fn-2"', '注釋引用數量或指向不一致'],
      ['公式之後', '公式', '文字或空白不一致'],
    ];
    for (const [from, to, message] of mutations) {
      expect(original).toContain(from);
      zip.file(path, original.replace(from!, to!));
      expect((await checkEpub(await zip.generateAsync({type:'uint8array'}), true, result.audit)).errors.join(' ')).toContain(message);
    }
    const inline = doc.querySelector('.ip-mi')!;
    inline.remove();
    zip.file(path, new XMLSerializer().serializeToString(doc));
    expect((await checkEpub(await zip.generateAsync({type:'uint8array'}), true, result.audit)).errors.join(' ')).toContain('文字或空白不一致');
  });

  it('uses the actual packaged chapter, CSS and images for an isolated preview', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    interior.images = [{id:'photo',name:'photo.jpg',src:'data:image/jpeg;base64,'+Buffer.from(COVER).toString('base64'),width:600,height:800}];
    interior.chapters = [createChapter('# 標題\n\n正文[^a]。\n\n![圖說](photo.jpg)\n\n[^a]: 注釋。')];
    const result = await buildEpub({project,interior,volume:0,cover:COVER});
    const preview = await epubChapterPreview(result.bytes, result.audit[0]!.path);
    const doc = new DOMParser().parseFromString(preview, 'text/html');
    expect(doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toContain("default-src 'none'");
    expect(doc.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toMatch(/^data:text\/css/);
    expect(doc.querySelector('figure img')?.getAttribute('src')).toMatch(/^data:image\/jpeg;base64,/);
    expect(doc.querySelector('a[role="doc-noteref"]')?.getAttribute('href')).toBe('#fn-1');
    expect(doc.querySelector('.chapter-flow')?.textContent).toContain('正文');
    await expect(epubChapterPreview(result.bytes,'../outside.xhtml')).rejects.toThrow('無效');
    // A package is not allowed to supply its own frame navigation policy.
    const path=result.audit[0]!.path;
    const zip=await JSZip.loadAsync(result.bytes);
    const original=await zip.file(path)!.async('string');
    zip.file(path,original.replace('</head>','<meta http-equiv="refresh" content="0;url=https://example.invalid/"/><meta http-equiv="Content-Security-Policy" content="default-src *"/></head>').replace('</body>','<script>alert(1)</script><a href="https://example.invalid/" ping="https://example.invalid/" onclick="alert(1)">External</a></body>'));
    const isolated=new DOMParser().parseFromString(await epubChapterPreview(await zip.generateAsync({type:'uint8array'}),path),'text/html');
    expect(isolated.querySelectorAll('meta[http-equiv]')).toHaveLength(1);
    expect(isolated.querySelector('meta[http-equiv]')?.getAttribute('content')).toContain("default-src 'none'");
    expect(isolated.querySelector('script,meta[http-equiv="refresh"],a[ping],a[onclick],a[href^="https:"]')).toBeNull();
    expect(isolated.querySelector('a[role="doc-noteref"]')?.getAttribute('href')).toBe('#fn-1');
  });

  it('inherits horizontal editorial presets and passes book font roles to the collector', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    interior.layout.language = 'zh-Hant';
    interior.layout.direction = 'horizontal';
    interior.layout.bodyFont = 'sans';
    interior.layout.headFont = 'serif';
    interior.chapters = [createChapter('# 標題\n\n## 節標題\n\n正文與*強調*。')];
    applyStyle(interior, { level: 'book' }, 'chapter', 'CH-04');
    applyStyle(interior, { level: 'book' }, 'section', 'SEC-03');
    applyStyle(interior, { level: 'book' }, 'character', 'CHR-03');
    let collected = false;
    const result = await buildEpub({ project, interior, volume: 0, cover: COVER, collectFonts: async (chapters, roles) => {
      expect(chapters.join('')).toContain('正文與');
      expect(roles?.body).toContain('Noto Sans TC');
      expect(roles?.heading).toContain('Noto Serif TC');
      collected = true;
      return { assets: [], licenses: [], warnings: [] };
    } });
    expect(collected).toBe(true);
    const zip = await JSZip.loadAsync(result.bytes);
    const html = await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    const css = await zip.file('OEBPS/style.css')!.async('string');
    expect(html).toContain('es-CH-04');
    expect(html).toContain('es-SEC-03');
    expect(html).toContain('es-character-CHR-03');
    expect(css).toContain('.chapter-flow .ch-head.es-CH-04');
    expect(css).toContain('.chapter-flow.es-character-CHR-03 em');
    expect(css).toContain('text-emphasis-position: under right');
    expect((await checkEpub(result.bytes)).errors).toEqual([]);
  });

  it('packages CH-11 artwork by image ID and keeps the reading flow', async () => {
    const project=createProject('blank');
    const interior=defaultInterior('tc');
    interior.layout.language='zh-Hant';
    interior.layout.direction='vertical';
    interior.chapters=[createChapter('# 標題\n\n正文。')];
    interior.images=[{id:'opening-art',name:'other-name.jpg',src:'data:image/jpeg;base64,'+Buffer.from(COVER).toString('base64'),width:600,height:800}];
    applyStyle(interior,{level:'book'},'chapter','CH-11');
    setStyleProp(interior,{level:'book'},'chapter','imageId',{m:'set',v:'opening-art'});
    const result=await buildEpub({project,interior,volume:0,cover:COVER});
    const zip=await JSZip.loadAsync(result.bytes);
    const html=await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    expect(html).toContain('vimage-flow');
    expect(html).toContain('es-CH-11');
    expect(zip.file('OEBPS/images/img-001.jpg')).not.toBeNull();
    expect((await checkEpub(result.bytes)).errors).toEqual([]);
  });

  it('uses the shared publication-record section order and excludes print-only fields in EPUB', async () => {
    const project=createProject('blank');
    project.content.titleLine1='Publication record test';
    const col=project.content.colophon;
    col.layout.detail='detailed';
    col.layout.fields={};
    col.layout.autoJurisdictionTemplate=false;
    col.publisherAddress='UNIQUE EPUB PUBLISHER ADDRESS';
    col.publisherEmail='publisher@example.test';
    col.firstPublishedPlace='UNIQUE FIRST PLACE';
    col.printer='PRINT ONLY PRINTER';
    project.volumes[0]!.printRun='PRINT ONLY RUN';
    const interior=defaultInterior('tc');
    interior.chapters=[createChapter('# Test\n\n正文。')];
    for(const template of ['international','minimal','edited'] as const){
      col.layout.template=template;
      const expected=colophonText(project,0,'epub');
      const result=await buildEpub({project,interior,volume:0,cover:COVER,uuid:UUID});
      const zip=await JSZip.loadAsync(result.bytes);
      const xml=new DOMParser().parseFromString(await zip.file('OEBPS/text/colophon.xhtml')!.async('string'),'application/xml');
      const main=xml.querySelector('section.colophon > div')!;
      const sections=Array.from(main.children,el=>el.localName==='table'?'rows':el.classList.contains('colophon-rights')?'rights':'catalog');
      const nonempty={rows:expected.rows.length>0,catalog:expected.cip.length>0,rights:!!expected.notice.trim()};
      expect(sections).toEqual((expected.sectionOrder??['catalog','rows','rights']).filter(key=>nonempty[key]));
      expect(main.textContent).toContain('UNIQUE EPUB PUBLISHER ADDRESS');
      expect(main.textContent).toContain('publisher@example.test');
      expect(main.textContent).not.toContain('PRINT ONLY PRINTER');
      expect(main.textContent).not.toContain('PRINT ONLY RUN');
      expect((await checkEpub(result.bytes,true,result.audit)).errors).toEqual([]);
    }
  });

  it('拒絕損壞封面與缺少的正文圖片', async () => {
    const project = createProject('blank');
    const interior = defaultInterior('tc');
    interior.chapters = [createChapter('# Title\n\n![Caption](missing.png)')];
    await expect(buildEpub({ project, interior, volume: 0, cover: new Uint8Array([255, 216, 255, 217]) })).rejects.toThrow('JPEG');
    expect(jpegSize(COVER.slice(0, 1024))).toBeNull();
    await expect(buildEpub({ project, interior, volume: 0, cover: COVER })).rejects.toThrow('圖片遺失');
  });

  it('以 XHTML 方向標記保護 RTL 正文中的網址、數式和程式碼', () => {
    const input = '<p><span class="ip-url">https://example.com</span> <code>x = 1</code></p><div class="ip-math">x + y</div><pre class="ip-code">a &amp; b</pre>';
    const fixed = xhtmlFix(input, true);
    expect(fixed).toContain('<span dir="ltr" class="ip-url">');
    expect(fixed).toContain('<code dir="ltr">');
    expect(fixed).toContain('<div dir="ltr" class="ip-math">');
    expect(fixed).toContain('<pre dir="ltr" class="ip-code">');
  });

  it('偵測 manifest 缺圖、斷掉的章節連結和 XML 損壞', async () => {
    const { zip } = await book('en');
    zip.remove('OEBPS/images/cover.jpg');
    zip.file('OEBPS/text/ch001.xhtml', '<html><broken></html>');
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const result = await checkEpub(bytes);
    expect(result.errors.some((e) => e.includes('cover.jpg'))).toBe(true);
    expect(result.errors.some((e) => e.includes('XML'))).toBe(true);
  });
});

describe('packaged colophon reader', () => {
  it('reads XHTML and CSS from the exact built EPUB; preserves both languages', async () => {
    const { result,zip } = await book('zh-Hant');
    const preview = await readEpubColophonPreview(result.bytes);
    expect(preview.xhtml).toBe(await zip.file('OEBPS/text/colophon.xhtml')!.async('string'));
    expect(preview.css).toBe(await zip.file('OEBPS/style.css')!.async('string'));
    const original = new DOMParser().parseFromString(preview.xhtml,'application/xml');
    const rendered = new DOMParser().parseFromString(preview.srcDoc,'text/html');
    expect(rendered.querySelector('.colophon')?.textContent).toBe(original.getElementsByTagNameNS('http://www.w3.org/1999/xhtml','section')[0]?.textContent);
    expect(rendered.querySelector('.colophon > div[lang="en"]')).not.toBeNull();
    expect(rendered.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toContain("default-src 'none'");
  });
  it('rejects unexpected active elements and missing packaged resources', async () => {
    const { zip } = await book('en');
    const xhtml = await zip.file('OEBPS/text/colophon.xhtml')!.async('string');
    zip.file('OEBPS/text/colophon.xhtml',xhtml.replace('</section>','<script>alert(1)</script></section>'));
    await expect(readEpubColophonPreview(await zip.generateAsync({type:'uint8array'}))).rejects.toThrow('不支援的元素');
    zip.file('OEBPS/text/colophon.xhtml',xhtml);
    zip.remove('OEBPS/style.css');
    await expect(readEpubColophonPreview(await zip.generateAsync({type:'uint8array'}))).rejects.toThrow('缺少版權頁或排印樣式');
  });
});

import {pinnedBookFamily} from '../src/core/onlineFontReference';
it('checks packaged fixed font aliases, manifest media type and license',async()=>{
  const {zip}=await book('en');
  const id='online:s:fixture:1.0.0';
  const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
  const family=pinnedBookFamily(id,pin)!;
  const css=await zip.file('OEBPS/style.css')!.async('string');
  zip.file('OEBPS/style.css',css+'\n@font-face{font-family:"'+family+'";font-weight:400;font-style:normal;src:url("fonts/fixture.woff2") format("woff2");unicode-range:U+0041;}');
  const errors=(await checkEpub(await zip.generateAsync({type:'uint8array'}))).errors;
  expect(errors.some(e=>e.includes('固定字體缺少本機 WOFF2'))).toBe(true);
  expect(errors.some(e=>e.includes('固定字體缺少有效 OFL'))).toBe(true);
});
