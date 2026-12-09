import {describe,it,expect} from 'vitest';
import {installedFontId,onlineFamily,onlineIdFromFamily,onlinePackageKey} from '../src/core/onlineFontIdentity';
import {buildPinnedCss} from '../src/core/onlineFontRuntime';
import {isFontId,parseSlotFont} from '../src/core/fontLibrary';
import {pinnedBookFamily} from '../src/core/onlineFontReference';
import type {PackageManifest} from '../src/core/onlineFontUnpack';
const key='@fontsource-variable/test-serif@5.3.1',id=installedFontId(key);
const manifest:PackageManifest={key,name:'@fontsource-variable/test-serif',version:'5.3.1',integrity:'test',family:'Test Serif Variable',kind:'variable',weights:[400,700],styles:['normal','italic'],subsets:['latin'],license:'test',licenseSha256:'test',faces:[{file:'files/test.woff2',style:'normal',weight:'400 700',range:'U+0041-005A'},{file:'files/test.woff2',style:'italic',weight:'400 700',range:'U+0041-005A'}],assets:[{file:'files/test.woff2',bytes:12,sha256:'test'}],bytes:12};
describe('pinned local family runtime',()=>{
  it('round trips exact immutable identity without touching publication ID parsing',()=>{
    expect(onlinePackageKey(id)).toBe(key);
    expect(onlineIdFromFamily(onlineFamily(id))).toBe(id);
    expect(onlinePackageKey('online:v:../evil:5.3.1')).toBeUndefined();
    expect(onlinePackageKey('online:v:test-serif:latest')).toBeUndefined();
    expect(isFontId(id)).toBe(false);
    expect(parseSlotFont({font:id})).toEqual({font:id});
  });
  it('keeps book aliases bound to both fixed fingerprints',()=>{
    const pin={integrity:'sha512-'+ 'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
    const alias=pinnedBookFamily(id,pin)!;
    expect(onlineIdFromFamily(alias)).toBe(id);
    expect(pinnedBookFamily(id,undefined)).toBeUndefined();
    expect(pinnedBookFamily(id,{...pin,manifestSha256:'b'.repeat(64)})).not.toBe(alias);
    expect(pinnedBookFamily(id,{...pin,integrity:'sha512-'+ 'B'.repeat(86)+'=='})).not.toBe(alias);
    const urls=new Map([['files/test.woff2','blob:https://studio.test/a']]);
    expect(buildPinnedCss(id,manifest,urls,pin)).toContain('font-family:"'+alias+'"');
    expect(onlineIdFromFamily(alias+' injected')).toBeUndefined();
  });
  it('reconstructs local CSS with all ordered declarations, no remote URLs',()=>{
    const urls=new Map([['files/test.woff2','blob:https://studio.test/a']]);
    const css=buildPinnedCss(id,manifest,urls);
    expect(css.match(/@font-face/g)).toHaveLength(2);
    expect(css).toContain('font-weight:400 700');
    expect(css).toContain('font-style:italic');
    expect(css).toContain('unicode-range:U+0041-005A');
    expect(()=>buildPinnedCss(id,manifest,new Map())).toThrow();
    expect(()=>buildPinnedCss(id,manifest,new Map([['files/test.woff2','https://evil.test/a']]))).toThrow();
    expect(()=>buildPinnedCss(installedFontId('@fontsource-variable/test-serif@5.3.2'),manifest,urls)).toThrow();
  });
});
