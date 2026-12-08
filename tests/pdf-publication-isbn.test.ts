import { describe, expect, it } from 'vitest';
import { createProject, createVolume, electronicPdfBook, parseProject, serializeProject } from '../src/core/project';
import { checkDigit, emptyIsbnAssignment, epubIsbnError, isbnUses, pdfIsbnError, isbnDigits } from '../src/core/isbn';
import { colophonText, colophonPlain } from '../src/core/colophon';
import { isbnCompliance } from '../src/core/compliance';
import { bibRecords, onix } from '../src/core/metadata';
import { defaultBookSet } from '../src/core/bookset';
import { emptySupplementalRight, linkedPdfRights, linkedRights, linkedRightsErrors } from '../src/core/publishingRules';
import { createChapter, defaultInterior } from '../src/core/interior';
import { prepareChapter } from '../src/interior/engine';
import type { Project } from '../src/core/types';

const number = (n:number) => {
  const prefix='978962'+String(n).padStart(6,'0');
  return prefix+checkDigit(prefix);
};
const setup = () => {
  const p=createProject('sample');
  p.volumes[0]!.isbn=number(1);
  p.volumes[0]!.epubIsbn=number(2);
  p.volumes[0]!.pdfIsbn=number(3);
  p.volumes[0]!.price='HKD 100';
  return p;
};
const assign = (p:Project) => {
  p.content.colophon.isbnRecords=isbnUses(p).map(u=>({...emptyIsbnAssignment(u.digits,u.product,u.volumeId),agency:'Test agency',registrant:'Test publisher',date:'2026-12-08',confirmed:true}));
};

describe('independent PDF ISBN',()=>{
  it('persists independent identifiers and the PDF assignment through import/export',()=>{
    const p=setup();
    assign(p);
    const q=parseProject(serializeProject(p));
    expect(q.volumes[0]!.pdfIsbn).toBe(number(3));
    expect(isbnUses(q).map(x=>x.product)).toEqual(['print','epub','pdf']);
    expect(pdfIsbnError(q,0)).toBeNull();
  });
  it('blocks malformed, duplicate, unconfirmed or wrong-volume PDF ISBNs',()=>{
    const p=setup();
    expect(pdfIsbnError(p,0)).toContain('正式獲配');
    assign(p);
    expect(pdfIsbnError(p,0)).toBeNull();
    p.content.colophon.isbnRecords!.find(a=>a.product==='pdf')!.volumeId='wrong';
    expect(pdfIsbnError(p,0)).toContain('正式獲配');
    p.volumes[0]!.pdfIsbn='bad';
    expect(pdfIsbnError(p,0)).toContain('修正');
    p.volumes[0]!.pdfIsbn=number(2);
    expect(pdfIsbnError(p,0)).toContain('分開編配');
    expect(epubIsbnError(p,0)).toContain('PDF');
    expect(isbnCompliance(p,'epub',0).some(x=>x.message.includes('同時用於'))).toBe(true);
    p.volumes[0]!.pdfIsbn=number(3);
    p.volumes.push({...createVolume(p.volumes[0]!.spec,'下冊'),pdfIsbn:number(3)});
    expect(pdfIsbnError(p,0)).toContain('分開編配');
  });
  it('omits an unassigned ISBN instead of substituting print or EPUB',()=>{
    const p=setup();
    p.volumes[0]!.pdfIsbn=undefined;
    expect(pdfIsbnError(p,0)).toBeNull();
    const text=colophonText(p,0,'pdf');
    expect(text.rows.some(([k])=>k.startsWith('ISBN'))).toBe(false);
    expect(electronicPdfBook(p).isbn).toBe('');
  });
  it('uses the correct identifiers and omits physical production fields for PDF',()=>{
    const p=setup();
    p.set={...defaultBookSet(),enabled:true,isbn:number(4),price:'HKD 300'};
    p.content.colophon.printer='PAPER-ONLY-PRINTER';
    p.content.colophon.printing='PAPER-ONLY-PRINT-RUN';
    const pdf=colophonPlain(colophonText(p,0,'pdf'));
    const epub=colophonPlain(colophonText(p,0,'epub'));
    const print=colophonPlain(colophonText(p,0,'print'));
    expect(pdf).toContain(number(3));
    for(const value of [number(1),number(2),number(4),'PAPER-ONLY-PRINTER','PAPER-ONLY-PRINT-RUN','HKD 100']) expect(pdf).not.toContain(value);
    expect(epub).toContain(number(2));
    expect(epub).not.toContain(number(3));
    expect(print).toContain(number(1));
    expect(print).not.toContain(number(3));
    expect(electronicPdfBook(p)).toMatchObject({isbn:number(3),price:'',set:null});
    expect(p.volumes[0]!.isbn).toBe(number(1));
  });
  it('creates separate ONIX/CSV bibliographic products and excludes conflicting electronic identifiers',()=>{
    const p=setup();
    const records=bibRecords(p);
    expect(records.find(r=>r.pdf)).toMatchObject({isbn:number(3),binding:'PDF',setIsbn:'',price:''});
    const xml=onix([p],'Test publisher');
    expect(xml).toContain('<ProductFormDetail>E107</ProductFormDetail>');
    expect(xml).toContain('<ProductFormDetail>E101</ProductFormDetail>');
    p.volumes[0]!.pdfIsbn=number(2);
    expect(bibRecords(p).some(r=>r.isbn===isbnDigits(number(2)))).toBe(false);
  });
});

describe('PDF linked rights attribution (Codex #135)',()=>{
  it('includes electronic-only chapter and image attributions, retaining shared credits once',()=>{
    const p=setup();
    const interior=defaultInterior('tc');
    const ch=createChapter('# Test chapter\n\nBody text.\n\n![Illustration](figure.png)',0,'body');
    const image={id:'figure',name:'figure.png',src:'data:image/png;base64,AA==',width:100,height:100};
    interior.chapters=[ch]; interior.images=[image]; p.interior=interior;
    const right=(id:string,medium:'all'|'print'|'epub',target:'chapter'|'image',text:string,confirmed=true)=>({
      ...emptySupplementalRight(id),medium,subject:'Test subject',holder:'Test holder',basis:'Test permission',publicText:text,confirmed,target:{kind:target,id:target==='chapter'?ch.id:image.id},
    });
    p.content.colophon.rights.supplemental=[
      right('a','all','chapter','Shared credit'),
      right('b','epub','chapter','Digital chapter credit'),
      right('c','epub','image','Digital illustration credit'),
      right('d','print','chapter','Printed artwork credit'),
      right('e','epub','chapter','Unconfirmed credit',false),
    ];
    const pdf=linkedPdfRights(p.content.colophon);
    expect(pdf.chapter.get(ch.id)).toEqual(['Shared credit','Printed artwork credit','Digital chapter credit']);
    expect(pdf.image.get(image.id)).toEqual(['Digital illustration credit']);
    const prepared=prepareChapter(ch,1,interior.layout,interior.images,null,pdf);
    expect(prepared.credits).toContain('Digital chapter credit');
    expect(prepared.blocks.find(b=>b.type==='figure')).toMatchObject({credits:['Digital illustration credit']});
    expect(linkedRights(p.content.colophon,'print').chapter.get(ch.id)).not.toContain('Digital chapter credit');
    expect(linkedRightsErrors(p.content.colophon,interior,'epub',0).length).toBeGreaterThan(0);
  });
});
