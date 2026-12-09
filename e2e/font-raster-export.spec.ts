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
