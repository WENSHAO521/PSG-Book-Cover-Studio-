import {colorCatalog} from './catalog';
import {iccColorSpace,isIccProfile,type OutputProfile} from '../core/pdfx';

/** Only pinned profiles with both digital and fit evidence are eligible for this diagnostic path. */
const identifiers:Readonly<Record<string,string>>={
  FOGRA51:'FOGRA51',FOGRA52:'FOGRA52',FOGRA39:'FOGRA39',FOGRA47:'FOGRA47',
  FOGRA27:'FOGRA27',FOGRA28:'FOGRA28',FOGRA29:'FOGRA29',
  CRPC6:'CGATS21-2-CRPC6',JCS2011:'JCS2011',
};
/** This verifies an output profile, not permission to expose a staged profile in the UI. */
export async function prepareOpenOutputProfile(condition:string,bytes:Uint8Array):Promise<OutputProfile>{
  const p=colorCatalog().find(x=>x.condition===condition);
  const identifier=Object.hasOwn(identifiers,condition)?identifiers[condition]:undefined;
  if(!p||p.status!=='fit-recorded'||!p.fit||!identifier)throw Error('ICC 尚未完成數位及擬合驗收：'+condition);
  if(!isIccProfile(bytes)||iccColorSpace(bytes)!=='CMYK'||String.fromCharCode(...bytes.subarray(12,16))!=='prtr')
    throw Error('ICC 不是 CMYK 印刷設定檔：'+condition);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes as BufferSource)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==p.sha256)throw Error('ICC 指紋不一致：'+condition);
  return {bytes,name:p.name,registeredCondition:identifier};
}
