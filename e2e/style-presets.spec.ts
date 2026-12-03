import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Phase 2 樣張：8 款編首、12 款章首、10 款節標題、6 款次級標題，各自套到同一本小書上真的排版，
 * 檢查不溢出、元素帶上正確的樣式 class，截下對應頁面（PROOF_DIR 時另存 PNG）。
 */
const dir = process.env.PROOF_DIR;
const KINDS = [
  ['part', 'part', 8, 'PART'],
  ['chapter', 'opening', 12, 'CH'],
  ['section', 'body', 10, 'SEC'],
  ['subhead', 'body', 6, 'SUB'],
  ['toc', 'toc', 12, 'TOC'],
] as const;
const MASTERS = ['psg-cn-gb', 'psg-uk-penguin'];

for (const template of MASTERS) {
  for (const [kind, proof, count, prefix] of KINDS) {
    test(`${template} ${kind} 樣式樣張`, async ({ page }, info) => {
      test.setTimeout(180_000);
      await page.goto('/');
      for (let i = 1; i <= count; i++) {
        const id = `${prefix}-${String(i).padStart(2, '0')}`;
        const r = await page.evaluate(async ({ template, kind, id, url, stylesUrl }) => {
          const { renderProof } = (await import(url)) as typeof import('./fixtures/styleProof');
          const { applyStyle } = (await import(stylesUrl)) as typeof import('../src/interior/styles');
          return renderProof({ template, patch: (_l, it) => applyStyle(it, { level: 'book' }, kind, id) });
        }, { template, kind, id, url: '/e2e/fixtures/styleProof.ts', stylesUrl: '/src/interior/styles/index.ts' });
        expect(r.overflowAt.filter((x) => !x.endsWith(':title:title')), `${id} ${JSON.stringify(r.warnings)}`).toEqual([]);
        const sel = kind === 'part' ? '.ip-chead.kind-part' : kind === 'chapter' ? '.ip-chead.kind-body' : kind === 'section' ? '.ip-h.ip-h2' : kind === 'toc' ? '.ip-toc.l1' : '.ip-h.ip-h3';
        const cls = (await page.locator(`#proof ${sel}`).first().getAttribute('class')) ?? '';
        // 舊版有對應的章首（CH-01、03、04、07、11）由通用章首構圖本身呈現，不另加 es class
        if (!(kind === 'chapter' && ['CH-01', 'CH-03', 'CH-04', 'CH-07', 'CH-11'].includes(id))) expect(cls, id).toContain(`es-${id}`);
        const own = page.locator(`#proof .ip-page:has(.es-${id})`).first();
        const el = (await own.count()) ? own : page.locator(`#proof .ip-page[data-proof="${proof}"]`).first();
        const png = await el.screenshot();
        if (dir) { mkdirSync(dir, { recursive: true }); await el.screenshot({ path: `${dir}/${template}-${id}.png` }); }
        await info.attach(`${template}-${id}.png`, { body: png, contentType: 'image/png' });
      }
    });
  }
}

test('雙語目錄：標題後的 {= 副語言標題} 排在目錄條目下方，目錄標題加副語言字樣；雙欄目錄排成兩欄', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.evaluate(async ({ url, stylesUrl }) => {
    const { renderProof } = (await import(url)) as typeof import('./fixtures/styleProof');
    const { applyStyle, setStyleProp } = (await import(stylesUrl)) as typeof import('../src/interior/styles');
    const alt: Record<string, string> = { 國家能力的歷史來源: 'The Historical Origins of State Capacity', 市場秩序: 'Market Order', 財政汲取與行政整合: 'Fiscal Extraction and Administrative Integration' };
    return renderProof({ template: 'psg-cn-gb', patch: (l, it) => {
      l.language2 = 'en';
      for (const c of it.chapters) c.md = c.md.replace(/^(#{1,2} .*?)([^\u3000\s]+)$/gm, (m, a, t) => (alt[t] ? `${a}${t} {= ${alt[t]}}` : m));
      applyStyle(it, { level: 'book' }, 'toc', 'TOC-07');
      setStyleProp(it, { level: 'book' }, 'toc', 'bilingual', { m: 'set', v: true });
    } });
  }, { url: '/e2e/fixtures/styleProof.ts', stylesUrl: '/src/interior/styles/index.ts' });
  const toc = page.locator('#proof .ip-page[data-proof="toc"]').first();
  await expect(toc.locator('.ip-toc-title2')).toHaveText('Contents');
  await expect(toc.locator('.ip-toc-alt').first()).toHaveText('The Historical Origins of State Capacity');
  await expect(toc.locator('.ip-frame')).toHaveCount(2);
  // 章名本身不帶 {= …}
  await expect(page.locator('#proof .ip-chead.kind-body .ip-ctitle').first()).not.toContainText('{=');
  if (dir) { mkdirSync(dir, { recursive: true }); await toc.screenshot({ path: `${dir}/toc-bilingual.png` }); }
  await info.attach('toc-bilingual.png', { body: await toc.screenshot(), contentType: 'image/png' });
});
