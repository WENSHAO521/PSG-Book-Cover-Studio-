/** Digital diagnostics, not press certification. CIEDE2000 with kL=kC=kH=1. */
export type Lab = readonly [number, number, number];
const rad = (x:number) => x * Math.PI / 180;
const deg = (x:number) => x * 180 / Math.PI;
const hue = (a:number,b:number) => (a===0 && b===0) ? 0 : (deg(Math.atan2(b,a))+360)%360;
export function deltaE00(x:Lab,y:Lab):number {
  const [l1,a1,b1]=x, [l2,a2,b2]=y;
  const c=(Math.hypot(a1,b1)+Math.hypot(a2,b2))/2;
  const g=0.5*(1-Math.sqrt(c**7/(c**7+25**7)));
  const ap1=(1+g)*a1, ap2=(1+g)*a2;
  const c1=Math.hypot(ap1,b1), c2=Math.hypot(ap2,b2);
  const h1=hue(ap1,b1), h2=hue(ap2,b2);
  let dh=h2-h1;
  if(c1*c2===0) dh=0;
  else if(dh>180) dh-=360;
  else if(dh< -180) dh+=360;
  const dl=l2-l1, dc=c2-c1, dH=2*Math.sqrt(c1*c2)*Math.sin(rad(dh/2));
  const lm=(l1+l2)/2, cm=(c1+c2)/2;
  const hm=c1*c2===0 ? h1+h2 : Math.abs(h1-h2)<=180 ? (h1+h2)/2 :
    h1+h2<360 ? (h1+h2+360)/2 : (h1+h2-360)/2;
  const t=1-0.17*Math.cos(rad(hm-30))+0.24*Math.cos(rad(2*hm))+0.32*Math.cos(rad(3*hm+6))-0.20*Math.cos(rad(4*hm-63));
  const sl=1+0.015*(lm-50)**2/Math.sqrt(20+(lm-50)**2);
  const sc=1+0.045*cm, sh=1+0.015*cm*t;
  const rt=-2*Math.sqrt(cm**7/(cm**7+25**7))*Math.sin(rad(60*Math.exp(-(((hm-275)/25)**2))));
  return Math.sqrt(Math.max(0,(dl/sl)**2+(dc/sc)**2+(dH/sh)**2+rt*(dc/sc)*(dH/sh)));
}
export function proofSamples(): Uint8ClampedArray {
  const data:number[]=[];
  const levels=Array.from({length:17},(_,i)=>Math.round(i*255/16));
  for(const r of levels) for(const g of levels) for(const b of levels) data.push(r,g,b,255);
  // Full neutral ramp, white to black, appended in a known order.
  for(let gray=255;gray>=0;gray--) data.push(gray,gray,gray,255);
  return Uint8ClampedArray.from(data);
}
export const RGB_GRID_COUNT=17**3;
export function summarizeProof(cmyk:ArrayLike<number>, reference:ArrayLike<number>, predicted:ArrayLike<number>, tac:number,maxK:number) {
  const n=RGB_GRID_COUNT+256;
  if(cmyk.length!==n*4 || reference.length!==n*3 || predicted.length!==n*3) throw Error('Unexpected proof sample count');
  const errors:number[]=[];
  const neutral:{gray:number;cmyk:number[];kShare:number|null;lab:Lab;deltaE00:number}[]=[];
  let peakTac=0,peakK=0,tacViolations=0,kViolations=0;
  for(let i=0;i<n;i++){
    const ink=Array.from({length:4},(_,j)=>cmyk[i*4+j]!);
    if(ink.some(v=>!Number.isInteger(v)||v<0||v>255)) throw Error('Invalid CMYK sample');
    const total=ink.reduce((a,b)=>a+b,0);
    const coverage=total*100/255,k=ink[3]!*100/255;
    peakTac=Math.max(peakTac,coverage); peakK=Math.max(peakK,k);
    // Allow only the worst-case half-LSB rounding error in 8-bit channels.
    if(coverage>tac+2*100/255+1e-9) tacViolations++;
    if(k>maxK+0.5*100/255+1e-9) kViolations++;
    const lab=(a:ArrayLike<number>):Lab=>[a[i*3]!,a[i*3+1]!,a[i*3+2]!];
    const ref=lab(reference), out=lab(predicted);
    if([...ref,...out].some(v=>!Number.isFinite(v))) throw Error('Non-finite Lab sample');
    const de=deltaE00(ref,out); errors.push(de);
    if(i>=RGB_GRID_COUNT) neutral.push({gray:255-(i-RGB_GRID_COUNT),cmyk:ink.map(v=>v*100/255),kShare:total?ink[3]!/total:null,lab:out,deltaE00:de});
  }
  const sorted=[...errors].sort((a,b)=>a-b);
  return {sampleCount:n,gridCount:RGB_GRID_COUNT,neutralCount:neutral.length,
    tac:{limit:tac,peak:peakTac,violations:tacViolations},maxK:{limit:maxK,peak:peakK,violations:kViolations},
    deltaE00:{mean:errors.reduce((a,b)=>a+b,0)/n,p95:sorted[Math.ceil(n*.95)-1]!,max:sorted[n-1]!},
    neutral};
}
