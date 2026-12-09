import { writeFile } from 'node:fs/promises';
import {expect,test} from '@playwright/test';

test('full catalogue matrix keeps real representative leaves and shared page geometry',async({page},info)=>{
  test.setTimeout(360000);
  await page.goto('/masters/?matrix=all&focus=opening');
  const output=page.locator('#proof-output');
  await expect(output).toHaveAttribute('data-matrix','all',{timeout:300000});
  await expect(output).toHaveAttribute('data-matrix-count','10');
  await expect(output).toHaveAttribute('data-matrix-errors','0');
  const lanes=output.locator('.proof-lane');
  await expect(lanes).toHaveCount(10);
  await expect(page.locator('#uniform')).toBeDisabled();
  await expect(page.locator('#audit')).toBeChecked();
  const rows=await lanes.evaluateAll(nodes=>nodes.map(lane=>{
    const cards=Array.from(lane.querySelectorAll<HTMLElement>('.proof-page'));
    const tags=new Set(cards.flatMap(c=>(c.dataset.proofTags??'').split(' ')));
    return {id:lane.getAttribute('data-proof-master')??'',trim:lane.getAttribute('data-trim'),fixture:lane.getAttribute('data-fixture'),total:Number(lane.getAttribute('data-total-pages')),warnings:Number(lane.getAttribute('data-warnings')),representatives:cards.length,tags:[...tags],indices:cards.map(c=>Number(c.dataset.proofIndex)),mapped:cards.every(c=>c.dataset.proofIndex===c.querySelector<HTMLElement>('.ip-page')?.dataset.index)};
  }));
  expect(new Set(rows.map(r=>r.id)).size).toBe(10);
  for(const row of rows){
    expect(row.trim,row.id).toBe('170x240');
    expect(row.fixture,row.id).toBe('shared');
    expect(row.mapped,row.id).toBe(true);
    expect(row.representatives,row.id).toBeLessThanOrEqual(10);
    expect(row.indices.every(i=>i>=0&&i<row.total),row.id).toBe(true);
    for(const tag of ['opening','body','toc','figure','table'])expect(row.tags,row.id).toContain(tag);
  }
  await writeFile(info.outputPath('editorial-proof-matrix-48.json'),JSON.stringify(rows,null,2));
  for(const tag of ['opening','body','toc','figure','table']){
    await page.locator('#proof-focus').selectOption(tag);
    const counts=await lanes.evaluateAll(nodes=>nodes.map(n=>n.querySelectorAll('.proof-page:not([hidden])').length));
    expect(counts.every(n=>n>0),tag).toBe(true);
  }
  await page.locator('#proof-focus').selectOption('toc');
  const tocAudit=await lanes.evaluateAll(nodes=>nodes.map(lane=>{
    const rows=Array.from(lane.querySelectorAll<HTMLElement>('.proof-page:not([hidden]) .ip-toc'));
    const id=lane.getAttribute('data-proof-master');
    const entries=rows.map(row=>{
      const style=getComputedStyle(row);
      const part=row.classList.contains('is-part'),levelOne=row.classList.contains('l1');
      // Preserve the masters' intentional TOC separators; reject all other borders.
      const masterRow=!row.classList.contains('es-toc');
      const start=masterRow&&((id==='psg-us-chicago'&&part)||(['psg-de-bauhaus','psg-ch-swiss'].includes(id??'')&&(part||levelOne)));
      const end=masterRow&&id==='psg-cn-gb'&&part;
      const actual=[style.borderBlockStartWidth,style.borderBlockEndWidth,style.borderInlineStartWidth,style.borderInlineEndWidth].map(v=>parseFloat(v)>0);
      return {part,levelOne,expected:[start,end,false,false],actual};
    });
    return {id,rows:rows.length,entries};
  }));
  await writeFile(info.outputPath('editorial-proof-toc-audit-48.json'),JSON.stringify(tocAudit,null,2));
  for(const row of tocAudit){
    expect(row.rows,row.id??'').toBeGreaterThan(0);
    for(const entry of row.entries)expect(entry.actual,JSON.stringify({master:row.id,...entry})).toEqual(entry.expected);
  }
  for(let i=0;i<6;i++){
    await lanes.nth(i).screenshot({path:info.outputPath('editorial-proof-toc-'+String(i+1).padStart(2,'0')+'.png')});
  }
  await page.locator('#proof-focus').selectOption('opening');
  await page.locator('#mono').check();
  await expect(output).toHaveClass(/proof-mono/);
  await output.screenshot({path:info.outputPath('editorial-proof-matrix-grayscale.png')});
  await lanes.first().locator('button[data-open-master]').click();
  await expect(output).toHaveAttribute('data-master','psg-cn-gb',{timeout:60000});
  await expect(lanes).toHaveCount(1);
  await expect(page.locator('#proof-matrix')).toHaveValue('');
  await expect(page.locator('#uniform')).toBeEnabled();
  await expect(page.locator('#audit')).not.toBeChecked();
});
