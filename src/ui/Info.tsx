import { flaps } from '../core/geometry';
import { bookOf } from '../core/project';
import type { Project } from '../core/types';
import { Canvas } from './Canvas';
import { fieldRoute, navigate, type SectionId } from './route';
import { SectionPanel, sectionOf } from './Sections';
import { InfoTabs, ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import { useEditor } from './store';

type FormPanel = 'book' | 'volumes' | 'spec';

/**
 * 出版資訊的書目、分冊、開本與裝幀：左邊是欄位，右邊是即時的封面展開圖，
 * 書名、書號、開本、書脊試算改了立刻看到封面、書脊、封底與勒口跟著變。
 */
export function InfoWorkbench({ project, panel }: { project: Project; panel: FormPanel }) {
  const volume = useEditor((s) => s.volume);
  const select = useEditor((s) => s.select);
  const book = bookOf(project, volume);
  const pick = (field: string) => {
    select(field);
    const target = field.startsWith('set.') ? 'set' : (sectionOf(field, flaps(book.spec).back > 0) as SectionId);
    // 點到書名、作者、書號這類書目欄位就留在「書目」；其餘到它所屬的面板
    if (['cover', 'back'].includes(target) && panel === 'book') return;
    if (target !== panel) navigate(fieldRoute(project.id, target));
  };
  return (
    <div className="workbench info-bench">
      <ProjectHeader project={project} title="出版資訊" />
      <aside className="panel panel-edit" aria-label="出版資訊">
        <PanelResizer />
        <InfoTabs project={project} current={panel} />
        <div className="panel-scroll">
          <SectionPanel project={project} book={book} section={panel} />
        </div>
      </aside>
      <Canvas book={book} onPick={pick} />
    </div>
  );
}
