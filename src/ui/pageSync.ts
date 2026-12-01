import { autoSpineValue } from '../core/geometry';
import type { Project } from '../core/types';

type Edit = (key: string, fn: (p: Project) => void) => void;

/** 把正文排出的頁數（已補成偶數）寫入該冊開本；開了自動書脊就順便重算書脊寬度。 */
export function writeVolumePages(edit: Edit, volume: number, pages: number) {
  edit(`volumes.${volume}.spec.pages`, (p) => {
    const s = p.volumes[volume]?.spec;
    if (!s) return;
    s.pages = pages;
    if (s.autoSpine) {
      const v = autoSpineValue(s);
      if (v !== null) s.spine = v;
    }
  });
}
