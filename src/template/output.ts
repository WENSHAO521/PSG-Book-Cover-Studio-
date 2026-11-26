import { geometry } from '../core/geometry';
import { fullTitle } from '../core/project';
import type { OutputMode, Project } from '../core/types';

export const MODE_LABEL: Record<OutputMode, string> = { print: '印刷版', proof: '校樣版', digital: '電子版' };

/** 列印時的 @page 規則：頁面尺寸等於輸出印張。 */
export const pageRule = (project: Project, mode: OutputMode) => {
  const g = geometry(project.spec, mode);
  return `@page{size:${g.page.width}mm ${g.page.height}mm;margin:0}`;
};

/** 列印視窗的預設檔名。 */
export const fileTitle = (project: Project, mode: OutputMode) => {
  const g = geometry(project.spec, mode);
  return `${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}_${MODE_LABEL[mode]}_${g.page.width}x${g.page.height}mm`;
};
