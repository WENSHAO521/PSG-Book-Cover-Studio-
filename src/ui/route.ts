import { useEffect, useState } from 'react';

export type SectionId = 'cover' | 'spine' | 'back' | 'flaps' | 'volumes' | 'spec' | 'style' | 'colophon';

export type InteriorTab = 'text' | 'images' | 'design' | 'pages' | 'refs' | 'index' | 'check';
export const INTERIOR_TABS: InteriorTab[] = ['text', 'images', 'design', 'pages', 'refs', 'index', 'check'];

const SECTIONS: SectionId[] = ['cover', 'spine', 'back', 'flaps', 'volumes', 'spec', 'style', 'colophon'];

/** 書稿的七個工作區（書庫另計）。 */
export type Workspace = 'info' | 'manuscript' | 'cover' | 'layout' | 'check' | 'deliver';

export type InfoPanel = 'colophon' | 'set';
export type CheckPanel = 'interior' | 'cover';

/** 各工作區有哪些子面板；第一個是預設。 */
export const WORKSPACE_PANELS: Record<Workspace, readonly string[]> = {
  info: ['colophon', 'set'] satisfies InfoPanel[],
  manuscript: ['text', 'images'] satisfies InteriorTab[],
  cover: SECTIONS,
  layout: ['design', 'pages', 'refs', 'index'] satisfies InteriorTab[],
  check: ['interior', 'cover'] satisfies CheckPanel[],
  deliver: ['all'],
};

export const WORKSPACES = Object.keys(WORKSPACE_PANELS) as Workspace[];

export type Route = { view: 'library' } | { view: 'project'; id: string; ws: Workspace; panel: string };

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
  const id = parts[1] ? decodeURIComponent(parts[1]) : '';
  if (!id) return { view: 'library' };
  if (parts[0] === 'p') {
    const ws = WORKSPACES.includes(parts[2] as Workspace) ? (parts[2] as Workspace) : 'cover';
    return projectRoute(id, ws, parts[3]);
  }
  // 舊網址
  if (parts[0] === 'book') return projectRoute(id, 'cover', SECTIONS.includes(parts[2] as SectionId) ? parts[2] : 'cover');
  if (parts[0] === 'layout') return interiorTabRoute(id, INTERIOR_TABS.includes(parts[2] as InteriorTab) ? (parts[2] as InteriorTab) : 'text');
  if (parts[0] === 'set') return projectRoute(id, 'info', 'set');
  if (parts[0] === 'colophon') return projectRoute(id, 'info', 'colophon');
  return { view: 'library' };
}

export function routeHref(r: Route): string {
  if (r.view === 'library') return '#/';
  return `#/p/${encodeURIComponent(r.id)}/${r.ws}/${r.panel}`;
}

export function navigate(r: Route, replace = false) {
  const href = routeHref(r);
  if (replace) history.replaceState(null, '', href);
  else location.hash = href;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(location.hash));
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

/**
 * 從別的工作區要求開啟某個對話框（例如出版交付中心的「開啟封面輸出」）。
 * 目標工作區掛上後用 takeAction 取走，只執行一次。
 */
export type PendingAction = 'cover-export' | 'interior-print' | 'colophon-print';
let pending: PendingAction | null = null;
export function requestAction(a: PendingAction) {
  pending = a;
}
export function takeAction(a: PendingAction): boolean {
  if (pending !== a) return false;
  pending = null;
  return true;
}
