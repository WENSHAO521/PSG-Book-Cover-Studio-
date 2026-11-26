import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { geometry } from '../core/geometry';
import { fullTitle } from '../core/project';
import type { OutputMode, Project } from '../core/types';
import jacketCss from './jacket.css?inline';
import { Sheet } from './Sheet';

export const FONT_URL =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=LXGW+WenKai+TC:wght@400;700&family=Liu+Jian+Mao+Cao&family=Long+Cang&family=Zhi+Mang+Xing&family=Noto+Sans+SC:wght@300;400;500;600;700;900&family=Noto+Serif+SC:wght@700;900&family=Noto+Serif+TC:wght@700&family=Noto+Serif:wght@600&display=swap';

export const MODE_LABEL: Record<OutputMode, string> = { print: '印刷版', proof: '校樣版', digital: '電子版' };

export const pageRule = (project: Project, mode: OutputMode) => {
  const g = geometry(project.spec, mode);
  return `@page{size:${g.page.width}mm ${g.page.height}mm;margin:0}`;
};

/** 獨立 HTML：只含一張印張，可交給印廠或用 Chromium 無介面列印成 PDF。 */
export function standaloneHtml(project: Project, mode: OutputMode): string {
  const g = geometry(project.spec, mode);
  const body = renderToStaticMarkup(createElement(Sheet, { project, mode }));
  const title = `${fullTitle(project.content) || project.name}_${MODE_LABEL[mode]}_${g.page.width}x${g.page.height}mm`;
  return `<!doctype html>
<html lang="zh-Hans">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${FONT_URL}">
<style>${pageRule(project, mode)}
html,body{margin:0;padding:0;background:#fff}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
${jacketCss}</style>
</head>
<body>${body}</body>
</html>`;
}

export const fileTitle = (project: Project, mode: OutputMode) => {
  const g = geometry(project.spec, mode);
  return `${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}_${MODE_LABEL[mode]}_${g.page.width}x${g.page.height}mm`;
};

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
