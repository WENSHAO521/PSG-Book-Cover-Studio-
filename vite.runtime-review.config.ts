import { defineConfig } from 'vitest/config';
import type { Plugin, UserConfig } from 'vite';
import { appendFileSync, readFileSync, realpathSync } from 'node:fs';
import { relative, resolve, isAbsolute, sep } from 'node:path';
import { createHash } from 'node:crypto';
import base from './vite.config';

if (process.env.GITHUB_ACTIONS !== 'true' || !process.env.GITHUB_REF_NAME?.startsWith('verify/psg-runtime-module-scope-')) {
  throw new Error('Runtime review config is restricted to isolated review CI');
}
const root=realpathSync(process.cwd());
const out=resolve(process.env.PSG_RUNTIME_REVIEW_LOG ?? '');
const outside=relative(root,out);
if (!outside.startsWith('..'+sep)) throw new Error('Review metadata must be outside checkout');
const lock=JSON.parse(readFileSync(resolve(root,'package-lock.json'),'utf8')).packages as Record<string,{version?:string;license?:string;dev?:boolean;integrity?:string}>;
const slots=Object.keys(lock).filter(Boolean).sort((a,b)=>b.length-a.length);
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');

function source(id:string) {
  const clean=id.split('?')[0]!;
  const suffix=id.slice(clean.length);
  if (clean.startsWith('\0')) return {kind:'virtual',id:id.replaceAll(root,'[checkout]')};
  if (!isAbsolute(clean)) return {kind:'non-filesystem',id:id.replaceAll(root,'[checkout]')};
  const rel=relative(root,clean).split(sep).join('/');
  if (rel==='..'||rel.startsWith('../')) return {kind:'outside-checkout',id:id.replaceAll(root,'[checkout]')};
  const slot=slots.find(s=>rel===s||rel.startsWith(s+'/'));
  if (slot) {
    const p=lock[slot]!;
    return {kind:'locked-package',path:rel,query:suffix,resolutionPath:slot,version:p.version??null,
      declaredLicense:p.license??null,dev:!!p.dev,integrity:p.integrity??null};
  }
  return {kind:rel.includes('node_modules/')?'unmapped-package':'project-file',path:rel,query:suffix};
}
function review(scope:'application'|'browser-worker'):Plugin {
  return {
    name:'psg-runtime-module-review-'+scope,
    apply:'build',
    enforce:'post',
    generateBundle: {
      order:'post',
      handler(_,bundle) {
        const chunks=Object.values(bundle).filter(c=>c.type==='chunk').map(c=>({
          fileName:c.fileName,entry:c.isEntry,dynamicEntry:c.isDynamicEntry,
          facade:c.facadeModuleId?source(c.facadeModuleId):null,
          codeSha256:sha(c.code),codeBytes:Buffer.byteLength(c.code),
          imports:c.imports,dynamicImports:c.dynamicImports,
          modules:Object.entries(c.modules).map(([id,m])=>({source:source(id),
            renderedLength:m.renderedLength,originalLength:m.originalLength,
            renderedExports:m.renderedExports,removedExports:m.removedExports}))
        }));
        const externalModules=[...this.getModuleIds()].filter(id=>this.getModuleInfo(id)?.isExternal).map(source);
        appendFileSync(out,JSON.stringify({scope,chunks,externalModules,
          assetNames:Object.values(bundle).filter(x=>x.type==='asset').map(x=>x.fileName).sort()})+'\n',{encoding:'utf8'});
      }
    }
  };
}
const config=base as UserConfig;
export default defineConfig({
  ...config,
  plugins:[...(config.plugins??[]),review('application')],
  worker:{...config.worker,plugins:()=>[...(config.worker?.plugins?.()??[]),review('browser-worker')]}
});
