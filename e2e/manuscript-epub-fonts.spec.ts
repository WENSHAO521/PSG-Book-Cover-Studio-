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
