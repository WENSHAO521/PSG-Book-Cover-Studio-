import { test, expect } from '@playwright/test';
import { brotliCompressSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

test('replacement decoder: byte equality, strict limits, actual WOFF2 and repeated init', async ({page})=>{
  test.setTimeout(120_000);
  const bytes=Buffer.from(Array.from({length:150000},(_,i)=>(i*13+i%17)&255));
  const compressed=Array.from(brotliCompressSync(bytes));
  const font=Array.from(readFileSync('node_modules/@fontsource-variable/literata/files/literata-latin-opsz-normal.woff2'));
  await page.goto('/#/');
  const result=await page.evaluate(async ({compressed,font,expected})=>{
    const path='/src/core/fontParse.ts';
    const api=await import(/* @vite-ignore */ path);
    const [a,b]=await Promise.all([api.loadBrotli(),api.loadBrotli()]);
    const data=new Uint8Array(compressed);
    const out=a(data,expected.length);
    const rejects=(input:Uint8Array,size:number)=>{try{a(input,size);return false}catch{return true}};
    const metadata=await api.parseFont(new Uint8Array(font).buffer);
    return {sameLoader:a===b,exact:out.length===expected.length&&out.every((x:number,i:number)=>x===expected[i]),short:rejects(data,expected.length-1),long:rejects(data,expected.length+1),truncated:rejects(data.subarray(0,data.length-1),expected.length),trailing:rejects(new Uint8Array([...data,0]),expected.length),cap:rejects(data,128*1024*1024+1),family:metadata.family,axes:metadata.axes?.map((x:{tag:string})=>x.tag).sort()};
  },{compressed,font,expected:Array.from(bytes)});
  expect(result).toEqual({sameLoader:true,exact:true,short:true,long:true,truncated:true,trailing:true,cap:true,family:expect.stringMatching(/Literata/),axes:['opsz','wght']});
});
