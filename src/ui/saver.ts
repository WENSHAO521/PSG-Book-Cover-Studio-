import { saveErrorText } from '../core/backup';
import { saveProject } from '../core/storage';
import type { Project } from '../core/types';
import { useEditor } from './store';
import { flushContinuousInputs } from './continuousInputs';

/**
 * 自動儲存排程放在元件生命週期之外：離開編輯器、回到書庫或關閉分頁時，
 * 還沒寫入的修改會先寫進 IndexedDB，不會因為元件卸載而被丟掉。
 */
const DELAY = 500;
let pending: Project | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let inflight: Promise<void> = Promise.resolve();

export function scheduleSave(project: Project) {
  pending = project;
  if (useEditor.getState().saveState !== 'saving') useEditor.getState().setSaveState('saving');
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushSave(), DELAY);
}

/** 立即寫入尚未儲存的修改；沒有待存內容時等目前的寫入完成。 */
export function flushSave(): Promise<void> {
  const before = useEditor.getState().project;
  flushContinuousInputs();
  const after = useEditor.getState().project;
  if (after && after !== before) pending = after;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const project = pending;
  pending = null;
  if (project) {
    inflight = inflight.then(() =>
      saveProject(project).then(
        () => { if (!pending) useEditor.getState().setSaveState('saved'); },
        (e: unknown) => useEditor.getState().setSaveState('error', saveErrorText(e)),
      ),
    );
  }
  return inflight;
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => void flushSave());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushSave();
  });
}
