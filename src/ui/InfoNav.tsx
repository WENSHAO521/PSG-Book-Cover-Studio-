import { useEffect, useState, type RefObject } from 'react';
import type { Project } from '../core/types';
import { routeHref } from './route';
import { INFO_LABEL } from './Shell';

/** 出版資訊的直排分頁；目前這一頁底下列出表單的段落，點一下捲過去。 */
export function InfoNav({ project, current, form }: { project: Project; current: keyof typeof INFO_LABEL; form?: RefObject<HTMLDivElement | null> }) {
  const [sections, setSections] = useState<string[]>([]);
  useEffect(() => {
    const el = form?.current;
    if (!el) return;
    const read = () => {
      const next = [...el.querySelectorAll('.group-title')].map((n) => n.textContent?.trim() ?? '').filter(Boolean);
      setSections((prev) => (prev.join('|') === next.join('|') ? prev : next));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [form, current]);
  const jump = (i: number) => {
    const target = form?.current?.querySelectorAll<HTMLElement>('.group-title')[i]?.closest<HTMLElement>('.group');
    target?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const multi = project.volumes.length > 1;
  return (
    <nav className="info-nav" aria-label="出版資訊分頁">
      <p className="info-nav-head">出版資訊</p>
      <ul>
        {(Object.keys(INFO_LABEL) as (keyof typeof INFO_LABEL)[]).map((panel) => (
          <li key={panel}>
            <a className="info-nav-item" href={routeHref({ view: 'project', id: project.id, ws: 'info', panel })} aria-current={current === panel ? 'page' : undefined}>
              {INFO_LABEL[panel]}
              {panel === 'volumes' && multi && <span className="tab-count num">{project.volumes.length}</span>}
            </a>
            {current === panel && sections.length > 1 && (
              <ul className="info-nav-sub">
                {sections.map((t, i) => (
                  <li key={`${t}-${i}`}><button type="button" className="info-nav-anchor" onClick={() => jump(i)}>{t}</button></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

