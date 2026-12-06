import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';
async function fixture(page, leaves, volumes) {
    await page.goto('/#/');
    return page.evaluate(async ({ leaves, volumes, projectURL, interiorURL, storageURL }) => {
        const { createProject, createVolume } = await import(projectURL);
        const { defaultInterior, createChapter } = await import(interiorURL);
        const { saveProject } = await import(storageURL);
        const p = createProject('blank');
        p.name = 'PSG stress ' + leaves + ' x ' + volumes;
        for (let i = 1; i < volumes; i++)
            p.volumes.push(createVolume(p.volumes[0].spec, '第 ' + (i + 1) + ' 冊'));
        const it = defaultInterior('tc');
        it.front.titlePage = false;
        it.front.colophon = false;
        it.front.setToc = volumes > 1 ? 'every' : 'off';
        for (let v = 0; v < volumes; v++) {
            it.paging[p.volumes[v].id] = { startPage: v ? null : 1 };
            for (let start = 0; start < leaves; start += 25) {
                const text = Array.from({ length: Math.min(25, leaves - start) }, (_, i) => 'PSG-V' + (v + 1) + '-P' + (start + i + 1) + '。制度研究與實證資料。').join('\n\n<!-- pagebreak -->\n\n');
                it.chapters.push(createChapter('# 壓力測試第 ' + (v + 1) + ' 冊第 ' + (start + 1) + ' 章\n\n' + text, v));
            }
        }
        p.interior = it;
        await saveProject(p);
        return p.id;
    }, { leaves, volumes, projectURL: '/src/core/project.ts', interiorURL: '/src/core/interior.ts', storageURL: '/src/core/storage.ts' });
}
async function ready(page) {
    await expect(page.getByRole('button', { name: '輸出正文', exact: true })).toBeEnabled({ timeout: 180_000 });
}
async function proof(page, expected, last) {
    await page.evaluate(() => { window.print = () => { document.body.dataset.stressPrint = 'ready'; }; });
    await page.getByRole('button', { name: '輸出正文', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '輸出正文' });
    await dialog.getByRole('button', { name: '列印為 PDF', exact: true }).click();
    await expect(page.locator('body')).toHaveAttribute('data-stress-print', 'ready', { timeout: 60_000 });
    const root = page.locator('#print-root');
    await expect(root.locator('.ip-page')).toHaveCount(expected, { timeout: 60_000 });
    expect(await root.textContent()).toContain(last);
    const t = Date.now();
    const bytes = await page.pdf({ printBackground: true, preferCSSPageSize: true });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(expected);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    return { pdfPages: pdf.getPageCount(), pdfBytes: bytes.length, pdfMs: Date.now() - t };
}
async function record(info, name, evidence) {
    const json = JSON.stringify(evidence, null, 2);
    await writeFile(info.outputPath('performance-' + name + '.json'), json);
    await info.attach('performance-' + name, { body: json, contentType: 'application/json' });
}
for (const leaves of [300, 600, 1000]) {
    test('long book: ' + leaves + ' authored pages, windowing, navigation and complete PDF', async ({ page }, info) => {
        test.setTimeout(360_000);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const id = await fixture(page, leaves, 1);
        const started = Date.now();
        await page.goto('/#/p/' + id + '/layout/design');
        await ready(page);
        const layoutMs = Date.now() - started;
        const stage = page.locator('.pv-stage.is-windowed');
        await expect(stage).toBeVisible();
        const slots = stage.locator('[data-preview-index]');
        const total = await slots.count();
        expect(total).toBeGreaterThanOrEqual(leaves);
        const active = () => stage.locator('.ip-page').count();
        await expect.poll(active).toBeGreaterThan(0);
        await expect.poll(active).toBeLessThan(Math.min(100, total / 2));
        const mountedStart = await active();
        const jump = Math.floor(total / 2);
        const navigationStart = Date.now();
        await page.locator('#pv-jump').fill('#' + (jump + 1));
        await page.getByRole('button', { name: '前往指定頁碼' }).click();
        await expect(stage.locator('[data-preview-index="' + jump + '"] .ip-page')).toBeVisible({ timeout: 20_000 });
        const jumpMs = Date.now() - navigationStart;
        await page.getByRole('radio', { name: '單頁', exact: true }).click();
        await expect(stage).not.toHaveClass(/is-spread/);
        await page.getByRole('button', { name: '末頁', exact: true }).click();
        await expect(stage.locator('[data-preview-index="' + (total - 1) + '"] .ip-page')).toBeVisible({ timeout: 20_000 });
        await expect.poll(active).toBeLessThan(Math.min(100, total / 2));
        const mountedEnd = await active();
        await page.getByRole('radio', { name: '對頁', exact: true }).click();
        await page.getByRole('button', { name: '首頁', exact: true }).click();
        await expect(stage.locator('[data-preview-index="0"] .ip-page')).toBeVisible({ timeout: 20_000 });
        await expect(slots).toHaveCount(total);
        const output = await proof(page, total, 'PSG-V1-P' + leaves);
        await record(info, 'long-' + leaves, { authoredPages: leaves, actualPages: total, layoutMs, jumpMs, mountedStart, mountedEnd, ...output });
    });
}
for (const volumes of [2, 4, 8]) {
    test('multi-volume: ' + volumes + ' volumes, set contents and switching', async ({ page }, info) => {
        test.setTimeout(360_000);
        const leaves = 30;
        const id = await fixture(page, leaves, volumes);
        await page.goto('/#/p/' + id + '/layout/design');
        const timings = [];
        for (let v = 0; v < volumes; v++) {
            const start = Date.now();
            if (v)
                await page.getByLabel('目前分冊').selectOption(String(v));
            await ready(page);
            const preview = page.locator('.pv-stage');
            await expect(preview).toContainText('PSG-V' + (v + 1) + '-P' + leaves, { timeout: 60_000 });
            const total = await preview.locator('[data-preview-index]').count();
            expect(total).toBeGreaterThanOrEqual(leaves);
            const toc = preview.locator('.ip-toc[data-toc-scope="set"]');
            expect(await toc.count()).toBeGreaterThan(0);
            await expect(toc.first()).toBeAttached();
            // 中文排版會整理漢字與數字間的空白；逐條驗證每冊兩章，而非比對原稿空格。
            const rows = await toc.locator('.ip-toc-t').allTextContents();
            const titles = rows.map(title => title.replace(/\s+/g, ''));
            for (let n = 1; n <= volumes; n++) {
                for (const chapter of [1, 26]) {
                    expect(titles.filter(title => title.includes('壓力測試第' + n + '冊第' + chapter + '章'))).toHaveLength(1);
                }
            }
            timings.push({ volume: v + 1, elapsedMs: Date.now() - start, pages: total });
        }
        const output = await proof(page, timings.at(-1).pages, 'PSG-V' + volumes + '-P' + leaves);
        await record(info, 'volumes-' + volumes, { volumes, authoredPagesPerVolume: leaves, timings, ...output });
    });
}
