import { expect, test } from '@playwright/test';
test('scholarly component proof renders semantic components and six structured table families', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/masters/?master=psg-se-nordic&components');
    await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-se-nordic', { timeout: 60000 });
    const kinds = ['policy-brief', 'legal-provision', 'judgment', 'historical-source', 'apparatus', 'learning-objective', 'catalogue-entry'];
    for (const kind of kinds) {
        const first = page.locator('#proof-output .ip-box-' + kind + '.is-box-first');
        await expect(first).toHaveCount(1);
        await expect(first.locator('.ip-box-l')).toBeVisible();
    }
    await expect(page.locator('#proof-output .ip-box-learning-objective .ip-mk')).toHaveCount(2);
    await expect(page.locator('#proof-output .ip-box-catalogue-entry .ip-box-l')).toContainText('1.1');
    await expect(page.locator('#proof-output .ip-box-judgment')).toContainText('並非真實判例');
    for (const kind of ['policy-matrix', 'timeline', 'variants', 'research-model', 'artwork-record', 'edition-record']) {
        const table = page.locator('#proof-output .ip-structured-' + kind + ' table');
        await expect(table).toHaveCount(1);
        await expect(table.locator('thead th[scope=col]').first()).toBeVisible();
        await expect(table.locator('tbody th[scope=row]')).toHaveCount(kind === 'artwork-record' ? 4 : ['research-model', 'edition-record'].includes(kind) ? 2 : 1);
    }
    await expect(page.locator('#proof-output .ip-structured-variants')).toContainText('尚待考證');
    await expect(page.locator('#proof-output .ip-structured-research-model')).toContainText('待檢驗');
    await expect(page.locator('#proof-output .ip-structured-artwork-record')).toContainText('尚待確認');
    await expect(page.locator('#proof-output .ip-structured-edition-record')).toContainText('待核實');
    const graph = page.locator('#proof-output .ip-research-diagram');
    await expect(graph).toHaveCount(1);
    await expect(graph.locator('svg')).toBeVisible();
    await expect(graph.locator('svg rect')).toHaveCount(3);
    await expect(graph.locator('.ip-model-legend li')).toHaveCount(2);
    await expect(graph).toContainText('H2：待檢驗');
    for (const kind of ['artwork', 'facsimile']) {
        const plate = page.locator('#proof-output .ip-plate-' + kind);
        await expect(plate).toHaveCount(1);
        await expect(plate.locator('figure img')).toBeVisible();
        await expect(plate.locator('dl dt')).toHaveCount(2);
        await expect(plate.locator('dl dd')).toHaveCount(2);
    }
    await expect(page.locator('#proof-output #art-proof')).toHaveCount(1);
    await expect(page.locator('#proof-output #source-proof')).toHaveCount(1);
});
