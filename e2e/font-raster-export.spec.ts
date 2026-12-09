import {expect,test} from '@playwright/test';
test('cover raster outputs retain requested pixel sizes and nonuniform image content',async({page})=>{
  test.setTimeout(120_000);
  await page.goto('/#/');
  const result=await page.evaluate(async()=>{
    const projectUrl='/src/core/project.ts',snapshotUrl='/src/ui/snapshot.ts',coverUrl='/src/template/CoverBody.tsx';
    const {createProject,bookOf}=await import(projectUrl) as typeof import('../src/core/project');
    const {renderToImage,renderToCanvas}=await import(snapshotUrl) as typeof import('../src/ui/snapshot');
    const {coverImageNode,coverSelect}=await import(coverUrl) as typeof import('../src/template/CoverBody');
    const book=bookOf(createProject('sample'),0);
    const node=()=>coverImageNode(book,'front');
    const select=coverSelect(book,'front');
    const output=[];
    for(const format of ['png','jpeg'] as const){
      const url=await renderToImage(node(),{width:800,format,background:'#ffffff',select});
      const img=new Image();img.src=url;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);
      const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let distinct=false;for(let i=4;i<data.length;i+=4)if(data[i]!==data[0]||data[i+1]!==data[1]||data[i+2]!==data[2]){distinct=true;break;}
      output.push({format,width:img.width,height:img.height,distinct});
    }
    const canvas=await renderToCanvas(node(),{pixelRatio:2,background:'#ffffff',select});
    return {output,canvas:{width:canvas.width,height:canvas.height}};
  });
  expect(result.output.map(x=>x.width)).toEqual([800,800]);
  expect(result.output[0]!.height).toBe(result.output[1]!.height);
  expect(result.output.every(x=>x.distinct)).toBe(true);
  expect(result.canvas.width).toBeGreaterThan(0);expect(result.canvas.height).toBeGreaterThan(0);
});


test('print raster retains fractional font sizes and exact physical dimensions', async ({page}) => {
  test.setTimeout(120_000);
  await page.goto('/#/');
  const result=await page.evaluate(async()=>{
    const snapshotUrl='/src/ui/snapshot.ts';
    const {fixedLayoutSvg,renderToCanvas}=await import(snapshotUrl) as typeof import('../src/ui/snapshot');
    // Use the same React runtime as Vite's application, through a real Sheet.
    const projectUrl='/src/core/project.ts',coverUrl='/src/template/CoverBody.tsx';
    const {createProject,bookOf}=await import(projectUrl) as typeof import('../src/core/project');
    const {coverImageNode,coverSelect}=await import(coverUrl) as typeof import('../src/template/CoverBody');
    const host=document.createElement('div');
    host.lang='zh-Hant';
    host.style.cssText='position:fixed;left:-10000px;top:0;width:200px;font-size:13.75px;line-height:1.5;';
    host.innerHTML='<p style="font-size:11.625px">繁體中文段落，保留精確字級及文字斷行。</p><p style="font-size:12.375px">English and 中文</p>';
    document.body.append(host);
    try{
      const before=[host,...host.querySelectorAll('p')].map(el=>getComputedStyle(el).fontSize);
      const uri=await fixedLayoutSvg(host,{width:200,height:100,fontEmbedCSS:''});
      const xml=new DOMParser().parseFromString(decodeURIComponent(uri.slice(uri.indexOf(',')+1)),'image/svg+xml');
      const copy=xml.getElementsByTagNameNS('http://www.w3.org/2000/svg','foreignObject')[0]!.firstElementChild!;
      const after=[copy,...copy.querySelectorAll('p')].map(el=>(el as HTMLElement).style.fontSize);
      const markers=host.querySelectorAll('[data-psg-snapshot-font-size]').length+(host.hasAttribute('data-psg-snapshot-font-size')?1:0);
      const book=bookOf(createProject('sample'),0);
      // 100.25 x 50.125 mm at 300 dpi gives non-integral CSS and raster dimensions.
      const canvas=await renderToCanvas(coverImageNode(book,'front'),{pixelRatio:300/96,physicalSizeMm:{width:100.25,height:50.125},background:'#fff',select:coverSelect(book,'front')});
      const raster={width:canvas.width,height:canvas.height};
      canvas.width=canvas.height=0;
      return {before,after,markers,lang:copy.getAttribute('lang'),raster};
    }finally{host.remove();}
  });
  expect(result.before).toEqual(['13.75px','11.625px','12.375px']);
  expect(result.after).toEqual(result.before);
  expect(result.markers).toBe(0);
  expect(result.lang).toBe('zh-Hant');
  expect(result.raster).toEqual({width:Math.round(100.25*300/25.4),height:Math.round(50.125*300/25.4)});
});
