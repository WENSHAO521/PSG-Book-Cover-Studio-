import { createChapter, ensureInterior } from '../core/interior';
import type { Interior, Project } from '../core/types';
import { SAMPLE_CHAPTERS, SAMPLE_FIGURE } from '../interior/sample';
import { SAMPLE_CHAPTERS_TC } from '../interior/sampleTc';
import { sampleChart } from './interiorFiles';

/** 範例內文與範例圖表加到某一冊（新書、稿件管理與正文排版的空白提示共用）。 */
export function addSampleChapters(script: 'sc' | 'tc', volume: number) {
  const img = sampleChart(SAMPLE_FIGURE, script);
  return (it: Interior) => {
    if (!it.images.some((i) => i.name === SAMPLE_FIGURE)) it.images.push(img);
    for (const md of script === 'tc' ? SAMPLE_CHAPTERS_TC : SAMPLE_CHAPTERS) it.chapters.push(createChapter(md, volume));
  };
}

/** 範例書：第一冊直接帶範例正文，和封面是同一本書。 */
export function withSampleInterior(p: Project): Project {
  addSampleChapters(p.style.script, 0)(ensureInterior(p));
  return p;
}
