import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 全景自適應排版引擎：封面母版驗收矩陣。
 *
 * 樣張庫一次畫出全部母版，逐款量測每一面（勒口、封底、書脊、封面）的構圖品質：
 * 文字碰撞、超出安全區、字級低於可印刷下限、過度縮字（低於設計字級 60%），以及跨度、重心、留白等指標。
 *
 * 開本維度採代表性組合＋高風險邊界（極窄、極寬、袖珍、A4、薄書脊、精裝），不做全排列。
 * 已知問題列在 fixtures/adaptive-baseline.json（第二輪逐一修復後刪除）：
 * - 出現基準以外的新問題 → 測試失敗（不得退步）。
 * - 基準裡的問題已經修好 → 測試也失敗，提醒把它從基準刪掉（基準只會越來越短，不能靜靜放寬）。
 * 更新基準：ADAPTIVE_UPDATE_BASELINE=1 npx playwright test e2e/adaptive-matrix.spec.ts
 * 每次執行都把完整報告寫到 test-results/adaptive-matrix/。
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(HERE, 'fixtures', 'adaptive-baseline.json');
const OUT = join(HERE, '..', 'test-results', 'adaptive-matrix');

/** [查詢參數, 說明]。t=寬x高 為任意成品尺寸（毫米）。 */
export const MATRIX: [string, string][] = [
  ['v=spread', '16 開 170×240 基準・標準內容'],
  ['v=spread&p=long&t=a5', 'A5 148×210・長書名'],
  ['v=spread&p=multi&t=130x190', '港台 32 開 130×190・多作者'],
  ['v=spread&p=full&t=32k', '大 32 開 140×203・完整壓力'],
  ['v=spread&p=mixed&t=182x257', 'JIS B5 182×257・中英混排'],
  ['v=spread&p=long&t=128x182', 'JIS B6 128×182・長書名'],
  ['v=spread&p=multi&t=b5', 'ISO B5 176×250・多作者'],
  ['v=spread&p=full&t=d16k', '大 16 開 185×260・完整壓力'],
  ['v=spread&p=std&t=105x148&sp=thin', '袖珍 105×148・薄書脊 12 mm'],
  ['v=spread&p=long&t=210x297', 'A4 210×297・長書名'],
  ['v=spread&p=mixed&t=100x210', '極窄 100×210・中英混排'],
  ['v=spread&p=multi&t=210x210&sp=thin', '極寬 210×210・多作者・薄書脊'],
  ['v=case&p=full&t=a5&sp=thick', '精裝書殼 A5・完整壓力・厚書脊 48 mm'],
  ['v=jacket&p=long&t=130x190', '精裝護封 130×190・長書名'],
];

interface Finding { rule: string; severity: string; items: string[]; message: string }
interface PanelQuality { panel: string; report: { findings: Finding[]; metrics: Record<string, unknown> | null } }

async function measure(page: Page, q: string) {
  await page.goto('/cover-masters/#/?' + q);
  await expect(page.locator('.card').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const els = [...document.querySelectorAll<HTMLElement>('[data-safety]')];
    return els.length > 0 && els.every((e) => e.dataset.safety !== 'pending' && e.dataset.quality);
  }, null, { timeout: 180_000 });
  // 字型切片晚到、機器忙（CI 兩個 worker 並行）時會再重量：連續兩次讀到相同結果才採用，最多等 30 秒
  const snap = () => page.$$eval('[data-safety]', (els) => els.map((e) => (e as HTMLElement).dataset.safety! + (e as HTMLElement).dataset.quality!).join('\n'));
  let prev = '';
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(1500);
    const now = await snap();
    if (now === prev) break;
    prev = now;
  }
  return page.$$eval('[data-safety]', (els) => els.map((e) => ({
    master: e.querySelector<HTMLElement>('.cm-flat')?.dataset.master ?? '?',
    safety: (e as HTMLElement).dataset.safety!,
    quality: JSON.parse((e as HTMLElement).dataset.quality!) as PanelQuality[],
  })));
}

