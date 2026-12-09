import {describe,it,expect} from 'vitest';
import {appendPinnedEpubFont,selectPinnedEpubCodes} from '../src/interior/epubPinnedFonts';
import {pinnedBookFamily} from '../src/core/onlineFontReference';
import type {EpubFontBundle} from '../src/interior/epubFonts';
import type {MaterializedFont} from '../src/core/onlineFontMaterialized';
const id='online:v:test-serif:5.3.1',key='@fontsource-variable/test-serif@5.3.1';
const notice='Copyright Test\nSIL OPEN FONT LICENSE Version 1.1\nPREAMBLE\nPERMISSION & CONDITIONS\nTERMINATION\nDISCLAIMER';
const data=()=>new Uint8Array([119,79,70,50,0,0,0,0]).buffer;
const source=():MaterializedFont=>({admission:{id,integrity:'test',manifestSha256:'test',assetCount:2,verifiedAt:1},manifest:{key,name:'@fontsource-variable/test-serif',version:'5.3.1',integrity:'test',family:'Test Serif Variable',kind:'variable',weights:[400,700],styles:['normal','italic'],subsets:['latin'],license:notice,licenseSha256:'test',bytes:16,assets:[{file:'files/a.woff2',bytes:8,sha256:'test'},{file:'files/b.woff2',bytes:8,sha256:'test'}],faces:[{file:'files/a.woff2',style:'normal',weight:'400 700',range:'U+0041-005A'},{file:'files/b.woff2',style:'normal',weight:'400 700',range:'U+0061-007A'},{file:'files/a.woff2',style:'italic',weight:'400 700',range:'U+0041-005A'}]},assets:[{file:'files/a.woff2',data:data()},{file:'files/b.woff2',data:data()}]});
const bundle=():EpubFontBundle=>({assets:[],licenses:[],warnings:[]});
describe('pinned EPUB resources',()=>{
  it('embeds local slices and the version-specific license without duplicating binary or reordering CSS',()=>{
    const b=bundle();appendPinnedEpubFont(b,id,source(),new Set([65,97]));
    expect(b.assets).toHaveLength(2);
    expect(b.licenses).toEqual([{name:'online-v-test-serif-5.3.1.txt',text:notice}]);
    const css=b.assets.map(x=>x.css).join('');
    expect(css.match(/@font-face/g)).toHaveLength(3);
    expect(css).toContain('font-family:"PSG Online '+id+'"');
    expect(css.indexOf('fonts/inline-2.woff2')).toBeLessThan(css.indexOf('font-style:italic'));
    expect(css).not.toMatch(/blob:|https?:/);
  });
  it('rejects missing coverage, mismatched versions and unavailable resources before mutating the bundle',()=>{
    const b=bundle();expect(()=>appendPinnedEpubFont(b,id,source(),new Set([0x4e00]))).toThrow(/缺少/);
    expect(()=>appendPinnedEpubFont(b,'online:v:test-serif:5.3.2',source(),new Set([65]))).toThrow(/身分/);
    const s=source();s.assets.pop();
    expect(()=>appendPinnedEpubFont(b,id,s,new Set([65,97]))).toThrow(/不存在/);
    expect(b.assets).toHaveLength(0);expect(b.licenses).toHaveLength(0);
  });
});

it('emits the exact content-bound family and refuses a mismatched book pin atomically',()=>{
  const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
  const s=source();s.admission={...s.admission,...pin};s.manifest.integrity=pin.integrity;
  const b=bundle();appendPinnedEpubFont(b,id,s,new Set([65]),pin);
  expect(b.assets.map(a=>a.css).join('')).toContain('font-family:"'+pinnedBookFamily(id,pin)+'"');
  expect(b.licenses[0]?.name).toContain(pin.manifestSha256);
  const rejected=bundle();expect(()=>appendPinnedEpubFont(rejected,id,s,new Set([65]),{...pin,manifestSha256:'b'.repeat(64)})).toThrow(/指紋/);
  expect(rejected.assets).toEqual([]);expect(rejected.licenses).toEqual([]);
});

