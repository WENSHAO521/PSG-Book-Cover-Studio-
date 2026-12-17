import { expect, test } from '@playwright/test';

/**
 * 全景自適應排版（第四輪）：正文母版在極端開本上的共用規則。
 * - 章首頁：章名下方剩的空間放不下節標題後的第一段時，節標題跟著正文移到下一欄，不孤零零留在章首頁。
 * - 表格字級：欄寬（直排為欄高）每行至少容得下約 20 字，大字版式的表格不再大到一列都排不下。
 */
const TEMPLATES = ['psg-cn-gb', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay', 'psg-uk-penguin', 'psg-us-chicago', 'psg-de-bauhaus', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-se-nordic', 'psg-cn-songya', 'psg-cn-guji', 'psg-cn-yian'];

for (const id of TEMPLATES) {
  test(`袖珍直排 105×148：${id} 欄末不留孤立標題、表格字級不超過欄寬的 1/20`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto(`/design/interior/${id}/?dir=v&trim=105x148`);
    await expect(page.locator('body[data-ready="1"]')).toBeAttached({ timeout: 120_000 });
    const r = await page.evaluate(() => {
      const strand: string[] = [];
      for (const leaf of document.querySelectorAll('.ds-leaf')) {
        const page = leaf.querySelector('.ip-page');
        if (!page || !/kind-(body|opening)/.test(page.className)) continue;
        for (const f of page.querySelectorAll('.ip-frame')) {
          const kids = [...f.children].filter((k) => k.textContent?.trim() || k.querySelector('img,svg,table'));
          const last = kids[kids.length - 1];
          if (last?.matches('.ip-h')) strand.push((leaf.querySelector(':scope > figcaption')?.textContent ?? '?') + '：' + last.textContent?.trim().slice(0, 12));
        }
      }
      const tables = [...document.querySelectorAll<HTMLElement>('.ip-frame > .ip-tbl')].map((t) => {
        const frame = t.parentElement!;
        const vertical = !!t.closest('.is-vertical');
        const measure = vertical ? frame.clientHeight : frame.clientWidth;
        const fs = parseFloat(getComputedStyle(t).fontSize);
        return { fs, cap: Math.max(measure / 20, 10), body: parseFloat(getComputedStyle(frame).fontSize) };
      });
      return { strand, tables };
    });
    expect(r.strand, '節標題落在欄末（後文被移到下一欄）').toEqual([]);
    for (const t of r.tables) {
      // 7.5 pt（10 px）為表格可印刷下限，上限為欄寬／20 與正文的 86% 較小者
      expect(t.fs).toBeLessThanOrEqual(Math.max(t.cap, 10) + 0.05);
      expect(t.fs).toBeLessThanOrEqual(Math.max(t.body * 0.86, 10) + 0.05);
    }
  });
}
