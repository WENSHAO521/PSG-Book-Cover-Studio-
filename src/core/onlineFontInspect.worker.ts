import {readTables,sniffFormat} from './fontParse';
import {assertCmapCharacters} from './onlineFontCmap';
const scope=self as unknown as {onmessage:((e:MessageEvent<{bytes:ArrayBuffer;codes:number[]}>)=>void)|null;postMessage:(v:{ok:boolean;error?:string})=>void};
scope.onmessage=e=>{
  void (async()=>{
    try{
      const {bytes,codes}=e.data;
      if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>1_000_000||sniffFormat(bytes)!=='woff2')throw Error('無效字體資源');
      const tables=await readTables(bytes,undefined,8_000_000);
      const cmap=tables.get('cmap'),maxp=tables.get('maxp'),os2=tables.get('OS/2');
      if(!cmap||!maxp||!os2||os2.byteLength<10)throw Error('缺少字形或內嵌權限表');
      const flags=new DataView(os2.buffer,os2.byteOffset,os2.byteLength).getUint16(8);
      if(flags&0x0302)throw Error('字檔內嵌或子集化標記不符合試看准入條件');
      assertCmapCharacters(cmap,maxp,codes);
      scope.postMessage({ok:true});
    }catch(e){scope.postMessage({ok:false,error:e instanceof Error?e.message:'字形驗證失敗'});}
  })();
};
