import type { Project } from '../core/types';

export type Studio = 'cover' | 'interior' | 'colophon' | 'set';

/** 頂列的工作區切換：封面、內文、版權頁、全套。 */
export function StudioSwitch({ project, current }: { project: Project; current: Studio }) {
  const id = encodeURIComponent(project.id);
  const items: [Studio, string, string][] = [
    ['cover', '封面', `#/book/${id}/cover`],
    ['interior', '內文', `#/layout/${id}/text`],
    ['colophon', '版權頁', `#/colophon/${id}`],
    ['set', '全套', `#/set/${id}`],
  ];
  return (
    <nav className="studio-switch" aria-label="切換工作區">
      {items.map(([key, label, href]) => (
        <a key={key} href={href} aria-current={key === current ? 'page' : undefined} title={key === 'set' ? '全套書號與定價' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}
