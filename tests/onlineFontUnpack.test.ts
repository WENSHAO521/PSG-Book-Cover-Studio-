import {describe,it,expect} from 'vitest';
import {unpackTar,parsePackageFaces} from '../src/core/onlineFontUnpack';
function tar(name:string,type=48){
  const out=new Uint8Array(2048),enc=new TextEncoder();
  const put=(at:number,s:string)=>out.set(enc.encode(s),at);
  put(0,name);put(100,'0000644');put(108,'0000000');put(116,'0000000');put(124,'00000000001');put(136,'00000000000');put(148,'        ');out[156]=type;put(257,'ustar');put(263,'00');
  const sum=out.subarray(0,512).reduce((a,b)=>a+b,0);put(148,sum.toString(8).padStart(6,'0')+'\0 ');out[512]=65;
  return out;
}
describe('verified package unpacking',()=>{
  it('reads a plain package member and rejects traversal, symlinks and damaged headers',()=>{
    expect(unpackTar(tar('package/LICENSE')).get('LICENSE')?.[0]).toBe(65);
    expect(()=>unpackTar(tar('package/../evil'))).toThrow();
    expect(()=>unpackTar(tar('package/files/x.woff2',50))).toThrow();
    const broken=tar('package/LICENSE');broken[0]=88;expect(()=>unpackTar(broken)).toThrow(/checksum/);
  });
  it('accepts static and variable exact face descriptors, never remote paths',()=>{
    const css="@font-face {font-family:'Test Serif Variable';font-style:italic;font-weight:400 700;src:url(./files/test-serif-latin-wght-italic.woff2) format('woff2-variations');unicode-range:U+0000-00FF;}";
    expect(parsePackageFaces(css,'test-serif','Test Serif Variable','400 700','italic','variable')[0]?.file).toBe('files/test-serif-latin-wght-italic.woff2');
    expect(()=>parsePackageFaces(css,'test-serif','Test Serif Variable','400','italic','variable')).toThrow();
    expect(()=>parsePackageFaces(css.replace('./files/','https://evil.test/'),'test-serif','Test Serif Variable','400 700','italic','variable')).toThrow();
  });
});
