// @vitest-environment jsdom
import { applyStyle, setStyleProp } from '../src/interior/styles';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { buildEpub, xhtmlFix } from '../src/interior/epub';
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
