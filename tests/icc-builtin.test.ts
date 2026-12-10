import { readdirSync } from 'node:fs';
import { BUILTIN_PROFILES, builtinProfiles, loadProfile } from '../src/ui/icc';
import { isRetiredIccId, selectedIcc } from '../src/icc/registry';
import { PSG_V2_BUNDLED } from '../src/icc/open-v2';

describe('built-in ICC profiles', () => {
  it('ships only the PSG 2.0 self-built profiles', () => {
    expect(builtinProfiles().map(p => p.id)).toEqual(BUILTIN_PROFILES.map(p => p.id));
    expect(builtinProfiles().map(p => p.id)).toEqual(PSG_V2_BUNDLED.map(p => p.id));
    expect(readdirSync('src/icc').filter(p => /\.(icc|icm)$/i.test(p))).toEqual([]);
    expect(readdirSync('src/icc')).not.toContain('candidates');
  });
  it('does not silently substitute retired, missing or unspecified settings', async () => {
    const list = builtinProfiles();
    for (const id of ['psg-open-v1-fogra51', 'psg-open-v1-jcs2011', 'eci-PSOcoated_v3']) {
      expect(isRetiredIccId(id)).toBe(true);
      expect(selectedIcc(list, id)).toBeNull();
      expect(await loadProfile(id)).toBeNull();
    }
    for (const id of ['', 'missing']) expect(selectedIcc(list, id)).toBeNull();
    expect(selectedIcc(list, list[0]!.id)?.id).toBe(list[0]!.id);
    expect(list.every(p => p.experimental && p.builtin)).toBe(true);
  });
});
