import { expect, test } from '@playwright/test';

// Exercise the actual writing workspace and its production style cascade.
for (const theme of ['light','dark'] as const) {
  test('manuscript toolbar alignment and typography: '+theme, async ({page}) => {
    await page.setViewportSize({width:1440,height:1000});
    await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
    await page.goto('/#/');
    const id = await page.evaluate(async ({projectURL,interiorURL,storageURL}) => {
      const {createProject} = await import(projectURL) as typeof import('../src/core/project');
      const {defaultInterior,createChapter} = await import(interiorURL) as typeof import('../src/core/interior');
      const {saveProject} = await import(storageURL) as typeof import('../src/core/storage');
      const p = createProject('blank');
      const interior = defaultInterior('tc');
      interior.front.titlePage = false;
      interior.front.colophon = false;
      interior.chapters = [createChapter('# 工具列測試\n\n正文文字 word',0)];
      p.interior = interior;
      await saveProject(p);
      return p.id;
    }, {projectURL:'/src/core/project.ts',interiorURL:'/src/core/interior.ts',storageURL:'/src/core/storage.ts'});
    await page.goto('/#/p/'+id+'/manuscript/text');
    await page.locator('.ch-open',{hasText:'工具列測試'}).click();
    const bar = page.getByRole('group',{name:'文字格式',exact:true});
    await expect(bar).toBeVisible();
    await expect(bar.locator('.chip')).toHaveCount(0);
    await expect(bar.locator('.ce-format-group')).toHaveCount(4);
    await expect(bar.locator('.ce-format-symbol')).toHaveCount(6);
    await expect(bar.locator('.ce-format-type > :is(select,button)')).toHaveCount(3);
    const inspect = () => bar.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const controls = [...el.querySelectorAll<HTMLElement>('.ce-format-type > select,.ce-format-group > button,.ce-format-pop > summary')];
      const target = parseFloat(getComputedStyle(el).getPropertyValue('--ce-control'));
      return {target,controls:controls.map(e=>{
        const r=e.getBoundingClientRect(),s=getComputedStyle(e);
        return {height:r.height,width:r.width,left:r.left-rect.left,right:rect.right-r.right,display:s.display,align:s.alignItems,radius:parseFloat(s.borderRadius)};
      })};
    });
    const assertLayout = async () => {
      const {target,controls} = await inspect();
      // Three type controls (including the shared picker), six emphasis controls,
      // two format actions and one editor display control.
      expect(controls).toHaveLength(12);
      for(const c of controls) {
        expect(Math.abs(c.height-target)).toBeLessThanOrEqual(2);
        expect(c.left).toBeGreaterThanOrEqual(-1);
        expect(c.right).toBeGreaterThanOrEqual(-1);
        expect(c.radius).toBeLessThan(12);
        if(c.display==='inline-flex'||c.display==='flex') expect(c.align).toBe('center');
      }
    };
    await assertLayout();
    const picker=bar.getByRole('button',{name:'比較局部出版字體'});
    await expect(picker.locator('svg.fl-slot-chevron')).toHaveCount(1);
    await expect(picker).toHaveAttribute('aria-expanded','false');
    await expect(bar.getByRole('button',{name:'粗體',exact:true}).locator('strong')).toHaveCSS('font-weight','700');
    await expect(bar.getByRole('button',{name:'斜體／強調',exact:true}).locator('em')).toHaveCSS('font-style','italic');
    await bar.getByText('文字顏色',{exact:true}).click();
    await expect(bar.getByRole('button',{name:'套用顏色'})).toBeVisible();
    await bar.getByText('顯示設定',{exact:true}).click();
    await expect(bar.getByRole('combobox',{name:'編輯器字體'})).toBeVisible();
    await expect(bar.getByRole('button',{name:'套用顏色'})).toBeHidden();
    await page.setViewportSize({width:390,height:844});
    await assertLayout();
    const panel = bar.locator('.ce-format-pop[open] .ms-pop-body');
    const bounds = await panel.evaluate(el => {
      const r = el.getBoundingClientRect();
      const b = el.closest('.ce-format-bar')!.getBoundingClientRect();
      return {left:r.left-b.left,right:b.right-r.right};
    });
    expect(bounds.left).toBeGreaterThanOrEqual(-1);
    expect(bounds.right).toBeGreaterThanOrEqual(-1);
  });
}
