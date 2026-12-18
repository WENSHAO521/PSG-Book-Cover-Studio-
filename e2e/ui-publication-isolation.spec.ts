import { expect, test, type Browser, type Page } from '@playwright/test';
import { newBook } from './helpers';

/**
 * 介面樣式與出版物樣式隔離：同一本範例書，在修改前（基準分支）與修改後各打開一次，
 * 把封面展開圖、正文書頁與版權頁每個元素的計算樣式逐項取出比對。介面怎麼改，這些都必須一字不差。
 * 只在 PR 事件有基準伺服器時比對；沒有基準時只確認取得到樣式。
 */

type Snapshot = Record<string, string[]>;

async function paperStyles(page: Page, selector: string, limit: number): Promise<string[]> {
  return page.locator(selector).evaluateAll((roots, limit) => {
    const out: string[] = [];
    // 縮放造成的小數第六位浮動不算差異：長度一律取到小數兩位。
    const norm = (v: string) => v.replace(/url\("?blob:[^)"]*"?\)/g, 'url(blob)').replace(/url\("?data:[^)"]{80,}"?\)/g, 'url(data)')
      .replace(/-?\d+\.\d+px/g, (m) => `${Math.round(parseFloat(m) * 100) / 100}px`);
    // 捲軸顏色與寬度只屬於瀏覽器外框，從不出現在 PDF、EPUB 或印刷品上。
    const SKIP = /^(--|scrollbar-)/;
    for (const root of roots.slice(0, limit)) {
      // 根元素本身的縮放與位置屬於預覽外框（隨面板寬度變），只比它的子孫。
      const walk = (el: Element, path: string) => {
        if (el !== root) {
          const s = getComputedStyle(el);
          const props: string[] = [];
          // 只比實際生效的標準屬性。繼承下來的自訂屬性（例如新增的介面變數）本身不畫任何東西；
          // 出版物若引用了某個變數，它的值變了會反映在標準屬性上，一樣比得到。
          for (let i = 0; i < s.length; i++) { const p = s[i]!; if (!SKIP.test(p)) props.push(`${p}:${norm(s.getPropertyValue(p))}`); }
          out.push(`${path} ${el.tagName} ${props.join(';')}`);
        }
        [...el.children].forEach((c, i) => walk(c, `${path}/${i}`));
      };
      walk(root, String(out.length));
    }
    return out;
  }, limit);
}

/** 版面還在分頁或載字型時元素數會變；連續兩次讀到相同結果才算穩定。 */
async function stableStyles(page: Page, selector: string, limit: number): Promise<string[]> {
  let prev = await paperStyles(page, selector, limit);
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    const next = await paperStyles(page, selector, limit);
    if (next.length === prev.length && next.every((x, j) => x === prev[j])) return next;
    prev = next;
  }
  return prev;
}

async function capture(browser: Browser, baseURL: string | undefined, theme: 'light' | 'dark'): Promise<Snapshot> {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  try {
    const id = await newBook(page, true);
    const snap: Snapshot = {};
    await page.goto(`/#/p/${id}/cover/cover`);
    // 畫布上的封面與列印用的完稿（.psg-sheet 在畫面外）都要比對。
    await expect(page.locator('.canvas-jacket .psg-cover-engine').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.psg-sheet').first()).toBeAttached({ timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    snap.cover = await stableStyles(page, '.canvas-jacket .psg-cover-engine', 1);
    snap.sheet = await stableStyles(page, '.psg-sheet', 1);
    await page.goto(`/#/p/${id}/layout/design`);
    await expect(page.locator('.pv-page:not(.is-void) > div:not(.pv-placeholder)').first()).toBeVisible({ timeout: 90_000 });
    // 只比有內容的頁：空白頁沒有出版物樣式可比，書前、書末空白紙的有無也不該讓比對錯位
    snap.interior = await stableStyles(page, '.pv-page:not(.is-void):not(:has(.kind-blank)) > div:not(.pv-placeholder)', 4);
    await page.goto(`/#/p/${id}/info/colophon`);
    await expect(page.locator('.cp-page').first()).toBeVisible({ timeout: 60_000 });
    snap.colophon = await stableStyles(page, '.cp-page', 1);
    return snap;
  } finally {
    await ctx.close();
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`介面主題與樣式不影響出版物樣式：${theme}`, async ({ browser, baseURL }) => {
    test.setTimeout(300_000);
    const after = await capture(browser, baseURL, theme);
    for (const [k, v] of Object.entries(after)) expect(v.length, `${k} 取得元素樣式`).toBeGreaterThan(0);
    // Always compare the same build under both UI themes. Intentional
    // publication refinements may differ from an older base, but must not
    // change when the user switches the interface theme.
    const opposite=await capture(browser,baseURL,theme==='light'?'dark':'light');
    compareSnapshots(after,opposite,theme+' same-build theme isolation');
    const baseline = process.env.PSG_COLOPHON_BASELINE;
    if(!baseline)return;
    // The legacy base inherits the UI's dark color scheme and caret tint.
    // Compare authored publication styles against its canonical light-paper
    // output; the strict same-build comparison above independently checks
    // every captured property in both UI themes without exclusions.
    const before=await capture(browser,baseline,'light');
    const canonical=theme==='light'?after:opposite;
    // test/publication-acceptance deliberately rescales the interior preview
    // (CSS zoom -> transform, so computed lengths and line breaks differ from
    // the base by design) and validates the interior in the
    // publication-acceptance job instead. GITHUB_HEAD_REF is set by Actions
    // on pull_request events; the workflow env covers the refinement branches.
    const interiorRefinement=process.env.PSG_INTERIOR_REFINEMENT==='1'||(process.env.GITHUB_HEAD_REF??'').startsWith('test/publication-acceptance');
    compareSnapshots(canonical,before,theme+' canonical light-paper base comparison',interiorRefinement?['cover','sheet','colophon']:Object.keys(canonical));
    if(interiorRefinement)console.log('[ui-isolation] Intentional interior changes: validated by interior QC / publication acceptance, native PDFs and same-build theme comparison.');
  });
}

function compareSnapshots(after:Snapshot,before:Snapshot,label:string,keys=Object.keys(after)){
  for(const k of keys){
    const a=after[k]!,b=before[k]!;
    const diffs:string[]=[];
    for(let i=0;i<Math.max(a.length,b.length)&&diffs.length<12;i++){
      if(a[i]===b[i])continue;
      const pa=new Map((a[i]??'').split(';').map(x=>[x.split(':')[0],x]));
      const pb=new Map((b[i]??'').split(';').map(x=>[x.split(':')[0],x]));
      const changed=[...pa.keys()].filter(p=>pa.get(p)!==pb.get(p)).slice(0,6).map(p=>`${pb.get(p)} → ${pa.get(p)}`);
      diffs.push(`${(a[i]??b[i]??'').split(' ').slice(0,2).join(' ')}: ${changed.join(' | ')}`);
    }
    console.log(`[ui-isolation] ${label} ${k} elements=${a.length}/${b.length} diffs=${diffs.length}`);
    for(const d of diffs)console.log(`[ui-isolation]   ${d}`);
    expect.soft(a.length,`${label} ${k} 元素數`).toBe(b.length);
    expect.soft(diffs,`${label} ${k} 計算樣式`).toEqual([]);
  }
}
