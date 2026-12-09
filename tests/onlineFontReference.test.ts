import {describe,it,expect} from 'vitest';
import {parseOnlineFontPin,matchesOnlinePin,specFromOnlineId,pinnedBookFamily,parsePinnedBookFamily} from '../src/core/onlineFontReference';
import {parseSlotFont,parseInteriorSlots,isFontId} from '../src/core/fontLibrary';
import {parseSlotFonts} from '../src/cover/engine/coverType';
const id='online:v:test-serif:5.3.1';
const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
describe('exact project font references',()=>{
  it('preserves the exact version and pin without any installed font',()=>{
    const slot={font:id,weight:700,onlinePin:pin};
    expect(parseSlotFont(JSON.parse(JSON.stringify(slot)))).toEqual(slot);
    expect(parseInteriorSlots({colophon:slot})?.colophon).toEqual(slot);
    expect(parseSlotFonts({subtitle:slot})?.subtitle).toEqual(slot);
    expect(isFontId(id)).toBe(false);
  });
  it('retains unresolved IDs while refusing malformed pins and mutable versions',()=>{
    expect(parseSlotFont({font:id,onlinePin:{...pin,integrity:'bad'}})).toEqual({font:id});
    expect(parseSlotFont({font:'online:v:test-serif:latest'})).toBeUndefined();
    expect(parseOnlineFontPin({...pin,manifestSha256:'latest'})).toBeUndefined();
  });
  it('restores only matching version and hashes',()=>{
    expect(specFromOnlineId(id)).toEqual({id:'test-serif',kind:'variable',version:'5.3.1'});
    expect(()=>specFromOnlineId('online:v:test-serif:latest')).toThrow();
    const record={id,...pin,assetCount:2,verifiedAt:1};
    expect(matchesOnlinePin(id,pin,record)).toBe(true);
    expect(matchesOnlinePin(id,pin,{...record,manifestSha256:'b'.repeat(64)})).toBe(false);
    expect(matchesOnlinePin(id,pin,{...record,id:'online:v:test-serif:5.3.2'})).toBe(false);
  });
});

import {createProject} from '../src/core/project';
import {defaultInterior} from '../src/core/interior';
import {slotFamilies} from '../src/interior/engine';
import {onlineFontOutputErrors,assertOnlineFontOutputAllowed} from '../src/core/fontChecks';
import {formalOutputErrors} from '../src/core/compliance';
it('blocks preserved project references independently of whether a colophon is composed',()=>{
  const project=createProject('blank');
  project.interior=defaultInterior();
  expect(onlineFontOutputErrors(project)).toEqual([]);
  project.interior.layout.fontSlots={titlePage:{font:id,onlinePin:pin}};
  expect(onlineFontOutputErrors(project)).toEqual(['固定版本線上字體尚未完成正式輸出驗收：'+id]);
  expect(()=>assertOnlineFontOutputAllowed(project)).toThrow(/尚未完成正式輸出驗收/);
  expect(formalOutputErrors(project)).toContain(onlineFontOutputErrors(project)[0]);
});

it('uses only the content-bound family for an interior slot and preserves output blocking',()=>{
  const project=createProject('blank');
  project.interior=defaultInterior();
  const layout=project.interior.layout;
  const slot={font:id,weight:700,onlinePin:pin};
  expect(slotFamilies(slot,layout)?.[0]).toBe(pinnedBookFamily(id,pin));
  expect(slotFamilies({font:id},layout)).toBeUndefined();
  expect(slotFamilies({...slot,onlinePin:{...pin,manifestSha256:'b'.repeat(64)}},layout)?.[0]).not.toBe(slotFamilies(slot,layout)?.[0]);
  layout.fontSlots={colophon:slot};
  expect(()=>assertOnlineFontOutputAllowed(project)).toThrow();
});

