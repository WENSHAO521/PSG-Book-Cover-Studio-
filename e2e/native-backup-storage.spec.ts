import {expect,test} from '@playwright/test';

// Native file-system tests use the real Chromium browser, not the legacy headless shell.
// https://playwright.dev/docs/browsers#chromium-new-headless-mode
test.use({channel:'chromium'});

test('native OPFS handle persists across IndexedDB reload and supports actual writes',async({page})=>{
  page.on('crash',()=>console.log('native-storage: renderer crashed'));
  page.on('pageerror',e=>console.log('native-storage:',e.message));
  page.on('console',msg=>{if(msg.text().startsWith('native-storage:'))console.log(msg.text());});
  // Serve a minimal secure-context page on the test origin, without loading any Studio code.
  await page.route('**/native-storage-probe.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>Native storage probe</title>'}));
  await page.goto('/native-storage-probe.html');
  expect(await page.evaluate(()=>isSecureContext)).toBe(true);
  const stage=await page.evaluate(async()=>{
    const root=await navigator.storage.getDirectory();
    const handle=await root.getDirectoryHandle('PSG native storage probe',{create:true});
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open('psg-native-storage-probe',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('probe');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction('probe','readwrite');
        tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
        tx.objectStore('probe').put(handle,'folder');
      });
      return handle.name;
    }finally{db.close();}
  });
  expect(stage).toBe('PSG native storage probe');
  console.log('native-storage: handle saved');
  await page.reload();
  const proof=await page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open('psg-native-storage-probe',1);
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    console.log('native-storage: database reopened');
    try{
      const handle=await new Promise<FileSystemDirectoryHandle>((resolve,reject)=>{
        const req=db.transaction('probe','readonly').objectStore('probe').get('folder');
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
      console.log('native-storage: handle restored',handle.name);
      const child=await handle.getDirectoryHandle('sync',{create:true});
      const file=await child.getFileHandle('probe.txt',{create:true});
      console.log('native-storage: file opened');
      const writable=await file.createWritable();
      await writable.write('PSG backup storage proof');await writable.close();
      return {name:handle.name,text:await (await file.getFile()).text()};
    }finally{db.close();}
  });
  expect(proof).toEqual({name:'PSG native storage probe',text:'PSG backup storage proof'});
});
