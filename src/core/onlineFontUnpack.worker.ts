import {checkArchiveBytes,validAdmission,type StagedArchive} from './onlineFontArchive';
import {gunzipPackage,unpackTar,buildPackageManifest,type PackageManifest} from './onlineFontUnpack';
import {admitPackage,manifestDigest,type AdmissionRecord} from './onlineFontAdmission';
import type {MaterializedAsset} from './onlineFontMaterialized';
type Reply={manifest?:PackageManifest;admission?:AdmissionRecord;assets?:MaterializedAsset[];error?:string};
const scope=self as unknown as {onmessage:((e:MessageEvent<{entry:StagedArchive;admit:boolean;materialize?:boolean}>)=>void)|null;postMessage:(v:Reply,transfer?:Transferable[])=>void};
scope.onmessage=e=>{void(async()=>{
  try{
    const {entry,admit,materialize}=e.data;
    await checkArchiveBytes(entry.archive,entry.integrity);
    const files=unpackTar(await gunzipPackage(entry.archive));
    const manifest=await buildPackageManifest(entry,files);
    if(materialize){
      const pin=entry.admission;
      if(!pin||!validAdmission(entry,pin)||pin.assetCount!==manifest.assets.length||pin.manifestSha256!==await manifestDigest(manifest))throw Error('固定版本資源清單不符，拒絕還原');
      const assets=manifest.assets.map(a=>{
        const source=files.get(a.file);if(!source)throw Error('缺少固定字檔：'+a.file);
        const data=new ArrayBuffer(source.byteLength);new Uint8Array(data).set(source);
        return {file:a.file,data};
      });
      scope.postMessage({manifest,admission:pin,assets},assets.map(a=>a.data));
      return;
    }
    const admission=admit?await admitPackage(manifest,files):undefined;
    scope.postMessage({manifest,admission});
  }catch(e){scope.postMessage({error:e instanceof Error?e.message:'解包驗證失敗'});}
})();};
