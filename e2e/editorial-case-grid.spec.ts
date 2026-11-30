import { expect, test } from '@playwright/test';

test('four case-rail masters preserve manuscript cases, reading anchors and footnotes', async ({page}) => {
  test.setTimeout(120_000);
  await page.goto('/masters/?master=psg-guancha');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master','psg-guancha',{timeout:60000});
  const rows = await page.evaluate(async ({engineURL,composeURL,coreURL,mastersURL}) => {
    const { Measurer, bookClass, bookVars, bookLang, loadFonts, prepareChapter, paginateChapter, caseGrid, PX_PER_MM } =
      (await import(engineURL)) as typeof import('../src/interior/engine');
    const { pageHTML } = (await import(composeURL)) as typeof import('../src/interior/compose');
    const { createChapter, layoutFor } = (await import(coreURL)) as typeof import('../src/core/interior');
    const { SPECS } = (await import(mastersURL)) as typeof import('../src/interior/masters');
    const rows = [];
    for (const id of ['psg-guancha','psg-yanxiu','psg-urban','psg-creative-arts']) {
      const spec = SPECS[id]!;
      const layout = layoutFor(id,'tc');
      const size = {width:spec.trim[0],height:spec.trim[1]};
      const source = '# 案例校樣\n\n前文與一般注釋。[^n]\n\n::: 案例 原始案例\n案例正文唯一識別。\n\n第二段案例完整性。\n:::\n\n後文完整性檢核。\n\n[^n]: 頁下注完整性。';
      const chapter = prepareChapter(createChapter(source,0,'body'),1,layout,[]);
      await loadFonts(layout,chapter.text);
      const m = new Measurer(layout,size);
      const book = document.createElement('div');
      book.className = bookClass(layout);
      book.lang = bookLang(layout);
      book.style.cssText = 'position:absolute;left:-10000px;top:0';
      for (const [key,val] of Object.entries(bookVars(layout,size))) book.style.setProperty(key,val);
      document.body.append(book);
      try {
        const result = paginateChapter(chapter,m,layout,[]);
        const withCase = result.pages.find(p => p.aside?.length);
        if (!withCase) throw new Error('Missing case rail: ' + id);
        const sample = (recto:boolean) => {
          book.innerHTML = pageHTML({...withCase,recto,head:'',folio:'1',showHead:false,showFolio:false},0);
          const frame = book.querySelector<HTMLElement>('.ip-frame')!.getBoundingClientRect();
          const aside = book.querySelector<HTMLElement>('.ip-aside')!;
          const rail = aside.getBoundingClientRect();
          const anchor = book.querySelector<HTMLAnchorElement>('.ip-case-anchor a');
          const target = anchor?.getAttribute('href');
          return {width:rail.width/PX_PER_MM, gap:(recto?rail.left-frame.right:frame.left-rail.right)/PX_PER_MM,
            text:aside.textContent, anchor:!!target && target === '#'+aside.firstElementChild?.id,
            fits:aside.scrollHeight<=aside.clientHeight+1 && aside.scrollWidth<=aside.clientWidth+1,
            notes:book.querySelector('.ip-notes')?.textContent};
        };
        const regular = prepareChapter(createChapter('# 純正文\n\n沒有學術區塊。',0,'body'),1,layout,[]);
        const noCase = paginateChapter(regular,m,layout,[]);
        const longSource = '# 長案例\n\n::: 案例 過長案例\n'+ '長案例不能截斷。'.repeat(700)+'\n:::\n\n長案例結尾識別。';
        const long = paginateChapter(prepareChapter(createChapter(longSource,0,'body'),1,layout,[]),m,layout,[]);
        const longBody = long.pages.flatMap(p=>p.frames.flat()).join('');
        const normalBody = result.pages.flatMap(p=>p.frames.flat()).join('');
        rows.push({id,right:sample(true),left:sample(false),width:spec.sideW,gutter:spec.gutter,
          noCase:noCase.pages.every(p=>!p.caseRail && !p.aside?.length),
          longFallback:long.pages.every(p=>!p.aside?.length) && longBody.includes('長案例結尾識別') && long.warnings.some(w=>w.includes('保留正文')),
          narrow:caseGrid(layout,{width:70,height:240})?.ok,
          complete:normalBody.includes('後文完整性檢核') && !normalBody.includes('案例正文唯一識別'),
          overflow:result.pages.some(p=>p.overflow)});
      } finally {m.destroy();book.remove();}
    }
    return rows;
  },{engineURL:'/src/interior/engine.ts',composeURL:'/src/interior/compose.ts',coreURL:'/src/core/interior.ts',mastersURL:'/src/interior/masters/index.ts'});
  expect(rows).toHaveLength(4);
  for (const row of rows) {
    for (const side of [row.right,row.left]) {
      expect(side.width).toBeCloseTo(row.width!,1);
      expect(side.gap).toBeCloseTo(row.gutter!,1);
      expect(side.text).toContain('案例正文唯一識別');
      expect(side.text).toContain('第二段案例完整性');
      expect(side.notes).toContain('頁下注完整性');
      expect(side.anchor && side.fits).toBe(true);
    }
    expect(row.noCase && row.longFallback && row.complete).toBe(true);
    expect(row.narrow).toBe(false);
    expect(row.overflow).toBe(false);
  }
});
