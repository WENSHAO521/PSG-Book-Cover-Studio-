import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { newBook } from './helpers';

/**
 * 出版驗收（封面）：每一款可選封面 × 左翻／右翻，從同一本合成書輸出
 * 瀏覽器原生 PDF 與 CMYK 點陣 PDF（PSG 歐洲銅版紙描述檔、黑與中性灰只用黑版），
 * 檢查兩者頁面尺寸、總墨量，並留下檔案給 scripts/publication-acceptance.py 逐面板比對位置。
 * 左翻沿用 12 月 10 日比對的條件（148×240 mm、書脊 22.6 mm、勒口 97 mm、出血 3 mm），
 * 右翻另用 18.4 mm 書脊（全球紙種表裡的日本書籍用紙約數），一併檢查新紙種算出的書脊。
 * 只在 PSG_PUBLICATION_ACCEPTANCE=1 時執行。
 */

// 各組互不相干：在 CI 的 publication-acceptance 工作裡分給多個 worker 同時跑。
test.describe.configure({ mode: 'parallel' });

const OUT = process.env.PSG_ACCEPTANCE_DIR ?? 'test-results/publication-acceptance';
const DPI = Number(process.env.PSG_ACCEPTANCE_COVER_DPI ?? 300);
const SHARDS = 6;
const SIDES = [{ side: 'left', spine: 22.6 }, { side: 'right', spine: 18.4 }] as const;

async function templates(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const { PICKABLE } = await import('/src/template/coverTemplates.ts' as string) as typeof import('../src/template/coverTemplates');
    return PICKABLE.map((p) => p.templateId);
  });
}

