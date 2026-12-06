import { expect, test } from '@playwright/test';
test('two masters share the exact fixture and physical scale with separate real page counts', async ({ page }) => {
    test.setTimeout(150000);
    await page.goto('/masters/?master=psg-fr-gallimard&compare=psg-ch-swiss&audit');
    const output = page.locator('#proof-output');
    await expect(output).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    await expect(output).toHaveAttribute('data-compare', 'psg-ch-swiss');
    await expect(page.locator('#uniform')).toBeChecked();
    await expect(page.locator('#uniform')).toBeDisabled();
    const lanes = output.locator('.proof-lane');
    await expect(lanes).toHaveCount(2);
    const original = await lanes.evaluateAll(nodes => nodes.map(lane => {
        const pages = Array.from(lane.querySelectorAll('.ip-page'));
        const box = pages[0].getBoundingClientRect();
        const prose = pages.map(p => Array.from(p.querySelectorAll('.ip-frame .ip-p')).map(el => el.textContent ?? '').join('')).join('').replace(/\s+/g, '');
        return { id: lane.getAttribute('data-proof-master'), trim: lane.getAttribute('data-trim'), fixture: lane.getAttribute('data-fixture'), width: box.width, height: box.height, prose, indices: pages.map(p => p.dataset.index) };
    }));
    expect(original.map(x => x.trim)).toEqual(['170x240', '170x240']);
    expect(original.map(x => x.fixture)).toEqual(['shared', 'shared']);
    expect(original[0].width).toBeCloseTo(original[1].width, 0);
    expect(original[0].height).toBeCloseTo(original[1].height, 0);
    for (const row of original) {
        expect(row.prose).toContain('正文完整性檢核');
        expect(row.prose).toContain('圖版後正文完整性檢核');
        expect(row.indices).toEqual(row.indices.map((_, i) => String(i)));
    }
    await page.locator('#proof-focus').selectOption('opening');
    for (const lane of await lanes.all())
        expect(await lane.locator('.proof-page:visible').count()).toBeGreaterThan(0);
    await page.locator('#mono').check();
    await expect(output).toHaveClass(/proof-mono/);
    expect(await lanes.evaluateAll(nodes => nodes.map(l => Array.from(l.querySelectorAll('.ip-page')).map(p => p.dataset.index)))).toEqual(original.map(x => x.indices));
    await page.locator('#proof-compare').selectOption('');
    await expect(output).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
    await expect(lanes).toHaveCount(1);
    await expect(page.locator('#uniform')).not.toBeChecked();
    await expect(page.locator('#uniform')).toBeEnabled();
});
