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
