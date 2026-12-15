import { test, type Browser, type BrowserContext, type CDPSession, type Page } from '@playwright/test';

/**
 * 操作流暢度量測（不是功能測試）：在真實 Chromium 裡量各工作區的
 * 長任務（≥50 ms 的主執行緒工作）、輸入延遲（Event Timing）與 CPU 熱點，
 * 結果以 [perf] 開頭的行寫進 CI 記錄。PR 時同時量基準分支（main）做對照。
 * 這支測試只在量測流程本身出錯時失敗，不因數字高低而失敗。
 */

type PerfBuf = { lt: number[][]; ev: number[][]; names: string[] };
declare global { interface Window { __perf: PerfBuf } }

const INIT = () => {
  const w = window as unknown as { __perf: PerfBuf };
  w.__perf = { lt: [], ev: [], names: [] };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perf.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  } catch { /* 不支援 */ }
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEventTiming & { interactionId?: number })[]) { w.__perf.ev.push([e.startTime, e.duration, e.interactionId ?? 0, e.processingEnd - e.processingStart, e.processingStart - e.startTime]); w.__perf.names.push(e.name); }
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
  } catch { /* 不支援 */ }
};

const now = (page: Page) => page.evaluate(() => performance.now());

/** 等主執行緒安靜下來：連續 1.2 秒沒有新的長任務（最多等 maxMs）。 */
async function settle(page: Page, maxMs = 30_000) {
  const start = Date.now();
  let quietSince = Date.now();
  let lastCount = -1;
  while (Date.now() - start < maxMs) {
    const n = await page.evaluate(() => window.__perf.lt.length);
    if (n !== lastCount) { lastCount = n; quietSince = Date.now(); }
    if (Date.now() - quietSince > 1200) return Date.now() - start;
    await page.waitForTimeout(150);
  }
  return Date.now() - start;
}

async function windowStats(page: Page, t0: number, t1: number) {
  return page.evaluate(([a, b]) => {
    const lt = window.__perf.lt.filter(([s]) => s! >= a! && s! <= b!);
    const ltSum = lt.reduce((n, [, d]) => n + d!, 0);
    const tbt = lt.reduce((n, [, d]) => n + Math.max(0, d! - 50), 0);
    const ltMax = lt.reduce((n, [, d]) => Math.max(n, d!), 0);
    const byInteraction = new Map<number, number>();
    for (const [s, d, id] of window.__perf.ev) if (s! >= a! && s! <= b! && id) byInteraction.set(id, Math.max(byInteraction.get(id) ?? 0, d!));
    const inter = [...byInteraction.values()].sort((x, y) => x - y);
    // 每個慢互動：開始時間（相對本段）、事件、總長、輸入延遲、處理時間
    const detail = window.__perf.ev.map((e, i) => [e, window.__perf.names[i]] as const)
      .filter(([[st, , id]]) => st! >= a! && st! <= b! && id)
      .map(([[st, d, , proc, delay], n]) => `${Math.round(st! - a!)}:${n}:${Math.round(d!)}/${Math.round(delay ?? 0)}/${Math.round(proc!)}`).join(' ');
    const p = (q: number) => inter.length ? inter[Math.min(inter.length - 1, Math.floor(q * inter.length))]! : 0;
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
    return { ms: Math.round(b! - a!), longTasks: lt.length, longSum: Math.round(ltSum), tbt: Math.round(tbt), longMax: Math.round(ltMax), interactions: inter.length, inpP50: Math.round(p(0.5)), inpP75: Math.round(p(0.75)), inpMax: Math.round(inter.at(-1) ?? 0), detail, heapMB: Math.round(heap / 1048576) };
  }, [t0, t1]);
}

type Profile = { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }[]; samples: number[]; timeDeltas: number[] };

function topSelf(profile: Profile, limit = 14) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map<number, number>();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const fileOf = (url: string) => url.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '').replace(/^\/node_modules\/\.vite\/deps\//, 'dep:');
  const label = (id: number) => { const f = byId.get(id)!.callFrame; return `${f.functionName || '(anon)'} ${fileOf(f.url)}:${f.lineNumber + 1}`; };
  // 原生函式（量版面、讀樣式）看不出是誰呼叫的：補上最近一層 /src/ 的呼叫者
  const srcCaller = (id: number) => {
    for (let p = parent.get(id); p !== undefined; p = parent.get(p)) if (byId.get(p)!.callFrame.url.includes('/src/')) return label(p);
    return '';
  };
  const self = new Map<number, number>();
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)));
  const agg = new Map<string, number>();
  const incl = new Map<string, number>();
  let total = 0;
  for (const [id, us] of self) {
    const f = byId.get(id)!.callFrame;
    if (f.functionName === '(idle)' || f.functionName === '(program)') continue;
    total += us;
    const caller = f.url ? '' : srcCaller(id);
    const key = label(id) + (caller ? ` <- ${caller}` : '');
    agg.set(key, (agg.get(key) ?? 0) + us);
    const seen = new Set<string>();
    for (let p: number | undefined = id; p !== undefined; p = parent.get(p)) {
      if (!byId.get(p)!.callFrame.url.includes('/src/')) continue;
      const k = label(p);
      if (seen.has(k)) continue;
      seen.add(k);
      incl.set(k, (incl.get(k) ?? 0) + us);
    }
  }
  const fmt = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => `${Math.round(us / 1000)}ms ${k}`);
  return { totalMs: Math.round(total / 1000), top: fmt(agg, limit), inclusive: fmt(incl, 12) };
}