async function runOne(page: Page, template: string, side: 'left' | 'right', spine: number) {
  await page.evaluate(async ({ template, side, spine }) => {
    const { useEditor } = await import('/src/ui/store.ts' as string) as typeof import('../src/ui/store');
    const { styleFor } = await import('/src/core/project.ts' as string) as typeof import('../src/core/project');
    const store = useEditor.getState();
    store.setPrintKind('jacket'); store.setPrintPart('jacket'); store.setPrintPlate(null); store.setOutputMode('print');
    store.edit('acceptance', (p) => {
      const v = p.volumes[0]!;
      v.spec = { ...v.spec, binding: 'flapped', bindingSide: side, trimWidth: 148, trimHeight: 240, spine, backFlap: 97, frontFlap: 97, bleed: 3 };
      if (template !== 'classic') p.style = { ...p.style, ...styleFor(template), script: 'tc' };
      else p.style.template = 'classic';
      p.content.titleLine1 = '中國制度研究';
      p.content.titleLine2 = 'Governance and Institutions';
      p.content.spineTitle = '中國制度研究';
      p.content.abstract = ['以制度分析與公共治理為主題，探討組織運作、行政流程與政策實踐。 Public governance and institutional change.'];
      p.content.intro = ['本書採用比較研究方法，探討行政組織與制度變遷。 Comparative institutional analysis.'];
      p.content.readers = '研究人員、教師及公共部門管理者。 Researchers and practitioners.';
      p.content.publisherIntro = '學術出版與知識傳播。 Scholarly publishing.';
    });
  }, { template, side, spine });
  const sheet = page.locator('#print-root > .psg-sheet');
  await expect(sheet).toHaveCount(1);
  await sheet.evaluate(async (el) => {
    const { prepareCoverPrintFonts } = await import('/src/ui/snapshot.ts' as string) as typeof import('../src/ui/snapshot');
    await prepareCoverPrintFonts(el as HTMLElement);
  });
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const native = await page.pdf({ preferCSSPageSize: true, printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await page.emulateMedia({ media: 'screen' });
  const output = await page.evaluate(async (dpi) => {
    const { useEditor } = await import('/src/ui/store.ts' as string) as typeof import('../src/ui/store');
    const { bookOf } = await import('/src/core/project.ts' as string) as typeof import('../src/core/project');
    const { geometry } = await import('/src/core/geometry.ts' as string) as typeof import('../src/core/geometry');
    const { renderToCanvas } = await import('/src/ui/snapshot.ts' as string) as typeof import('../src/ui/snapshot');
    const { Sheet } = await import('/src/template/Sheet.tsx' as string) as typeof import('../src/template/Sheet');
    const { loadProfile, rgbaToCmyk } = await import('/src/ui/icc.ts' as string) as typeof import('../src/ui/icc');
    const { buildRasterPdf, deflate, neutralToK, inkCoverage } = await import('/src/core/pdfx.ts' as string) as typeof import('../src/core/pdfx');
    const { preparePsgOutputProfile } = await import('/src/icc/output-profile.ts' as string) as typeof import('../src/icc/output-profile');
    const p = useEditor.getState().project;
    if (!p) throw Error('Missing fixture');
    const book = bookOf(p, 0, 'jacket'), g = geometry(book.spec, 'print');
    // 與 CmykExport 相同的步驟：點陣化 → ICC 轉換 → 中性色只用黑版 → 總墨量 → PDF
    // 診斷書脊作者：記下點陣化前的版面與序列化（SVG foreignObject）後的同一批節點，找出兩邊哪個樣式不同
    const PROPS = ['writing-mode', 'text-orientation', 'text-combine-upright', 'unicode-bidi', 'direction', 'letter-spacing', 'font-size', 'font-family', 'white-space', 'text-wrap', 'line-height', 'width', 'height', 'transform', 'font-feature-settings', 'text-align', 'text-align-last', 'text-justify', 'word-spacing', 'display'];
    const describe = (box: Element | null) => box ? [box, ...box.querySelectorAll('*')].map((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), cls: el.getAttribute('class') ?? '', text: (el.textContent ?? '').trim().slice(0, 12), rects: el.getClientRects().length, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, css: Object.fromEntries(PROPS.map((k) => [k, cs.getPropertyValue(k)])) };
    }) : [];
    const diag: { before: ReturnType<typeof describe>; after: ReturnType<typeof describe> } = { before: [], after: [] };
    const canvas = await renderToCanvas(Sheet({ book, mode: 'print' }), {
      pixelRatio: dpi / 96, physicalSizeMm: g.page, background: book.style.palette.paper, select: (h) => h.querySelector('.psg-sheet'),
      inspectLayout: (node) => { diag.before = describe(node.querySelector('.cm-s-author')); },
      inspectSerializedLayout: async (uri) => {
        const xml = new DOMParser().parseFromString(decodeURIComponent(uri.slice(uri.indexOf(',') + 1)), 'image/svg+xml');
        const root = xml.getElementsByTagNameNS('http://www.w3.org/2000/svg', 'foreignObject')[0]?.firstElementChild;
        if (!root) return;
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-200000px;top:0;';
        host.appendChild(document.importNode(root, true));
        document.body.appendChild(host);
        try { diag.after = describe(host.querySelector('.cm-s-author')); } finally { host.remove(); }
      },
    });
    const { width, height } = canvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Missing raster context');
    const rgba = ctx.getImageData(0, 0, width, height).data;
    canvas.width = canvas.height = 0;
    const loaded = await loadProfile('psg-v2-eu-coated');
    if (!loaded) throw Error('Missing baseline profile');
    const profile = await preparePsgOutputProfile('psg-v2-eu-coated', loaded.bytes);
    const { rgb, cmyk } = await rgbaToCmyk(rgba, loaded.bytes, 'relative');
    neutralToK(rgb, cmyk);
    const ink = inkCoverage(cmyk, 300);
    const pdf = await buildRasterPdf({ pages: [{ widthMm: g.page.width, heightMm: g.page.height, trim: { x: g.bleed, y: g.bleed, width: g.trim.width, height: g.trim.height }, bleed: { x: 0, y: 0, width: g.page.width, height: g.page.height }, image: { width, height, components: 4, deflated: await deflate(cmyk) } }], profile, title: 'Publication acceptance', author: 'PSG' });
    let binary = '';
    for (let i = 0; i < pdf.length; i += 16384) binary += String.fromCharCode(...pdf.subarray(i, i + 16384));
    return { cmykPdf: btoa(binary), geometry: g.page, panels: g.panels, offset: g.offset, width, height, dpi, ink: { max: ink.max, over: ink.over }, diag };
  }, DPI);
  // 書脊作者在點陣化前後不同的節點與樣式，印進記錄（只列有差異的）
  const { before, after } = output.diag;
  const changed = before.flatMap((b, i) => {
    const a = after[i];
    if (!a) return [`#${i} ${b.tag}.${b.cls} 「${b.text}」序列化後不見了`];
    const css = Object.keys(b.css).filter((k) => b.css[k] !== a.css[k]).map((k) => `${k}: ${b.css[k]} → ${a.css[k]}`);
    const box = b.rects !== a.rects || Math.abs(b.w - a.w) > 0.5 || Math.abs(b.h - a.h) > 0.5 ? [`框 ${b.rects}×${b.w}×${b.h} → ${a.rects}×${a.w}×${a.h}`] : [];
    return css.length || box.length ? [`#${i} ${b.tag}.${b.cls} 「${b.text}」 ${[...box, ...css].join('；')}`] : [];
  });
  if (template === 'classic' || changed.length) console.log(`[cmyk-diag] ${template}-${side} ${before.length}/${after.length} 節點${changed.length ? '\n  ' + changed.slice(0, 20).join('\n  ') : ' 無差異'}`);
  return { native, cmyk: Buffer.from(output.cmykPdf, 'base64'), meta: { ...output, cmykPdf: undefined, diag: undefined, spineAuthorDiff: changed.slice(0, 20) } };
}

