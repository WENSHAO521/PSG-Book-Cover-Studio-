import { defineConfig } from 'vitest/config';
import type { Plugin, UserConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import runtime from './vite.runtime-review.config';

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REF_NAME !== 'verify/psg-runtime-module-scope-csl-v1') {
  throw new Error('CSL delivery candidate is isolated review only');
}
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const manifest=readFileSync('docs/third-party-notices/csl-provenance-review.json');
const blob=createHash('sha1').update('blob '+manifest.length+'\0').update(manifest).digest('hex');
if(blob!=='925a7392349e068d830eab1615090ff29357acaa') throw new Error('CSL provenance changed');
const j=JSON.parse(manifest.toString('utf8'));
if(j.releaseReady!==false||j.distributionApproved!==false||j.sourceFiles.length!==17) throw new Error('CSL review invariant');
for(const r of j.sourceFiles){
  if(!/^src\/interior\/csl\/[a-zA-Z0-9-]+\.(csl|xml)$/.test(r.path)||r.deliveryApproved!==false) throw new Error('Invalid CSL source path or state');
  const b=readFileSync(r.path);
  if(b.length!==r.bytes||sha(b)!==r.sha256) throw new Error('CSL source changed: '+r.path);
}
const notice=readFileSync('docs/third-party-notices/csl-attribution-review.txt');
if(notice.length!==7881||sha(notice)!=='4ae2694dcaceabe4bb0086a6eae9dd99313559a9aef5c8ea744bc00056857d90') throw new Error('CSL notice changed');
const plugin:Plugin={
  name:'psg-csl-notice-delivery-review-only',
  apply:'build',
  generateBundle:{
    order:'post',
    handler(_,bundle){
      const index=bundle['legal/index.html'];
      if(!index||index.type!=='asset'||typeof index.source!=='string') throw new Error('Missing legal index');
      const marker='<p><a href="../">';
      if(index.source.split(marker).length!==2) throw new Error('Unexpected legal index');
      if(bundle['legal/csl-attribution-review.txt']) throw new Error('Conflicting CSL notice');
      this.emitFile({type:'asset',fileName:'legal/csl-attribution-review.txt',source:notice});
      index.source=index.source.replace(marker,'<h2>CSL 引文資源 / Citation Style Language</h2><p>第三方授權交付審查候選，尚未批准正式發行。</p><p><a href="https://citationstyles.org/">Citation Style Language project</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a> · <a href="./csl-attribution-review.txt">原始署名 / Attribution review</a></p>'+marker);
    }
  }
};
const config=runtime as UserConfig;
export default defineConfig({...config,plugins:[...(config.plugins??[]),plugin]});
