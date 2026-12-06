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
];
const MASTERS = ['psg-cn-gb', 'psg-uk-penguin'];
for (const template of MASTERS) {
    for (const [kind, proof, count, prefix] of KINDS) {
        test(`${template} ${kind} 樣式樣張`, async ({ page }, info) => {
            test.setTimeout(180_000);
            await page.goto('/');
            for (let i = 1; i <= count; i++) {
                const id = `${prefix}-${String(i).padStart(2, '0')}`;
                const r = await page.evaluate(async ({ template, kind, id, url, stylesUrl }) => {
                    const { renderProof } = (await import(url));
                    const { applyStyle } = (await import(stylesUrl));
                    return renderProof({ template, patch: (_l, it) => applyStyle(it, { level: 'book' }, kind, id) });
                }, { template, kind, id, url: '/e2e/fixtures/styleProof.ts', stylesUrl: '/src/interior/styles/index.ts' });
                expect(r.overflowAt.filter((x) => !x.endsWith(':title:title')), `${id} ${JSON.stringify(r.warnings)}`).toEqual([]);
                const sel = kind === 'part' ? '.ip-chead.kind-part' : kind === 'chapter' ? '.ip-chead.kind-body' : kind === 'section' ? '.ip-h.ip-h2' : kind === 'toc' ? '.ip-toc.l1' : '.ip-h.ip-h3';
                const cls = (await page.locator(`#proof ${sel}`).first().getAttribute('class')) ?? '';
                // 舊版有對應的章首（CH-01、03、04、07、11）由通用章首構圖本身呈現，不另加 es class
                if (!(kind === 'chapter' && ['CH-01', 'CH-03', 'CH-04', 'CH-07', 'CH-11'].includes(id)))
                    expect(cls, id).toContain(`es-${id}`);
                const own = page.locator(`#proof .ip-page:has(.es-${id})`).first();
                const el = (await own.count()) ? own : page.locator(`#proof .ip-page[data-proof="${proof}"]`).first();
                const png = await el.screenshot();
                if (dir) {
                    mkdirSync(dir, { recursive: true });
                    await el.screenshot({ path: `${dir}/${template}-${id}.png` });
                }
                await info.attach(`${template}-${id}.png`, { body: png, contentType: 'image/png' });
            }
        });
    }
}
test('雙語目錄：標題後的 {= 副語言標題} 排在目錄條目下方，目錄標題加副語言字樣；雙欄目錄排成兩欄', async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.evaluate(async ({ url, stylesUrl }) => {
        const { renderProof } = (await import(url));
        const { applyStyle, setStyleProp } = (await import(stylesUrl));
        const alt = { 國家能力的歷史來源: 'The Historical Origins of State Capacity', 市場秩序: 'Market Order', 財政汲取與行政整合: 'Fiscal Extraction and Administrative Integration' };
        return renderProof({ template: 'psg-cn-gb', patch: (l, it) => {
                l.language2 = 'en';
                for (const c of it.chapters)
                    c.md = c.md.replace(/^(#{1,2} .*?)([^\u3000\s]+)$/gm, (m, a, t) => (alt[t] ? `${a}${t} {= ${alt[t]}}` : m));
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
    if (dir) {
        mkdirSync(dir, { recursive: true });
        await toc.screenshot({ path: `${dir}/toc-bilingual.png` });
    }
    await info.attach('toc-bilingual.png', { body: await toc.screenshot(), contentType: 'image/png' });
});
/** Phase 4：書前書後頁、頁眉頁腳、引文、強調、表格。後三類是全書層的根節點 class，截含該元素的頁。 */
const ROOT_KINDS = [
    ['matter', 6, 'FM', '.ip-page:has(.ip-chead.kind-front)'],
    ['running', 8, 'RUN', '.ip-page.kind-body:has(.ip-rh)'],
    ['paragraph', 4, 'PARA', '.ip-page:has(.ip-quote)'],
    ['character', 4, 'CHR', '.ip-page:has(.ip-frame em)'],
    ['object', 4, 'OBJ', '.ip-page:has(.ip-tbl)'],
];
for (const [kind, count, prefix, pageSel] of ROOT_KINDS) {
    test(`psg-cn-gb ${kind} 樣式樣張`, async ({ page }, info) => {
        test.setTimeout(180_000);
        await page.goto('/');
        for (let i = 1; i <= count; i++) {
            const id = `${prefix}-${String(i).padStart(2, '0')}`;
            const r = await page.evaluate(async ({ kind, id, url, stylesUrl }) => {
                const { renderProof } = (await import(url));
                const { applyStyle } = (await import(stylesUrl));
                return renderProof({ template: 'psg-cn-gb', patch: (_l, it) => {
                        const ch = it.chapters.find((c) => c.md.startsWith('# 第一章'));
                        ch.md = ch.md.replace('## 第一節', '> 制度能力取決於不同層級能否交換資訊，地方經驗經過整理後才能回到中央決策。\n\n國家能力的*關鍵*在於*資訊*能否流通。\n\n| 層級 | 財政 | 人事 |\n| --- | --- | --- |\n| 中央 | 62 | 18 |\n| 地方 | 38 | 82 |\n\nTable: 各層級的財政與人事比重\n\n## 第一節');
                        applyStyle(it, { level: 'book' }, kind, id);
                    } });
            }, { kind, id, url: '/e2e/fixtures/styleProof.ts', stylesUrl: '/src/interior/styles/index.ts' });
            expect(r.overflowAt.filter((x) => !x.endsWith(':title:title')), `${id} ${JSON.stringify(r.warnings)}`).toEqual([]);
            if (kind === 'matter')
                expect(await page.locator('#proof .ip-chead.kind-front').first().getAttribute('class')).toContain(`es-${id}`);
            else
                expect(await page.locator('#proof').getAttribute('class')).toContain(`es-${kind}-${id}`);
            const el = page.locator(`#proof ${pageSel}`).first();
            const png = await el.screenshot();
            if (dir) {
                mkdirSync(dir, { recursive: true });
                await el.screenshot({ path: `${dir}/psg-cn-gb-${id}.png` });
            }
            await info.attach(`${id}.png`, { body: png, contentType: 'image/png' });
        }
    });
}
