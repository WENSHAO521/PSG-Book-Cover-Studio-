import { describe, expect, it } from 'vitest';
import { defaultBib } from '../src/core/interior';
import { CSL_STYLES, citeBook, parseReferences } from '../src/interior/cite';

const source = JSON.stringify([
  {id:'a',type:'book',title:'First independent work',author:[{family:'Lee',given:'Min'}],issued:{'date-parts':[[2024]]},publisher:'Example Press'},
  {id:'b',type:'book',title:'Second independent work',author:[{family:'Lee',given:'Min'}],issued:{'date-parts':[[2024]]},publisher:'Example Press'},
]);
describe('product direct CSL renderer isolation', () => {
  it('preserves input data and isolates sequential and concurrent documents', async () => {
    const entries = await parseReferences(source,'sc');
    const before = JSON.stringify(entries);
    const bib = {...defaultBib('sc'), style:'apa', entries};
    const first = [{id:'chapter',md:'A [@a]. B [@b].'}];
    const second = [{id:'chapter',md:'B [@b].'}];
    const expected = await citeBook(first,bib,'sc');
    const [again,only] = await Promise.all([citeBook(first,bib,'sc'),citeBook(second,{...bib,include:'cited'},'sc')]);
    expect(again).toEqual(expected);
    expect(only.bibliography).toHaveLength(1);
    expect(only.bibliography[0]).toContain('Second independent work');
    expect(JSON.stringify(entries)).toBe(before);
  });
  it('keeps the existing custom CSL route usable', async () => {
    const entries = await parseReferences(source,'sc');
    const style = CSL_STYLES.find(s=>s.id==='apa')!;
    const bib = {...defaultBib('sc'), style:'psg-custom-test', entries, customStyles:[{id:'psg-custom-test',name:'Custom test',xml:await style.load()}]};
    const custom = await citeBook([{id:'chapter',md:'A [@a].'}],bib,'sc');
    const builtin = await citeBook([{id:'chapter',md:'A [@a].'}],{...bib,style:'apa'},'sc');
    expect(custom.chapters).toEqual(builtin.chapters);
    expect(custom.bibliography).toEqual(builtin.bibliography);
  });
});
