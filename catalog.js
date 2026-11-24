export function openCatalog(factory=indexedDB){
  return new Promise((resolve,reject)=>{
    const request=factory.open('psg-cover-catalog',1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('projects',{keyPath:'id'});
      request.result.createObjectStore('settings');
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Close older Studio tabs and reopen.'));
  });
}
function catalogRequest(db,name,mode,action){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(name,mode);
    const request=action(tx.objectStore(name));
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=()=>reject(tx.error||Error('Project transaction aborted'));
  });
}
export const listBooks=db=>catalogRequest(db,'projects','readonly',s=>s.getAll());
export const activeBook=db=>catalogRequest(db,'settings','readonly',s=>s.get('active'));
export const setActiveBook=(db,id)=>catalogRequest(db,'settings','readwrite',s=>s.put(id,'active'));
export function storeBook(db,book,{checkpoint=true}={}){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('projects','readwrite'), store=tx.objectStore('projects');
    const request=store.get(book.id);
    request.onsuccess=()=>{
      const old=request.result;
      const versions=old?.versions??[];
      if(checkpoint&&old?.project&&JSON.stringify(old.project)!==JSON.stringify(book.project)){
        versions.unshift({at:old.updated,project:old.project});
        versions.length=Math.min(versions.length,12);
      }
      store.put({...book,versions,updated:Date.now()});
    };
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error||Error('Project save aborted'));
  });
}
export function migrateBooks(db,storage,parse,keys){
  const candidates=keys.flatMap(([key,id])=>{
    try{const raw=storage.getItem(key);return raw?[{id,project:parse(raw)}]:[];}catch{return [];}
  });
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['projects','settings'],'readwrite');
    const settings=tx.objectStore('settings');
    const known=settings.get('legacyMigrated');
    known.onsuccess=()=>{
      if(known.result)return;
      for(const candidate of candidates)tx.objectStore('projects').add({...candidate,status:'active',updated:Date.now(),versions:[]});
      if(candidates.length)settings.put(candidates[0].id,'active');
      settings.put(true,'legacyMigrated');
    };
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error||Error('Project migration aborted'));
  });
}
