/** Test the actual npm command in a disposable fixture, never the real deploy target. */
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
const deploy = pkg.scripts.deploy;
assert.equal(deploy,'node scripts/require-production-release.mjs && npm run build && wrangler deploy');
const dir = mkdtempSync(join(tmpdir(),'psg-release-hold-'));
try {
  mkdirSync(join(dir,'scripts'));
  mkdirSync(join(dir,'node_modules','.bin'),{recursive:true});
  copyFileSync(join(root,'scripts','require-production-release.mjs'),join(dir,'scripts','require-production-release.mjs'));
  writeFileSync(join(dir,'package.json'),JSON.stringify({
    name:'psg-release-hold-test',private:true,scripts:{
      deploy,build:'node -e "require(\'fs\').writeFileSync(\'build-invoked\',\'yes\')"'
    }
  }));
  // A harmless stand-in for Wrangler. The fixture has no real deploy configuration.
  writeFileSync(join(dir,'node_modules','.bin','wrangler'),'#!/bin/sh\nprintf yes > deploy-invoked\nexit 0\n',{mode:0o755});
  for (const extra of [{},{PSG_RELEASE_READY:'true',RELEASE_READY:'true',CI:'true'}]) {
    const run = spawnSync('npm',['run','deploy'],{
      cwd:dir,env:{...process.env,...extra},encoding:'utf8',timeout:15000
    });
    assert.ifError(run.error);
    assert.equal(run.status,1,run.stdout+run.stderr);
    assert.match(run.stderr,/PSG_RELEASE_BLOCKED/);
    assert(!existsSync(join(dir,'build-invoked')),'Unexpected build invocation');
    assert(!existsSync(join(dir,'deploy-invoked')),'Unexpected deploy invocation');
  }
  console.log(JSON.stringify({status:'temporary-npm-deployment-hold-verified',releaseReady:false,
    buildInvoked:false,deployInvoked:false,environmentOverrideRejected:true,
    scope:'npm run deploy only; direct Wrangler or external Cloudflare configuration not covered'}));
} finally {
  rmSync(dir,{recursive:true,force:true});
}
