import {describe,it,expect} from 'vitest';
import {archivePaths,parseArchiveIdentity,checkArchiveBytes,addStagedArchive,stagedArchiveSize,pinAdmittedArchive,type ArchiveSpec,type StagedArchive} from '../src/core/onlineFontArchive';
const spec:ArchiveSpec={id:'test-serif',kind:'variable',version:'5.3.1'};
const paths=archivePaths(spec),integrity='sha512-'+'A'.repeat(86)+'==';
const metadata={name:paths.name,version:spec.version,license:'OFL-1.1',dist:{tarball:paths.tarball,integrity}};
const entry:StagedArchive={...parseArchiveIdentity(spec,metadata),archive:new ArrayBuffer(18),storedAt:1};
describe('pinned online package staging',()=>{
  it('locks package identity and only permits the exact npm archive URL',()=>{
    expect(paths.name).toBe('@fontsource-variable/test-serif');
    expect(paths.tarball).toBe('https://registry.npmjs.org/@fontsource-variable/test-serif/-/test-serif-5.3.1.tgz');
    expect(archivePaths({...spec,kind:'static'}).name).toBe('@fontsource/test-serif');
    expect(()=>archivePaths({...spec,version:'latest'})).toThrow();
    expect(()=>archivePaths({...spec,id:'../evil'})).toThrow();
    expect(()=>parseArchiveIdentity(spec,{...metadata,license:'UNLICENSED'})).toThrow();
    expect(()=>parseArchiveIdentity(spec,{...metadata,dist:{...metadata.dist,tarball:'https://example.org/evil.tgz'}})).toThrow();
  });
  it('checks SHA-512 of exact archive bytes',async()=>{
    const bytes=new ArrayBuffer(24);new Uint8Array(bytes).set([0x1f,0x8b,8]);
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-512',bytes));
    const sri='sha512-'+btoa(String.fromCharCode(...hash));
    await expect(checkArchiveBytes(bytes,sri)).resolves.toBeUndefined();
    new Uint8Array(bytes)[10]=1;
    await expect(checkArchiveBytes(bytes,sri)).rejects.toThrow(/SHA-512/);
  });
  it('keeps existing versions and never automatically evicts or overwrites',()=>{
    expect(stagedArchiveSize(entry)).toBe(18);
    expect(addStagedArchive(undefined,entry)).toEqual([entry]);
    expect(addStagedArchive([entry],{...entry,storedAt:2})).toEqual([entry]);
    expect(()=>addStagedArchive([entry],{...entry,integrity:'sha512-'+'B'.repeat(86)+'=='})).toThrow(/拒絕覆蓋/);
    expect(()=>addStagedArchive([{}],entry)).toThrow(/損壞/);
    const make=(i:number)=>({...entry,...parseArchiveIdentity({...spec,version:'5.3.'+i},{...metadata,version:'5.3.'+i,dist:{...metadata.dist,tarball:archivePaths({...spec,version:'5.3.'+i}).tarball}})});
    const old=Array.from({length:24},(_,i)=>make(i+10));
    expect(()=>addStagedArchive(old,entry)).toThrow(/容量已滿/);
  });
});

it('atomically pins an admitted version without duplicating archive bytes',()=>{
  const admission={id:'online:v:test-serif:5.3.1',integrity,manifestSha256:'a'.repeat(64),assetCount:2,verifiedAt:10};
  const pinned=pinAdmittedArchive([entry],entry.key,admission);
  expect(pinned[0]?.admission).toEqual(admission);
  expect(pinned[0]?.archive).toBe(entry.archive);
  expect(pinAdmittedArchive(pinned,entry.key,admission)).toBe(pinned);
  expect(()=>pinAdmittedArchive(pinned,entry.key,{...admission,manifestSha256:'b'.repeat(64)})).toThrow(/拒絕覆蓋/);
  expect(()=>pinAdmittedArchive([entry],entry.key,{...admission,id:'wrong'})).toThrow();
});
