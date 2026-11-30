/** R2 artwork direction is separate from the renderer and from the manuscript.
 * No remote or third-party assets are fetched by the print path. */
export type ArtworkMedium = 'typographic' | 'css' | 'svg' | 'fine-art' | 'hybrid';

const directions: Record<ArtworkMedium, string[]> = {
  typographic: ['jingwei','lixing','collegiate','english-theory'],
  css: ['jingshi','shuju','guancha','lunzheng','celue','pinggu','modern-academic','yanxiu','zonghe'],
  svg: ['yunzhang','jinshi','xueyuan','cangshu','shiyi','moxing','comparative','global-studies','interdisciplinary','international','hexu','fengya','chosonhak','keji','huizhou','maritime'],
  'fine-art': ['wenheng','shuyuan','gezhi','boya-research','qingxu','modian','yaji','fengwu','boya-humanities','shilun','english-humanities','dongya','ink-landscape'],
  hybrid: ['shengtai','dunhuang','cosmic','urban','creative-arts','natural-sciences'],
};
export const ARTWORK_DIRECTIONS: Readonly<Partial<Record<string, ArtworkMedium>>> = Object.fromEntries(
  Object.entries(directions).flatMap(([medium, ids]) => ids.map(id => ['psg-' + id, medium as ArtworkMedium])),
);

export interface ArtworkPilot {
  medium: 'css' | 'svg';
  /** Repository-authored, decorative composition, not a scientific or historical source. */
  provenance: 'repository-original';
  render: () => string;
}
const svg = (inner: string, viewBox = '0 0 180 90') => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + inner + '</svg>';
const CSS = (name: string, children: string) => '<div class="ed-artwork ed-artwork-' + name + '">' + children + '</div>';

/** Initial proof set: each uses the original physical slot, without altering text or custom art. */
export const ARTWORK_PILOTS: Readonly<Partial<Record<string, ArtworkPilot>>> = {
  'A14-celue-grid': { medium: 'css', provenance: 'repository-original', render: () =>
    CSS('strategy', '<i></i><i></i><i></i><i></i><i></i>') },
  'A28-ma-arcs': { medium: 'css', provenance: 'repository-original', render: () =>
    CSS('academic', '<i></i><i></i><i></i><i></i>') },
  'A40-zonghe-ridges': { medium: 'css', provenance: 'repository-original', render: () =>
    CSS('applied', '<i></i><i></i><i></i><i></i>') },
  'A16-moxing-cube': { medium: 'svg', provenance: 'repository-original', render: () =>
    svg('<g fill="none" stroke="#343b43" stroke-width=".65" stroke-linejoin="round"><path d="M23 9 39 18 39 36 23 45 7 36 7 18Z M23 9V27L39 36 M7 18 23 27 39 18 M23 27V45"/><path d="M15 13.5 31 22.5 31 40.5 M31 13.5 15 22.5 15 40.5" stroke="#9ba3aa" stroke-dasharray="1.1 1.1"/></g><g fill="#343b43"><circle cx="23" cy="9" r="1"/><circle cx="7" cy="18" r="1"/><circle cx="39" cy="18" r="1"/><circle cx="23" cy="27" r="1"/><circle cx="23" cy="45" r="1"/></g>', '0 0 46 54') },
  'V47-arts-composition': { medium: 'svg', provenance: 'repository-original', render: () =>
    svg('<rect width="180" height="90" fill="#f0ece4"/><path d="M0 90V0H52V90Z" fill="#252a30"/><path d="M52 90A90 90 0 0 1 142 0V90Z" fill="#a45136"/><path d="M142 0A90 90 0 0 1 52 90H142Z" fill="#d2ae76"/><path d="M142 0H180V90H142Z" fill="#565967"/><path d="M52 45H180" stroke="#f0ece4" stroke-width=".7"/>') },
};
export function renderEditorialArtwork(id: string): string | undefined {
  return ARTWORK_PILOTS[id]?.render();
}
