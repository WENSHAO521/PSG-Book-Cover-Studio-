import {PSG_V2_BUNDLED} from './open-v2';
import {iccColorSpace,isIccProfile,type OutputProfile} from '../core/pdfx';

/**
 * PSG 自建描述檔：校驗 SHA-256 後才用。直接以 Fogra 數據構建者寫入該參考數據的代碼
 * （FOGRA39／51／52，Fogra 允許以此標示參考數據）；PSG 自有條件一律以描述檔名稱作 Custom 條件，不冒用登錄代碼。
 */
export async function preparePsgOutputProfile(id:string,bytes:Uint8Array):Promise<OutputProfile>{
  const p=PSG_V2_BUNDLED.find(x=>x.id===id);
  if(!p)throw Error('PSG ICC 未通過驗證或未打包：'+id);
  if(!isIccProfile(bytes)||iccColorSpace(bytes)!=='CMYK'||String.fromCharCode(...bytes.subarray(12,16))!=='prtr')
    throw Error('ICC 不是 CMYK 印刷設定檔：'+id);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes as BufferSource)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==p.sha256)throw Error('ICC 指紋不一致：'+id);
  return p.registeredCondition?{bytes,name:p.name,registeredCondition:p.registeredCondition}:{bytes,name:p.name};
}
