import { lazy, Suspense } from 'react';
import { Global } from './Global';
import { Library } from './Library';
import { useRoute, type InteriorTab, type Route, type SectionId } from './route';
import { ProjectFrame } from './Shell';
import type { Project } from '../core/types';

// 各工作區按需載入：書庫先開，封面引擎、正文排版、引文庫等到進入對應工作區才下載
const ColophonStudio = lazy(() => import('./ColophonStudio').then((m) => ({ default: m.ColophonStudio })));
const CoverWorkbench = lazy(() => import('./Editor').then((m) => ({ default: m.CoverWorkbench })));
const DeliverWorkspace = lazy(() => import('./Deliver').then((m) => ({ default: m.DeliverWorkspace })));
const InfoWorkbench = lazy(() => import('./Info').then((m) => ({ default: m.InfoWorkbench })));
const InteriorWorkbench = lazy(() => import('./Interior').then((m) => ({ default: m.InteriorWorkbench })));
const QualityCenter = lazy(() => import('./Quality').then((m) => ({ default: m.QualityCenter })));
const CoverCheck = lazy(() => import('./Quality').then((m) => ({ default: m.CoverCheck })));
const LegalCenter = lazy(() => import('./LegalCenter').then((m) => ({ default: m.LegalCenter })));
const SetWorkbench = lazy(() => import('./SetPage').then((m) => ({ default: m.SetWorkbench })));

function Loading() {
  return <div className="workspace-loading" role="status" aria-live="polite"><span className="note">載入中…</span></div>;
}

export function App() {
  const route = useRoute();
  return (
    <>
      {route.view === 'library' ? <Library /> : route.view === 'legal' ? <Suspense fallback={<Loading />}><LegalCenter section={route.section} /></Suspense> : <ProjectFrame route={route}>{(p) => <Suspense fallback={<Loading />}><WorkspaceView project={p} route={route} /></Suspense>}</ProjectFrame>}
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
