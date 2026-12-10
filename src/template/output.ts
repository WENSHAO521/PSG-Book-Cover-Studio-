import { plateFile } from './finishes';
import type { Plate } from './finishes';
import { geometry } from '../core/geometry';
import { bookOf, fullTitle, volumeName } from '../core/project';
import type { OutputMode, Project } from '../core/types';

export const MODE_LABEL: Record<OutputMode, string> = { print: '印刷版', proof: '校樣版', digital: '電子版' };

/** 列印時的 @page 規則。每一冊一個具名頁面，尺寸可以各不相同。 */
export const pageRules = (project: Project, mode: OutputMode, volumes: number[], part?: 'jacket' | 'case') =>
  volumes
    .map((i) => {
      const g = geometry(bookOf(project, i, part).spec, mode);
      return `@page vol${i}{size:${g.page.width}mm ${g.page.height}mm;margin:0}`;
    })
    .join('\n');

/** 列印視窗的預設檔名。 */
export const fileTitle = (project: Project, mode: OutputMode, volumes: number[], part?: 'jacket' | 'case', plate?: Plate | null, effect?: boolean) => {
  const pl = plate ? `_${plateFile(plate)}` : effect ? '_工藝效果模擬' : '';
  const title = (fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_');
  if (volumes.length !== 1) return `${title}${pl}_${MODE_LABEL[mode]}_全部分冊`;
  const i = volumes[0]!;
  const b = bookOf(project, i, part);
  const g = geometry(b.spec, mode);
  const vol = project.volumes.length > 1 ? `_${volumeName(project, i)}` : '';
  return `${title}${vol}${b.part === 'case' ? '_書殼' : b.part === 'jacket' ? '_護封' : ''}${pl}_${MODE_LABEL[mode]}_${g.page.width}x${g.page.height}mm`;
};