import {parseFontFaces,cjkFamilies,latinFamily,pinnedFaceGroup} from '../src/interior/fontFaces';
it('round trips pinned role families without converting them to mutable font names',()=>{
  const family=pinnedBookFamily(id,pin)!;
  expect(parsePinnedBookFamily(family)).toEqual({font:id,onlinePin:pin});
  expect(parsePinnedBookFamily('PSG Online '+id)).toBeUndefined();
  expect(parsePinnedBookFamily(family+' extra')).toBeUndefined();
  const faces=parseFontFaces(JSON.parse(JSON.stringify({serif:family,sansLatin:family,kai:'LXGW WenKai TC'})))!;
  expect(faces).toEqual({serif:family,sansLatin:family,kai:'LXGW WenKai TC'});
  const project=createProject('blank');project.interior=defaultInterior();
  project.interior.layout.fontFaces=faces;
  expect(cjkFamilies('serif',project.interior.layout)[0]).toBe(family);
  expect(latinFamily('sans',project.interior.layout)).toBe(family);
  expect(onlineFontOutputErrors(project)).toHaveLength(1);
  expect(()=>assertOnlineFontOutputAllowed(project)).toThrow();
  expect(pinnedFaceGroup(['latin','japanese'])).toBe('cjk');
  expect(pinnedFaceGroup(['latin','latin-ext'])).toBe('latin');
});

import {cleanEdit,parseCoverEdits} from '../src/cover/engine/edits';
import {slotFace,slotStack} from '../src/cover/masters/kit';
it('retains exact cover slots and local element identities and blocks unvalidated export',()=>{
  const family=pinnedBookFamily(id,pin)!;
  const slot={font:id,onlinePin:pin,weight:700};
  expect(slotFace(slot,400)?.font).toContain(family);
  expect(slotFace(slot,400)?.weight).toBe(700);
  expect(slotFace({font:id},400)).toBeUndefined();
  expect(slotStack(family)).toContain(family);
  expect(cleanEdit({font:family,weight:500})).toEqual({font:family,weight:500});
  expect(cleanEdit({font:'PSG Online '+id})).toBeUndefined();
  const project=createProject('blank');
  project.style.coverEdits=parseCoverEdits({'pcm-wenheng':{'back.abstract':{font:family}}});
  expect(project.style.coverEdits?.['pcm-wenheng']?.['back.abstract']?.font).toBe(family);
  expect(()=>assertOnlineFontOutputAllowed(project)).toThrow();
  delete project.style.coverEdits;
  project.style.coverType={fonts:{title:slot,spine:slot,flap:slot}};
  expect(onlineFontOutputErrors(project)).toHaveLength(1);
});

import {fitColophon} from '../src/core/colophonPage';
it('uses the shared colophon renderer and keeps PDF output guarded',()=>{
  const project=createProject('blank');project.interior=defaultInterior();
  project.interior.layout.fontSlots={colophon:{font:id,onlinePin:pin,weight:700}};
  const pages=fitColophon(project,0,true).pages.join('');
  expect(pages).toContain(pinnedBookFamily(id,pin));
  expect(pages).toContain('font-weight:700');
  expect(formalOutputErrors(project,'pdf',0)).toContain(onlineFontOutputErrors(project)[0]);
  project.interior.layout.fontSlots={colophon:{font:id,weight:700}};
  expect(fitColophon(project,0,true).pages.join('')).not.toContain('PSG Online ');
  expect(formalOutputErrors(project,'pdf',0)).toContain(onlineFontOutputErrors(project)[0]);
});

import {onlineTypesetSig} from '../src/interior/useTypeset';
import {notifyOnlineFontAvailable} from '../src/core/fontLoader';
it('invalidates only the affected manuscript font signature after recovery',()=>{
  const l=defaultInterior().layout;l.fontFaces={serif:pinnedBookFamily(id,pin)!};
  const initial=onlineTypesetSig(l);notifyOnlineFontAvailable('online:s:unrelated:1.0.0');
  expect(onlineTypesetSig(l)).toBe(initial);notifyOnlineFontAvailable(id);
  expect(onlineTypesetSig(l)).not.toBe(initial);
  expect(onlineTypesetSig(defaultInterior().layout)).toBe('');
});
