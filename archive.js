// ZIP32 store mode, UTF-8 names. Each item is a self-contained export.
const encoder=new TextEncoder();
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let k=0;k<8;k++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i>>>0;
});
function crc32(bytes){
  let crc=0xffffffff;
  for(const byte of bytes)crc=(crc>>>8)^crcTable[(crc^byte)&255];
  return (crc^0xffffffff)>>>0;
}
export function zip(entries){
  const files=[],directory=[];
  let offset=0,size=0;
  const header=n=>{const bytes=new Uint8Array(n);return [bytes,new DataView(bytes.buffer)];};
  for(const [name,text] of entries){
    const path=encoder.encode(name), data=encoder.encode(text), crc=crc32(data);
    const [local,l]=header(30);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,2048,true);
    l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);
    l.setUint32(22,data.length,true);l.setUint16(26,path.length,true);
    const [entry,e]=header(46);
    e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);
    e.setUint16(8,2048,true);e.setUint16(14,33,true);e.setUint32(16,crc,true);
    e.setUint32(20,data.length,true);e.setUint32(24,data.length,true);
    e.setUint16(28,path.length,true);e.setUint32(42,offset,true);
    files.push(local,path,data);directory.push(entry,path);
    offset+=local.length+path.length+data.length;size+=entry.length+path.length;
  }
  const [end,z]=header(22);
  z.setUint32(0,0x06054b50,true);z.setUint16(8,entries.length,true);
  z.setUint16(10,entries.length,true);z.setUint32(12,size,true);z.setUint32(16,offset,true);
  return new Blob([...files,...directory,end],{type:'application/zip'});
}
