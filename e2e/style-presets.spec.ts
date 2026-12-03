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
        const sel = kind === 'part' ? '.ip-chead.kind-part' : kind === 'chapter' ? '.ip-chead.kind-body' : kind === 'section' ? '.ip-h.ip-h2' : '.ip-h.ip-h3';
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
