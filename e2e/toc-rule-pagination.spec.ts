import { expect, test } from '@playwright/test';

const masters = [
  ['psg-cn-gb','end'], ['psg-tw-wenku','none'], ['psg-jp-bunko','none'],
  ['psg-kr-essay','none'], ['psg-uk-penguin','none'], ['psg-us-chicago','start'],
  ['psg-de-bauhaus','start'], ['psg-fr-gallimard','none'], ['psg-ch-swiss','start'],
  ['psg-se-nordic','none'], ['psg-cn-songya','none'],
] as const;

for (const [master, rule] of masters) {
  test('TOC separators remain consistent: ' + master, async ({ page }) => {
    await page.goto('/');
    const results = await page.evaluate(async ({ master }) => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const [{defaultInterior,layoutFor},{Measurer,flowAtoms,bookClass,bookVars},{tocEntryAtoms,tocHeadHTML},{applyStyle,renderLayout},{tocStyleOf}] = await Promise.all([
        load('/src/core/interior.ts'),load('/src/interior/engine.ts'),load('/src/interior/compose.ts'),
        load('/src/interior/styles/index.ts'),load('/src/interior/styles/toc.ts'),
      ]);
      await load('/src/interior/design/styles.ts');
      await document.fonts.ready;
      const size={width:170,height:240};
      const entries = Array.from({length:12},(_,i) => [
        {level:1,part:true,num:'第'+(i+1)+'編',text:'制度與公共治理',folio:String(i*20+1)},
        {level:1,inPart:true,num:'第'+(i+1)+'章',text:'發展戰略及政策實踐',folio:String(i*20+2)},
        ...Array.from({length:4},(_,j)=>({level:2,inPart:true,num:'第'+(j+1)+'節',text:'研究方法與分析框架',folio:String(i*20+j+3)})),
      ]).flat();
      const results: { direction: string; scope: string; preset: string; pages: number; partCount: number; rowCount: number; partStart: number[]; partEnd: number[]; firstStart: number; nextStart: number; firstEnd: number; nextEnd: number }[] = [];
      for (const direction of ['horizontal','vertical']) {
        for (const scope of ['set','volume']) {
          for (const preset of ['master','TOC-08','TOC-11']) {
            const interior=defaultInterior('tc');
            interior.layout={...layoutFor(master,'tc'), language:'zh-Hant',direction};
            if (preset !== 'master') applyStyle(interior,{level:'book'},'toc',preset);
            const layout=renderLayout(interior);
            const st=tocStyleOf(interior,scope);
            const vertical=direction==='vertical';
            const atoms=tocEntryAtoms(entries,vertical,scope,true,true,st);
            const head=tocHeadHTML('目錄','',st,undefined,vertical);
            const m=new Measurer(layout,size);
            const root=document.createElement('div');
            root.className=bookClass(layout);
            root.style.cssText='position:absolute;left:-3000px;top:0';
            Object.entries(bookVars(layout,size)).forEach(([k,v])=>root.style.setProperty(k,String(v)));
            document.body.append(root);
            try {
              const pages=flowAtoms(m,'toc-first','toc',head,atoms,scope==='set'?2:1);
              root.innerHTML=pages.map((p: {kind:string;span?:string;frames:string[][]})=>'<div class="ip-page is-recto kind-'+p.kind+'"><div class="ip-body"><div class="ip-span">'+(p.span??'')+'</div><div class="ip-cols">'+p.frames.map(f=>'<div class="ip-frame">'+f.join('')+'</div>').join('')+'</div><div class="ip-notes"></div></div></div>').join('');
              const parts=[...root.querySelectorAll<HTMLElement>('.ip-toc.is-part')];
              const width=(el:HTMLElement,side:'start'|'end')=>parseFloat(side==='start'?getComputedStyle(el).borderBlockStartWidth:getComputedStyle(el).borderBlockEndWidth)||0;
              const partStart=parts.map(el=>width(el,'start'));
              const partEnd=parts.map(el=>width(el,'end'));
              const rowCount=root.querySelectorAll('.ip-toc').length;
              // Identical semantic entry must have the same rule at the first
              // position and after another entry, including column starts.
              root.innerHTML='<div class="ip-page is-recto kind-toc"><div class="ip-body"><div class="ip-span"></div><div class="ip-cols"><div class="ip-frame">'+atoms[0].html+atoms[0].html+'</div></div></div></div>';
              const [first,next]=[...root.querySelectorAll<HTMLElement>('.ip-toc.is-part')];
              results.push({direction,scope,preset,pages:pages.length,partCount:parts.length,rowCount,partStart,partEnd,firstStart:width(first!,'start'),nextStart:width(next!,'start'),firstEnd:width(first!,'end'),nextEnd:width(next!,'end')});
            } finally { root.remove(); m.destroy(); }
          }
        }
      }
      return results;
    }, { master });
    for (const r of results) {
      const label=master+' '+r.direction+' '+r.scope+' '+r.preset;
      expect(r.pages,label).toBeGreaterThan(1);
      expect(r.partCount,label).toBe(12);
      expect(r.rowCount,label).toBe(72);
      expect(r.firstStart,label).toBe(r.nextStart);
      expect(r.firstEnd,label).toBe(r.nextEnd);
      expect(new Set(r.partStart).size,label).toBe(1);
      expect(new Set(r.partEnd).size,label).toBe(1);
      const side=r.preset==='master'?rule:'start';
      if(side==='start') expect(r.firstStart,label).toBeGreaterThan(0);
      else expect(r.firstStart,label).toBe(0);
      if(side==='end') expect(r.firstEnd,label).toBeGreaterThan(0);
      else expect(r.firstEnd,label).toBe(0);
    }
  });
}

