import { expect, test } from '@playwright/test';

const P = '本编研究国家治理领域的转化过程。其他各领域的现代化，都要经过同一套国家治理过程，才能把战略目标变成现实结果：目标要被分解下达，责任要被分配给具体主体。';
const para = (n: number) => Array.from({ length: n }, () => P + P).join('\n\n');
const L = '——坚持党的全面领导。坚持维护党中央权威和集中统一领导，把党的领导贯穿经济社会发展各方面全过程，为我国社会主义现代化建设提供根本保证。';
const BOX = [`**规划原文1-1\u3000指导原则与目标**`, `**《建议》（5）“十五五”时期经济社会发展必须遵循的原则。（节录）**`, L, '……', L, '……', `**《建议》（6）“十五五”时期经济社会发展的主要目标。（节录）**`, L + L, `**《纲要》第三章\u3000主要目标（节录）**`, L + L].map((x) => `> ${x}`).join('\n>\n');
const MD = [
  `# 第一编\u3000国家治理现代化与民主法治建设\n\n## 编首语\u3000制度优势如何转化为治理效能\n\n${para(3)}`,
  `# 第一章\u3000转化链\n\n${para(2)}\n\n## 第一节\u3000中国式现代化与国家治理现代化\n\n${BOX}\n\n${para(2)}`,
];

test('編首用色帶構圖時，編首語另起一頁；有底色的規劃原文段落之間沒有白縫', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  const r = await page.evaluate(async ({ url, chUrl, md }) => {
    const { renderProof } = (await import(url)) as typeof import('./fixtures/styleProof');
    const { createChapter, chapterStyleDefaults } = (await import(chUrl)) as typeof import('../src/core/interior');
    return renderProof({ template: 'psg-cn-gb', patch: (l, it) => {
      l.chapterStyle = { ...chapterStyleDefaults('band'), dedicated: false, parts: true };
      it.chapters = md.map((m) => createChapter(m, 0, 'body'));
    } });
  }, { url: '/e2e/fixtures/styleProof.ts', chUrl: '/src/core/interior.ts', md: MD });
  expect(r.overflow).toBe(0);
  // 色帶編首頁只有編名，編首語在下一頁
  const partPage = page.locator('#proof .ip-page:has(.ip-chead.kind-part)');
  await expect(partPage.locator('.ip-csdeco .cs-band')).toHaveCount(1);
  await expect(partPage.locator('.ip-frame .ip-p, .ip-frame .ip-h')).toHaveCount(0);
  await expect(page.locator('#proof .ip-h', { hasText: '编首语' })).toHaveCount(1);
  // 同一頁上相鄰的區塊段落上下相接（底色連續）
  const gaps = await page.locator('#proof .ip-frame').evaluateAll((frames) => frames.flatMap((f) => {
    const ps = [...f.querySelectorAll<HTMLElement>(':scope > .ip-box-plan-text')];
    return ps.slice(1).map((p, i) => Math.round(p.getBoundingClientRect().top - ps[i]!.getBoundingClientRect().bottom));
  }));
  expect(gaps.length).toBeGreaterThan(3);
  expect(gaps.every((g) => g === 0), JSON.stringify(gaps)).toBe(true);
});
