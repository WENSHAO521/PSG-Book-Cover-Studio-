import {describe,it,expect} from 'vitest';
import {installedFontId,checkFaceDescriptors,hasMappedGlyph} from '../src/core/onlineFontAdmission';
describe('online package resource admission',()=>{
  it('uses stable namespace, package kind and exact version',()=>{
    expect(installedFontId('@fontsource/test-serif@5.3.1')).toBe('online:s:test-serif:5.3.1');
    expect(installedFontId('@fontsource-variable/test-serif@5.3.1')).toBe('online:v:test-serif:5.3.1');
    expect(()=>installedFontId('@fontsource/test-serif@latest')).toThrow();
  });
  it('checks actual OS/2 weight, style and embedding flags',()=>{
    const bytes=new Uint8Array(64),d=new DataView(bytes.buffer);d.setUint16(4,400);
    const tables=new Map([['OS/2',bytes]]);
    expect(()=>checkFaceDescriptors(tables,'400','normal')).not.toThrow();
    expect(()=>checkFaceDescriptors(tables,'700','normal')).toThrow();
    expect(()=>checkFaceDescriptors(tables,'400','italic')).toThrow();
    d.setUint16(8,2);expect(()=>checkFaceDescriptors(tables,'400','normal')).toThrow();
  });
  it('does not assume declared codepoints have a glyph',()=>{
    expect(hasMappedGlyph([[65,67]],cp=>cp===66?1:0)).toBe(true);
    expect(hasMappedGlyph([[65,67]],()=>0)).toBe(false);
    expect(hasMappedGlyph([[0xac00,0xd7a3]],cp=>cp===0xb123?5:0)).toBe(true);
    expect(()=>hasMappedGlyph([[0xac00,0xd7a3]],()=>0,{remaining:20})).toThrow(/工作量超限/);
  });
});
