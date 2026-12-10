/** Product-owned deterministic import/render comparison, used before and after local substitution. */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultBib } from '../src/core/interior';
import { CSL_STYLES, citeBook, parseReferences } from '../src/interior/cite';

const inputs=[
  {kind:'bibtex',text:'@article{trial1, author={Rivera, Elena and de la Cruz, Ana}, title={A study of governance}, journal={Policy Studies}, year={2024}, volume={8}, pages={11--29}, doi={10.1234/example.2024}}'},
  {kind:'biblatex',text:'@book{trial2, author={Kim, Minseo and 왕명}, title={Public administration}, date={2024-02-29}, publisher={Example Press}}'},
  {kind:'ris',text:['TY  - JOUR','AU  - Rivera, Elena','AU  - Kim, Minseo','TI  - Administrative capacity','JO  - Institutional Studies','PY  - 2024','SP  - 11','EP  - 29','ER  - '].join('\n')},
  {kind:'csl-json',text:JSON.stringify([{id:'trial3',type:'book',title:'公共治理研究',author:[{family:'王',given:'明'},{literal:'公共政策研究中心'}],issued:{'date-parts':[[2024,2,29]]},publisher:'研究出版社',language:'zh-CN'}])}
];
const stable=(value:unknown):unknown=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,stable(v)])):value;

describe('product snapshot across actual dependency substitution',()=>{
 it('records real import and all built-in rendering output',async()=>{
   const imports=[];
   const entries=[];
   for(const input of inputs){
     const rows=await parseReferences(input.text,'sc');
     expect(rows).toHaveLength(1);
     // The RIS import may allocate a random ID; compare all other fields.
     const item={...rows[0]!,id:'fixture-'+input.kind};
     entries.push(item);
     imports.push({kind:input.kind,entry:item});
   }
   const rendering=[];
   for(const style of CSL_STYLES){
     const result=await citeBook([{id:'chapter',md:'Evidence [@fixture-bibtex, p. 15] and [@fixture-biblatex; @fixture-ris]. Research [@fixture-csl-json].'}],
       {...defaultBib('sc'),style:style.id,entries,include:'all'},'sc');
     expect(result.bibliography).toHaveLength(4);
     rendering.push({style:style.id,chapters:[...result.chapters],bibliography:result.bibliography});
   }
   const target=process.env.PSG_CITATION_SNAPSHOT;
   if(target)writeFileSync(target,JSON.stringify(stable({imports,rendering}),null,2)+'\n');
 },60000);
});
