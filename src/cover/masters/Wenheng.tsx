import { useMemo } from 'react';
import { DEFAULT_HARDCOVER } from '../../core/hardcover';
import { bookOf, createProject, createVolume, uid } from '../../core/project';
import type { Project } from '../../core/types';
import { MasterCover } from '../engine/MasterCover';
import type { PresetId } from './content';
import { presetText } from './content';
import type { Geo } from './types';

/**
 * 01 文衡：經 MasterCover 交給正式程式的 Jacket 元件與 jacket.css（即舊 classic）渲染，
 * 不另寫任何樣式，確保外觀與現有輸出一致。標準內容沿用原版範例文字，以便對照基準圖。
 */
export function WenhengFlat({ g, preset, noArt, vol = 0, vols = 1, trim = { W: 170, H: 240, S: 28 } }: { g: Geo; preset: PresetId; noArt: boolean; vol?: number; vols?: number; trim?: { W: number; H: number; S: number } }) {
  const project = useMemo(() => {
    const p: Project = createProject('sample', 'classic');
    if (preset !== 'std') {
      const t = presetText(preset);
      const cut = Math.ceil([...t.title].length / 2);
      const chars = [...t.title];
      p.content = {
        ...p.content,
        titleLine1: chars.slice(0, cut).join(''),
        titleConnector: '',
        titleLine2: chars.slice(cut).join(''),
        subtitle: t.subtitle,
        pinyin: t.titleEn.toUpperCase(),
        authors: t.authors.map((name, i) => ({ id: uid(), name, bio: t.bios[i]?.bio ?? '' })),
        authorRole: t.role,
      };
      p.style = { ...p.style, script: 'tc' };
    }
    if (noArt) p.style = { ...p.style, wm: { ...p.style.wm, show: false } };
    const spec = { ...p.volumes[0]!.spec, trimWidth: trim.W, trimHeight: trim.H, spine: trim.S };
    if (g.part === 'paperback') spec.binding = 'paperback';
    if (g.part === 'case') Object.assign(spec, { binding: 'paperback', hardcover: { ...DEFAULT_HARDCOVER, enabled: true } });
    if (g.part === 'jacket') Object.assign(spec, { binding: 'flapped', hardcover: { ...DEFAULT_HARDCOVER, enabled: true } });
    p.volumes = Array.from({ length: vols }, (_, i) => ({ ...createVolume(spec, vols > 1 ? `第${'一二三四五六'[i]}卷` : ''), isbn: p.volumes[0]!.isbn, price: p.volumes[0]!.price }));
    return p;
  }, [g.part, preset, noArt, vols, trim.W, trim.H, trim.S]);
  return <MasterCover book={bookOf(project, vol)} masterId="pcm-wenheng" />;
}
