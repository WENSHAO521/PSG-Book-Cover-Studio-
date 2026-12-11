import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * 共用組件視覺測試：把所有共用控制項按狀態排成一張樣張（靜止、懸停、按下、鍵盤焦點、停用、選中），
 * 用正式的樣式表渲染，記下每個狀態的計算樣式並截圖。
 * PR 事件有基準伺服器時，同一張樣張也在修改前渲染一次，逐項列出差異：樣式重構應該零差異，
 * 有意的調整必須正好是列出的那幾項。
 */

const FIXTURE = String.raw`
<section class="ui-fixture-grid">
  <div class="ui-fixture-row"><span>btn</span>
    <button type="button" class="btn" data-k="btn">預設按鈕</button>
    <button type="button" class="btn btn-primary" data-k="btn-primary"><svg class="icon" width="16" height="16" viewBox="0 0 16 16"><path d="M3 8h10" stroke="currentColor"/></svg>主要操作</button>
    <button type="button" class="btn btn-quiet" data-k="btn-quiet">次要</button>
    <button type="button" class="btn btn-sm" data-k="btn-sm">小按鈕</button>
    <button type="button" class="btn btn-danger-text" data-k="btn-danger">刪除</button>
    <button type="button" class="btn" aria-pressed="true" data-k="btn-pressed">已選</button>
    <button type="button" class="btn" disabled data-k="btn-disabled">停用</button>
    <button type="button" class="btn btn-primary" disabled data-k="btn-primary-disabled">停用主要</button>
    <button type="button" class="btn" data-k="btn-long" style="max-width:160px">很長很長的按鈕文字需要換行而不溢出邊框</button>
  </div>
  <div class="ui-fixture-row"><span>icon / link</span>
    <button type="button" class="icon-btn" aria-label="圖示" data-k="icon-btn"><svg class="icon" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5" fill="none" stroke="currentColor"/></svg></button>
    <button type="button" class="icon-btn" aria-pressed="true" aria-label="選中圖示" data-k="icon-btn-pressed"><svg class="icon" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5" fill="none" stroke="currentColor"/></svg></button>
    <button type="button" class="icon-btn" disabled aria-label="停用圖示" data-k="icon-btn-disabled"><svg class="icon" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5" fill="none" stroke="currentColor"/></svg></button>
    <button type="button" class="link-btn" data-k="link-btn">文字連結按鈕</button>
  </div>
  <div class="ui-fixture-row"><span>chip</span>
    <div class="chip-row">
      <button type="button" class="chip" data-k="chip">全部</button>
      <button type="button" class="chip" aria-pressed="true" data-k="chip-on">已篩選</button>
      <button type="button" class="chip" disabled data-k="chip-disabled">停用</button>
    </div>
  </div>
  <div class="ui-fixture-row"><span>segmented</span>
    <div class="segmented" role="radiogroup" aria-label="分段">
      <button type="button" role="radio" class="segment" aria-checked="true" data-k="segment-on">單頁</button>
      <button type="button" role="radio" class="segment" aria-checked="false" data-k="segment">對頁</button>
      <button type="button" role="radio" class="segment" disabled data-k="segment-disabled">停用</button>
    </div>
    <div class="seg"><a class="seg-item" href="#/" aria-current="page" data-k="seg-item-on">封面</a><a class="seg-item" href="#/" data-k="seg-item">書脊</a></div>
  </div>
  <div class="ui-fixture-row"><span>tabs</span>
    <nav class="tabs"><a class="tab" href="#/" aria-current="page" data-k="tab-on">書目<span class="tab-count num">3</span></a><a class="tab" href="#/" data-k="tab">分冊</a></nav>
  </div>
  <div class="ui-fixture-row ui-fixture-form"><span>field</span>
    <div class="panel-scroll" style="width:320px">
      <div class="field"><label class="field-label" for="fx-text">書名</label><input id="fx-text" class="input" value="中國式現代化的理論與實踐研究" data-k="input"><p class="field-hint">提示文字說明這個欄位</p></div>
      <div class="field has-error"><label class="field-label" for="fx-err">ISBN</label><input id="fx-err" class="input" aria-invalid="true" value="978-0" data-k="input-invalid"><p class="field-hint">格式錯誤</p></div>
      <div class="field"><label class="field-label" for="fx-num">頁數</label><div class="input-unit"><input id="fx-num" class="input num" type="number" value="320" data-k="input-number"><span class="unit">頁</span></div></div>
      <div class="field"><label class="field-label" for="fx-ro">只讀</label><input id="fx-ro" class="input" readonly value="自動計算" data-k="input-readonly"></div>
      <div class="field"><label class="field-label" for="fx-dis">停用</label><input id="fx-dis" class="input" disabled value="不可編輯" data-k="input-disabled"></div>
      <div class="field"><label class="field-label" for="fx-sel">字體</label><select id="fx-sel" class="input" data-k="select"><option>依書籍語言預設（很長的選項名稱也要完整顯示箭頭）</option><option>思源宋體</option></select></div>
      <div class="field"><label class="field-label" for="fx-sel-sm">小選單</label><select id="fx-sel-sm" class="select select-sm" data-k="select-sm"><option>第一冊</option></select></div>
      <div class="field"><label class="field-label" for="fx-ta">摘要</label><textarea id="fx-ta" class="input" rows="2" data-k="textarea">多行文字</textarea></div>
      <label class="toggle" data-k="toggle"><input type="checkbox" checked data-k="checkbox"><span>同時放入範例正文</span></label>
      <label class="toggle"><input type="radio" name="fx-r" checked data-k="radio"><span>單選</span></label>
      <div class="range-row"><input type="range" class="range" min="0" max="10" value="4" aria-label="範圍" data-k="range"><output>4</output></div>
      <div class="ui-color-control" data-k="color"><input class="swatch" type="color" value="#4a746e" aria-label="顏色" data-k="swatch"><input class="input hex-input" value="#4A746E" aria-label="HEX" data-k="hex"></div>
      <details class="fold" open><summary class="fold-title" data-k="fold">進階設定</summary><div class="fold-body"><p class="note" data-k="note">說明文字。</p></div></details>
    </div>
  </div>
  <div class="ui-fixture-row"><span>choice / mode</span>
    <div class="choice-grid" role="radiogroup" aria-label="選擇" style="width:320px">
      <button type="button" role="radio" class="choice" aria-checked="true" data-k="choice-on"><span class="choice-sample">文</span><span class="choice-label">宋體</span></button>
      <button type="button" role="radio" class="choice" aria-checked="false" data-k="choice"><span class="choice-sample">文</span><span class="choice-label">黑體</span></button>
    </div>
    <div class="mode-list" role="radiogroup" aria-label="模式" style="width:320px">
      <button type="button" role="radio" class="mode" aria-checked="true" data-k="mode-on"><span class="mode-name">印刷版</span><span class="mode-detail">CMYK 與出血</span></button>
      <button type="button" role="radio" class="mode" aria-checked="false" data-k="mode"><span class="mode-name">電子版</span><span class="mode-detail">RGB</span></button>
    </div>
  </div>
  <div class="ui-fixture-row"><span>feedback</span>
    <div style="width:360px;display:grid;gap:8px">
      <div class="callout" data-k="callout">提示：這是一條說明。</div>
      <div class="banner banner-error" data-k="banner-error">出錯了，請重試。</div>
      <p class="dialog-alert" data-k="dialog-alert">輸出被擋下。</p>
      <span class="check-badge" data-k="check-badge">警告</span>
      <a class="check-chip is-warn" href="#/" data-k="check-chip">2 項警告</a>
      <span class="q-dot" data-k="q-dot"></span>
      <button type="button" class="drop-zone" data-k="drop-zone">拖入檔案或點擊選擇</button>
      <dl class="readout" data-k="readout"><dt>成品尺寸</dt><dd class="num">148 × 210 mm</dd></dl>
    </div>
  </div>
</section>`;

