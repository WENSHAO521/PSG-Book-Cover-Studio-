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
  // R7 artwork completion: separate vector plates with authored motifs and no source-object claims.
  'A17-qingxu-plum': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke-linecap="round"><path d="M8 78Q18 66 42 60Q65 54 93 22M19 71Q34 47 23 26M42 60Q60 38 57 15M49 58Q70 65 88 49" stroke="#77736b" stroke-width="1.2"/><path d="M8 78Q26 68 42 60M42 60Q67 49 82 34" stroke="#2f3433" stroke-width="2.2"/><path d="M23 26q-8 10-12 22M57 15q-9 13-10 22M88 49q-8-4-16 4" stroke="#99948a" stroke-width=".6"/></g>'+
    [[23,26,5],[57,15,4.5],[93,22,5.6],[88,49,4],[47,42,3.5],[11,48,3.2]].map(([x,y,r],n)=>'<g transform="translate('+x+' '+y+') rotate('+(n*21)+')"><g fill="#f6f0e6" stroke="#a86561" stroke-width=".45">'+Array.from({length:5},(_,i)=>'<path d="M0 0Q-'+r+' -'+r+' 0 -'+(r*1.55)+'Q'+r+' -'+r+' 0 0" transform="rotate('+(i*72)+')"/>').join('')+'</g><circle r="1.05" fill="#a86561"/></g>').join('')+
    '<g fill="#9d3434"><rect x="12" y="86" width="7" height="7" rx=".2"/><path d="M13.5 87.5h4v4h-4zM15.5 87.5v4" fill="none" stroke="#f6f0e6" stroke-width=".45"/></g>','0 0 124 104') },
  'A18-modian-landscape': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<path d="M0 59 18 48 30 51 45 33 59 40 71 28 90 46 109 38 130 52 150 42V64H0Z" fill="#e4e5df"/><path d="M0 72 21 58 38 62 51 48 73 63 96 52 119 69 150 59V80H0Z" fill="#c7cbc2"/><g fill="#767e75"><path d="M0 91V72L13 62 22 65 33 75 44 71 58 81 76 83 86 92Z"/><path d="M108 92 117 76 130 71 139 56 150 62V92Z"/></g><g stroke="#454d46" fill="none" stroke-width=".35">'+Array.from({length:13},(_,i)=>'<path d="M'+(i*3)+' '+(71+(i%3)*4)+'l7 5 5 7"/>').join('')+'<path d="M137 67l-6 10-8 8M144 67l-3 10-10 12"/><path d="M66 76h36M79 80h26M49 88h38" stroke="#9da49d"/></g><g fill="#383d39"><path d="M82 72h15l-3 2H85Z"/><path d="M89 64v8h.5v-8z"/><path d="M90 65l5 6h-5z" fill="#c5c4b7"/><path d="M11 66l2-9 2 9zM15 69l3-10 3 10z"/></g>','0 0 150 92') },
  'A19-yaji-bamboo': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="#485b50"><path d="M13 120Q17 74 12 2L16 1Q21 75 17 120Z"/><path d="M32 120Q38 66 54 7L58 6Q42 65 36 120Z" opacity=".7"/><path d="M4 120Q5 85 1 48L3 47Q8 84 7 120Z" opacity=".42"/></g><g stroke="#e7e9de" stroke-width=".65"><path d="M14 23h4M15 46h4M16 70h4M16 95h4M49 30l5 1M43 52l5 1M37 78l5 1M33 103l4 1"/></g><g stroke="#46584e" stroke-width=".65" fill="none"><path d="M17 46Q30 34 44 34M18 69Q30 57 48 57M46 51Q58 39 70 44M39 78Q51 70 63 72M14 24Q22 15 35 18"/></g>'+
    [[28,32,-29],[36,36,26],[42,30,-46],[29,59,-8],[38,53,-42],[48,57,25],[59,41,-35],[64,43,19],[52,70,-34],[61,72,16],[24,16,-38],[33,18,17]].map(([x,y,a],i)=>'<path d="M0 0Q6-4 18-1Q10 4 0 0Z" fill="'+(i%3===0?'#87978b':'#46594c')+'" transform="translate('+x+' '+y+') rotate('+a+')" opacity="'+(i%3===0?.68:.92)+'"/>').join('')+
    '<path d="M9 114Q31 109 59 114" fill="none" stroke="#a6aaa0" stroke-width=".4"/>','0 0 72 120') },
  'A21-fengwu-landscape': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="185" height="130" fill="#edf0e7"/><g fill="none" stroke="#a2ae99" stroke-width=".65">'+Array.from({length:9},(_,i)=>'<path d="M-8 '+(15+i*7)+'Q35 '+(2+i*6)+' 55 '+(22+i*6)+'T112 '+(21+i*7)+'T195 '+(10+i*9)+'"/>').join('')+Array.from({length:7},(_,i)=>'<path d="M-5 '+(90+i*5)+'Q45 '+(64+i*6)+' 76 '+(93+i*4)+'T190 '+(78+i*7)+'"/>').join('')+'</g><path d="M-5 91Q29 54 65 75T121 57Q150 31 190 50L190 66Q151 49 131 72T67 89Q28 70-5 107Z" fill="#9bb8b8"/><path d="M-5 99Q29 62 65 82T126 65Q150 40 190 58" fill="none" stroke="#dce9e3" stroke-width="1"/><g stroke="#788b69" stroke-width=".55" fill="none"><path d="M18 32 45 46 57 36 27 24ZM45 46 70 59 81 49 57 36ZM18 32 9 43 35 57 45 46Z M103 98l28-15 29 13-29 20Z M112 94l29 16M121 89l29 15"/></g><g fill="#f7f1df" stroke="#766e58" stroke-width=".45">'+[[53,67],[63,66],[72,70],[121,82],[131,80],[140,84]].map(([x,y])=>'<g transform="translate('+x+' '+y+')"><path d="M-3 0 0-2.8 3 0v4h-6Z"/><path d="M-4 0 0-3.5 4 0" fill="none" stroke="#4f5b4d"/></g>').join('')+'</g><path d="M6 9H179V121H6Z" fill="none" stroke="#74816f" stroke-width=".45"/>','0 0 185 130') },
  'A22-boya-flower': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g stroke="#777a70" fill="none" stroke-linecap="round"><path d="M21 98Q52 79 49 18M35 86Q48 52 72 39M45 71Q27 56 19 43" stroke-width="1"/><path d="M35 86Q12 73 13 58Q30 66 35 86M46 70Q62 58 80 60Q67 77 46 70M49 48Q29 29 33 22Q48 28 49 48" fill="#d9dfd0" stroke-width=".6"/></g>'+
    [[49,18,12],[72,39,8],[19,43,6]].map(([x,y,r],n)=>'<g transform="translate('+x+' '+y+') rotate('+(15*n)+')"><g fill="#eee8f1" stroke="#88728d" stroke-width=".5">'+Array.from({length:8},(_,i)=>'<path d="M0 0C-'+(r*.55)+' -'+(r*.5)+' -'+(r*.52)+' -'+(r*1.3)+' 0 -'+(r*1.55)+'C'+(r*.52)+' -'+(r*1.3)+' '+(r*.55)+' -'+(r*.5)+' 0 0Z" transform="rotate('+(i*45)+')"/><path d="M0-2Q2-'+(r*.75)+' 0-'+(r*1.25)+'" transform="rotate('+(i*45)+')" fill="none" stroke-width=".3"/>').join('')+'</g><circle r="'+(r*.25)+'" fill="#b39b73"/><circle r="'+(r*.12)+'" fill="#84714f"/></g>').join('')+
    '<path d="M12 92h81" stroke="#b6a8ba" stroke-width=".45" stroke-dasharray="1 2" fill="none"/>','0 0 110 100') },
  'A23-shiyi-vine': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="20" height="210" fill="#f1ebdd"/><g fill="none" stroke="#a38a61" stroke-width=".35"><path d="M1.7 0V210M3.1 0V210M16.9 0V210M18.3 0V210"/><path d="M10 0'+Array.from({length:10},(_,i)=>'Q'+(i%2===0?2:18)+' '+(i*21+10.5)+' 10 '+((i+1)*21)).join('')+'"/></g>'+
    Array.from({length:10},(_,i)=>'<g transform="translate(10 '+(i*21+10.5)+') scale('+(i%2===0?1:-1)+' 1)"><path d="M0-7Q7-6 6 0Q2 0 0-7ZM0 4Q-7 1-6 8Q-2 10 0 4Z" fill="#b8a680" stroke="#9b8359" stroke-width=".35"/><path d="M-1 0 0-2 1 0 0 2Z" fill="#7a6243"/><path d="M-5-8Q-1-10 0-7M4 8Q7 9 7 6" fill="none" stroke="#9b8359" stroke-width=".35"/></g>').join(''),'0 0 20 210') },
  'A24-shilun-hall': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect x="9" y="5" width="152" height="65" fill="#f1eee5" stroke="#a69a83" stroke-width=".5"/><g fill="none" stroke="#655e51" stroke-width=".45" stroke-linejoin="round"><path d="M18 59H152M23 56H147M29 52H141M25 31Q42 30 50 20L85 12 120 20Q128 30 145 31L142 34H28Z M39 34H131V37H39Z M34 39H136V42H34Z M38 42V52M132 42V52M53 42V52M117 42V52M69 42V52M101 42V52M78 52V43H92V52"/><path d="M50 20 85 17 120 20M39 28H131M46 25H124"/>'+
    Array.from({length:14},(_,i)=>'<path d="M'+(49+i*5.5)+' 21L'+(33+i*8)+' 31"/>').join('')+'<path d="M15 64H155M85 8V11M85 60V67" stroke-dasharray="1.5 1.5"/><path d="M17 12V58M14 12H20M14 58H20M153 12V58M150 12H156M150 58H156" stroke="#9f8f77"/></g><g fill="#9f4f43"><rect x="139" y="60" width="9" height="6"/><path d="M141 61h5v4h-5z" fill="none" stroke="#f1eee5" stroke-width=".35"/></g>','0 0 170 78') },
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