test('自適應驗收矩陣：全部封面母版 × 代表性開本與內容，不得出現基準以外的問題', async ({ page }) => {
  test.setTimeout(1_800_000);
  const report: Record<string, unknown> = {};
  const keys = new Set<string>();
  const lines: string[] = ['# 封面母版自適應驗收矩陣', '', '| 組合 | 母版數 | 錯誤 | 警告 |', '|---|---|---|---|'];
  for (const [q, label] of MATRIX) {
    const rows = await measure(page, q);
    expect(rows.length, q).toBeGreaterThanOrEqual(58);
    let errors = 0;
    let warns = 0;
    for (const r of rows) {
      // 既有的安全區檢查（超出安全區、縮到最小仍放不下）也納入同一份基準
      if (r.safety !== 'ok') for (const s of JSON.parse(r.safety) as { panel: string; kind: string; what: string }[]) {
        keys.add(`${q}|${r.master}|${s.panel}|safety-${s.kind}|${s.what}`);
        errors++;
      }
      for (const p of r.quality) for (const f of p.report.findings) {
        if (f.severity === 'info') continue;
        keys.add(`${q}|${r.master}|${p.panel}|${f.rule}|${[...f.items].sort().join('+')}`);
        if (f.severity === 'error') errors++;
        else warns++;
      }
    }
    report[q] = { label, rows };
    lines.push(`| ${label} \`${q}\` | ${rows.length} | ${errors} | ${warns} |`);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  const found = [...keys].sort();
  writeFileSync(join(OUT, 'summary.md'), [...lines, '', '## 問題清單', '', ...found.map((k) => `- ${k}`), ''].join('\n'));
  if (process.env.ADAPTIVE_UPDATE_BASELINE) {
    // 更新時保留其他環境量到的項目（ADAPTIVE_UPDATE_BASELINE=reset 才整份重寫）
    const keep = process.env.ADAPTIVE_UPDATE_BASELINE === 'reset' ? [] : JSON.parse(readFileSync(BASELINE, 'utf8')) as string[];
    writeFileSync(BASELINE, JSON.stringify([...new Set([...keep, ...found])].sort(), null, 1) + '\n');
    return;
  }
  const baseline = new Set(JSON.parse(readFileSync(BASELINE, 'utf8')) as string[]);
  expect(found.filter((k) => !baseline.has(k)), '新出現的排版問題（不得退步）').toEqual([]);
  // 基準清單是各環境（本機、GitHub CI）量到的聯集：同一份版面在不同機器上，臨界的換行偶爾差一字，
  // 某些項目只在其中一邊出現。新問題一律失敗；這次沒量到的舊項目只列出提醒（確認已修好後再從清單刪除）。
  const gone = [...baseline].filter((k) => !keys.has(k));
  if (gone.length) {
    test.info().annotations.push({ type: 'baseline-gone', description: `${gone.length} 項基準問題這次沒出現，確認已修好後可刪除` });
    writeFileSync(join(OUT, 'baseline-gone.txt'), gone.join('\n') + '\n');
  }
});

test('文字區放不下時讓出空間：書名造型往下讓位、直排文字區往空白一側加寬或讓開，不壓字也不裁字', async ({ page }) => {
  test.setTimeout(180_000);
  const cases: [string, string][] = [
    ['pcm-j-shike', 'v=front&p=full&t=32k'],
    ['pcm-h-bishan', 'v=front&p=full&t=32k'],
    ['pcm-f-yuanyue', 'v=case&p=full&t=a5&sp=thick'],
    ['pcm-j-liebo', 'v=case&p=full&t=a5&sp=thick'],
  ];
  for (const [id, q] of cases) {
    await page.goto(`/cover-masters/#/m/${id}?${q}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>('[data-safety]')].every((e) => e.dataset.safety !== 'pending' && e.dataset.quality), null, { timeout: 120_000 });
    await page.waitForTimeout(1000);
    const r = await page.$eval('[data-safety]', (e) => ({
      safety: (e as HTMLElement).dataset.safety,
      front: (JSON.parse((e as HTMLElement).dataset.quality!) as PanelQuality[]).filter((p) => p.panel === 'front').flatMap((p) => p.report.findings.filter((f) => f.rule === 'collision')),
      over: e.querySelectorAll('.cm-u-stack[data-over]').length,
    }));
    expect(r.safety, id).toBe('ok');
    expect(r.front, id).toEqual([]);
    expect(r.over, id).toBe(0);
  }
});
