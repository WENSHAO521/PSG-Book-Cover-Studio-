/** Identity syntax is independent of IndexedDB and the mutable network catalog. */
const KEY=/^@(fontsource|fontsource-variable)\/([a-z0-9]+(?:-[a-z0-9]+)*)@(\d+\.\d+\.\d+)$/;
const ID=/^online:([sv]):([a-z0-9]+(?:-[a-z0-9]+)*):(\d+\.\d+\.\d+)$/;
export function installedFontId(key:string):string{
  const m=KEY.exec(key);
  if(!m||m[2]!.length>100||m[3]!.length>24)throw Error('無效固定版本字體 ID');
  return 'online:'+(m[1]==='fontsource-variable'?'v':'s')+':'+m[2]+':'+m[3];
}
export function onlinePackageKey(id:unknown):string|undefined{
  const m=typeof id==='string'?ID.exec(id):null;
  if(!m||m[2]!.length>100||m[3]!.length>24)return undefined;
  return '@fontsource'+(m[1]==='v'?'-variable':'')+'/'+m[2]+'@'+m[3];
}
export const isOnlineFontId=(v:unknown):v is string=>!!onlinePackageKey(v);
export function onlineFamily(id:string):string{
  if(!isOnlineFontId(id))throw Error('無效固定版本字體 ID');
  return 'PSG Online '+id;
}
export function onlineIdFromFamily(family:string):string|undefined{
  const raw=family.startsWith('PSG Online ')?family.slice('PSG Online '.length):'';
  const [id,digest,integrity,...extra]=raw.split(' ');
  if(!isOnlineFontId(id))return undefined;
  if(digest===undefined)return id;
  return !extra.length&&/^[a-f0-9]{64}$/.test(digest)&&typeof integrity==='string'&&/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity)?id:undefined;
}
