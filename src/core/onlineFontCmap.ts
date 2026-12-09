/** Targeted cmap lookup: no enumeration of attacker-controlled code point ranges.
 * A present range is not enough: glyph zero and out-of-range glyph IDs fail. */
const check=(v:unknown,msg:string)=>{if(!v)throw Error(msg)};
export function cmapGlyphLookup(cmap:Uint8Array,maxp:Uint8Array):(cp:number)=>number{
  const d=new DataView(cmap.buffer,cmap.byteOffset,cmap.byteLength);
  const m=new DataView(maxp.buffer,maxp.byteOffset,maxp.byteLength);
  check(d.byteLength>=4&&d.getUint16(0)===0&&m.byteLength>=6,'缺少有效 cmap 或 maxp');
  const glyphs=m.getUint16(4),n=d.getUint16(2);
  check(glyphs>0&&n>0&&n<=128&&4+n*8<=d.byteLength,'無效字形表');
  let best=-1,rank=-1;
  for(let i=0;i<n;i++){
    const p=4+i*8,pid=d.getUint16(p),eid=d.getUint16(p+2),off=d.getUint32(p+4);
    if(!(pid===0||(pid===3&&(eid===1||eid===10))))continue;
    check(off+2<=d.byteLength,'無效 cmap 位移');
    const format=d.getUint16(off),r=format===12?3:format===4?2:-1;
    if(r>rank){best=off;rank=r;}
  }
  check(best>=0,'沒有支援的 Unicode cmap');
  const format=d.getUint16(best);
  const lookup=(cp:number)=>{
    if(format===12){
      check(best+16<=d.byteLength,'無效 cmap 12');
      const len=d.getUint32(best+4),count=d.getUint32(best+12);
      check(len>=16&&best+len<=d.byteLength&&count<=(len-16)/12,'無效 cmap 12 長度');
      let lo=0,hi=count-1;
      while(lo<=hi){const mid=(lo+hi)>>>1,at=best+16+mid*12,a=d.getUint32(at),b=d.getUint32(at+4);if(cp<a)hi=mid-1;else if(cp>b)lo=mid+1;else return d.getUint32(at+8)+cp-a;}
      return 0;
    }
    if(cp>0xffff)return 0;
    check(best+16<=d.byteLength,'無效 cmap 4');
    const len=d.getUint16(best+2),segX2=d.getUint16(best+6);
    const ends=best+14,starts=ends+segX2+2,deltas=starts+segX2,offsets=deltas+segX2;
    check(segX2>0&&segX2%2===0&&offsets+segX2<=best+len&&best+len<=d.byteLength,'無效 cmap 4 長度');
    // Sorted endCode segments permit binary search, including sparse BMP slices.
    let lo=0,hi=segX2/2-1;
    while(lo<=hi){
      const i=(lo+hi)>>>1,at=i*2,end=d.getUint16(ends+at);
      if(cp>end){lo=i+1;continue;}
      if(i>0&&cp<=d.getUint16(ends+at-2)){hi=i-1;continue;}
      const start=d.getUint16(starts+at);
      if(cp<start||start===0xffff)return 0;
      const delta=d.getUint16(deltas+at),offset=d.getUint16(offsets+at);
      if(!offset)return (cp+delta)&0xffff;
      const pos=offsets+at+offset+(cp-start)*2;
      check(pos>=offsets+segX2&&pos+2<=best+len,'無效 cmap 4 字形位移');
      const gid=d.getUint16(pos);return gid?(gid+delta)&0xffff:0;
    }
    return 0;
  };
  return cp=>{if(!Number.isInteger(cp)||cp<0||cp>0x10ffff)return 0;const gid=lookup(cp);return gid>0&&gid<glyphs?gid:0;};
}
export function assertCmapCharacters(cmap:Uint8Array,maxp:Uint8Array,codes:number[]):void{
  check(codes.length>0&&codes.length<=128&&codes.every(c=>Number.isInteger(c)&&c>=0&&c<=0x10ffff),'無效字形查詢');
  const lookup=cmapGlyphLookup(cmap,maxp);
  for(const cp of codes)check(lookup(cp)>0,'實際字檔缺字：U+'+cp.toString(16).toUpperCase());
}
