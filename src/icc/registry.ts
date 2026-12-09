/** PSG Open Color Profiles 1.0 — pinned, unmodified Amethyst candidates.
 * Upstream explicitly labels these profiles experimental. No press approval implied.
 * Source generation script and full CC0 license are recorded in this directory.
 */
export const OPEN_ICC_SOURCE_REVISION = '5a36861414d0b634d6f7a1d34ffa4dd2a895a92e';
export const OPEN_ICC_PROFILES = [
  {
    "id": "psg-open-v1-fogra51",
    "file": "PSOcoated_v3_300_mth.icc",
    "name": "PSO Coated v3 300% (Amethyst)",
    "condition": "FOGRA51",
    "hint": "高級塗佈紙",
    "size": 2730940,
    "sha256": "5eaa361c344838cb6c46643c2be12cf844c6e9f9af3abc25e8146fce0e83e5b5",
    "gitBlob": "f6aa55d004387c4fc2788c428454bef2b847baf7",
    "maxK": 96,
    "tac": 300,
    "license": "CC0-1.0",
    "validation": "experimental",
    "source": "https://github.com/pmjdebruijn/amethyst-cmyk-icc-profiles/blob/5a36861414d0b634d6f7a1d34ffa4dd2a895a92e/PSOcoated_v3_300_mth.icc"
  },
  {
    "id": "psg-open-v1-fogra52",
    "file": "PSOuncoated_v3_300_mth.icc",
    "name": "PSO Uncoated v3 300% (Amethyst)",
    "condition": "FOGRA52",
    "hint": "非塗佈膠版紙",
    "size": 2730944,
    "sha256": "4fd42bd1d3f6740119273b74c747d42337c2bea9b30c8429d946edbaed471ddc",
    "gitBlob": "6d70696e45154587bebaf7d341c0ecd2e3e1daf6",
    "maxK": 96,
    "tac": 300,
    "license": "CC0-1.0",
    "validation": "experimental",
    "source": "https://github.com/pmjdebruijn/amethyst-cmyk-icc-profiles/blob/5a36861414d0b634d6f7a1d34ffa4dd2a895a92e/PSOuncoated_v3_300_mth.icc"
  },
  {
    "id": "psg-open-v1-fogra39",
    "file": "ISOcoated_v2_300_mth.icc",
    "name": "ISO Coated v2 300% (Amethyst)",
    "condition": "FOGRA39",
    "hint": "傳統塗佈紙",
    "size": 2730940,
    "sha256": "334dbaf67dee77bb9adee00f649f40f162e15c9bd614e7fa7cfb9bd030d874f4",
    "gitBlob": "99c50542cc56ae9a2b7f34941bfb4644f8dc8485",
    "maxK": 98,
    "tac": 300,
    "license": "CC0-1.0",
    "validation": "experimental",
    "source": "https://github.com/pmjdebruijn/amethyst-cmyk-icc-profiles/blob/5a36861414d0b634d6f7a1d34ffa4dd2a895a92e/ISOcoated_v2_300_mth.icc"
  },
  {
    "id": "psg-open-v1-fogra47",
    "file": "PSOuncoated_ISO12647_300_mth.icc",
    "name": "PSO Uncoated ISO12647 300% (Amethyst)",
    "condition": "FOGRA47",
    "hint": "傳統白色非塗佈紙",
    "size": 2730948,
    "sha256": "bc17051bc07803ac06c01b3442226d6347329577d7b20845bc1b791a8449b49c",
    "gitBlob": "32c3ad7dffe54ba4615f18b6efb0f0a237097df3",
    "maxK": 98,
    "tac": 300,
    "license": "CC0-1.0",
    "validation": "experimental",
    "source": "https://github.com/pmjdebruijn/amethyst-cmyk-icc-profiles/blob/5a36861414d0b634d6f7a1d34ffa4dd2a895a92e/PSOuncoated_ISO12647_300_mth.icc"
  }
] as const;
export const isBuiltinIccId = (id: string) => OPEN_ICC_PROFILES.some(p => p.id === id);
export const isRetiredIccId = (id: string) => id.startsWith('eci-');
/** Never silently select a replacement when a profile is retired or unavailable. */
export function selectedIcc<T extends {id:string}>(profiles: readonly T[], id:string): T | null {
  return profiles.find(p=>p.id===id) ?? null;
}
