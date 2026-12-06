import { expect, test } from '@playwright/test';
import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';
import { finishPdf } from '../src/ui/pdfFinish';
import { confirmIsbns, newBook } from './helpers';
test('交印 PDF 的目錄可點擊：列印 DOM 帶連結，存成 PDF 後第二步整理成直接指向章首頁', async ({ page }, info) => {
    test.setTimeout(150_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = await newBook(page, true);
    await confirmIsbns(page, id);
    await page.goto(`/#/p/${id}/layout/design`);
    await expect(page.locator('.pv-stage .ip-page .ip-toc').first()).toBeVisible({ timeout: 60_000 });
    // 預覽不加連結（點了會改掉網址路由）
    await expect(page.locator('.pv-stage .ip-toc-link')).toHaveCount(0);
    await page.getByRole('button', { name: '輸出正文', exact: true }).click();
    await page.evaluate(() => { window.print = () => { document.body.dataset.proofPrint = 'ready'; }; });
    await page.getByRole('button', { name: '列印為 PDF', exact: true }).click();
    await expect(page.locator('body')).toHaveAttribute('data-proof-print', 'ready', { timeout: 60_000 });
    const links = page.locator('#print-root .ip-toc-link');
    const n = await links.count();
    expect(n).toBeGreaterThan(1);
    // 每個連結都指向列印 DOM 裡存在的頁，而且那一頁有該章的內容
    const targets = await links.evaluateAll((as) => as.map((a) => {
        const id = a.getAttribute('href').slice(1);
        const page = document.getElementById(id);
        const title = a.parentElement.querySelector('.ip-toc-t').firstChild.textContent.trim();
        return { ok: !!page && page.classList.contains('ip-page'), has: !!page && page.textContent.includes(title.slice(0, 4)), title };
    }));
    for (const t of targets)
        expect(t, t.title).toEqual(expect.objectContaining({ ok: true, has: true }));
    const raw = await page.pdf({ printBackground: true, preferCSSPageSize: true });
    const r = await finishPdf(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), { targets: [], title: 't', author: 'a' });
    expect(r.links).toBe(n);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.catalog.get(PDFName.of('Dests'))).toBeUndefined();
    const pages = doc.getPages();
    const refs = new Set(pages.map((p) => p.ref.toString()));
    let checked = 0;
    for (const p of pages) {
        const annots = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
        for (let i = 0; i < (annots?.size() ?? 0); i++) {
            const a = annots.lookup(i);
            const dest = a.lookup(PDFName.of('Dest'), PDFArray);
            expect(refs.has(dest.get(0).toString())).toBe(true);
            checked++;
        }
    }
    expect(checked).toBe(n);
    await info.attach('finished.pdf', { body: Buffer.from(r.bytes), contentType: 'application/pdf' });
    await page.evaluate(() => { delete document.body.dataset.proofPrint; window.dispatchEvent(new Event('afterprint')); });
    expect(errors).toEqual([]);
});
