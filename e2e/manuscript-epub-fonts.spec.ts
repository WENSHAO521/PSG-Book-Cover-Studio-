import { expect, test } from '@playwright/test';

test('EPUB includes real same-origin font slices and their license notice',async ({page}) => {
  test.setTimeout(120_000);
  await page.goto('/#/');
  const result = await page.evaluate(async ({url}) => {
    const {collectEpubFonts} = await import(url) as typeof import('../src/interior/epubFonts');
    const bundle = await collectEpubFonts(['<p><span class="ip-inline-format" style="font-family: Noto Serif TC, serif">中文ABC</span></p>']);
    return {count:bundle.assets.length,licenses:bundle.licenses.map(f=>f.name),warnings:bundle.warnings,signatures:bundle.assets.map(f=>String.fromCharCode(...f.bytes.slice(0,4)))};
  },{url:'/src/interior/epubFonts.ts'});
  expect(result.count).toBeGreaterThan(0);
  expect(result.licenses).toContain('noto-serif-tc.txt');
  expect(result.warnings).toEqual([]);
  expect(new Set(result.signatures)).toEqual(new Set(['wOF2']));
});

test('EPUB packages CJK fallback only when the primary Latin font lacks glyphs',async ({page}) => {
  test.setTimeout(120_000);
  await page.goto('/#/');
  const result = await page.evaluate(async ({url}) => {
    const {collectEpubFonts} = await import(url) as typeof import('../src/interior/epubFonts');
    const bundle = await collectEpubFonts(['<p><span class="ip-inline-format" style="font-family: Noto Serif, Noto Serif TC, Noto Serif KR, Noto Serif JP, serif">English 中文 한국어 日本語</span></p>']);
    return {css:bundle.assets.map(f=>f.css).join('\n'),licenses:bundle.licenses.map(f=>f.name),names:bundle.assets.map(f=>f.name),warnings:bundle.warnings};
  },{url:'/src/interior/epubFonts.ts'});
  expect(result.css).toContain('font-family:"Noto Serif"');
  expect(result.css).toContain('font-family:"Noto Serif TC"');
  expect(result.licenses).toContain('noto-serif-tc.txt');
  expect(new Set(result.names).size).toBe(result.names.length);
  expect(result.warnings).toEqual([]);
});

test('EPUB collects body and heading font roles without overriding nested inline formatting', async ({page}) => {
  test.setTimeout(120_000);
  await page.goto('/#/');
  const result = await page.evaluate(async ({url}) => {
    const {collectEpubFonts} = await import(url) as typeof import('../src/interior/epubFonts');
    const bundle = await collectEpubFonts([
      '<h1>標題</h1><p>正文<span class="ip-inline-format" style="font-family:Noto Serif TC,serif"><span class="ip-inline-format" style="color:#aa0000">局部</span></span></p>'
    ], {rules:[],css:'',body:['Noto Sans TC','sans-serif'],heading:['Noto Serif TC','serif']});
    return {css:bundle.assets.map(f=>f.css).join('\n'),licenses:bundle.licenses.map(f=>f.name),names:bundle.assets.map(f=>f.name),warnings:bundle.warnings};
  },{url:'/src/interior/epubFonts.ts'});
  expect(result.css).toContain('font-family:"Noto Sans TC"');
  expect(result.css).toContain('font-family:"Noto Serif TC"');
  expect(result.licenses).toContain('noto-sans-tc.txt');
  expect(result.licenses).toContain('noto-serif-tc.txt');
  expect(new Set(result.names).size).toBe(result.names.length);
  expect(result.warnings).toEqual([]);
});


test('real EPUB packages authored text, local fonts, notes and both reading previews', async ({page}) => {
  test.setTimeout(180_000);
  await page.goto('/#/');
  const result=await page.evaluate(async (urls)=>{
    const [{createProject},{defaultInterior,createChapter},{buildEpub},{checkEpub},{collectEpubFonts},{epubChapterPreview},{readEpubColophonPreview}]=await Promise.all([
      import(urls.project) as Promise<typeof import('../src/core/project')>,
      import(urls.interior) as Promise<typeof import('../src/core/interior')>,
      import(urls.epub) as Promise<typeof import('../src/interior/epub')>,
      import(urls.check) as Promise<typeof import('../src/interior/epubCheck')>,
      import(urls.fonts) as Promise<typeof import('../src/interior/epubFonts')>,
      import(urls.preview) as Promise<typeof import('../src/interior/epubPreview')>,
      import(urls.colophon) as Promise<typeof import('../src/interior/epubColophonPreview')>,
    ]);
    const project=createProject('blank');
    project.content.titleLine1='EPUB audit specimen';
    const interior=defaultInterior('tc');
    Object.assign(interior.layout,{language:'zh-Hant',direction:'horizontal',manuscriptMode:'faithful',autospace:false,bodyFont:'sans',headFont:'serif'});
    interior.chapters=[createChapter('# 原稿標題\n\n　甲  乙[^a]。\n丙。\n\n[^a]: 注釋  文字。')];
    const canvas=document.createElement('canvas');
    canvas.width=120;canvas.height=180;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Canvas unavailable');
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,120,180);
    const cover=Uint8Array.from(atob(canvas.toDataURL('image/jpeg').split(',')[1]!),c=>c.charCodeAt(0));
    const packed=await buildEpub({project,interior,volume:0,cover,collectFonts:collectEpubFonts});
    const check=await checkEpub(packed.bytes,true,packed.audit);
    const html=await epubChapterPreview(packed.bytes,packed.audit[0]!.path);
    const doc=new DOMParser().parseFromString(html,'text/html');
    const href=doc.querySelector('link[rel="stylesheet"]')?.getAttribute('href')??'';
    const css=decodeURIComponent(href.slice(href.indexOf(',')+1));
    const colophon=await readEpubColophonPreview(packed.bytes);
    return {errors:check.errors,chapters:packed.chapters,notes:packed.notes,
      text:doc.querySelector('.chapter-flow')?.textContent??'',
      note:doc.querySelector('a[role="doc-noteref"]')?.getAttribute('href'),
      backlink:doc.querySelector('a[role="doc-backlink"]')?.getAttribute('href'),
      embedded:css.includes('data:font/woff2;base64,'),
      bodyFont:css.includes('font-family:"Noto Sans TC"'),
      headingFont:css.includes('font-family:"Noto Serif TC"'),
      csp:doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content'),
      colophon:colophon.srcDoc.includes('colophon')};
  },{project:'/src/core/project.ts',interior:'/src/core/interior.ts',epub:'/src/interior/epub.ts',check:'/src/interior/epubCheck.ts',fonts:'/src/interior/epubFonts.ts',preview:'/src/interior/epubPreview.ts',colophon:'/src/interior/epubColophonPreview.ts'});
  expect(result.errors).toEqual([]);
  expect(result.chapters).toBe(1);
  expect(result.notes).toBe(1);
  expect(result.text).toContain('甲  乙');
  expect(result.text).toContain('注釋  文字');
  expect(result.note).toBe('#fn-1');
  expect(result.backlink).toBe('#fnref-1');
  expect(result.embedded).toBe(true);
  expect(result.bodyFont).toBe(true);
  expect(result.headingFont).toBe(true);
  expect(result.csp).toContain("default-src 'none'");
  expect(result.colophon).toBe(true);
});