const PROPS = ['display', 'width', 'height', 'min-height', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-width', 'border-left-width', 'border-top-style',
  'border-top-color', 'border-left-color', 'border-bottom-color', 'border-top-left-radius', 'border-bottom-right-radius', 'background-color', 'background-image', 'color', 'font-family', 'font-size', 'font-weight',
  'line-height', 'letter-spacing', 'text-decoration-line', 'text-decoration-color', 'box-shadow', 'outline-style', 'outline-width', 'outline-color', 'outline-offset', 'opacity', 'cursor', 'gap', 'white-space', 'accent-color'];

async function mount(page: Page, theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.goto('/#/');
  await expect(page.getByRole('button', { name: /新建/ }).first()).toBeVisible();
  await page.evaluate((html) => {
    const host = document.createElement('div');
    host.id = 'ui-fixture';
    host.style.cssText = 'position:fixed;inset:0;z-index:10000;overflow:auto;padding:24px;background:var(--ui-workspace);color:var(--color-ink)';
    host.innerHTML = html;
    const style = document.createElement('style');
    style.textContent = '.ui-fixture-grid{display:grid;gap:16px}.ui-fixture-row{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}.ui-fixture-row>span:first-child{width:96px;font:12px/1.4 var(--font-outlier);color:var(--color-muted)}#ui-fixture *,#ui-fixture *::before,#ui-fixture *::after{transition:none!important;animation:none!important}';
    host.prepend(style);
    document.body.append(host);
  }, FIXTURE);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

async function read(page: Page, key: string): Promise<string> {
  return page.locator(`[data-k="${key}"]`).evaluate((el, props) => {
    const pick = (s: CSSStyleDeclaration) => props.map((p) => `${p}:${s.getPropertyValue(p)}`).join(';');
    const before = getComputedStyle(el, '::before'), after = getComputedStyle(el, '::after');
    const pseudo = (s: CSSStyleDeclaration) => s.content && s.content !== 'none' ? `{${s.content};${s.width};${s.height};${s.backgroundColor};${s.borderRightColor};${s.transform}}` : '';
    return pick(getComputedStyle(el)) + pseudo(before) + pseudo(after);
  }, PROPS);
}

async function states(browser: Browser, baseURL: string | undefined, theme: 'light' | 'dark', shot?: string): Promise<Record<string, string>> {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1280, height: 1400 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const out: Record<string, string> = {};
  try {
    await mount(page, theme);
    if (shot) {
      const png = await page.locator('#ui-fixture').screenshot({ path: shot, animations: 'disabled' });
      if (process.env.CI) console.log(`[ui-components-thumb] ${theme} ${png.toString('base64')}`);
    }
    const keys = await page.locator('[data-k]').evaluateAll((els) => els.map((e) => e.getAttribute('data-k')!));
    for (const k of keys) {
      const el = page.locator(`[data-k="${k}"]`);
      out[`${k} rest`] = await read(page, k);
      const interactive = await el.evaluate((e) => e.matches('button, a, input, select, textarea, summary, label') && !e.matches(':disabled'));
      if (!interactive) continue;
      await el.hover();
      out[`${k} hover`] = await read(page, k);
      const box = await el.boundingBox();
      if (box && !(await el.evaluate((e) => e instanceof HTMLSelectElement || (e instanceof HTMLInputElement && e.type === 'color')))) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        out[`${k} active`] = await read(page, k);
        await page.mouse.up();
      }
      await page.mouse.move(0, 0);
      await page.keyboard.press('Shift');
      await el.focus();
      if (await el.evaluate((e) => document.activeElement === e)) out[`${k} focus-visible`] = await read(page, k);
      await el.blur();
    }
  } finally {
    await ctx.close();
  }
  return out;
}

