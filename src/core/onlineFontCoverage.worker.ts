import {auditOnlineCoverage,type CoverageRequest} from './onlineFontCoverage';
import type {MaterializedFont} from './onlineFontMaterialized';
const scope=self as unknown as {onmessage:((e:MessageEvent<{source:MaterializedFont;request:CoverageRequest}>)=>void)|null;postMessage:(v:{codes?:number[];error?:string})=>void};
scope.onmessage=e=>{void auditOnlineCoverage(e.data.source,e.data.request).then(codes=>scope.postMessage({codes}),err=>scope.postMessage({error:err instanceof Error?err.message:'EPUB 字形核查失敗'}));};
