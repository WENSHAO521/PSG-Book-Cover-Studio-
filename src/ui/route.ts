import { useEffect, useState } from 'react';

export type SectionId = 'cover' | 'spine' | 'back' | 'flaps' | 'volumes' | 'spec' | 'style' | 'colophon';

export type Route = { view: 'library' } | { view: 'editor'; id: string; section: SectionId };

const SECTIONS: SectionId[] = ['cover', 'spine', 'back', 'flaps', 'volumes', 'spec', 'style', 'colophon'];

/** 路由放在網址的 hash，#/、#/book/<id>/<section> */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'book' && parts[1]) {
    const section = SECTIONS.includes(parts[2] as SectionId) ? (parts[2] as SectionId) : 'cover';
    return { view: 'editor', id: decodeURIComponent(parts[1]), section };
  }
  return { view: 'library' };
}

export const routeHref = (r: Route) => (r.view === 'library' ? '#/' : `#/book/${encodeURIComponent(r.id)}/${r.section}`);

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
