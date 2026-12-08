import { expect, test } from '@playwright/test';

test('長篇稿件在輸入、延遲提交、格式插入、模式及章節切換時保留編輯位置', async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/');
  const fixture = await page.evaluate(async ({ projectURL, interiorURL, storageURL }) => {
    const { createProject } = await import(projectURL) as typeof import('../src/core/project');
    const { defaultInterior, createChapter } = await import(interiorURL) as typeof import('../src/core/interior');
    const { saveProject } = await import(storageURL) as typeof import('../src/core/storage');
    const p = createProject('blank');
    const it = defaultInterior('tc');
    it.front.titlePage = false;
    it.front.colophon = false;
    const make = (title: string, count: number) => '# ' + title + '\n\n' + Array.from({ length: count }, (_, i) => '原稿測試' + i + '：公共管理制度研究、學術出版、文字與空白 fidelity 한국어 日本語。').join('\n\n');
    const a = make('位置測試甲章', 2500);
    const b = make('位置測試乙章', 150);
    const first = createChapter(a, 0);
    it.chapters.push(first, createChapter(b, 0));
    p.interior = it;
    await saveProject(p);
    return { id: p.id, chapterId: first.id, length: a.length + b.length };
  }, { projectURL: '/src/core/project.ts', interiorURL: '/src/core/interior.ts', storageURL: '/src/core/storage.ts' });
  expect(fixture.length).toBeGreaterThan(100_000);
  await page.goto('/#/p/' + fixture.id + '/manuscript/text');
  await page.locator('.ch-open', { hasText: '位置測試甲章' }).click();
  const area = page.locator('#ce-text');
  await expect(area).toBeVisible();
  const get = () => area.evaluate(el => {
    const a = el as HTMLTextAreaElement;
    return { start: a.selectionStart, end: a.selectionEnd, direction: a.selectionDirection, top: a.scrollTop, left: a.scrollLeft };
  });
  await area.evaluate(el => {
    const a = el as HTMLTextAreaElement;
    const offset = a.value.indexOf('原稿測試200：');
    a.focus({ preventScroll: true });
    a.setSelectionRange(offset, offset);
    a.scrollTop = 3500;
    a.dispatchEvent(new Event('select', { bubbles: true }));
    a.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await page.keyboard.insertText('新增文字');
  const afterInput = await get();
  await expect.poll(async () => page.evaluate(async ({ url, id }) => {
    const { useEditor } = await import(url) as typeof import('../src/ui/store');
    return useEditor.getState().project?.interior?.chapters.find(c => c.id === id)?.md.includes('新增文字原稿測試200：');
  }, { url: '/src/ui/store.ts', id: fixture.chapterId })).toBe(true);
  await expect.poll(get).toEqual(afterInput);
  await expect(area).toBeFocused();
  await area.evaluate(el => {
    const a = el as HTMLTextAreaElement;
    const start = a.value.indexOf('原稿測試200：');
    a.setSelectionRange(start, start + 4, 'backward');
    a.dispatchEvent(new Event('select', { bubbles: true }));
  });
  const beforeMode = await get();
  await page.getByRole('button', { name: '對照排版', exact: true }).click();
  await expect.poll(get).toEqual(beforeMode);
  await page.getByRole('button', { name: '寫作', exact: true }).click();
  await expect.poll(get).toEqual(beforeMode);
  await page.locator('.ch-open', { hasText: '位置測試乙章' }).click();
  await page.locator('.ch-open', { hasText: '位置測試甲章' }).click();
  await expect.poll(get).toEqual(beforeMode);
  await page.getByTitle('粗體', { exact: true }).click();
  await expect(area).toBeFocused();
  await expect.poll(() => area.inputValue()).toContain('**原稿測試**200：');
});