for (let shard = 0; shard < SHARDS; shard++) {
  test(`出版驗收：封面原生 PDF 與 CMYK 一致（第 ${shard + 1}／${SHARDS} 組）`, async ({ page }) => {
    test.skip(process.env.PSG_PUBLICATION_ACCEPTANCE !== '1', 'Dedicated publication acceptance run');
    test.setTimeout(3_600_000);
    const id = await newBook(page);
    await page.goto('/#/p/' + id + '/cover/cover');
    await expect(page.locator('#print-root > .psg-sheet')).toHaveCount(1);
    const all = await templates(page);
    expect(all.length).toBeGreaterThan(40);
    for (const template of all.filter((_, i) => i % SHARDS === shard)) {
      for (const { side, spine } of SIDES) {
        const dir = join(OUT, 'cover', `${template}-${side}`);
        mkdirSync(dir, { recursive: true });
        const { native, cmyk, meta } = await runOne(page, template, side, spine);
        const expectedWidth = 97 * 2 + 148 * 2 + spine + 6;
        expect.soft(meta.geometry, `${template} ${side} geometry`).toEqual({ width: expectedWidth, height: 246 });
        for (const [name, bytes] of [['native', native], ['cmyk', cmyk]] as const) {
          const doc = await PDFDocument.load(bytes);
          expect.soft(doc.getPageCount(), `${template} ${side} ${name} pages`).toBe(1);
          expect.soft(Math.abs(doc.getPage(0).getWidth() - expectedWidth * 72 / 25.4), `${template} ${side} ${name} width`).toBeLessThan(1.5);
          expect.soft(Math.abs(doc.getPage(0).getHeight() - 246 * 72 / 25.4), `${template} ${side} ${name} height`).toBeLessThan(1.5);
        }
        expect.soft(meta.ink.over, `${template} ${side} TAC over 300%`).toBe(0);
        writeFileSync(join(dir, 'native.pdf'), native);
        writeFileSync(join(dir, 'cmyk.pdf'), cmyk);
        writeFileSync(join(dir, 'geometry.json'), JSON.stringify({ ...meta, template, side, spine }, null, 1) + '\n');
      }
    }
  });
}
