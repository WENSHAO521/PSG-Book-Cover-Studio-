import { volumeIsbnSettled } from '../core/bookset';
import { fullTitle } from '../core/project';
import { checkContent } from '../core/preflight';
import type { Project } from '../core/types';
import { coverTemplateLabel } from '../template/coverTemplates';
import type { Workspace } from './route';

export type StepTone = 'done' | 'todo';
export type StepState = { tone: StepTone; meta: string };

/** 六個工作區的完成度：書庫的「繼續編輯」與頂列的流程步驟共用同一份判斷。 */
export function stepStates(p: Project, typeset: Record<string, number> = {}): Record<Workspace, StepState> {
  const chapters = p.interior?.chapters.length ?? 0;
  const pages = p.volumes[0]?.spec.pages ?? 0;
  const infoDone = p.volumes.every((_, i) => volumeIsbnSettled(p, i)) && !!fullTitle(p.content);
  return {
    info: infoDone ? { tone: 'done', meta: '完成' } : { tone: 'todo', meta: '待補' },
    manuscript: chapters ? { tone: 'done', meta: `${chapters} 章` } : { tone: 'todo', meta: '無稿件' },
    cover: { tone: 'done', meta: coverTemplateLabel(p.style.template) },
    layout: chapters && pages ? { tone: 'done', meta: `${pages} 頁` } : { tone: 'todo', meta: '未排版' },
    check: checkState(p, !!(chapters && pages), typeset),
    deliver: { tone: 'todo', meta: '—' },
  };
}

/** 書庫分類：沒有稿件或還沒排版的算「編輯中」，稿件與排版都有的算「待檢查」。 */
export type BookStage = 'editing' | 'review';
export function stageOf(p: Project): { stage: BookStage; label: string; next: Workspace; nextLabel: string } {
  const s = stepStates(p);
  if (!p.interior?.chapters.length) return { stage: 'editing', label: '編輯中', next: 'manuscript', nextLabel: '稿件管理' };
  if (s.layout.tone === 'todo') return { stage: 'editing', label: '編輯中', next: 'layout', nextLabel: '正文排版' };
  if (s.info.tone === 'todo') return { stage: 'editing', label: '編輯中', next: 'info', nextLabel: '出版資訊' };
  return { stage: 'review', label: '待檢查', next: 'check', nextLabel: '品質檢查' };
}

/** 品質檢查是即時的：頂列直接顯示封面資料的需修正／提醒數（正文分頁另在檢查頁）。 */
function checkState(p: Project, laidOut: boolean, typeset: Record<string, number>): StepState {
  if (!laidOut) return { tone: 'todo', meta: '待排版' };
  let errors = 0;
  let warnings = 0;
  p.volumes.forEach((_, i) => {
    for (const f of checkContent(p, 'print', i, typeset)) {
      if (f.severity === 'error') errors++;
      else if (f.severity === 'warning') warnings++;
    }
  });
  if (errors) return { tone: 'todo', meta: `${errors} 需修正` };
  if (warnings) return { tone: 'done', meta: `${warnings} 提醒` };
  return { tone: 'done', meta: '通過' };
}