/** Narrow-column stress case, including the last-added Songya master. */
test('long contents numbers leave room for title and folio in every master', async ({ page }) => {
  await page.goto('/');
  const results = await page.evaluate(async (ids) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const [{layoutFor},{bookClass,bookVars},{tocEntryAtoms}] = await Promise.all([
      load('/src/core/interior.ts'), load('/src/interior/engine.ts'), load('/src/interior/compose.ts'),
    ]);
    await load('/src/interior/interior.css');
    await load('/src/interior/design/styles.ts');
    await document.fonts.ready;
    const out: { master: string; direction: string; bounded: boolean; visible: boolean; ordered: boolean; dimensions: number[]; writingMode: string }[] = [];
    for (const master of ids) for (const direction of ['horizontal','vertical']) {
      const layout = {...layoutFor(master,'tc'), language: 'zh-Hant', direction};
      const vertical = direction === 'vertical';
      const root = document.createElement('div');
      root.className = bookClass(layout);
      root.style.cssText = 'position:absolute;left:-3000px;top:0';
      Object.entries(bookVars(layout,{width:148,height:210})).forEach(([k,v]) => root.style.setProperty(k,String(v)));
      const atoms = tocEntryAtoms([{level:1,num:'第一百二十三編第一百二十三章第一百二十三節',text:'制度與公共治理研究',folio:'1234'}],vertical,'volume');
      root.innerHTML = '<div class="ip-page kind-toc is-recto"><div class="ip-body"><div class="ip-cols"><div class="ip-frame">'+atoms[0].html+'</div></div></div></div>';
      document.body.append(root);
      try {
        const row = root.querySelector<HTMLElement>('.ip-toc')!;
        row.style.inlineSize = '60mm';
        const rect = (sel: string) => row.querySelector<HTMLElement>(sel)!.getBoundingClientRect();
        const box = row.getBoundingClientRect(), num = rect('.ip-toc-n'), title = rect('.ip-toc-t'), folio = rect('.ip-toc-p');
        const start = (r: DOMRect) => vertical ? r.top : r.left;
        const end = (r: DOMRect) => vertical ? r.bottom : r.right;
        out.push({ master, direction,
          bounded: end(num)-start(num) <= (end(box)-start(box))*.4+1,
          visible: end(title)-start(title)>0 && end(folio)-start(folio)>0 && end(folio)<=end(box)+1,
          ordered: end(num)<=start(title)+1 && end(title)<=start(folio)+1,
          dimensions: [end(box)-start(box),end(num)-start(num),end(title)-start(title),end(folio)-start(folio),end(folio)-end(box)],
          writingMode: getComputedStyle(row).writingMode,
        });
      } finally { root.remove(); }
    }
    return out;
  }, masters.map(([id]) => id));
  expect(results).toHaveLength(masters.length*2);
  for (const r of results) {
    const label = r.master+' '+r.direction+' '+r.writingMode+' row/number/title/folio/overshoot='+r.dimensions.join('/');
    expect(r.bounded,label).toBe(true);
    expect(r.visible,label).toBe(true);
    expect(r.ordered,label).toBe(true);
  }
});

test('explicit contents heading styles override the master ornament and typography', async ({ page }) => {
  await page.goto('/');
  const results = await page.evaluate(async (ids) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const [{layoutFor},{bookClass,bookVars},{tocHeadHTML}] = await Promise.all([
      load('/src/core/interior.ts'), load('/src/interior/engine.ts'), load('/src/interior/compose.ts'),
    ]);
    await load('/src/interior/interior.css');
    await load('/src/interior/design/styles.ts');
    const out: { master: string; kai: boolean; light: string; ornament: string; ornamentBackground: string; pseudo: string }[] = [];
    for (const master of ids) {
      const layout = {...layoutFor(master,'tc'), language:'zh-Hant', direction:'horizontal'};
      const root = document.createElement('div');
      root.className = bookClass(layout);
      root.style.cssText = 'position:absolute;left:-3000px;top:0';
      Object.entries(bookVars(layout,{width:148,height:210})).forEach(([k,v])=>root.style.setProperty(k,String(v)));
      document.body.append(root);
      try {
        const render = (preset: string) => {
          root.innerHTML = '<div class="ip-page kind-toc-first is-recto"><div class="ip-body"><div class="ip-span">'+tocHeadHTML('目錄','',{head:'es-toc-head es-'+preset,bilingual:false},undefined,false)+'</div></div></div>';
          return root.querySelector<HTMLElement>('.ip-ctitle')!;
        };
        const title = render('TOC-09');
        const kai = getComputedStyle(title).fontFamily;
        // Resolve the same custom property in this browser instead of assuming font names.
        title.style.fontFamily = 'var(--f-kai)';
        const match = kai === getComputedStyle(title).fontFamily;
        const light = getComputedStyle(render('TOC-10')).fontWeight;
        render('TOC-06');
        const ornament = root.querySelector<HTMLElement>('.ip-corn')!;
        const style = getComputedStyle(ornament);
        out.push({master,kai:match,light,ornament:style.display,ornamentBackground:style.backgroundColor,pseudo:getComputedStyle(ornament,'::before').content});
      } finally { root.remove(); }
    }
    return out;
  }, masters.map(([id])=>id));
  for (const r of results) {
    expect(r.kai,r.master).toBe(true);
    expect(r.light,r.master).toBe('300');
    expect(r.ornament,r.master).toBe('block');
    expect(r.ornamentBackground,r.master).toBe('rgba(0, 0, 0, 0)');
    expect(r.pseudo,r.master).toBe('none');
  }
});
