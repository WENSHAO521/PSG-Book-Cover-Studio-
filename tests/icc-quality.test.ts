import {deltaE00,proofSamples,RGB_GRID_COUNT,summarizeProof} from '../src/icc/quality';
describe('ICC digital proof metrics',()=>{
  it('matches published Sharma/Wu/Dalal CIEDE2000 reference pairs',()=>{
    expect(deltaE00([50,2.6772,-79.7751],[50,0,-82.7485])).toBeCloseTo(2.0425,4);
    expect(deltaE00([50,3.1571,-77.2803],[50,0,-82.7485])).toBeCloseTo(2.8615,4);
    expect(deltaE00([50,0,0],[50,-1,2])).toBeCloseTo(2.3669,4);
    expect(deltaE00([50,0,0],[50,0,0])).toBe(0);
    expect(deltaE00([50,-1,2],[50,0,0])).toBeCloseTo(2.3669,4);
  });
  it('covers a 17-cubed grid and every neutral level',()=>{
    const samples=proofSamples();
    expect(samples.length).toBe((RGB_GRID_COUNT+256)*4);
    expect(Array.from(samples.slice(RGB_GRID_COUNT*4,RGB_GRID_COUNT*4+4))).toEqual([255,255,255,255]);
    expect(Array.from(samples.slice(-4))).toEqual([0,0,0,255]);
  });
  it('counts excess ink and rejects malformed diagnostics',()=>{
    const n=RGB_GRID_COUNT+256, cmyk=new Uint8Array(n*4), lab=new Float32Array(n*3);
    cmyk.set([255,255,255,255]);
    const proof=summarizeProof(cmyk,lab,lab,300,96);
    expect(proof.tac).toEqual({limit:300,peak:400,violations:1});
    expect(proof.maxK).toEqual({limit:96,peak:100,violations:1});
    expect(proof.deltaE00.max).toBe(0);
    expect(proof.neutral[0]?.kShare).toBeNull();
    expect(()=>summarizeProof(cmyk.subarray(1),lab,lab,300,96)).toThrow();
    lab[0]=NaN;
    expect(()=>summarizeProof(cmyk,lab,lab,300,96)).toThrow();
  });
});
