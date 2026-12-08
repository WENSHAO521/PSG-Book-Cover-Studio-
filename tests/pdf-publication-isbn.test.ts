import { caseD } from './fixtures/contributor-cases';
import { useEditor } from '../src/ui/store';
import { describe, expect, it } from 'vitest';
import { createProject, createVolume, electronicPdfBook, parseProject, serializeProject } from '../src/core/project';
import { checkDigit, emptyIsbnAssignment, epubIsbnError, isbnUses, pdfIsbnError, isbnDigits } from '../src/core/isbn';
import { colophonText, colophonPlain } from '../src/core/colophon';
import { isbnCompliance } from '../src/core/compliance';
import { emptyRightsRecord, rightsRecordsForPdf } from '../src/core/rights';
import { publishingOutputErrors } from '../src/core/publishingRules';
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


describe('independent publication prices and complete PDF colophon',()=>{
  it('round-trips optional digital prices and never substitutes print prices',()=>{
    const p=setup();
    Object.assign(p.volumes[0]!,{pdfPrice:'88.00',pdfCurrency:'HKD',epubPrice:'12.50',epubCurrency:'USD'});
    const q=parseProject(serializeProject(p));
    expect(q.volumes[0]).toMatchObject({price:'HKD 100',pdfPrice:'88.00',pdfCurrency:'HKD',epubPrice:'12.50',epubCurrency:'USD'});
    const paper=colophonPlain(colophonText(q,0,'print'));
    const pdf=colophonPlain(colophonText(q,0,'pdf'));
    const epub=colophonPlain(colophonText(q,0,'epub'));
    expect(paper).toContain('HKD 100');
    expect(paper).not.toContain('HKD 88.00');
    expect(pdf).toContain('HKD 88.00');
    expect(pdf).not.toContain('HKD 100');
    expect(pdf).not.toContain('USD 12.50');
    expect(epub).toContain('USD 12.50');
    expect(epub).not.toContain('HKD 88.00');
    expect(electronicPdfBook(q).price).toBe('HKD 88.00');
    const records=bibRecords(q);
    expect(records.find(r=>r.pdf)).toMatchObject({price:'HKD 88.00',currency:'HKD',amount:88});
    expect(records.find(r=>r.epub)).toMatchObject({price:'USD 12.50',currency:'USD',amount:12.5});
    q.volumes[0]!.pdfPrice=undefined;
    expect(electronicPdfBook(q).price).toBe('');
    expect(colophonText(q,0,'pdf').keys).not.toContain('price');
  });
  it('preserves common print colophon information and rebuilds publisher cataloging for PDF',()=>{
    const p=setup();
    const col=p.content.colophon;
    col.layout.detail='detailed';
    col.layout.fields={};
    col.catalog.mode='publisher';
    col.editor='EDITOR-TEST';
    col.designer='DESIGNER-TEST';
    col.wordCount='296 千字';
    col.printer='PRINT-ONLY';
    col.printing='PRINT-RUN-ONLY';
    col.edition='EDITION-TEST';
    col.subjects=['SUBJECT-TEST'];
    col.clc='CLASS-TEST';
    p.content.seriesName='SERIES-TEST';
    p.content.contributors=p.content.contributors.filter(c=>!c.roles.some(r=>r.role==='responsible-editor'||r.role==='cover-designer'));
    const pdf=colophonText(p,0,'pdf');
    const text=colophonPlain(pdf);
    for(const value of ['EDITOR-TEST','DESIGNER-TEST','296 千字','EDITION-TEST','SERIES-TEST','SUBJECT-TEST','CLASS-TEST',number(3)]) expect(text).toContain(value);
    for(const value of ['PRINT-ONLY','PRINT-RUN-ONLY',number(1),number(2),'HKD 100']) expect(text).not.toContain(value);
    expect(pdf.keys).not.toEqual(expect.arrayContaining(['printer','printing']));
    expect(pdf.keys).not.toContain('pages');
    col.catalog.mode='custom';col.catalog.customText='PRINT CATALOG '+number(1);
    expect(colophonPlain(colophonText(p,0,'pdf'))).not.toContain('PRINT CATALOG');
    col.layout.fields={editor:'hide'};
    expect(colophonPlain(colophonText(p,0,'pdf'))).not.toContain('EDITOR-TEST');
  });
});


