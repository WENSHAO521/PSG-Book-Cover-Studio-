import { expect, test } from '@playwright/test';
test('full proof inspection keeps real indices and never separates a facing spread', async ({ page }) => {
    test.setTimeout(150000);
    await page.goto('/masters/?master=psg-kr-essay&uniform&audit');
    const output = page.locator('#proof-output');
    await expect(output).toHaveAttribute('data-master', 'psg-kr-essay', { timeout: 60000 });
    const cards = output.locator('.proof-page');
    const before = await cards.evaluateAll(nodes => nodes.map(el => ({ index: el.getAttribute('data-proof-index'), folio: el.getAttribute('data-proof-folio'), kind: el.getAttribute('data-proof-kind'), html: el.querySelector('.ip-page')?.getAttribute('data-index') })));
    expect(before.map(x => Number(x.index))).toEqual(before.map((_, i) => i));
    expect(before.every(x => x.index === x.html)).toBe(true);
    const focus = page.locator('#proof-focus');
    for (const type of ['opening', 'body', 'toc', 'figure', 'table', 'notes', 'front', 'index', 'blank']) {
        await focus.selectOption(type);
        const visible = output.locator('.proof-page:visible');
        expect(await visible.count(), type).toBeGreaterThan(0);
        const ok = await visible.evaluateAll(nodes => nodes.every(el => {
            const type = document.querySelector('#proof-focus').value;
            const pair = el.parentElement?.classList.contains('proof-facing-spread') ? el.parentElement : undefined;
            return (el.getAttribute('data-proof-tags') ?? '').split(' ').includes(type) || !!pair?.querySelector('[data-proof-tags~="' + type + '"]');
        }));
        expect(ok, type).toBe(true);
        expect(await cards.evaluateAll(nodes => nodes.map(el => el.getAttribute('data-proof-index')))).toEqual(before.map(x => x.index));
    }
    await focus.selectOption('figure');
    await expect(output.locator('.proof-facing-spread:visible .proof-page:visible')).toHaveCount(2);
    await expect(output.locator('.ip-fig img:visible').first()).toBeVisible();
    await focus.selectOption('all');
    expect(await output.locator('.proof-page:visible').count()).toBe(before.length);
    await page.locator('button[data-master="psg-cn-gb"]').click();
    await expect(output).toHaveAttribute('data-master', 'psg-cn-gb', { timeout: 60000 });
    await focus.selectOption('body');
    await expect(output.locator('.proof-facing-spread:visible .proof-page:visible')).toHaveCount(2);
});
