import {checkArchiveBytes,type StagedArchive} from './onlineFontArchive';
import {gunzipPackage,unpackTar,buildPackageManifest,type PackageManifest} from './onlineFontUnpack';
import {admitPackage,type AdmissionRecord} from './onlineFontAdmission';
const scope=self as unknown as {onmessage:((e:MessageEvent<{entry:StagedArchive;admit:boolean}>)=>void)|null;postMessage:(v:{manifest?:PackageManifest;admission?:AdmissionRecord;error?:string})=>void};
scope.onmessage=e=>{void(async()=>{
  try{
    const {entry,admit}=e.data;
    await checkArchiveBytes(entry.archive,entry.integrity);
    const files=unpackTar(await gunzipPackage(entry.archive));
    const manifest=await buildPackageManifest(entry,files);
    const admission=admit?await admitPackage(manifest,files):undefined;
    scope.postMessage({manifest,admission});
  }catch(e){scope.postMessage({error:e instanceof Error?e.message:'解包驗證失敗'});}
})();};
