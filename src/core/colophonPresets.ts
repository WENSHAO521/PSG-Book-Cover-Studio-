import { COLOPHON_MASTERS, colophonMasterOf, applyColophonMasterPreset, type ColophonMasterId, type ColophonMasterPreset } from './colophonMasters';
import { COLOPHON_LAYOUT_RANGE } from './extras';
import type { ColophonLayout } from './types';
import { COLOPHON_ALIGNMENTS, colophonAlignmentOf, type ColophonAlignment } from './colophonAlignment';

/** Local, reusable typography only. No manuscript or publication metadata. */
export interface SavedColophonPreset {
  id: string;
  name: string;
  master: ColophonMasterId;
  values: ColophonMasterPreset;
  rules: boolean;
  alignment?: ColophonAlignment;
  width: number;
  height: number;
  updatedAt: number;
}

export const COLOPHON_PRESET_NAME_MAX = 80;
const ranges = { ...COLOPHON_LAYOUT_RANGE, blockGap: [0,10], fieldGap: [0,5] } as const;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const within = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Strict allowlist: reject incomplete/invalid records, discard unknown fields. */
export function parseSavedColophonPreset(raw: unknown): SavedColophonPreset | undefined {
  if (!object(raw) || !object(raw.values) || typeof raw.id !== 'string' || !raw.id.trim() || raw.id.length > 128 ||
      typeof raw.name !== 'string' || !raw.name.trim() || raw.name.trim().length > COLOPHON_PRESET_NAME_MAX ||
      !COLOPHON_MASTERS.some(m => m.id === raw.master) || typeof raw.rules !== 'boolean' ||
      !within(raw.width,80,400) || !within(raw.height,100,500) || !within(raw.updatedAt,0,Number.MAX_SAFE_INTEGER)) return undefined;
  const values = {} as ColophonMasterPreset;
  for (const key of Object.keys(ranges) as (keyof ColophonMasterPreset)[]) {
    const [min,max] = ranges[key];
    const v = raw.values[key];
    if (!within(v,min,max)) return undefined;
    values[key] = v;
  }
  return { id: raw.id, name: raw.name.trim(), master: raw.master as ColophonMasterId, values, rules: raw.rules, width: raw.width, height: raw.height, updatedAt: raw.updatedAt,
    ...(COLOPHON_ALIGNMENTS.some(a=>a.id===raw.alignment) ? { alignment: colophonAlignmentOf(raw.alignment) } : {}) };
}

export function captureColophonPreset(layout: ColophonLayout, id: string, name: string, width: number, height: number, updatedAt = Date.now()): SavedColophonPreset {
  const values: ColophonMasterPreset = {
    fontSize: layout.fontSize, leading: layout.leading, paragraphGap: layout.paragraphGap,
    blockGap: layout.blockGap ?? layout.paragraphGap, fieldGap: layout.fieldGap ?? .15,
    marginTop: layout.marginTop, marginSide: layout.marginSide, marginBottom: layout.marginBottom,
  };
  const parsed = parseSavedColophonPreset({ id, name, master: colophonMasterOf(layout.master).id, values, rules: layout.rules, ...(layout.alignment ? {alignment:layout.alignment} : {}), width, height, updatedAt });
  if (!parsed) throw new Error('排印方案名稱或數值無效');
  return parsed;
}

/** Saved values are exact millimetres, not scaled automatically. */
export function colophonPresetFits(preset: SavedColophonPreset, width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width - 2 * preset.values.marginSide > 0 &&
    height - preset.values.marginTop - preset.values.marginBottom > 2;
}

export function applySavedColophonPreset(layout: ColophonLayout, preset: SavedColophonPreset): ColophonLayout {
  return { ...applyColophonMasterPreset(layout,preset.values), master: preset.master, rules: preset.rules, ...(preset.alignment ? {alignment:preset.alignment} : {}) };
}
