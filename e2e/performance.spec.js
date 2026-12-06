import { expect, test } from '@playwright/test';
import { newBook } from './helpers';
test('配色連續更新後封面、預設模板、儲存及復原一致', async ({ page }, info) => {
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    const color = page.locator('input[type="color"]').first();
    // 常用母版的縮圖保留母版預設配色，不跟著書稿改色
    const thumb = page.getByRole('radiogroup', { name: '常用的封面母版' }).locator('.cm-flat').first();
    const canvas = page.locator('#canvas-jacket .psg-jacket').first();
    await expect(color).toBeVisible();
    const original = await color.inputValue();
    const palette = await thumb.evaluate(el => getComputedStyle(el).backgroundColor);
    const final = original === '#25476a' ? '#365879' : '#25476a';
    const result = await color.evaluate(async (el, finalColor) => {
        const input = el;
        const start = performance.now();
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const durations = [];
        for (let i = 0; i < 20; i++) {
            const t = performance.now();
            set.call(input, i === 19 ? finalColor : '#' + (0x234500 + i * 37).toString(16).padStart(6, '0'));
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise(resolve => requestAnimationFrame(() => resolve()));
            durations.push(performance.now() - t);
        }
        return { elapsedMs: performance.now() - start, maxFrameMs: Math.max(...durations), samples: durations };
    }, final);
    await info.attach('palette-frame-timing.json', { body: JSON.stringify(result), contentType: 'application/json' });
    await expect(color).toHaveValue(final);
    await expect.poll(() => canvas.evaluate(el => getComputedStyle(el).getPropertyValue('--psg-paper').trim())).toBe(final);
    await expect.poll(() => thumb.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(palette);
    await expect(page.getByRole('status').filter({ hasText: '已儲存' })).toBeVisible();
    await page.getByRole('button', { name: '復原', exact: true }).click();
    await expect(color).toHaveValue(original);
    await page.getByRole('button', { name: '重做', exact: true }).click();
    await expect(color).toHaveValue(final);
    await expect(page.getByRole('status').filter({ hasText: '已儲存' })).toBeVisible();
    await page.reload();
    await expect(color).toHaveValue(final);
});
test('面板拖曳只在結束時保存偏好', async ({ page }) => {
    await newBook(page);
    await page.evaluate(() => {
        const writes = [];
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (key === 'qjyw.layout')
                writes.push(value);
            return set.call(this, key, value);
        };
        Object.assign(window, { __panelWrites: writes });
    });
    const handle = page.getByRole('separator', { name: '調整面板寬度' });
    const box = (await handle.boundingBox());
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 24 });
    const writes = () => page.evaluate(() => window.__panelWrites.length);
    expect(await writes()).toBe(0);
    await page.mouse.up();
    await expect.poll(writes).toBe(1);
});
test('長書預覽只掛載附近書頁，末頁與首頁定位不丟失', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');
    const id = await page.evaluate(async ({ projectURL, interiorURL, storageURL }) => {
        const { createProject } = await import(projectURL);
        const { defaultInterior, createChapter } = await import(interiorURL);
        const { saveProject } = await import(storageURL);
        const project = createProject('blank');
        project.interior = defaultInterior('tc');
        project.interior.chapters = [createChapter('# 長書性能測試\n\n' + Array.from({ length: 115 }, (_, i) => '第 ' + (i + 1) + ' 頁。測試正文。').join('\n\n<!-- pagebreak -->\n\n'), 0)];
        await saveProject(project);
        return project.id;
    }, { projectURL: '/src/core/project.ts', interiorURL: '/src/core/interior.ts', storageURL: '/src/core/storage.ts' });
    await page.goto(`/#/p/${id}/layout/design`);
    const stage = page.locator('.pv-stage.is-windowed');
    await expect(stage).toBeVisible({ timeout: 120_000 });
    const leaves = stage.locator('[data-preview-index]');
    const total = await leaves.count();
    expect(total).toBeGreaterThan(100);
    await expect.poll(() => stage.locator('.ip-page').count()).toBeGreaterThan(0);
    await expect.poll(() => stage.locator('.ip-page').count()).toBeLessThan(total / 2);
    await page.getByRole('button', { name: '末頁', exact: true }).click();
    await expect(stage.locator(`[data-preview-index="${total - 1}"] .ip-page`)).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => stage.locator('.ip-page').count()).toBeLessThan(total / 2);
    await page.getByRole('button', { name: '首頁', exact: true }).click();
    await expect(stage.locator('[data-preview-index="0"] .ip-page')).toBeVisible({ timeout: 15_000 });
    await expect(leaves).toHaveCount(total);
});
test('封面連續色彩先局部預覽，停止後提交且切換工作區不遺失', async ({ page }) => {
    const id = await newBook(page);
    await page.goto(`/#/p/${id}/cover/style`);
    const color = page.locator('input[type="color"]').first();
    await expect(color).toBeVisible();
    const result = await color.evaluate(async (el) => {
        const { useEditor } = await import('/src/ui/store.ts');
        const before = useEditor.getState().project.style.palette.paper;
        const final = before === '#112233' ? '#334455' : '#112233';
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        for (let i = 0; i < 20; i++) {
            set.call(el, i === 19 ? final : '#' + (0x123400 + i).toString(16).padStart(6, '0'));
            el.dispatchEvent(new Event('input', { bubbles: true }));
        }
        return { before, afterBurst: useEditor.getState().project.style.palette.paper, final };
    });
    expect(result.afterBurst).toBe(result.before);
    await expect.poll(() => page.locator('#canvas-jacket .psg-jacket').first().evaluate(el => getComputedStyle(el).getPropertyValue('--psg-paper').trim())).toBe(result.final);
    await page.getByRole('link', { name: '正文排版', exact: true }).click();
    await page.getByRole('link', { name: '封面設計', exact: true }).click();
    await page.goto(`/#/p/${id}/cover/style`);
    await expect(color).toHaveValue(result.final);
    await expect(page.getByRole('status').filter({ hasText: '已儲存' })).toBeVisible();
    await page.reload();
    await expect(color).toHaveValue(result.final);
});
