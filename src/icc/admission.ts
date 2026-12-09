/** Admission is deliberately separate from shipping. A digital pass is not press approval. */
type InkResult={limit:number;peak:number;violations:number};
type IntentResult={intent:string;tac:InkResult;maxK:InkResult;pureKTac:InkResult};
export type CandidateProof={condition:string;file:string;gitBlob:string;sha256:string;intents:IntentResult[]};
export type CandidateIdentity={condition:string;file:string;gitBlob:string;sha256:string|null;tac:number;maxK:number};
export function digitalAdmission(candidate:CandidateIdentity, proof:CandidateProof|undefined):boolean {
  if(!proof||!candidate.sha256||! /^[a-f0-9]{64}$/.test(candidate.sha256)||
    candidate.condition!==proof.condition||candidate.file!==proof.file||candidate.gitBlob!==proof.gitBlob||candidate.sha256!==proof.sha256||
    proof.intents.length!==2||!['relative','perceptual'].every(intent=>proof.intents.some(p=>p.intent===intent)))return false;
  const valid=(v:InkResult,limit:number,tolerance:number)=>v.limit===limit&&Number.isFinite(v.peak)&&v.peak>=0&&v.peak<=limit+tolerance+1e-9&&v.violations===0;
  return proof.intents.every(i=>valid(i.tac,candidate.tac,2*100/255)&&valid(i.maxK,candidate.maxK,0.5*100/255)&&valid(i.pureKTac,candidate.tac,2*100/255));
}