import {epubFontPlan,collectEpubFontPlanRequests} from '../src/interior/epubFontPlan';
import {defaultInterior} from '../src/core/interior';
it('scopes body and heading roles, title and colophon without treating every script as required',()=>{
  const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
  const alias=pinnedBookFamily(id,pin)!;
  const heading=pinnedBookFamily('online:s:test-head:1.0.0',pin)!;
  const title=pinnedBookFamily('online:s:test-title:1.0.0',pin)!;
  const col=pinnedBookFamily('online:s:test-col:1.0.0',pin)!;
  const layout=defaultInterior().layout;
  layout.bodyFont='serif';layout.headFont='sans';
  layout.fontFaces={serifLatin:alias,sans:heading};
  layout.fontSlots={titlePage:{font:'online:s:test-title:1.0.0',onlinePin:pin,weight:700},colophon:{font:'online:s:test-col:1.0.0',onlinePin:pin,weight:500}};
  const plan=epubFontPlan(layout);
  expect(plan.css).toContain(alias);expect(plan.css).toContain(heading);
  expect(plan.css).toContain('font-weight:700');expect(plan.css).toContain('font-weight:500');
  const requests=collectEpubFontPlanRequests([
    '<section class="psg-epub-content"><h1>章H</h1><p>A中<span style="font-family:serif">Z</span></p></section>',
    '<section class="titlepage"><h1>題T</h1></section>',
    '<section class="colophon"><table><tr><td>權C</td></tr></table></section>',
  ],plan);
  const cp=(s:string)=>s.codePointAt(0)!;
  expect(requests.required.get(alias)).toEqual(new Set([cp('A')]));
  expect(requests.codes.get(alias)).toEqual(new Set([cp('A'),cp('中')]));
  expect(requests.required.get(heading)).toEqual(new Set([cp('章')]));
  expect(requests.required.get(title)).toEqual(new Set([cp('題'),cp('T')]));
  expect(requests.required.get(col)).toEqual(new Set([cp('權'),cp('C')]));
  expect(selectPinnedEpubCodes(source(),new Set([65,0x4e00]),new Set([65]))).toEqual(new Set([65]));
  expect(()=>selectPinnedEpubCodes(source(),new Set([65,0x4e00]),new Set([0x4e00]))).toThrow(/缺少/);
  expect(epubFontPlan(defaultInterior().layout).css).toBe('');
});

it('uses the vertical XHTML root to collect explicit Kai editorial roles',()=>{
  const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
  const alias=pinnedBookFamily(id,pin)!;
  const layout=defaultInterior().layout;
  layout.direction='vertical';layout.bodyFont='serif';layout.headFont='sans';
  layout.fontFaces={kai:alias};
  const plan=epubFontPlan(layout);
  const html='<html class="vrtl"><body><section class="psg-epub-content"><header class="ch-head es-CH-10"><h1>楷</h1></header><p>正文</p></section></body></html>';
  expect(collectEpubFontPlanRequests([html],plan).required.get(alias)).toEqual(new Set(['楷'.codePointAt(0)!]));
  layout.direction='horizontal';
  expect(epubFontPlan(layout).css).toBe('');
});

import {auditOnlineCoverage} from '../src/core/onlineFontCoverage';
it('rejects a declared cmap hole and absent requested normal weight',async()=>{
  const s=source();s.assets[0]!.data=new Uint8Array([119,79,70,50,0,0,0,0,0,0,0,0]).buffer;
  s.manifest.faces=[{file:'files/a.woff2',style:'normal',weight:'400',range:'U+0041-005A'}];
  // Real cmap format 12 table mapping just A to glyph 1, not B.
  const cmap=new Uint8Array(40),d=new DataView(cmap.buffer);
  d.setUint16(2,1);d.setUint16(4,3);d.setUint16(6,10);d.setUint32(8,12);
  d.setUint16(12,12);d.setUint32(16,28);d.setUint32(24,1);
  d.setUint32(28,65);d.setUint32(32,65);d.setUint32(36,1);
  const maxp=new Uint8Array(6);new DataView(maxp.buffer).setUint16(4,2);
  const os2=new Uint8Array(64);new DataView(os2.buffer).setUint16(4,400);
  const read=async()=>new Map([['cmap',cmap],['maxp',maxp],['OS/2',os2]]);
  expect(await auditOnlineCoverage(s,{codes:[65,66],required:[65],weights:[[400,[65]]]},read)).toEqual([65]);
  await expect(auditOnlineCoverage(s,{codes:[65,66],required:[66],weights:[]},read)).rejects.toThrow(/cmap 缺字/);
  await expect(auditOnlineCoverage(s,{codes:[65],required:[65],weights:[[700,[65]]]},read)).rejects.toThrow(/指定字重 700/);
});
