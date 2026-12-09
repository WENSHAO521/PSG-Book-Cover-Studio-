import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {archivePaths} from '../src/core/onlineFontArchive';

// Explicit CI-only proof with the real, version-pinned upstream package.
// Browser routing supplies the exact original bytes from npm (not a fake font).
test('real online font survives reload and produces glyph and resource evidence',async({page},info)=>{
  test.skip(process.env.PSG_REAL_FONT_PROOF!=='1','Run in the dedicated real-font verification job');
  test.setTimeout(300_000);
  const spec={id:'gowun-dodum',kind:'static' as const,version:'5.3.1'};
  const paths=archivePaths(spec);
  const metaResponse=await fetch(paths.metadata,{signal:AbortSignal.timeout(30_000),redirect:'error'});
  expect(metaResponse.ok).toBe(true);
  const meta=await metaResponse.json() as {name:string;version:string;license:string;dist:{tarball:string;integrity:string}};
  expect(meta.name).toBe(paths.name);expect(meta.version).toBe(spec.version);
  expect(meta.license).toBe('OFL-1.1');expect(meta.dist.tarball).toBe(paths.tarball);
  const response=await fetch(paths.tarball,{signal:AbortSignal.timeout(60_000),redirect:'error'});
  expect(response.ok).toBe(true);
  const bytes=Buffer.from(await response.arrayBuffer());
  expect('sha512-'+createHash('sha512').update(bytes).digest('base64')).toBe(meta.dist.integrity);
  const requests:string[]=[];
  await page.route('https://registry.npmjs.org/**',async route=>{
    const url=route.request().url();requests.push(url);
    const headers={'access-control-allow-origin':'*'};
    if(decodeURIComponent(url)===decodeURIComponent(paths.metadata))await route.fulfill({json:meta,headers});
    else if(url===paths.tarball)await route.fulfill({body:bytes,contentType:'application/octet-stream',headers});
    else await route.abort();
  });
  await page.goto('/#/');
  const record=await page.evaluate(async ({spec,key})=>{
    const archiveUrl='/src/core/onlineFontArchive.ts',inspectUrl='/src/core/onlineFontPackageInspect.ts';
    const {stageOnlineArchive}=await import(archiveUrl) as typeof import('../src/core/onlineFontArchive');
    const {admitStagedPackage}=await import(inspectUrl) as typeof import('../src/core/onlineFontPackageInspect');
    const c=new AbortController();
    await stageOnlineArchive(spec,c.signal);
    const admitted=await admitStagedPackage(key,c.signal);
    if(!admitted.admission)throw Error('Missing admission');
    return admitted.admission;
  },{spec,key:paths.key});
  expect(record.integrity).toBe(meta.dist.integrity);
  expect(record.assetCount).toBeGreaterThan(0);
  expect(requests).toHaveLength(2);
  await page.reload();
  // Restore only from IndexedDB: any request to the registry now fails the test.
  const proof=await page.evaluate(async ({record})=>{
    const runtimeUrl='/src/core/onlineFontRuntime.ts',epubUrl='/src/interior/epubPinnedFonts.ts',snapshotUrl='/src/ui/snapshot.ts';
    const {acquireOnlineFont}=await import(runtimeUrl) as typeof import('../src/core/onlineFontRuntime');
    const {collectPinnedEpubFonts}=await import(epubUrl) as typeof import('../src/interior/epubPinnedFonts');
    const {waitForOnlineSnapshotFonts}=await import(snapshotUrl) as typeof import('../src/ui/snapshot');
    const lease=await acquireOnlineFont(record.id);
    if(lease.admission.manifestSha256!==record.manifestSha256||lease.admission.integrity!==record.integrity)throw Error('Restored font mismatch');
    const sample='PSG proof ABC 한글';
    const codes=new Set([...sample].filter(ch=>!(/\s/u.test(ch))).map(ch=>ch.codePointAt(0)!));
    const node=document.createElement('p');
    node.id='psg-real-font-proof';node.textContent=sample;
    node.style.cssText='font-size:30px;font-weight:400;font-style:normal;font-synthesis:none;color:black;background:white;position:fixed;left:20px;top:20px;z-index:99999';
    node.style.fontFamily='"'+lease.bookFamily+'"';
    document.body.appendChild(node);
    await waitForOnlineSnapshotFonts(node);
    const faces=await document.fonts.load('400 30px "'+lease.bookFamily+'"',sample);
    if(!faces.length||faces.some(f=>f.status!=='loaded'))throw Error('No loaded real face');
    const bundle:import('../src/interior/epubFonts').EpubFontBundle={assets:[],licenses:[],warnings:[]};
    await collectPinnedEpubFonts(bundle,new Map([[lease.bookFamily,codes]]),new Map([[lease.bookFamily,codes]]),new Map([[lease.bookFamily,new Map([[400,codes]])]]));
    // Print a diagnostic specimen, not a bypass of the application publication gate.
    const style=document.createElement('style');style.textContent='@media print { body > :not(#psg-real-font-proof){display:none!important} #psg-real-font-proof{display:block!important;position:static!important;margin:20mm!important} }';document.head.append(style);
    return {family:lease.manifest.family,assetCount:lease.admission.assetCount,loaded:faces.length,embeddedAssets:bundle.assets.length,cssMatches:bundle.assets.some(a=>a.css.includes(lease.bookFamily)),licenseCount:bundle.licenses.length,licenseMatches:bundle.licenses.some(l=>l.name.includes(record.manifestSha256)),manifestSha256:lease.admission.manifestSha256};
  },{record});
  expect(requests).toHaveLength(2);
  expect(proof.loaded).toBeGreaterThan(0);
  expect(proof.embeddedAssets).toBeGreaterThan(0);
  expect(proof.cssMatches).toBe(true);expect(proof.licenseCount).toBe(1);expect(proof.licenseMatches).toBe(true);
  const pdf=info.outputPath('real-font-specimen.pdf');
  await page.pdf({path:pdf,printBackground:true,format:'A4'});
  const fonts=execFileSync('pdffonts',[pdf],{encoding:'utf8',timeout:60_000});
  const extracted=execFileSync('pdftotext',['-enc','UTF-8',pdf,'-'],{encoding:'utf8',timeout:60_000});
  const rows=fonts.split(/\r?\n/).slice(2).filter(line=>line.trim());
  expect(rows.some(line=>/Gowun.?Dodum/i.test(line))).toBe(true);
  for(const row of rows)expect(row).toMatch(/\s+yes\s+(?:yes|no)\s+yes\s+\d+\s+\d+\s*$/);
  expect(extracted.replace(/\s+/g,' ')).toContain('PSG proof ABC 한글');
  writeFileSync(info.outputPath('real-font-proof.json'),JSON.stringify({...proof,package:paths.key,integrity:record.integrity,pdfFonts:fonts,extractedText:extracted.trim()},null,2));
});
