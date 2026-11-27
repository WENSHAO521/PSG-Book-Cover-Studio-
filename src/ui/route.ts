import { useEffect, useState } from 'react';

export type SectionId = 'cover' | 'spine' | 'back' | 'flaps' | 'volumes' | 'spec' | 'style' | 'colophon';

export type InteriorTab = 'text' | 'images' | 'design' | 'pages' | 'refs' | 'index' | 'check';
export const INTERIOR_TABS: InteriorTab[] = ['text', 'images', 'design', 'pages', 'refs', 'index', 'check'];

export type Route = { view: 'library' } | { view: 'editor'; id: string; section: SectionId } | { view: 'interior'; id: string; tab: InteriorTab } | { view: 'set'; id: string } | { view: 'colophon'; id: string };

const SECTIONS: SectionId[] = ['cover', 'spine', 'back', 'flaps', 'volumes', 'spec', 'style', 'colophon'];

/** 路由放在網址的 hash，#/、#/book/<id>/<section>、#/layout/<id>/<tab>（內文排版）、#/set/<id>（全套書號與定價）、#/colophon/<id>（封面與內文共用的版權頁） */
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
  if (parts[0] === 'set' && parts[1]) return { view: 'set', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'colophon' && parts[1]) return { view: 'colophon', id: decodeURIComponent(parts[1]) };
  return { view: 'library' };
}

export function routeHref(r: Route): string {
  if (r.view === 'library') return '#/';
  if (r.view === 'interior') return `#/layout/${encodeURIComponent(r.id)}/${r.tab}`;
  if (r.view === 'set') return `#/set/${encodeURIComponent(r.id)}`;
  if (r.view === 'colophon') return `#/colophon/${encodeURIComponent(r.id)}`;
  return `#/book/${encodeURIComponent(r.id)}/${r.section}`;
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
  return route;
}
