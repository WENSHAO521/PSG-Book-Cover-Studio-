import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** 已改用正文模板 3.0（design/interior/<id>/template.css）的母版。
 * 舊版 e2e 只檢查仍走舊樣式層的母版；3.0 的外觀由 design-interior.spec.ts 驗收。 */
const root = join(process.cwd(), 'design/interior');
export const REDESIGNED: ReadonlySet<string> = new Set(
  readdirSync(root).filter((d) => d.startsWith('psg-')).filter((d) => {
    try { return JSON.parse(readFileSync(join(root, d, 'meta.json'), 'utf8')).status === 'v3'; } catch { return false; }
  }),
);
export const legacy = (id: string) => !REDESIGNED.has(id);
