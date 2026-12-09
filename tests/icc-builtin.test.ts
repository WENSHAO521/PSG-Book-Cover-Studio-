import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { BUILTIN_PROFILES, builtinProfiles, loadProfile } from '../src/ui/icc';
import { iccColorSpace, isIccProfile, outputCondition } from '../src/core/pdfx';
import { selectedIcc } from '../src/icc/registry';

describe('PSG Open Color Profiles candidates', () => {
  it('ships exactly the pinned CC0 CMYK profiles with matching digest and output condition', () => {
    expect(builtinProfiles().map(p=>p.id)).toEqual(BUILTIN_PROFILES.map(p=>p.id));
    expect(readdirSync('src/icc').filter(p=>/\.icc$/i.test(p)).sort()).toEqual(BUILTIN_PROFILES.map(p=>p.file).sort());
    for (const p of BUILTIN_PROFILES) {
      const bytes=readFileSync('src/icc/'+p.file);
      expect(bytes.length).toBe(p.size);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(p.sha256);
      expect(isIccProfile(bytes)).toBe(true);
      expect(iccColorSpace(bytes)).toBe('CMYK');
      expect(bytes.subarray(12,16).toString()).toBe('prtr');
      expect(bytes.includes(Buffer.from('CC0 1.0 Universal Public Domain Dedication'))).toBe(true);
      expect(outputCondition(p.name).id).toBe(p.condition);
    }
  });
  it('does not silently substitute retired, missing or unspecified settings',async()=>{
    const list=builtinProfiles();
    for(const id of ['', 'eci-PSOcoated_v3', 'missing'])expect(selectedIcc(list,id)).toBeNull();
    expect(await loadProfile('eci-PSOcoated_v3')).toBeNull();
    expect(selectedIcc(list,list[0]!.id)?.id).toBe(list[0]!.id);
    expect(list.every(p=>p.experimental)).toBe(true);
  });
});
