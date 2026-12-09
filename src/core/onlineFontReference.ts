/** Book references carry both package version and content identity. */
import {isOnlineFontId,onlinePackageKey,onlineFamily} from './onlineFontIdentity';
import type {ArchiveSpec} from './onlineFontArchive';
import type {AdmissionRecord} from './onlineFontAdmission';
export interface OnlineFontPin {integrity:string;manifestSha256:string}
export function parseOnlineFontPin(raw:unknown):OnlineFontPin|undefined{
  if(!raw||typeof raw!=='object')return undefined;
  const r=raw as Record<string,unknown>;
  if(typeof r.integrity!=='string'||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(r.integrity)||typeof r.manifestSha256!=='string'||!/^[a-f0-9]{64}$/.test(r.manifestSha256))return undefined;
  return {integrity:r.integrity,manifestSha256:r.manifestSha256};
}
export function matchesOnlinePin(id:string,pin:OnlineFontPin,record:AdmissionRecord|undefined):boolean{
  return !!record&&isOnlineFontId(id)&&!!parseOnlineFontPin(pin)&&record.id===id&&record.integrity===pin.integrity&&record.manifestSha256===pin.manifestSha256;
}
export function specFromOnlineId(id:string):ArchiveSpec{
  if(!onlinePackageKey(id))throw Error('無效固定版本字體 ID');
  const [,kind,family,version]=id.split(':');
  return {id:family!,kind:kind==='v'?'variable':'static',version:version!};
}

/** CSS identity is content-bound, so another installation of the same version cannot satisfy a book reference. */
export function pinnedBookFamily(id:string,pin:OnlineFontPin|undefined):string|undefined{
  const valid=parseOnlineFontPin(pin);
  return valid&&isOnlineFontId(id)?onlineFamily(id)+' '+valid.manifestSha256+' '+valid.integrity:undefined;
}

/** Decode the exact persisted role family; unpinned runtime aliases are not book references. */
export function parsePinnedBookFamily(raw:unknown):{font:string;onlinePin:OnlineFontPin}|undefined{
  if(typeof raw!=='string'||!raw.startsWith('PSG Online '))return undefined;
  const [font,manifestSha256,integrity,...extra]=raw.slice('PSG Online '.length).split(' ');
  const onlinePin=parseOnlineFontPin({manifestSha256,integrity});
  if(extra.length||!isOnlineFontId(font)||!onlinePin||pinnedBookFamily(font,onlinePin)!==raw)return undefined;
  return {font,onlinePin};
}
