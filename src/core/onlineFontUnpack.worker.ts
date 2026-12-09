import {checkArchiveBytes,type StagedArchive} from './onlineFontArchive';
import {gunzipPackage,unpackTar,buildPackageManifest,type PackageManifest} from './onlineFontUnpack';
const scope=self as unknown as {onmessage:((e:MessageEvent<StagedArchive>)=>void)|null;postMessage:(v:{manifest?:PackageManifest;error?:string})=>void};
scope.onmessage=e=>{void(async()=>{
  try{
    const entry=e.data;
    await checkArchiveBytes(entry.archive,entry.integrity);
    const manifest=await buildPackageManifest(entry,unpackTar(await gunzipPackage(entry.archive)));
    scope.postMessage({manifest});
  }catch(e){scope.postMessage({error:e instanceof Error?e.message:'解包驗證失敗'});}
})();};