async function profiled<T>(cdp: CDPSession, label: string, run: () => Promise<T>): Promise<T> {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  await cdp.send('Profiler.start');
  const r = await run();
  const { profile } = await cdp.send('Profiler.stop') as unknown as { profile: Profile };
  const { totalMs, top, inclusive } = topSelf(profile);
  console.log(`[perf-cpu] ${label} busy=${totalMs}ms`);
  for (const line of top) console.log(`[perf-cpu] ${label}   ${line}`);
  for (const line of inclusive) console.log(`[perf-incl] ${label}   ${line}`);
  return r;
}

async function makeFixture(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const { createProject } = await import('/src/core/project.ts' as string) as typeof import('../src/core/project');
    const { defaultInterior, createChapter } = await import('/src/core/interior.ts' as string) as typeof import('../src/core/interior');
    const { saveProject } = await import('/src/core/storage.ts' as string) as typeof import('../src/core/storage');
    const p = createProject('sample', undefined, '流暢度量測', 'tc');
    const it = defaultInterior('tc');
    const para = (c: number, i: number) => `第${c}章第${i}段：形式主義在大學治理中的表現，既見於考核指標的層層加碼，也見於文件、會議與檢查的循環往復；本段用於量測排版與編輯的反應速度。`;
    for (let c = 1; c <= 12; c++) {
      it.chapters.push(createChapter(`# 第${c}章\u3000量測用章節\n\n` + Array.from({ length: 70 }, (_, i) => para(c, i)).join('\n\n'), 0));
    }
    p.interior = it;
    await saveProject(p);
    return p.id;
  });
}

async function typeInto(page: Page, selector: string, text: string) {
  const el = page.locator(selector).first();
  await el.waitFor({ state: 'visible', timeout: 30_000 });
  await el.click();
  await page.keyboard.press('End');
  for (const ch of text) {
    await page.keyboard.type(ch);
    await page.waitForTimeout(70);
  }
}

async function measureTarget(browser: Browser, name: string, baseURL: string, failures: string[], cpuRate = 1) {
  const context: BrowserContext = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await context.addInitScript(INIT);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  // CI 機器比一般筆電快很多；第二輪把 CPU 放慢 4 倍，比較接近日常電腦的感受
  if (cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  const log = (step: string, s: object) => console.log(`[perf] ${name} ${step} ${JSON.stringify(s)}`);

  // 1. 首次載入書庫
  await page.goto('/#/');
  await page.getByRole('button', { name: /新建/ }).first().waitFor({ timeout: 60_000 });
  await settle(page);
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    return { dcl: Math.round(n?.domContentLoadedEventEnd ?? 0), load: Math.round(n?.loadEventEnd ?? 0), fcp: Math.round(fcp) };
  });
  log('load-library', { ...nav, ...(await windowStats(page, 0, await now(page))) });

  const id = await makeFixture(page);
  const guard = async (step: string, run: () => Promise<void>) => {
    try { await run(); } catch (e) { console.log(`[perf] ${name} ${step} FAILED ${String(e).split('\n')[0]}`); failures.push(`${name} ${step}`); }
  };
  const ws = (step: string, hash: string, ready: string) => guard(step, async () => {
    const t0 = await now(page);
    await profiled(cdp, `${name} ${step}`, async () => {
      await page.goto(`/#/p/${id}/${hash}`);
      await page.locator(ready).first().waitFor({ state: 'visible', timeout: 60_000 });
      await settle(page);
    });
    log(step, await windowStats(page, t0, await now(page)));
  });
  const typing = (step: string, selector: string) => guard(step, async () => {
    const t0 = await now(page);
    await profiled(cdp, `${name} ${step}`, async () => {
      await typeInto(page, selector, '形式主義治理研究');
      await settle(page, 15_000);
    });
    log(step, await windowStats(page, t0, await now(page)));
  });

  await ws('open-cover', 'cover/spine', 'input[name="spineTitle"]');
  await typing('type-cover-spine-title', 'input[name="spineTitle"]');
  await ws('open-info-book', 'info/book', 'textarea[name="subtitle"]');
  await typing('type-info-subtitle', 'textarea[name="subtitle"]');
  await ws('open-manuscript', 'manuscript/text', '.ch-open');
  await guard('open-chapter', async () => {
    await page.locator('.ch-open').first().click();
    await page.locator('#ce-text').waitFor({ state: 'visible', timeout: 30_000 });
    await settle(page);
  });
  await typing('type-manuscript', '#ce-text');
  await ws('open-layout', 'layout/design', '.lo-panel');
  await ws('open-colophon', 'info/colophon', 'textarea, input[type="text"]');
  await ws('open-check', 'check/overview', 'h1, h2');
  await ws('back-to-cover', 'cover/spine', 'input[name="spineTitle"]');
  await typing('type-cover-spine-title-2', 'input[name="spineTitle"]');
  log('heap-end', await windowStats(page, await now(page), await now(page)));
  await context.close();
}

test('操作流暢度量測（只記錄數字）', async ({ browser }) => {
  // 量測要跑好幾分鐘，只在手動要求時執行：PSG_PERF=1 npx playwright test e2e/perf-lag.spec.ts
  test.skip(!process.env.PSG_PERF, '只在設定 PSG_PERF 時量測');
  test.setTimeout(900_000);
  const head = 'http://localhost:5174';
  const base = process.env.PSG_COLOPHON_BASELINE;
  const targets: [string, string, number][] = base
    ? [['base#1', base, 1], ['head#1', head, 1], ['base@4x', base, 4], ['head@4x', head, 4]]
    : [['head#1', head, 1], ['head@4x', head, 4]];
  const failures: string[] = [];
  for (const [name, url, rate] of targets) await measureTarget(browser, name, url, failures, rate);
  // 量測流程本身全數失敗才算失敗；個別步驟失敗只記錄
  if (failures.length > targets.length * 6) throw new Error('perf steps failed: ' + failures.join(', '));
});
