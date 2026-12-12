import { expect, test } from '@playwright/test';

/** 正文模板 3.0 設計樣張：總覽頁列出全部模板，每個系列抽一款確認整本樣稿由正式引擎排出。 */
test('設計樣張總覽', async ({ page }) => {
  await page.goto('/design/interior/');
  await expect(page.locator('.ov li')).toHaveCount(13);
});

for (const id of ['psg-cn-gb', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay', 'psg-uk-penguin', 'psg-us-chicago', 'psg-de-bauhaus', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-se-nordic', 'psg-cn-songya', 'psg-cn-guji', 'psg-cn-yian']) {
  test(`設計樣張 ${id}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`/design/interior/${id}/`);
    await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 90_000 });
    const book = page.locator('.ds-book');
    await expect(book).toHaveAttribute('data-template', id);
    // 整本：書名頁、目錄、序、編、章、參考文獻、後記
    await expect(book.locator('.kind-title')).not.toHaveCount(0);
    await expect(book.locator('.kind-toc, .kind-toc-first').first()).toBeAttached();
    for (const t of ['序', '問題與方法', '版面作為論證的結構', '注釋、圖表與證據的距離', '參考文獻', '後記']) {
      await expect(book.locator('.ip-ctitle', { hasText: t }).first()).toBeAttached();
    }
    // 古籍刻本用章末注（卷末校記），其他模板用頁下注
    await expect(book.locator('.ip-notes .ip-note, p[data-note-source]').first()).toBeAttached();
    await expect(book.locator('.ip-tbl').first()).toBeAttached();
    await expect(book.locator('.ip-fig').first()).toBeAttached();
    await expect(book.locator('.is-overflow')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