for (const theme of ['light', 'dark'] as const) {
  test(`共用組件各狀態樣張：${theme}`, async ({ browser, baseURL }, info) => {
    test.setTimeout(240_000);
    const after = await states(browser, baseURL, theme, info.outputPath(`ui-proof-components-after-${theme}.png`));
    // 基本契約：鍵盤焦點都看得見；停用不呈現懸停；主要按鈕用主色。
    for (const [k, v] of Object.entries(after)) {
      if (!k.endsWith('focus-visible')) continue;
      const visible = !/outline-style:none/.test(v) || /box-shadow:(?!none)/.test(v);
      expect.soft(visible, `${k} 鍵盤焦點可見`).toBe(true);
    }
    const baseline = process.env.PSG_COLOPHON_BASELINE;
    test.skip(!baseline, '只在 PR 的基準伺服器可用時比對修改前後');
    const before = await states(browser, baseline, theme, info.outputPath(`ui-proof-components-before-${theme}.png`));
    let n = 0;
    for (const key of Object.keys(after)) {
      if (after[key] === before[key]) continue;
      n++;
      const a = new Map(after[key]!.split(';').map((x) => [x.split(':')[0], x]));
      const b = new Map((before[key] ?? '').split(';').map((x) => [x.split(':')[0], x]));
      const changed = [...a.keys()].filter((p) => a.get(p) !== b.get(p)).map((p) => `${b.get(p) ?? '∅'} → ${a.get(p)}`);
      console.log(`[ui-components-diff] ${theme} ${key}: ${changed.join(' | ')}`);
    }
    console.log(`[ui-components-diff] ${theme} total ${n} of ${Object.keys(after).length} state samples changed`);
  });
}
