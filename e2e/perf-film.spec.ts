import { test, type Browser } from '@playwright/test';

/** 暫時的量測：剛進封面頁就操作，反應多快；縮圖多久畫完。只在 PSG_PERF_FILM=1 時執行。 */
const INIT = () => {
  const w = window as unknown as { __lt: number[][]; __ev: number[][] };
  w.__lt = []; w.__ev = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch { /* */ }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEventTiming & { interactionId?: number })[]) if (e.interactionId) w.__ev.push([e.startTime, e.duration, e.interactionId]); }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit); } catch { /* */ }
};

async function run(browser: Browser, name: string, url: string, rate: number) {
  const context = await browser.newContext({ baseURL: url, viewport: { width: 1440, height: 900 } });
  await context.addInitScript(INIT);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await page.goto('/#/');
  await page.getByRole('button', { name: /新建/ }).first().waitFor({ timeout: 60_000 });
  const id = await page.evaluate(async () => {
    const { createProject } = await import('/src/core/project.ts' as string) as typeof import('../src/core/project');
    const { saveProject } = await import('/src/core/storage.ts' as string) as typeof import('../src/core/storage');
    const p = createProject('sample', undefined, '流暢度量測', 'tc');
    await saveProject(p);
    return p.id;
  });
  await page.waitForTimeout(1500);
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const t0 = await page.evaluate(() => performance.now());
  await page.goto(`/#/p/${id}/cover/spine`);
  const input = page.locator('input[name="spineTitle"]').first();
  await input.waitFor({ state: 'visible', timeout: 60_000 });
  const tReady = await page.evaluate(() => performance.now());
  await page.waitForTimeout(300);
  const tKeys = await page.evaluate(() => performance.now());
  await input.click();
  for (let i = 0; i < 8; i++) { await page.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowLeft'); await page.waitForTimeout(150); }
  const tKeysEnd = await page.evaluate(() => performance.now());
  await page.waitForFunction(() => document.querySelectorAll('.cover-film .thumb').length >= 10, null, { timeout: 60_000, polling: 100 });
  const tThumbs = await page.evaluate(() => performance.now());
  await page.waitForTimeout(2500);
  const r = await page.evaluate(([a, k0, k1]) => {
    const w = window as unknown as { __lt: number[][]; __ev: number[][] };
    const byId = new Map<number, number>();
    for (const [s, d, id] of w.__ev) if (s! >= k0! && s! <= k1!) byId.set(id!, Math.max(byId.get(id!) ?? 0, d!));
    const inter = [...byId.values()];
    const lt = w.__lt.filter(([s]) => s! >= a!);
    return { slowKeys: inter.length, keyMax: Math.round(Math.max(0, ...inter)), keyAvg: inter.length ? Math.round(inter.reduce((x, y) => x + y, 0) / 8) : 0, longTasksDuringKeys: w.__lt.filter(([s]) => s! >= k0! && s! <= k1!).length, longTasks: lt.length, longMax: Math.round(Math.max(0, ...lt.map(([, d]) => d!))) };
  }, [t0, tKeys, tKeysEnd]);
  console.log(`[perf-film] ${name}@${rate}x ready=${Math.round(tReady - t0)} thumbs=${Math.round(tThumbs - t0)} ${JSON.stringify(r)}`);
  await context.close();
}

test('剛進封面頁的反應（只記錄數字）', async ({ browser }) => {
  test.skip(!process.env.PSG_PERF_FILM, '只在設定 PSG_PERF_FILM 時量測');
  test.setTimeout(1_200_000);
  const base = process.env.PSG_COLOPHON_BASELINE!;
  for (const rate of [1, 4]) for (let rep = 0; rep < 4; rep++) for (const [n, u] of [['base', base], ['head', 'http://localhost:5174']] as const) await run(browser, n, u, rate);
});
