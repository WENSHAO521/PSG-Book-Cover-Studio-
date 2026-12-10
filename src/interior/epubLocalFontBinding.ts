import type {EpubFontReview} from './epubFontProvenance';

export interface InstalledFontCatalog {
  schemaVersion:1;
  status:'installed-fontsource-review-only';
  releaseReady:false;distributionApproved:false;lockfileSha256:string;
  rejectedFiles:{packageName:string;version:string;path:string;bytes:number;sha256:string;headerHex:string;reason:string;deliveryApproved:false;referencedByPackageCss:string[]}[];
  packages:{name:string;version:string;integrity:string;license:string;noticeSha256:string;noticeBytes:number;files:{path:string;bytes:number;sha256:string}[]}[];
}
const HEX=/^[a-f0-9]{64}$/;
function need(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg);}
/** Catalog must originate from the independently verified installation, not the EPUB.
 * The expected lock hash is supplied by the reviewer from the target build. */
export function bindLocalFontSources(review:EpubFontReview,catalog:InstalledFontCatalog,expectedLockSha256:string){
  need(catalog.schemaVersion===1&&catalog.status==='installed-fontsource-review-only'&&catalog.releaseReady===false&&catalog.distributionApproved===false,'Unexpected catalog identity');
  need(HEX.test(expectedLockSha256)&&catalog.lockfileSha256===expectedLockSha256,'Lock identity mismatch');
  need(review.releaseReady===false&&review.distributionApproved===false,'Not review evidence');
  const packages=new Map(catalog.packages.map(p=>[p.name,p]));
  need(packages.size===catalog.packages.length,'Duplicate package identity');
  const notices=new Map(review.notices.map(n=>[n.path,n]));
  const rows=[];
  for(const a of review.assets)for(const s of a.sources){
    if(s.kind!=='served-local')continue;
    const p=packages.get(s.packageName);
    need(p&&p.license==='OFL-1.1'&&/^\d+\.\d+\.\d+$/.test(p.version)&&/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity),'Missing locked source package: '+s.packageName);
    const n=notices.get('META-INF/psg-font-licenses/'+s.noticeName);
    need(n&&n.sha256===s.noticeSha256&&n.sha256===p.noticeSha256&&n.bytes===p.noticeBytes,'Original local notice mismatch: '+s.packageName);
    const matches=p.files.filter(f=>f.sha256===a.sha256&&f.bytes===a.bytes).map(f=>f.path).sort();
    need(matches.length>0&&matches.every(f=>/^files\/[a-zA-Z0-9_.-]+\.woff2$/.test(f)||(/^chiron-(?:hei|sung)-hk-webfont-truetype$/.test(p.name)&&/^woff2\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.woff2$/.test(f))),'Original local font mismatch: '+s.packageName);
    rows.push({path:a.path,family:s.family,servedPath:s.sourcePath,packageName:p.name,version:p.version,integrity:p.integrity,
      sourceCandidates:matches,sha256:a.sha256,noticeSha256:n.sha256,noticePath:n.path,
      exactByteMatch:true,uniqueSourcePath:matches.length===1,deliveryApproved:false});
  }
  return {schemaVersion:1,status:'local-epub-font-binding-review-only',releaseReady:false,distributionApproved:false,
    lockfileSha256:expectedLockSha256,rows,limitations:['Exact byte match within declared package, not historical origin or publisher signature.',
      'Multiple identical source paths remain explicit. Does not establish rights or production authorization.']};
}
