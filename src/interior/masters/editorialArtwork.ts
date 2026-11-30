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
  // R7.1: individually drawn vector compositions; no simulated source objects.
  'A01-wenheng-landscape': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke-linejoin="round"><path d="M0 66Q18 49 32 52T58 34Q73 12 88 35T113 49Q135 26 150 46T170 58V96H0Z" fill="#e3e1dd"/><path d="M0 79Q17 69 35 71T64 54Q76 46 92 61T125 70Q143 58 170 67V96H0Z" fill="#b7b6b1"/><path d="M0 91Q22 75 42 84T80 76T120 84T170 74V96H0Z" fill="#626561"/><path d="M0 86Q28 84 49 89T91 83T133 87T170 80" stroke="#a3262a" stroke-width=".65"/><path d="M25 58 31 55M73 31 78 35M138 47 145 49" stroke="#777972" stroke-width=".55"/></g>', '0 0 170 96') },
  'A03-shuyuan-circle': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="70" height="70" fill="#f4f1e9"/><g fill="none" stroke="#6b675b" stroke-width=".45"><circle cx="35" cy="35" r="32"/><circle cx="35" cy="35" r="29"/><path d="M9 48H61M16 48V31H54V48M12 31 35 19 58 31H12ZM20 30 35 23 50 30M20 34H50M22 35V48M30 35V48M40 35V48M48 35V48M31 48V39H39V48M12 51H58M15 54H55"/><path d="M9 45Q13 37 16 38M54 38Q59 37 61 45M11 58Q35 67 59 58"/></g><g fill="#a49981"><path d="M12 43 10 34 14 38 16 30 18 41Z M54 41 56 29 59 37 62 34 60 43Z"/></g>', '0 0 70 70') },
  'A04-jinshi-rubbing': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="18" height="240" fill="#343633"/><g fill="none" stroke="#c1bcb0" stroke-width=".45"><path d="M2 0V240M16 0V240"/>'+Array.from({length:15},(_,i)=>'<g transform="translate(0 '+(i*16)+')"><path d="M4 3H14V13H4Z M6 5H12V11H6Z M4 8H6M12 8H14 M9 3V5M9 11V13"/><path d="'+(i%2?'M6 5 12 11M12 5 6 11':'M7 8H11M9 6V10')+'" stroke="#8f8e83"/></g>').join('')+'</g>', '0 0 18 240') },
  'A06-gezhi-landscape': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke="#3d617b" stroke-width=".48"><path d="M15 55H155M85 8V64" stroke="#b5c3cc"/><circle cx="85" cy="37" r="24"/><circle cx="61" cy="37" r="24"/><circle cx="109" cy="37" r="24"/><path d="M61 13 109 13 133 37 109 61 61 61 37 37Z M37 37 85 13 133 37 85 61Z"/><path d="M61 13 61 61M109 13V61" stroke-dasharray="1.6 2"/></g><g fill="#3d617b"><circle cx="37" cy="37" r="1"/><circle cx="85" cy="37" r="1.2"/><circle cx="133" cy="37" r="1"/></g>', '0 0 170 70') },
  'A07-boya-ridges': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke="#80786b" stroke-width=".45"><path d="M12 40H164M12 43H164M12 49H164"/><path d="M12 28Q28 21 44 29L88 40 132 29Q148 21 164 28V40H12Z M88 40V19 M18 25Q53 18 88 34Q123 18 158 25 M23 22Q55 15 88 30Q121 15 153 22 M31 19Q59 13 88 26Q117 13 145 19"/><path d="M12 46H164" stroke="#b2a18a" stroke-dasharray="2 2"/></g><path d="M85 38H91V49H85Z" fill="#9b7d58"/>', '0 0 176 58') },
  'A08-xueyuan-hall': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke="#344f69" stroke-width=".48" stroke-linejoin="round"><path d="M8 55H120M11 52H117M14 49H114M18 20H110L64 4Z M21 20H107V24H21Z M24 25H104V28H24Z"/><path d="M34 18 64 8 94 18Z"/>'+Array.from({length:6},(_,i)=>'<g transform="translate('+(28+i*14.4)+' 0)"><path d="M-2 29H2V47H-2Z M-3 28H3M-3 48H3 M-.8 31V45 M.8 31V45"/></g>').join('')+'<path d="M55 49V33Q64 24 73 33V49M60 49V35Q64 31 68 35V49 M8 58H120"/></g>', '0 0 128 62') },
  // R7.5 — original, schematic East Asian motifs, not named buildings or reproductions.
  'A33-hexu-gate': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 43Q25 46 45 43M10 46H40" stroke="#d0c8bd" stroke-width=".45"/><path d="M9 11Q25 15 41 11L42 8Q25 11 8 8Z" fill="#b8322a" stroke="#87332b" stroke-width=".45"/><path d="M11 17H39V19H11Z M15 13H18L17 42H14Z M32 13H35L36 42H33Z M24 13H26V19H24Z" fill="#b8322a"/><path d="M14 38H18M32 38H36" stroke="#87332b" stroke-width=".5"/><path d="M3 40 7 36 10 39M40 39 44 35 47 40" stroke="#aaa79a" stroke-width=".45"/></g>','0 0 50 50') },
  'A34-dongya-plum': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke-linecap="round"><path d="M-4 83Q11 59 30 48T60 17M19 57Q27 37 22 22M34 45Q55 46 73 29M51 29Q49 19 49 9" stroke="#554844" stroke-width="1.6"/><path d="M3 73Q15 62 28 58M30 47Q42 35 48 25" stroke="#a58e82" stroke-width=".5"/></g>'+[[22,22,4.5],[49,9,3.5],[60,17,4],[73,29,5],[40,43,3]].map(([x,y,r])=>'<g transform="translate('+x+' '+y+')"><g fill="#a8343a" opacity=".88">'+Array.from({length:5},(_,i)=>'<ellipse cx="0" cy="'+(-r*.72)+'" rx="'+(r*.58)+'" ry="'+(r*.7)+'" transform="rotate('+(i*72)+')"/>').join('')+'</g><circle r="'+(r*.26)+'" fill="#eee1cc"/></g>').join('')+'<g fill="#a8343a"><circle cx="29" cy="35" r="1.4"/><circle cx="62" cy="35" r="1.2"/></g>','0 0 96 96') },
  'A36-choson-hall': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g stroke-linecap="round" stroke-linejoin="round"><path d="M6 51Q34 52 51 28Q90 22 129 28Q146 52 174 51L169 55Q90 60 11 55Z" fill="#414b47"/><path d="M8 51Q29 49 51 28Q90 24 129 28Q151 49 172 51" fill="none" stroke="#273c35" stroke-width="1.1"/><path d="M49 27Q90 18 131 27L129 30Q90 25 51 30Z" fill="#68756c"/>'+Array.from({length:13},(_,i)=>'<path d="M'+(53+i*6.15)+' 30 Q'+(49+i*6.75)+' 44 '+(30+i*10)+' 53" fill="none" stroke="#849087" stroke-width=".48"/>').join('')+'<path d="M24 55H156V59H24Z" fill="#3f6e5e"/><path d="M28 59H152V62H28Z" fill="#a3262a"/><g stroke="#657e68" stroke-width=".65" fill="none">'+Array.from({length:9},(_,i)=>'<path d="M'+(31+i*14)+' 56l3 2 3-2"/>').join('')+'</g><path d="M28 64H152" fill="none" stroke="#9c968c" stroke-width=".55"/></g>','0 0 180 72') },
  // Graphic proofs with no implied statistical data or reproduced historic artefacts.
  'A12-guancha-arcs': { medium: 'css', provenance: 'repository-original', render: () =>
    CSS('observation', '<i></i><i></i><i></i><i></i>') },
  'A15-pinggu-dots': { medium: 'css', provenance: 'repository-original', render: () =>
    CSS('evaluation', '<i></i><i></i><i></i>') },
  'A02-yunzhang-band': { medium: 'svg', provenance: 'repository-original', render: () =>
    svg('<rect width="26" height="240" fill="#234950"/><g stroke="#d5c7a2" stroke-width=".55" fill="none"><path d="M3 0V240M23 0V240M5 0V240M21 0V240"/>' +
      Array.from({ length: 12 }, (_, n) => '<g transform="translate(0 ' + n * 20 + ')"><path d="M8 1H18V13H10V5H15V10H13 M18 19H8V7H16V15H11V10H13"/></g>').join('') + '</g>', '0 0 26 240') },
  'A20-cangshu-band': { medium: 'svg', provenance: 'repository-original', render: () =>
    svg('<rect width="30" height="240" fill="#712b2c"/><g fill="none" stroke="#c2a679" stroke-width=".5"><path d="M3 0V240M27 0V240M5 0V240M25 0V240"/>' +
      Array.from({ length: 10 }, (_, n) => '<g transform="translate(15 ' + (12 + n * 24) + ')"><circle r="8.2"/><circle r="6.2"/><path d="M0-4.2 4.2 0 0 4.2-4.2 0Z M-8.2 0H-10M8.2 0H10 M0-8.2V-12M0 8.2V12"/></g>').join('') + '</g>', '0 0 30 240') },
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