describe('electronic edition rights and full colophon fields',()=>{
  it('includes an explicitly confirmed PDF layout right without extending it to EPUB',()=>{
    const p=setup();
    const col=p.content.colophon;
    col.jurisdiction='HK';
    col.rights.mode='reserved';
    col.rights.editionHolder='PSG EDITION HOLDER';
    col.rights.editionYear='2027';
    expect(colophonText(p,0,'print').notice).toContain('PSG EDITION HOLDER');
    expect(colophonText(p,0,'pdf').notice).not.toContain('PSG EDITION HOLDER');
    col.rights.editionPdfConfirmed=true;
    const q=parseProject(serializeProject(p));
    expect(q.content.colophon.rights.editionPdfConfirmed).toBe(true);
    expect(colophonText(q,0,'pdf').notice).toContain('PSG EDITION HOLDER');
    expect(colophonText(q,0,'pdf').notice).toContain('2027');
    expect(colophonText(q,0,'epub').notice).not.toContain('PSG EDITION HOLDER');
    q.content.colophon.rights.legacyDisabled=true;
    expect(colophonText(q,0,'pdf').notice).not.toContain('PSG EDITION HOLDER');
  });
  it('keeps publisher cataloging, edition and production credits in reflowable EPUB without paper specifications',()=>{
    const p=setup();
    const col=p.content.colophon;
    col.layout.detail='detailed'; col.layout.fields={}; col.catalog.mode='publisher';
    col.wordCount='DIGITAL-WORD-COUNT'; col.editor='DIGITAL-EDITOR'; col.designer='DIGITAL-DESIGNER';
    col.printer='PAPER-PRINTER'; col.printing='PAPER-PRINTING'; col.edition='DIGITAL-EDITION';
    col.subjects=['DIGITAL-SUBJECT']; p.content.seriesName='DIGITAL-SERIES';
    p.content.contributors=p.content.contributors.filter(c=>!c.roles.some(r=>r.role==='responsible-editor'||r.role==='cover-designer'));
    const text=colophonPlain(colophonText(p,0,'epub'));
    for(const value of ['DIGITAL-WORD-COUNT','DIGITAL-EDITOR','DIGITAL-DESIGNER','DIGITAL-EDITION','DIGITAL-SUBJECT','DIGITAL-SERIES','ISBN (EPUB)',number(2)]) expect(text).toContain(value);
    for(const value of ['PAPER-PRINTER','PAPER-PRINTING',number(1),number(3)]) expect(text).not.toContain(value);
    const keys=colophonText(p,0,'epub').keys;
    for(const key of ['size','pages','format','sheets','printing','printer']) expect(keys).not.toContain(key);
    col.layout.fields={editor:'hide'};
    expect(colophonPlain(colophonText(p,0,'epub'))).not.toContain('DIGITAL-EDITOR');
  });
});

describe('PDF-only extension of confirmed typography rights',()=>{
  it('preserves paper and PDF attribution independently of EPUB and requires confirmation',()=>{
    const p=setup(), col=p.content.colophon;
    col.jurisdiction='HK';col.rights.mode='records';
    col.rights.records=[{...emptyRightsRecord('type','typography'),status:'copyright',holder:'PDF LAYOUT RIGHTS HOLDER',year:'2027',jurisdiction:'HK',medium:'print',confirmed:true}];
    expect(colophonText(p,0,'print').notice).toContain('PDF LAYOUT RIGHTS HOLDER');
    expect(colophonText(p,0,'pdf').notice).not.toContain('PDF LAYOUT RIGHTS HOLDER');
    col.rights.records[0]!.includePdf=true;
    col.rights.records[0]!.confirmed=false;
    expect(colophonText(p,0,'pdf').notice).not.toContain('PDF LAYOUT RIGHTS HOLDER');
    expect(publishingOutputErrors(col,'pdf').join()).toContain('逐筆確認');
    col.rights.records[0]!.confirmed=true;
    const q=parseProject(serializeProject(p));
    expect(q.content.colophon.rights.records![0]!.includePdf).toBe(true);
    expect(colophonText(q,0,'pdf').notice).toContain('PDF LAYOUT RIGHTS HOLDER');
    expect(colophonText(q,0,'epub').notice).not.toContain('PDF LAYOUT RIGHTS HOLDER');
    expect(q.content.colophon.rights.records![0]!.medium).toBe('print');
    const unrelated={...emptyRightsRecord('other','original-work'),medium:'print' as const,includePdf:true};
    expect(rightsRecordsForPdf([unrelated])[0]!.medium).toBe('print');
  });
});


