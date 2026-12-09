import {trialEvidence} from './trial-admission';
import {OPEN_ICC_PROFILES} from './registry';
import {digitalAdmission,type CandidateProof} from './admission';
import staged from './international-candidates.json';
import digital from './evidence/digital-proof-48361941699.json';
import internationalDigital from './evidence/international-proof-48365041643.json';
import fograFit from './evidence/fogra-fit-48363669577.json';
import internationalFit from './evidence/international-fit-48367810338.json';

export type ColorRegion='Europe'|'North America'|'Japan';
export type ColorStatus='fit-recorded'|'digital-only'|'ink-limit-failed'|'unverified';
export type ColorCatalogEntry={
  condition:string;name:string;region:ColorRegion;file:string;sha256:string;license:string;
  tac:number;maxK:number;source:string;status:ColorStatus;availableForTrial:boolean;
  digitalRun:number|null;outputRun?:number|null;fit:{count:number;mean:number;p95:number;max:number;run:number}|null;
};
export const REGION_NAMES:Record<ColorRegion,string>={Europe:'歐洲','North America':'北美',Japan:'日本'};
export const STATUS_NAMES:Record<ColorStatus,string>={'fit-recorded':'數位分色及擬合已完成','digital-only':'數位分色通過，待擬合','ink-limit-failed':'墨量超限，暫不准入','unverified':'證據不足，暫不准入'};

function fitFor(condition:string,sha256:string){
  for(const report of [fograFit,internationalFit]){
    const p=report.profiles.find(x=>x.condition===condition&&x.iccSha256===sha256);
    if(p&&Number.isInteger(p.metrics.count)&&p.metrics.count>0&&[p.metrics.mean,p.metrics.p95,p.metrics.max].every(x=>Number.isFinite(x)&&x>=0))
      return {count:p.metrics.count,mean:p.metrics.mean,p95:p.metrics.p95,max:p.metrics.max,run:report.runId};
  }
  return null;
}
export function colorCatalog():ColorCatalogEntry[]{
  const builtins:ColorCatalogEntry[]=OPEN_ICC_PROFILES.map(p=>{
    const rows=digital.results.filter(x=>x.condition===p.condition);
    const passed=rows.length===2&&['relative','perceptual'].every(intent=>rows.some(x=>x.intent===intent))&&rows.every(x=>x.raw.tac.violations===0&&x.raw.maxK.violations===0&&x.pureK.tac.violations===0);
    const fit=fitFor(p.condition,p.sha256);
    return {...p,region:'Europe',availableForTrial:true,status:passed?(fit?'fit-recorded':'digital-only'):'unverified',digitalRun:passed?digital.runId:null,fit};
  });
  const candidates:ColorCatalogEntry[]=staged.candidates.map(p=>{
    const proof:CandidateProof|undefined=internationalDigital.results.find(x=>x.condition===p.condition);
    const passed=digitalAdmission(p,proof);
    const fit=fitFor(p.condition,p.sha256);
    const failed=!!proof&&proof.sha256===p.sha256&&proof.intents.some(i=>i.tac.violations>0||i.maxK.violations>0||i.pureKTac.violations>0);
    if(!Object.hasOwn(REGION_NAMES,p.region))throw Error('Unknown ICC region');
    return {...p,region:p.region as ColorRegion,availableForTrial:passed&&!!fit&&trialEvidence(p)!==null,outputRun:trialEvidence(p),status:passed?(fit?'fit-recorded':'digital-only'):failed?'ink-limit-failed':'unverified',digitalRun:proof?.sha256===p.sha256?internationalDigital.runId:null,fit};
  });
  return [...builtins,...candidates];
}
