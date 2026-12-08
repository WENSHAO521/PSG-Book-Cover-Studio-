import { expect, test } from '@playwright/test';

const masters = [
  ['psg-cn-gb','end'], ['psg-tw-wenku','none'], ['psg-jp-bunko','none'],
  ['psg-kr-essay','none'], ['psg-uk-penguin','none'], ['psg-us-chicago','start'],
  ['psg-de-bauhaus','start'], ['psg-fr-gallimard','none'], ['psg-ch-swiss','start'],
  ['psg-se-nordic','none'],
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
