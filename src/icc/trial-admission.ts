import staged from './international-candidates.json';
import digital from './evidence/international-proof-48365041643.json';
import fit from './evidence/international-fit-48367810338.json';
import output from './evidence/international-output-48370711817.json';
import {digitalAdmission} from './admission';

const hints:Readonly<Record<string,string>>={FOGRA27:'歷史條件：塗佈紙',FOGRA28:'歷史條件：輪轉塗佈紙',FOGRA29:'歷史條件：非塗佈紙',CRPC6:'北美塗佈紙',JCS2011:'日本單張紙膠印'};
export function trialEvidence(p:typeof staged.candidates[number]){
  if(!Object.hasOwn(hints,p.condition)||!digitalAdmission(p,digital.results.find(x=>x.condition===p.condition)))return null;
  if(!fit.complete||!fit.profiles.some(x=>x.condition===p.condition&&x.iccSha256===p.sha256&&x.metrics.count>0))return null;
  const rows=output.results.filter(x=>x.condition===p.condition);
  if(rows.length!==2||!['relative','perceptual'].every(i=>rows.some(x=>x.intent===i))||
    !rows.every(x=>x.iccSha256===p.sha256&&x.identifier===p.registeredCondition&&x.tamperedRejected===true&&/^[a-f0-9]{64}$/.test(x.pdfSha256)&&/^[a-f0-9]{64}$/.test(x.rasterSha256)))return null;
  return output.runId;
}
export const INTERNATIONAL_TRIAL_PROFILES=staged.candidates.filter(p=>trialEvidence(p)!==null).map(p=>({
  ...p,id:'psg-open-v1-'+p.condition.toLowerCase(),name:p.name+' '+p.tac+'% (Amethyst)',hint:hints[p.condition]!,validation:'experimental' as const
}));
export const isInternationalTrialId=(id:string)=>INTERNATIONAL_TRIAL_PROFILES.some(p=>p.id===id);
