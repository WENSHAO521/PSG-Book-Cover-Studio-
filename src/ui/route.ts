import { useEffect, useState } from 'react';

export type SectionId = 'cover' | 'spine' | 'back' | 'flaps' | 'volumes' | 'spec' | 'style' | 'colophon';

export type InteriorTab = 'text' | 'images' | 'design' | 'pages' | 'index';
export const INTERIOR_TABS: InteriorTab[] = ['text', 'images', 'design', 'pages', 'index'];

export type Route = { view: 'library' } | { view: 'editor'; id: string; section: SectionId } | { view: 'interior'; id: string; tab: InteriorTab };

const SECTIONS: SectionId[] = ['cover', 'spine', 'back', 'flaps', 'volumes', 'spec', 'style', 'colophon'];

/** 路由放在網址的 hash，#/、#/book/<id>/<section>、#/layout/<id>/<tab>（內文排版） */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'book' && parts[1]) {
    const section = SECTIONS.includes(parts[2] as SectionId) ? (parts[2] as SectionId) : 'cover';
    return { view: 'editor', id: decodeURIComponent(parts[1]), section };
  }
  if (parts[0] === 'layout' && parts[1]) {
    const tab = INTERIOR_TABS.includes(parts[2] as InteriorTab) ? (parts[2] as InteriorTab) : 'text';
    return { view: 'interior', id: decodeURIComponent(parts[1]), tab };
  }
  return { view: 'library' };
}

export const routeHref = (r: Route) =>
  r.view === 'library' ? '#/' : r.view === 'interior' ? `#/layout/${encodeURIComponent(r.id)}/${r.tab}` : `#/book/${encodeURIComponent(r.id)}/${r.section}`;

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
  return route;
}
