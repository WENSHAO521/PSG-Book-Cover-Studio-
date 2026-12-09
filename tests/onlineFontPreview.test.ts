import {describe,it,expect} from 'vitest';
import {packageBase,validatePreviewLicense,parsePreviewCss,choosePreviewSlices,previewSample,checkWoff2} from '../src/core/onlineFontPreview';
import type {OnlineFont} from '../src/core/onlineFontCatalog';
const font:OnlineFont={id:'test-serif',family:'Test Serif',subsets:['latin'],weights:[400],styles:['normal'],variable:false,category:'serif',version:'v12',type:'google'};
const notice='Copyright Example\nSIL OPEN FONT LICENSE Version 1.1\nPREAMBLE\nPERMISSION & CONDITIONS\nTERMINATION\nDISCLAIMER';
const css=(path='./files/test-serif-latin-400-normal.woff2',range='U+0000-00FF')=>"@font-face {font-family:'Test Serif';font-style:normal;font-weight:400;src:url("+path+") format('woff2');unicode-range:"+range+";}";
describe('online preview resource policy',()=>{
  it('uses exact versions and matches individual license identity',()=>{
    expect(packageBase(font.id,'5.3.1')).toBe('https://cdn.jsdelivr.net/npm/@fontsource/test-serif@5.3.1/');
    expect(()=>packageBase('../evil','5.3.1')).toThrow();
    expect(()=>packageBase(font.id,'latest')).toThrow();
    expect(()=>validatePreviewLicense(font.id,'5.3.1',{name:'@fontsource/test-serif',version:'5.3.1',license:'OFL-1.1'},notice)).not.toThrow();
    expect(()=>validatePreviewLicense(font.id,'5.3.1',{name:'@fontsource/test-serif',version:'5.3.2',license:'OFL-1.1'},notice)).toThrow();
    expect(()=>validatePreviewLicense(font.id,'5.3.1',{name:'@fontsource/test-serif',version:'5.3.1',license:'OFL-1.1'},'OFL')).toThrow();
  });
  it('parses only declarations with pinned package-local font paths',()=>{
    const faces=parsePreviewCss(css(),font,400);
    expect(choosePreviewSlices(faces,previewSample(font))).toHaveLength(1);
    expect(()=>choosePreviewSlices(faces,'漢')).toThrow();
    expect(()=>parsePreviewCss(css('https://example.com/font.woff2'),font,400)).toThrow();
    expect(()=>parsePreviewCss('@import "evil.css";'+css(),font,400)).toThrow();
    expect(()=>parsePreviewCss(css().replace('font-weight:400','font-weight:700'),font,400)).toThrow();
    expect(()=>parsePreviewCss(css(undefined,'U+GGGG'),font,400)).toThrow();
  });
  it('preserves later overlapping slice precedence',()=>{
    const faces=parsePreviewCss(css()+css('./files/test-serif-1-400-normal.woff2','U+0041'),font,400);
    expect(choosePreviewSlices(faces,'A').map(x=>x.file)).toEqual(['files/test-serif-1-400-normal.woff2']);
  });
  it('rejects malformed WOFF2 headers and oversized declared output',()=>{
    const b=new ArrayBuffer(64),v=new DataView(b);
    v.setUint32(0,0x774f4632);v.setUint32(8,64);v.setUint16(12,5);v.setUint32(16,1024);
    expect(()=>checkWoff2(b)).not.toThrow();
    v.setUint32(16,100_000_000);expect(()=>checkWoff2(b)).toThrow();
    expect(()=>checkWoff2(new ArrayBuffer(2))).toThrow();
  });
});

import {assertCmapCharacters} from '../src/core/onlineFontCmap';
import {cacheEntrySize,prunePreviewCache} from '../src/core/onlineFontCache';
it('checks actual cmap format 12 glyph IDs rather than declared ranges',()=>{
  const bytes=new Uint8Array(40),d=new DataView(bytes.buffer),maxp=new Uint8Array(6);new DataView(maxp.buffer).setUint16(4,4);
  d.setUint16(2,1);d.setUint16(4,3);d.setUint16(6,10);d.setUint32(8,12);d.setUint16(12,12);d.setUint32(16,28);d.setUint32(24,1);d.setUint32(28,65);d.setUint32(32,66);d.setUint32(36,1);
  expect(()=>assertCmapCharacters(bytes,maxp,[65,66])).not.toThrow();
  expect(()=>assertCmapCharacters(bytes,maxp,[67])).toThrow(/缺字/);
  d.setUint32(36,0);expect(()=>assertCmapCharacters(bytes,maxp,[65])).toThrow(/缺字/);
  d.setUint32(36,4);expect(()=>assertCmapCharacters(bytes,maxp,[65])).toThrow(/缺字/);
});
it('preview cache validates path, resource size and bounded retention',()=>{
  const make=(i:number)=>({key:'test-'+i+'@5.3.1/400',touched:i+1,resources:{'files/test.woff2':{bytes:new ArrayBuffer(1_000_000),sha256:'a'.repeat(64)}}});
  expect(cacheEntrySize(make(1))).toBe(1_000_000);
  expect(cacheEntrySize({...make(1),resources:{'../font.woff2':{bytes:new ArrayBuffer(1),sha256:'a'.repeat(64)}}})).toBe(-1);
  const result=prunePreviewCache(Array.from({length:20},(_,i)=>make(i)),make(20));
  expect(result).toHaveLength(12);expect(result[0]?.key).toBe('test-20@5.3.1/400');
});
