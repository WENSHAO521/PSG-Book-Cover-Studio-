import { ColophonStudio } from './ColophonStudio';
import { CoverWorkbench } from './Editor';
import { DeliverWorkspace } from './Deliver';
import { Global } from './Global';
import { InfoWorkbench } from './Info';
import { InteriorWorkbench } from './Interior';
import { Library } from './Library';
import { useRoute, type InteriorTab, type Route, type SectionId } from './route';
import { CoverCheck, QualityCenter } from './Quality';
import { SetWorkbench } from './SetPage';
import { ProjectFrame } from './Shell';
import type { Project } from '../core/types';

export function App() {
  const route = useRoute();
  return (
    <>
      {route.view === 'library' ? <Library /> : <ProjectFrame route={route}>{(p) => <WorkspaceView project={p} route={route} />}</ProjectFrame>}
      <Global />
    </>
  );
}

/**
 * 工作區對應到現有的編輯器。稿件管理、正文排版與品質檢查共用同一個內文工作台，
 * 切換時不重新排版，也保留選中的章節。
 */
function WorkspaceView({ project, route }: { project: Project; route: Extract<Route, { view: 'project' }> }) {
  switch (route.ws) {
    case 'cover':
      return <CoverWorkbench project={project} section={route.panel as SectionId} />;
    case 'info':
      if (route.panel === 'set') return <SetWorkbench project={project} />;
      if (route.panel === 'colophon') return <ColophonStudio project={project} />;
      return <InfoWorkbench project={project} panel={route.panel as 'book' | 'volumes' | 'spec'} />;
    case 'deliver':
      return <DeliverWorkspace project={project} />;
    case 'check':
      if (route.panel === 'overview') return <QualityCenter project={project} />;
      if (route.panel === 'cover') return <CoverCheck project={project} />;
      return <InteriorWorkbench project={project} ws="check" tab="check" />;
    default:
      return <InteriorWorkbench project={project} ws={route.ws} tab={route.panel as InteriorTab} />;
  }
}
