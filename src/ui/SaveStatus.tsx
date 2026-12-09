import { markProjectBackedUp } from '../core/backup';
import { serializeProject } from '../core/project';
import type { Project } from '../core/types';
import { download } from './download';
import { useEditor } from './store';

/** 頂列的儲存狀態；存不進去時說明原因並直接給下載專案檔的按鈕。 */
export function SaveStatus({ project }: { project: Project }) {
  const saveState = useEditor((s) => s.saveState);
  const saveError = useEditor((s) => s.saveError);
  if (saveState === 'error') {
    return (
      <span className="save-state is-error" role="alert" title={saveError}>
        <span className="save-error-message">{saveError || '無法儲存'}</span>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => downloadProject(project)}>下載專案檔</button>
      </span>
    );
  }
  return <span className="save-state" role="status">{{ idle: '', saving: '儲存中', saved: '已儲存' }[saveState]}</span>;
}

export function downloadProject(project: Project) {
  download(`${project.name || 'book'}.qjyw.json`, serializeProject(project), 'application/json');
  markProjectBackedUp(project.id);
}
