import { expect, test } from '@playwright/test';
const P = '本编研究国家治理领域的转化过程。其他各领域的现代化，都要经过同一套国家治理过程，才能把战略目标变成现实结果：目标要被分解下达，责任要被分配给具体主体。';
const para = (n) => Array.from({ length: n }, () => P + P + P).join('\n\n');
const md = (n) => [
    `# 第一编\u3000国家治理现代化与民主法治建设\n\n## 编首语\u3000制度优势如何转化为治理效能\n\n${para(n)}`,
    `# 第一章\u3000转化链\n\n${para(2)}`,
];
const TEMPLATES = ['psg-cn-gb', 'psg-kr-essay', 'psg-us-chicago', 'psg-tw-wenku', 'psg-uk-penguin', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-jp-bunko', 'psg-se-nordic', 'psg-de-bauhaus'];
async function render(page, template, n, partIntro, columns) {
    return page.evaluate(async ({ url, chUrl, md, template, partIntro, columns }) => {
        const { renderProof } = (await import(url));
        const { createChapter } = (await import(chUrl));
        return renderProof({ template, size: { width: 170, height: 240 }, patch: (l, it) => {
                if (partIntro)
                    l.partIntro = partIntro;
                if (columns)
                    l.columns = columns;
                it.chapters = md.map((m) => createChapter(m, 0, 'body'));
            } });
    }, { url: '/e2e/fixtures/styleProof.ts', chUrl: '/src/core/interior.ts', md: md(n), template, partIntro, columns });
}
test('編首語預設另起一頁；長文跨頁時底色延續，只在最後一頁收尾線（10 款模板）', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    for (const template of TEMPLATES) {
        const r = await render(page, template, 6);
        expect(r.overflowAt.filter((x) => !x.includes(':title:')), template).toEqual([]);
        const pages = await page.locator('#proof .ip-page.is-part-leaf').evaluateAll((ps) => ps.map((p) => ({
            opening: p.classList.contains('kind-opening'),
            first: p.classList.contains('is-part-first'),
            last: p.classList.contains('is-part-last'),
            paras: p.querySelectorAll('.ip-frame .ip-p').length,
        })));
        // 編名頁只有編名；編首語從下一頁起，至少跨兩頁
        expect(pages[0], template).toMatchObject({ opening: true, paras: 0 });
        const text = pages.slice(1);
        expect(text.length, template).toBeGreaterThanOrEqual(2);
        expect(text.every((p) => p.paras > 0), template).toBe(true);
        expect(text.map((p) => p.first), template).toEqual(text.map((_, i) => i === 0));
        expect(text.map((p) => p.last), template).toEqual(text.map((_, i) => i === text.length - 1));
        // 每頁編首語段落的樣式相同（底色、字色、字號不在換頁後掉成普通正文）
        const looks = await page.locator('#proof .ip-page.is-part-leaf:not(.kind-opening)').evaluateAll((ps) => ps.map((p) => {
            const s = getComputedStyle(p.querySelector('.ip-frame .ip-p'));
            return [s.backgroundColor, s.color, s.fontSize, s.borderInlineStartWidth].join('|');
        }));
        expect(new Set(looks).size, `${template} ${JSON.stringify(looks)}`).toBe(1);
    }
});
test('國標模板：編首語底色跨頁延續，紅色收尾線只在最後一段', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/');
    await render(page, 'psg-cn-gb', 6);
    const ends = await page.locator('#proof .ip-page.is-part-leaf:not(.kind-opening)').evaluateAll((ps) => ps.map((p) => {
        const ls = [...p.querySelectorAll('.ip-frame .ip-p')];
        const last = getComputedStyle(ls[ls.length - 1]);
        return { bg: getComputedStyle(ls[0]).backgroundColor, rule: parseFloat(last.borderBottomWidth) };
    }));
    expect(ends.length).toBeGreaterThanOrEqual(2);
    expect(ends.every((e) => e.bg !== 'rgba(0, 0, 0, 0)')).toBe(true);
    expect(ends.map((e) => e.rule > 0)).toEqual(ends.map((_, i) => i === ends.length - 1));
    // 正文章節不帶編首語樣式
    await expect(page.locator('#proof .ip-page.is-part-leaf .ip-chead:not(.kind-part)')).toHaveCount(0);
});
test('明確選「與編名同頁」時仍接排在編名下方，跨頁也延續樣式', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/');
    await render(page, 'psg-cn-gb', 6, 'same');
    const pages = await page.locator('#proof .ip-page.is-part-leaf').evaluateAll((ps) => ps.map((p) => ({ opening: p.classList.contains('kind-opening'), first: p.classList.contains('is-part-first'), last: p.classList.contains('is-part-last'), paras: p.querySelectorAll('.ip-frame .ip-p').length })));
    expect(pages[0]).toMatchObject({ opening: true, first: true });
    expect(pages[0].paras).toBeGreaterThan(0);
    expect(pages[pages.length - 1].last).toBe(true);
    expect(pages.length).toBeGreaterThanOrEqual(2);
});
test('雙欄：收尾線只畫在最後有字的一欄，開頭留白只在第一欄', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/');
    // 找一個讓最後一頁兩欄都有字的長度
    let rows = [];
    for (const n of [7, 8, 9, 10, 11, 12]) {
        await render(page, 'psg-cn-gb', n, undefined, 2);
        rows = await page.locator('#proof .ip-page.is-part-leaf:not(.kind-opening)').evaluateAll((ps) => ps.map((p) => {
            const frames = [...p.querySelectorAll('.ip-frame')];
            return {
                fill: frames.map((f) => f.querySelectorAll('.ip-p').length),
                rules: frames.map((f) => { const ls = f.querySelectorAll('.ip-p'); return ls.length ? parseFloat(getComputedStyle(ls[ls.length - 1]).borderBottomWidth) : 0; }),
            };
        }));
        if (rows[rows.length - 1].fill.every((x) => x > 0))
            break;
    }
    const last = rows[rows.length - 1];
    expect(last.fill.every((x) => x > 0), JSON.stringify(rows)).toBe(true);
    expect(last.rules.map((r) => r > 0)).toEqual([false, true]);
    expect(rows.slice(0, -1).every((r) => r.rules.every((x) => x === 0))).toBe(true);
});
