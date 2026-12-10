import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import manifest from '../src/icc/open-v2/manifest.json';
import { PSG_V2_BUNDLED, PSG_V2_PROFILES, PSG_PAPER_NAMES, PSG_REGION_NAMES, type PsgPaper, type PsgRegion } from '../src/icc/open-v2';
import { recommendIcc } from '../src/icc/recommend';
import { preparePsgOutputProfile } from '../src/icc/output-profile';
import { iccColorSpace, isIccProfile, outputCondition } from '../src/core/pdfx';
import { OPEN_ICC_PROFILES } from '../src/icc/registry';

const DIR = 'src/icc/open-v2/';
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

function tags(b: Buffer) {
  const n = b.readUInt32BE(128);
  return Array.from({ length: n }, (_, i) => {
    const o = 132 + 12 * i;
    return { sig: b.subarray(o, o + 4).toString('latin1'), off: b.readUInt32BE(o + 4), size: b.readUInt32BE(o + 8) };
  });
}
function text(b: Buffer, sig: string) {
  const t = tags(b).find(x => x.sig === sig);
  if (!t) return '';
  const d = b.subarray(t.off, t.off + t.size);
  const type = d.subarray(0, 4).toString('latin1');
  if (type === 'desc') return d.subarray(12, 12 + d.readUInt32BE(8) - 1).toString('latin1');
  if (type === 'text') return d.subarray(8).toString('latin1').replace(/\0+$/, '');
  if (type === 'mluc') return Buffer.from(d.subarray(d.readUInt32BE(24), d.readUInt32BE(24) + d.readUInt32BE(20))).swap16().toString('utf16le');
  return '';
}

/** 標準組織或商業協會的產品／商標名稱不得出現在描述檔名稱裡。FOGRAxx 只用來標示參考數據。 */
const BRANDS = /GRACoL|SWOP|Idealliance|Japan\s*Color|JapanColor|\bECI\b|\bPSO\b|ISO\s*Coated|ISOcoated|Adobe|Pantone|\bCompat\b/i;

describe('PSG Open Color Profiles 2.0', () => {
  it('ships exactly the manifest profiles, byte-identical to their recorded SHA-256', () => {
    const files = readdirSync(DIR).filter(f => f.endsWith('.icc')).sort();
    expect(files).toEqual(Object.values(manifest.profiles).map(p => p.file).sort());
    for (const p of Object.values(manifest.profiles)) {
      const b = readFileSync(DIR + p.file);
      expect(b.length).toBe(p.size);
      expect(sha(b)).toBe(p.sha256);
      expect(isIccProfile(b)).toBe(true);
      expect(iccColorSpace(b)).toBe('CMYK');
      expect(b.subarray(12, 16).toString()).toBe('prtr');
      expect(b.readUInt32BE(0)).toBe(b.length);
    }
  });

  it('marks every profile verified only with passing fit and ink-limit evidence', () => {
    expect(PSG_V2_PROFILES).toHaveLength(9);
    expect(PSG_V2_BUNDLED.map(p => p.id)).toEqual(PSG_V2_PROFILES.map(p => p.id));
    for (const p of PSG_V2_PROFILES) {
      expect(p.status).toBe('verified');
      expect(p.license).toBe('CC0-1.0');
      expect(p.fit.count).toBe(1617);
      expect(p.fit.mean).toBeLessThan(1);
      expect(p.ink.maxTac).toBeLessThanOrEqual(p.tac + 0.5);
      expect(p.ink.maxK).toBeLessThanOrEqual(p.maxK + 0.5);
    }
  });

  it('uses PSG names, CC0 copyright and no embedded characterization data', () => {
    for (const p of PSG_V2_PROFILES) {
      const b = readFileSync(DIR + p.file);
      expect(text(b, 'desc')).toBe(p.name);
      expect(p.name).toMatch(/^PSG /);
      expect(p.name).not.toMatch(BRANDS);
      expect(p.label).not.toMatch(BRANDS);
      expect(text(b, 'cprt')).toMatch(/^CC0 1\.0 Universal\. Built by Panorama Scholarly Group \(PSG\)/);
      expect(text(b, 'cprt')).toMatch(/Not certified or endorsed/);
      expect(tags(b).map(t => t.sig)).not.toEqual(expect.arrayContaining(['targ']));
      expect(tags(b).some(t => ['targ', 'DevD', 'CIED'].includes(t.sig))).toBe(false);
    }
  });

  it('keeps the Micro profile under 20 KB', () => {
    const micro = PSG_V2_PROFILES.find(p => p.id === 'psg-v2-micro')!;
    expect(micro.size).toBeLessThan(20 * 1024);
    expect(micro.paper).toBe('screen');
  });

  it('writes registered identifiers only for profiles built directly from Fogra data', async () => {
    for (const p of PSG_V2_BUNDLED) {
      const out = await preparePsgOutputProfile(p.id, new Uint8Array(readFileSync(DIR + p.file)));
      const cond = outputCondition(out.name, out.registeredCondition);
      if (p.registeredCondition) expect(cond).toMatchObject({ id: p.registeredCondition, registered: true });
      else expect(cond).toMatchObject({ id: 'Custom', registered: false, info: p.name });
    }
    const bad = new Uint8Array(readFileSync(DIR + PSG_V2_BUNDLED[0]!.file));
    bad[200] = (bad[200] ?? 0) ^ 1;
    await expect(preparePsgOutputProfile(PSG_V2_BUNDLED[0]!.id, bad)).rejects.toThrow('指紋');
    await expect(preparePsgOutputProfile('psg-v2-missing', bad)).rejects.toThrow();
  });

  it('recommends a verified profile for every region and paper', () => {
    for (const region of Object.keys(PSG_REGION_NAMES) as PsgRegion[]) {
      for (const paper of (Object.keys(PSG_PAPER_NAMES) as PsgPaper[]).filter(p => p !== 'screen')) {
        for (const usage of ['cover', 'interior'] as const) {
          const list = recommendIcc(region, paper, usage);
          expect(list.length, `${region}/${paper}`).toBeGreaterThan(0);
          expect(list.every(r => r.profile.status === 'verified' && r.profile.paper !== 'screen')).toBe(true);
        }
      }
      expect(recommendIcc(region, 'coated', 'ebook').map(r => r.profile.id)).toEqual(['psg-v2-micro']);
    }
    expect(recommendIcc('JP', 'uncoated', 'interior')[0]).toMatchObject({ level: 'primary', profile: { id: 'psg-v2-jp-uncoated', tac: 260 } });
    expect(recommendIcc('NA', 'lwc', 'cover')[0]!.profile).toMatchObject({ id: 'psg-v2-na-publication', tac: 280 });
    const cn = recommendIcc('CN', 'uncoated', 'interior')[0]!;
    expect(cn.profile).toMatchObject({ id: 'psg-v2-eu-uncoated', tac: 270 });
    expect(cn.reason).toContain('GB/T 17934.2');
    expect(recommendIcc('EU', 'lwc', 'cover')[0]!.level).toBe('alternative');
  });

  it('keeps legacy Amethyst IDs available so existing books do not change separations', () => {
    expect(OPEN_ICC_PROFILES.map(p => p.id)).toContain('psg-open-v1-fogra51');
    expect(PSG_V2_PROFILES.some(p => (p.id as string).startsWith('psg-open-v1-'))).toBe(false);
  });
});
