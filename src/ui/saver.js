import { saveErrorText } from '../core/backup';
import { saveProject } from '../core/storage';
import { useEditor } from './store';
import { flushContinuousInputs } from './continuousInputs';
/**
 * 自動儲存排程放在元件生命週期之外：離開編輯器、回到書庫或關閉分頁時，
 * 還沒寫入的修改會先寫進 IndexedDB，不會因為元件卸載而被丟掉。
 */
const DELAY = 500;
let pending = null;
let timer = null;
let inflight = Promise.resolve();
export function scheduleSave(project) {
    pending = project;
    if (useEditor.getState().saveState !== 'saving')
        useEditor.getState().setSaveState('saving');
    if (timer)
        clearTimeout(timer);
    timer = setTimeout(() => void flushSave(), DELAY);
}
/** 立即寫入尚未儲存的修改；沒有待存內容時等目前的寫入完成。 */
export function flushSave() {
    const before = useEditor.getState().project;
    flushContinuousInputs();
    const after = useEditor.getState().project;
    if (after && after !== before)
        pending = after;
    if (timer) {
        clearTimeout(timer);
        timer = null;
    }
    const project = pending;
    pending = null;
    if (project) {
        inflight = inflight.then(() => saveProject(project).then(() => { if (!pending)
            useEditor.getState().setSaveState('saved'); }, (e) => useEditor.getState().setSaveState('error', saveErrorText(e))));
    }
    return inflight;
}
if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => void flushSave());
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden')
            void flushSave();
    });
}
