import { expect, test } from '@playwright/test';

/**
 * PDF/X-1a 結構自查：在真實瀏覽器裡用內建 PSG CMYK 設定檔做一次完整的轉換與寫檔，
 * 再跑本工具的結構自查，每一項都要符合。這是軟體檢查，不是第三方 PDF/X 預檢。
 */
test('點陣 CMYK PDF 用內建設定檔輸出後，結構自查全部符合', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#/');
  const result = await page.evaluate(async () => {
    const iccUrl = '/src/ui/icc.ts', pdfxUrl = '/src/core/pdfx.ts', checkUrl = '/src/core/pdfxCheck.ts';
    const { loadProfile, rgbaToCmyk } = await import(iccUrl) as typeof import('../src/ui/icc');
    const { buildRasterPdf, deflate } = await import(pdfxUrl) as typeof import('../src/core/pdfx');
    const { checkPdfxStructure, pdfxCheckSummary } = await import(checkUrl) as typeof import('../src/core/pdfxCheck');
    const profile = await loadProfile('psg-v2-eu-coated');
    if (!profile) throw Error('missing profile');
    const px = new Uint8ClampedArray(8 * 4 * 4);
    for (let i = 0; i < px.length; i += 4) { px[i] = (i * 7) % 256; px[i + 1] = (i * 13) % 256; px[i + 2] = (i * 29) % 256; px[i + 3] = 255; }
    const { cmyk } = await rgbaToCmyk(px, profile.bytes, 'relative');
    const pdf = await buildRasterPdf({
      pages: [{ widthMm: 100, heightMm: 50, trim: { x: 3, y: 3, width: 94, height: 44 }, bleed: { x: 0, y: 0, width: 100, height: 50 }, image: { width: 8, height: 4, components: 4, deflated: await deflate(cmyk) } }],
      profile: { bytes: profile.bytes, name: profile.name, registeredCondition: 'FOGRA51' },
      title: '結構自查',
      author: 'PSG',
    });
    const r = await checkPdfxStructure(pdf);
    return { failed: r.items.filter((i) => !i.ok), count: r.items.length, summary: pdfxCheckSummary(r) };
  });
  console.log(`[pdfx-check] ${result.summary}`);
  expect(result.failed).toEqual([]);
  expect(result.count).toBeGreaterThanOrEqual(18);
  expect(result.summary).toContain('不是第三方 PDF/X 預檢');
});