describe('visible attribution and confirmation regressions',()=>{
  it('retains a separately enabled original author after hiding credits',()=>{
    const p=caseD();
    p.content.colophon.layout.detail='detailed';
    p.content.colophon.layout.fields={credits:'hide',originalAuthor:'show'};
    for(const medium of ['print','pdf','epub'] as const){
      const t=colophonText(p,0,medium);
      expect(t.keys).toContain('originalAuthor');
      expect(t.keys).not.toContain('credits');
    }
  });
  it('invalidates PDF confirmation in both store date-edit paths',()=>{
    const p=setup(); p.content.colophon.date='2027.1';p.content.colophon.rights.editionPdfConfirmed=true;
    useEditor.getState().open(p);
    useEditor.getState().edit('content.colophon.date',draft=>{draft.content.colophon.date='2030.1';});
    expect(useEditor.getState().project!.content.colophon.rights.editionPdfConfirmed).toBe(false);
    useEditor.getState().open(p);
    useEditor.getState().sync(draft=>{draft.content.colophon.date='2031.1';});
    expect(useEditor.getState().project!.content.colophon.rights.editionPdfConfirmed).toBe(false);
    useEditor.getState().close();
  });
});

describe('effective PDF edition rights holder confirmation',()=>{
  function legacyPublisher() {
    const p=setup();
    const c=p.content.colophon;
    c.jurisdiction='legacy';c.followBook=false;c.language='zh-Hant';c.date='2027.1';
    p.content.publisherZh='ORIGINAL PUBLISHER';p.content.publisherEn='ENGLISH PUBLISHER';
    Object.assign(c.rights,{mode:'reserved',editionHolder:'',editionYear:'2027',publisher:'',editionUsesPublisher:true,editionPdfConfirmed:true,legacyDisabled:false});
    return p;
  }
  it('invalidates a confirmed publisher fallback on the bibliographic editor path',()=>{
    const p=legacyPublisher();
    expect(colophonText(p,0,'pdf').notice).toContain('ORIGINAL PUBLISHER');
    useEditor.getState().open(p);
    useEditor.getState().edit('content.publisherZh',d=>{d.content.publisherZh='NEW PUBLISHER';});
    const changed=useEditor.getState().project!;
    expect(changed.content.colophon.rights.editionPdfConfirmed).toBe(false);
    expect(colophonText(changed,0,'pdf').notice).not.toContain('NEW PUBLISHER');
    expect(colophonText(changed,0,'print').notice).toContain('NEW PUBLISHER');
    useEditor.getState().close();
  });
  it('also invalidates when language changes the effective publisher or sync changes the holder',()=>{
    const p=legacyPublisher();
    useEditor.getState().open(p);
    useEditor.getState().edit('content.colophon.language',d=>{d.content.colophon.language='en';});
    expect(useEditor.getState().project!.content.colophon.rights.editionPdfConfirmed).toBe(false);
    useEditor.getState().open(p);
    useEditor.getState().sync(d=>{d.content.colophon.rights.publisher='LEGAL PUBLISHER';});
    expect(useEditor.getState().project!.content.colophon.rights.editionPdfConfirmed).toBe(false);
    useEditor.getState().close();
  });
  it('retains confirmation when an explicit holder is unchanged or the user explicitly confirms again',()=>{
    const p=legacyPublisher();p.content.colophon.rights.editionHolder='INDEPENDENT HOLDER';
    useEditor.getState().open(p);
    useEditor.getState().edit('content.publisherZh',d=>{d.content.publisherZh='OTHER PUBLISHER';});
    expect(useEditor.getState().project!.content.colophon.rights.editionPdfConfirmed).toBe(true);
    useEditor.getState().edit('content.colophon.rights.editionHolder',d=>{d.content.colophon.rights.editionHolder='NEW HOLDER';});
    expect(useEditor.getState().project!.content.colophon.rights.editionPdfConfirmed).toBe(false);
    useEditor.getState().edit('content.colophon.rights.editionPdfConfirmed',d=>{d.content.colophon.rights.editionPdfConfirmed=true;});
    expect(colophonText(useEditor.getState().project!,0,'pdf').notice).toContain('NEW HOLDER');
    useEditor.getState().close();
  });
});
