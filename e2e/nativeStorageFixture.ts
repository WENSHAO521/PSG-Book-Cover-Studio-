import {chromium,test as base,expect,type BrowserContext} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// Both Chromium headless implementations terminated with SIGTRAP when reading
// a native OPFS directory handle from IndexedDB in a temporary browser context.
// Exercise the same real native APIs in a dedicated persistent browser profile.
// Each test owns its profile; never reuse a developer's profile or browser data.
export const test=base.extend<{context:BrowserContext}>({
  context:async({baseURL,viewport},use,info)=>{
    const profile=await mkdtemp(join(tmpdir(),'psg-native-storage-'));
    let context:BrowserContext|undefined;
    try{
      context=await chromium.launchPersistentContext(profile,{
        channel:'chromium',headless:true,baseURL,viewport:viewport??{width:1440,height:900},
      });
      console.log('native-storage-context: persistent profile');
      await context.tracing.start({screenshots:true,snapshots:true,sources:false});
      await use(context);
      if(info.status!==info.expectedStatus){
        await context.tracing.stop({path:info.outputPath('trace.zip')}).catch(()=>undefined);
      }else await context.tracing.stop().catch(()=>undefined);
    }finally{
      try{await context?.close();}finally{await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>undefined);}
    }
  },
});
export {expect};
