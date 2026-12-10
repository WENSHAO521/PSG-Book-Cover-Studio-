import { expect, test } from '@playwright/test';
import { newBook } from './helpers';

const text = 'InternationalPublicGovernanceResearch'.repeat(4) + '｜한국어繁體中文';
for (const theme of ['light', 'dark'] as const) {
  test('editor metadata and proof controls reflow at their container width: ' + theme, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/#/');
    await page.evaluate(label => {
      const host = document.createElement('section');
      host.id = 'narrow-metadata-fixture';
      host.className = 'panel-scroll';
      host.style.cssText = 'position:fixed;inset:8px auto auto 8px;padding:12px;z-index:10000;max-height:96vh;overflow-y:auto;background:var(--ui-surface);container:psg-editor / inline-size;display:grid;grid-template-columns:minmax(0,1fr);gap:12px';
      host.innerHTML = '<section class="ctb-card"><div class="ctb-head"><span class="ctb-grip">⋮⋮</span><select class="input ctb-kind"><option>機構</option></select><input class="input" aria-label="姓名"><div class="row-actions"><button class="btn btn-sm">收合</button><button class="btn btn-icon">↑</button><button class="btn btn-icon">↓</button><button class="btn btn-icon">×</button></div></div></section>' +
        '<div class="vol-item"><button class="vol-pick"><span class="vol-pick-name"></span><span class="vol-pick-meta"></span></button><button class="icon-btn">×</button></div>' +
        '<div class="pr-compare-bar"><label class="pr-pick">比較<select class="input"><option></option></select></label><button class="btn pr-export">匯出</button></div>' +
        '<ul class="pr-marks"><li><span>修訂</span><span class="mark-text"></span></li></ul>' +
        '<div class="lo-mode"><div class="edition-bar"><span class="field-label">出版版本</span><div class="segmented"><button class="segment">紙質版</button><button class="segment">電子版</button></div></div></div>' +
        '<label class="cpf-row"><span class="cpf-test-label"></span><input type="checkbox" class="cpf-switch"></label>';
      for (const node of host.querySelectorAll('.vol-pick-name,.vol-pick-meta,option:only-child:not(.ctb-kind option),.mark-text,.cpf-test-label')) node.textContent = label;
      (host.querySelector('input[aria-label="姓名"]') as HTMLInputElement).value = label;
      document.body.append(host);
    }, text);
    const host = page.locator('#narrow-metadata-fixture');
    for (const width of [240, 280, 320, 400, 640]) {
      await host.evaluate((el,w) => { el.style.width = w + 'px'; }, width);
      for (const selector of ['.ctb-head', '.ctb-head .row-actions', '.vol-pick', '.pr-compare-bar', '.pr-marks > li', '.edition-bar', '.cpf-row']) {
        expect(await host.locator(selector).evaluate(el => {
          const p = el.parentElement!;
          const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
          return a.left >= b.left - 2 && a.right <= b.right + 2 && el.scrollWidth <= el.clientWidth + 2;
        }), selector + ' @ ' + width).toBe(true);
      }
      expect(await host.getByRole('textbox',{name:'姓名'}).evaluate(el=>el.getBoundingClientRect().width)).toBeGreaterThan(80);
    }
  });
  test('real library long book title and corporate author remain readable: ' + theme, async ({page}) => {
    await page.emulateMedia({colorScheme:theme});
    await newBook(page);
    await page.evaluate(async label=>{
      const url='/src/ui/store.ts', storage='/src/core/storage.ts';
      const {useEditor}=await import(url) as typeof import('../src/ui/store');
      const {saveProject}=await import(storage) as typeof import('../src/core/storage');
      const current=useEditor.getState().project!;
      const p=structuredClone(current);
      p.name=label;
      p.content.contributors=[{id:'overflow-author',kind:'organization',name:label,bio:'',roles:[{role:'corporate-author'}]}];
      await saveProject(p);
    },text);
    await page.goto('/#/');
    await page.getByRole('group',{name:'書庫視圖'}).getByRole('button',{name:'書架'}).click();
    const card=page.locator('.lib-card').filter({hasText:text}).first();
    await expect(card.locator('.lib-card-title')).toHaveText(text);
    for(const width of [320,360,480,768,1440]){
      await page.setViewportSize({width,height:900});
      for(const selector of ['.lib-card-title','.lib-card-author']){
        const el=card.locator(selector);
        await expect(el).toContainText(text);
        expect(await el.evaluate(node=>node.scrollWidth<=node.clientWidth+2)).toBe(true);
      }
    }
  });
}

for (const theme of ['light', 'dark'] as const) {
  test('library legal text link aligns with footer content: ' + theme, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/');
    const footer = page.locator('.library-rail-foot');
    const link = footer.getByRole('link', { name: '版權與授權', exact: true });
    await expect(link).toBeVisible();
    await expect(link).not.toHaveAttribute('target', /.+/);
    await expect(link).toHaveCSS('padding-left', '0px');
    await expect(link).toHaveCSS('border-left-width', '0px');
    for (const width of [1440, 1024, 360]) {
      await page.setViewportSize({ width, height: 900 });
      const geometry = await footer.evaluate(el => {
        const legal = el.querySelector('.legal-notice-link');
        const copyright = el.querySelector('.library-copyright');
        if (!legal || !copyright) throw new Error('Missing footer legal content');
        const range = document.createRange();
        range.selectNodeContents(legal);
        const text = range.getBoundingClientRect();
        const box = legal.getBoundingClientRect();
        return { textX: text.left, linkX: box.left, copyrightX: copyright.getBoundingClientRect().left,
          overflow: el.scrollWidth - el.clientWidth };
      });
      expect(Math.abs(geometry.textX - geometry.linkX)).toBeLessThanOrEqual(1);
      if (width >= 1024) expect(Math.abs(geometry.textX - geometry.copyrightX)).toBeLessThanOrEqual(1);
      expect(geometry.overflow).toBeLessThanOrEqual(1);
      await footer.screenshot({ path: info.outputPath('library-legal-' + theme + '-' + width + '.png'), animations: 'disabled' });
    }
  });
}
