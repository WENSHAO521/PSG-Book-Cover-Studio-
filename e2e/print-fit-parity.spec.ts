import {expect,test} from '@playwright/test';
import {newBook} from './helpers';

// #162：一般列印（瀏覽器原生 PDF）與 CMYK 點陣輸出必須用同一組縮字結果。
// 窗景等版式曾在字型載入前縮小書名、載入後不還原，原生 PDF 的書名比 CMYK 小約 7%。
for(const template of ['pcm-d-chuangjing','pcm-g-songyun','classic']){
  test('原生列印與 CMYK 輸出縮字一致：'+template,async({page})=>{
    test.setTimeout(180_000);
    const binding='flapped';
    const id=await newBook(page);
    await page.goto('/#/p/'+id+'/cover/cover');
    await expect(page.locator('#print-root > .psg-sheet')).toHaveCount(1);
    await page.evaluate(async({template,binding})=>{
      const url='/src/ui/store.ts';
      const {useEditor}=await import(url) as typeof import('../src/ui/store');
      const projectUrl='/src/core/project.ts',templatesUrl='/src/template/coverTemplates.ts';
      const {styleFor}=await import(projectUrl) as typeof import('../src/core/project');
      const {PICKABLE}=await import(templatesUrl) as typeof import('../src/template/coverTemplates');
      if(!PICKABLE.some(p=>p.templateId===template))throw Error('Unknown active template');
      const store=useEditor.getState();
      store.setPrintKind('jacket');store.setPrintPart('jacket');store.setPrintPlate(null);store.setOutputMode('print');
      store.edit('diagnostic',p=>{
        const v=p.volumes[0]!;
        v.spec={...v.spec,binding:binding as 'flapped'|'paperback',trimWidth:148,trimHeight:240,spine:22.6,backFlap:97,frontFlap:97,bleed:3};
        if(template!=='classic')p.style={...p.style,...styleFor(template),script:'tc'};
        else p.style.template='classic';
        p.content.titleLine1='中國制度研究';
        p.content.titleLine2='Governance and Institutions';
        p.content.spineTitle='中國制度研究';
        p.content.abstract=['以制度分析與公共治理為主題，探討組織運作、行政流程與政策實踐。 Public governance and institutional change.'];
        p.content.intro=['本書採用比較研究方法，探討行政組織與制度變遷。 Comparative institutional analysis.'];
        p.content.readers='研究人員、教師及公共部門管理者。 Researchers and practitioners.';
        p.content.publisherIntro='學術出版與知識傳播。 Scholarly publishing.';
      });
    },{template,binding});

  const sheet=page.locator('#print-root > .psg-sheet');
    await sheet.evaluate(async el=>{const {prepareCoverPrintFonts}=await import('/src/ui/snapshot.ts' as string) as typeof import('../src/ui/snapshot');await prepareCoverPrintFonts(el as HTMLElement);});
    await page.emulateMedia({media:'print'});
    await page.waitForTimeout(500);
    const sizes=(root:string)=>page.evaluate((root)=>[...document.querySelectorAll<HTMLElement>(root+' .cm-fit-in, '+root+' .psg-jacket [data-fit]')].map(e=>[(e.closest('[data-field]') as HTMLElement|null)?.dataset.field,getComputedStyle(e).fontSize].join('|')),root);
    const nat=await sizes('#print-root');

    await page.emulateMedia({media:'screen'});
    const ras=await page.evaluate(async()=>{
      const {useEditor}=await import('/src/ui/store.ts' as string) as typeof import('../src/ui/store');
      const {bookOf}=await import('/src/core/project.ts' as string) as typeof import('../src/core/project');
      const {geometry}=await import('/src/core/geometry.ts' as string) as typeof import('../src/core/geometry');
      const {renderToCanvas}=await import('/src/ui/snapshot.ts' as string) as typeof import('../src/ui/snapshot');
      const {Sheet}=await import('/src/template/Sheet.tsx' as string) as typeof import('../src/template/Sheet');
      const p=useEditor.getState().project!;const book=bookOf(p,0,'jacket'),g=geometry(book.spec,'print');
      let out:string[]=[];
      const c=await renderToCanvas(Sheet({book,mode:'print'}),{pixelRatio:1,physicalSizeMm:g.page,background:'#fff',select:h=>h.querySelector('.psg-sheet'),inspectLayout:n=>{out=[...n.querySelectorAll<HTMLElement>('.cm-fit-in, .psg-jacket [data-fit]')].map(e=>[(e.closest('[data-field]') as HTMLElement|null)?.dataset.field,getComputedStyle(e).fontSize].join('|'));}});
      c.width=0;return out;
    });
    expect(nat.length).toBeGreaterThan(0);
    expect(ras.length).toBe(nat.length);
    for(const [i,expected] of nat.entries()){
      const [field,size]=expected.split('|'),[actualField,actualSize]=ras[i]!.split('|');
      expect(actualField).toBe(field);
      // Ignore sub-thousandth-pixel CSS serialization noise, not
      // meaningful font-fit differences (the original regression was ~7%).
      expect(Math.abs(parseFloat(actualSize!)-parseFloat(size!)),field||'unnamed field').toBeLessThan(.001);
    }
  });
}
