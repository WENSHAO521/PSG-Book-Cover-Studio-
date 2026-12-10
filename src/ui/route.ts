import { useEffect, useState } from 'react';
import { flushContinuousInputs } from './continuousInputs';

export type SectionId = 'cover' | 'spine' | 'back' | 'flaps' | 'volumes' | 'spec' | 'style' | 'colophon' | 'book';

export type InteriorTab = 'text' | 'images' | 'design' | 'chapters' | 'pages' | 'refs' | 'index' | 'check';
export const INTERIOR_TABS: InteriorTab[] = ['text', 'images', 'design', 'chapters', 'pages', 'refs', 'index', 'check'];

/** 封面設計的分頁；分冊、開本、書目與版權頁在出版資訊。 */
export const COVER_SECTIONS: SectionId[] = ['cover', 'spine', 'back', 'flaps', 'style'];
const OLD_COVER_SECTIONS = ['cover', 'spine', 'back', 'flaps', 'volumes', 'spec', 'style', 'colophon'];

/** 書稿的七個工作區（書庫另計）。 */
export type Workspace = 'info' | 'manuscript' | 'cover' | 'layout' | 'check' | 'deliver';

export type InfoPanel = 'book' | 'volumes' | 'spec' | 'colophon' | 'set';
export type CheckPanel = 'overview' | 'interior' | 'cover';

/** 各工作區有哪些子面板；第一個是預設。 */
export const WORKSPACE_PANELS: Record<Workspace, readonly string[]> = {
  info: ['book', 'volumes', 'spec', 'colophon', 'set'] satisfies InfoPanel[],
  manuscript: ['text', 'images'] satisfies InteriorTab[],
  cover: COVER_SECTIONS,
  layout: ['design', 'chapters', 'pages', 'refs', 'index'] satisfies InteriorTab[],
  check: ['overview', 'interior', 'cover'] satisfies CheckPanel[],
  deliver: ['all'],
};

export const WORKSPACES = Object.keys(WORKSPACE_PANELS) as Workspace[];

export type LegalSection = 'overview' | 'license' | 'psg' | 'software' | 'fonts' | 'art' | 'icc' | 'csl' | 'source';
export const LEGAL_SECTIONS: LegalSection[] = ['overview', 'license', 'psg', 'software', 'fonts', 'art', 'icc', 'csl', 'source'];

export type Route = { view: 'library' } | { view: 'legal'; section: LegalSection } | { view: 'project'; id: string; ws: Workspace; panel: string };

export function projectRoute(id: string, ws: Workspace, panel?: string): Route {
  const panels = WORKSPACE_PANELS[ws];
  return { view: 'project', id, ws, panel: panel && panels.includes(panel) ? panel : panels[0]! };
}

/** 內文的分頁屬於哪個工作區：稿件與插圖在稿件管理，檢查在品質檢查，其餘在正文排版。 */
export function interiorTabRoute(id: string, tab: InteriorTab): Route {
  if (tab === 'text' || tab === 'images') return projectRoute(id, 'manuscript', tab);
  if (tab === 'check') return projectRoute(id, 'check', 'interior');
  return projectRoute(id, 'layout', tab);
}

/**
 * 路由放在網址的 hash：#/ 是書庫，#/p/<id>/<工作區>/<面板> 是書稿。
 * 舊網址（#/book、#/layout、#/set、#/colophon）照樣能開，對應到新工作區的同一個面板。
 */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'legal') return { view: 'legal', section: LEGAL_SECTIONS.includes(parts[1] as LegalSection) ? (parts[1] as LegalSection) : 'overview' };
  const id = parts[1] ? decodeURIComponent(parts[1]) : '';
  if (!id) return { view: 'library' };
  if (parts[0] === 'p') {
    const ws = WORKSPACES.includes(parts[2] as Workspace) ? (parts[2] as Workspace) : 'cover';
    return projectRoute(id, ws, parts[3]);
  }
  // 舊網址
  if (parts[0] === 'book') {
    const sec = OLD_COVER_SECTIONS.includes(parts[2] ?? '') ? parts[2]! : 'cover';
    return sec === 'volumes' || sec === 'spec' || sec === 'colophon' ? projectRoute(id, 'info', sec) : projectRoute(id, 'cover', sec);
  }
  if (parts[0] === 'layout') return interiorTabRoute(id, INTERIOR_TABS.includes(parts[2] as InteriorTab) ? (parts[2] as InteriorTab) : 'text');
  if (parts[0] === 'set') return projectRoute(id, 'info', 'set');
  if (parts[0] === 'colophon') return projectRoute(id, 'info', 'colophon');
  return { view: 'library' };
}

export function routeHref(r: Route): string {
  if (r.view === 'library') return '#/';
  if (r.view === 'legal') return r.section === 'overview' ? '#/legal' : `#/legal/${r.section}`;
  return `#/p/${encodeURIComponent(r.id)}/${r.ws}/${r.panel}`;
}

export function navigate(r: Route, replace = false) {
  flushContinuousInputs();
  const href = routeHref(r);
  if (replace) history.replaceState(null, '', href);
  else location.hash = href;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => { flushContinuousInputs(); setRoute(parseRoute(location.hash)); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // 舊網址打開後換成新網址，收藏與分享的都是新格式；不留下一筆多餘的上一頁
  useEffect(() => {
    const canonical = routeHref(route);
    if (route.view === 'project' && location.hash !== canonical) history.replaceState(null, '', canonical);
  }, [route]);
  return route;
}

/** 畫布或檢查項目點到的欄位該到哪裡編輯：分冊、開本、版權頁與全套在出版資訊，其餘在封面設計。 */
export function fieldRoute(projectId: string, section: SectionId | 'set'): Route {
  if (section === 'set' || section === 'volumes' || section === 'spec' || section === 'colophon' || section === 'book') return projectRoute(projectId, 'info', section);
  return projectRoute(projectId, 'cover', section);
}

/**
 * 從別的工作區要求開啟某個對話框（例如出版交付中心的「開啟封面輸出」）。
 * 目標工作區掛上後用 takeAction 取走，只執行一次。
 */
export type PendingAction = 'cover-export' | 'interior-print' | 'ebook-pdf' | 'colophon-print';
let pending: PendingAction | null = null;
export function requestAction(a: PendingAction) {
  pending = a;
}
export function takeAction(a: PendingAction): boolean {
  if (pending !== a) return false;
  pending = null;
  return true;
}
