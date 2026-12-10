import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { BUILTIN_PROFILES, builtinProfiles, loadProfile } from '../src/ui/icc';
import { prepareOpenOutputProfile } from '../src/icc/output-profile';
import { iccColorSpace, isIccProfile, outputCondition } from '../src/core/pdfx';
import { OPEN_ICC_PROFILES, selectedIcc } from '../src/icc/registry';
import { isPsgV2Id, PSG_V2_BUNDLED } from '../src/icc/open-v2';

const LEGACY = BUILTIN_PROFILES.filter(p => !isPsgV2Id(p.id));

describe('PSG Open Color Profiles candidates', () => {
  it('ships exactly the pinned CC0 CMYK profiles with matching digest and output condition', async () => {
    expect(builtinProfiles().map(p=>p.id)).toEqual(BUILTIN_PROFILES.map(p=>p.id));
    expect(readdirSync('src/icc').filter(p=>/\.icc$/i.test(p)).sort()).toEqual(OPEN_ICC_PROFILES.map(p=>p.file).sort());
    for (const p of LEGACY) {
      const bytes=readFileSync('src/icc/'+('registeredCondition' in p?'candidates/':'')+p.file);
      expect(bytes.length).toBe(p.size);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(p.sha256);
      expect(isIccProfile(bytes)).toBe(true);
      expect(iccColorSpace(bytes)).toBe('CMYK');
      expect(bytes.subarray(12,16).toString()).toBe('prtr');
      expect(bytes.includes(Buffer.from('CC0 1.0 Universal Public Domain Dedication'))).toBe(true);
      const verified=await prepareOpenOutputProfile(p.condition,new Uint8Array(bytes));
      expect(outputCondition(verified.name,verified.registeredCondition).id).toBe('registeredCondition' in p?p.registeredCondition:p.condition);
    }
  });
  it('does not silently substitute retired, missing or unspecified settings',async()=>{
    const list=builtinProfiles();
    expect(list).toHaveLength(9 + PSG_V2_BUNDLED.length);
    expect(list.filter(p => p.family === 'legacy')).toHaveLength(9);
    for(const condition of ['crpc1','crpc3','crpc5','tr003','tr006'])expect(await loadProfile('psg-open-v1-'+condition)).toBeNull();
    for(const id of ['', 'eci-PSOcoated_v3', 'missing'])expect(selectedIcc(list,id)).toBeNull();
    expect(await loadProfile('eci-PSOcoated_v3')).toBeNull();
    expect(selectedIcc(list,list[0]!.id)?.id).toBe(list[0]!.id);
    expect(list.every(p=>p.experimental)).toBe(true);
  });
});
