import { describe, expect, it } from 'vitest';
import { createProject, createVolume, parseProject, serializeProject } from '../src/core/project';
import { colophonText, colophonPlain } from '../src/core/colophon';
import { publicationTemplate, publicationSectionOrder, printRecord, printBinding } from '../src/core/publicationRecord';

describe('Colophon 3 publication record',()=>{
  it('auto-selects jurisdiction presentation without rewriting explicit choices',()=>{
    const p=createProject('sample'), c=p.content.colophon;
    c.layout.autoJurisdictionTemplate=true;
    c.jurisdiction='HK'; expect(publicationTemplate(c)).toBe('hong-kong'); expect(publicationSectionOrder(c)).toEqual(['rights','catalog','rows']);
    c.jurisdiction='CN'; expect(publicationTemplate(c)).toBe('chinese'); expect(publicationSectionOrder(c)).toEqual(['catalog','rights','rows']);
    c.jurisdiction='GB'; expect(publicationTemplate(c)).toBe('international'); expect(publicationSectionOrder(c)).toEqual(['rights','rows','catalog']);
    c.layout.autoJurisdictionTemplate=false;c.layout.template='edited';
    expect(publicationTemplate(c)).toBe('edited'); expect(publicationSectionOrder(c)).toBeUndefined();
  });
  it('round-trips publisher contacts and physical volume records',()=>{
    const p=createProject('sample'), c=p.content.colophon;
    c.layout.detail='detailed'; c.layout.fields={};
    c.publisherAddress='PUBLIC ADDRESS TEST';c.publisherEmail='publisher@example.test';
    c.firstPublishedPlace='FIRST PLACE TEST';c.printer='DEFAULT PRINTER TEST';c.printingPlace='DEFAULT PRINT LOCATION';
    Object.assign(p.volumes[0]!,{printRun:'500 copies',printerOverride:'VOLUME PRINTER TEST',printingPlaceOverride:'VOLUME PRINT PLACE',printingOverride:'VOLUME IMPRESSION TEST'});
    const q=parseProject(serializeProject(p));
    expect(printRecord(q,0)).toEqual({printer:'VOLUME PRINTER TEST',printingPlace:'VOLUME PRINT PLACE',printing:'VOLUME IMPRESSION TEST',printRun:'500 copies'});
    const paper=colophonPlain(colophonText(q,0,'print'));
    const digital=['pdf','epub'].map(m=>colophonPlain(colophonText(q,0,m as 'pdf'|'epub')));
    for(const value of ['PUBLIC ADDRESS TEST','publisher@example.test','FIRST PLACE TEST']) {
      expect(paper).toContain(value); for(const text of digital) expect(text).toContain(value);
    }
    for(const value of ['VOLUME PRINTER TEST','VOLUME PRINT PLACE','VOLUME IMPRESSION TEST','500 copies']) {
      expect(paper).toContain(value); for(const text of digital) expect(text).not.toContain(value);
    }
    expect(paper).not.toContain('DEFAULT PRINTER TEST');
    for(const m of ['pdf','epub'] as const) for(const key of ['printer','printingPlace','printing','printRun','binding']) expect(colophonText(q,0,m).keys).not.toContain(key);
    q.volumes.push(createVolume(q.volumes[0]!.spec,'下冊'));
    expect(printRecord(q,1).printRun).toBe('');
    expect(printRecord(q,1).printer).toBe('DEFAULT PRINTER TEST');
    q.content.colophon.layout.fields={publisherEmail:'hide'};
    expect(colophonPlain(colophonText(q,0,'print'))).not.toContain('publisher@example.test');
  });
  it('derives binding from the current volume rather than inventing it',()=>{
    const p=createProject('sample'), spec=p.volumes[0]!.spec;
    expect(printBinding({...spec,binding:'paperback',hardcover:undefined},'en')).toBe('Paperback');
    expect(printBinding({...spec,binding:'flapped',hardcover:undefined},'en')).toBe('Paperback with flaps');
  });
});


it('uses identical section ordering for plain text and fixed-layout output across jurisdictions',async()=>{
  const {fitColophon,clearColophonFitCache}=await import('../src/core/colophonPage');
  const p=createProject('sample');const c=p.content.colophon;
  c.layout.autoJurisdictionTemplate=true;c.catalog.mode='publisher';
  c.publisherAddress='UNIQUE_PUBLIC_ADDRESS';
  for(const [j,template,order] of [['HK','hong-kong',['rights','catalog','rows']],['CN','chinese',['catalog','rights','rows']],['GB','international',['rights','rows','catalog']]] as const){
    c.jurisdiction=j;
    const t=colophonText(p,0,'print');expect(t.sectionOrder).toEqual(order);
    const html=fitColophon(p,0).pages.join('');
    expect(html).toContain('cp-template-'+template);
    const plain=colophonPlain(t);const parts={rights:t.notice,catalog:t.cip.join('\n'),rows:t.rows[0]![0]+'　'+t.rows[0]![1]};
    const indexes=order.filter(k=>parts[k]).map(k=>plain.indexOf(parts[k]));expect(indexes).toEqual([...indexes].sort((a,b)=>a-b));
    const classes={rights:'cp-notice',catalog:'cp-cip',rows:'cp-rows'};const positions=order.filter(k=>parts[k]).map(k=>html.indexOf('class="'+classes[k]+'"'));
    expect(positions.every(i=>i>=0)).toBe(true);expect(positions).toEqual([...positions].sort((a,b)=>a-b));
  }
  clearColophonFitCache();
});
