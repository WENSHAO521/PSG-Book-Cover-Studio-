import { LAND_ROWS } from './worldDots';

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
  'A03-shuyuan-circle': { medium:'css', provenance:'repository-original', render:()=>CSS('shuyuan-medallion',
    '<i class="medallion-ring"></i><i class="medallion-inner"></i><i class="academy-roof"></i><i class="academy-wall"></i><i class="academy-door"></i><i class="academy-steps"></i><i class="academy-tree left"></i><i class="academy-tree right"></i>') },
  'A04-jinshi-rubbing': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="18" height="240" fill="#343633"/><g fill="none" stroke="#c1bcb0" stroke-width=".45"><path d="M2 0V240M16 0V240"/>'+Array.from({length:15},(_,i)=>'<g transform="translate(0 '+(i*16)+')"><path d="M4 3H14V13H4Z M6 5H12V11H6Z M4 8H6M12 8H14 M9 3V5M9 11V13"/><path d="'+(i%2?'M6 5 12 11M12 5 6 11':'M7 8H11M9 6V10')+'" stroke="#8f8e83"/></g>').join('')+'</g>', '0 0 18 240') },
  'A06-gezhi-landscape': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke="#3d617b" stroke-width=".48"><path d="M15 55H155M85 8V64" stroke="#b5c3cc"/><circle cx="85" cy="37" r="24"/><circle cx="61" cy="37" r="24"/><circle cx="109" cy="37" r="24"/><path d="M61 13 109 13 133 37 109 61 61 61 37 37Z M37 37 85 13 133 37 85 61Z"/><path d="M61 13 61 61M109 13V61" stroke-dasharray="1.6 2"/></g><g fill="#3d617b"><circle cx="37" cy="37" r="1"/><circle cx="85" cy="37" r="1.2"/><circle cx="133" cy="37" r="1"/></g>', '0 0 170 70') },
  'A07-boya-ridges': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke="#80786b" stroke-width=".45"><path d="M12 40H164M12 43H164M12 49H164"/><path d="M12 28Q28 21 44 29L88 40 132 29Q148 21 164 28V40H12Z M88 40V19 M18 25Q53 18 88 34Q123 18 158 25 M23 22Q55 15 88 30Q121 15 153 22 M31 19Q59 13 88 26Q117 13 145 19"/><path d="M12 46H164" stroke="#b2a18a" stroke-dasharray="2 2"/></g><path d="M85 38H91V49H85Z" fill="#9b7d58"/>', '0 0 176 58') },
  'A08-xueyuan-hall': { medium:'css', provenance:'repository-original', render:()=>CSS('xueyuan-portico',
    '<i class="portico-pediment"></i><i class="portico-frieze"></i><i class="portico-shadow"></i>'+Array.from({length:6},(_,i)=>'<i class="portico-column" style="--x:'+(14+i*13)+'%"></i>').join('')+'<i class="portico-stairs"></i>') },
  'A33-hexu-gate': { medium:'css', provenance:'repository-original', render:()=>CSS('hexu-gate',
    '<i class="hexu-sun"></i><i class="hexu-water"></i><i class="hexu-cap"></i><i class="hexu-beam"></i><i class="hexu-post left"></i><i class="hexu-post right"></i><i class="hexu-tablet"></i><i class="hexu-path"></i>') },
  'A34-dongya-plum': { medium:'css', provenance:'repository-original', render:()=>CSS('dongya-rosette',
    '<i class="rosette-ring"></i><i class="rosette-inner"></i>'+Array.from({length:8},(_,i)=>'<i class="rosette-petal" style="--angle:'+(i*45)+'deg"></i>').join('')+'<i class="rosette-heart"></i>') },
  'A36-choson-hall': { medium:'css', provenance:'repository-original', render:()=>CSS('choson-dancheong',
    '<i class="dancheong-roof"></i><i class="dancheong-eaves"></i><i class="dancheong-frieze"></i><i class="dancheong-wall"></i>'+Array.from({length:6},(_,i)=>'<i class="dancheong-post" style="--x:'+(18+i*12)+'%"></i>').join('')+'<i class="dancheong-base"></i>') },
  'A17-qingxu-plum': { medium:'css', provenance:'repository-original', render:()=>CSS('qingxu-plum',
    '<i class="plum-branch"></i><i class="plum-twig one"></i><i class="plum-twig two"></i>'+[[22,29,11],[42,23,14],[65,12,13],[76,38,10],[49,55,12],[88,24,7]].map(([x,y,z])=>'<i class="plum-flower" style="--x:'+x+'%;--y:'+y+'%;--s:'+z+'%"></i>').join('')+'<i class="plum-seal"></i>') },
  'A18-modian-landscape': { medium:'css', provenance:'repository-original', render:()=>CSS('modian-mist',
    '<i class="mist-sun"></i><i class="mist-ridge distant"></i><i class="mist-ridge middle"></i><i class="mist-ridge near"></i><i class="mist-river"></i><i class="mist-seal"></i>') },
  'A19-yaji-bamboo': { medium:'css', provenance:'repository-original', render:()=>CSS('yaji-bamboo',
    '<i class="bamboo-stem one"></i><i class="bamboo-stem two"></i><i class="bamboo-stem three"></i>'+[[29,23,-42,31],[29,26,26,24],[34,43,-27,29],[39,52,39,24],[61,23,-25,30],[60,37,23,24],[49,67,-37,29],[16,70,-50,24],[24,85,15,20]].map(([x,y,a,w])=>'<i class="bamboo-leaf" style="--x:'+x+'%;--y:'+y+'%;--a:'+a+'deg;--w:'+w+'%"></i>').join('')) },
  'A21-fengwu-landscape': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="185" height="130" fill="#edf0e7"/><g fill="none" stroke="#a2ae99" stroke-width=".65">'+Array.from({length:9},(_,i)=>'<path d="M-8 '+(15+i*7)+'Q35 '+(2+i*6)+' 55 '+(22+i*6)+'T112 '+(21+i*7)+'T195 '+(10+i*9)+'"/>').join('')+Array.from({length:7},(_,i)=>'<path d="M-5 '+(90+i*5)+'Q45 '+(64+i*6)+' 76 '+(93+i*4)+'T190 '+(78+i*7)+'"/>').join('')+'</g><path d="M-5 91Q29 54 65 75T121 57Q150 31 190 50L190 66Q151 49 131 72T67 89Q28 70-5 107Z" fill="#9bb8b8"/><path d="M-5 99Q29 62 65 82T126 65Q150 40 190 58" fill="none" stroke="#dce9e3" stroke-width="1"/><g stroke="#788b69" stroke-width=".55" fill="none"><path d="M18 32 45 46 57 36 27 24ZM45 46 70 59 81 49 57 36ZM18 32 9 43 35 57 45 46Z M103 98l28-15 29 13-29 20Z M112 94l29 16M121 89l29 15"/></g><g fill="#f7f1df" stroke="#766e58" stroke-width=".45">'+([[53,67],[63,66],[72,70],[121,82],[131,80],[140,84]] as const).map(([x,y])=>'<g transform="translate('+x+' '+y+')"><path d="M-3 0 0-2.8 3 0v4h-6Z"/><path d="M-4 0 0-3.5 4 0" fill="none" stroke="#4f5b4d"/></g>').join('')+'</g><path d="M6 9H179V121H6Z" fill="none" stroke="#74816f" stroke-width=".45"/>','0 0 185 130') },
  'A22-boya-flower': { medium:'css', provenance:'repository-original', render:()=>CSS('boya-botanical',
    '<i class="botanical-frame"></i><i class="botanical-stalk"></i><i class="botanical-stalk secondary"></i><i class="botanical-leaf one"></i><i class="botanical-leaf two"></i>'+[[49,21,28],[73,41,19],[29,46,16]].map(([x,y,z])=>'<i class="botanical-bloom" style="--x:'+x+'%;--y:'+y+'%;--s:'+z+'%"></i>').join('')+'<i class="botanical-scale"></i>') },
  'A23-shiyi-vine': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="20" height="210" fill="#f1ebdd"/><g fill="none" stroke="#a38a61" stroke-width=".35"><path d="M1.7 0V210M3.1 0V210M16.9 0V210M18.3 0V210"/><path d="M10 0'+Array.from({length:10},(_,i)=>'Q'+(i%2===0?2:18)+' '+(i*21+10.5)+' 10 '+((i+1)*21)).join('')+'"/></g>'+
    Array.from({length:10},(_,i)=>'<g transform="translate(10 '+(i*21+10.5)+') scale('+(i%2===0?1:-1)+' 1)"><path d="M0-7Q7-6 6 0Q2 0 0-7ZM0 4Q-7 1-6 8Q-2 10 0 4Z" fill="#b8a680" stroke="#9b8359" stroke-width=".35"/><path d="M-1 0 0-2 1 0 0 2Z" fill="#7a6243"/><path d="M-5-8Q-1-10 0-7M4 8Q7 9 7 6" fill="none" stroke="#9b8359" stroke-width=".35"/></g>').join(''),'0 0 20 210') },
  'A24-shilun-hall': { medium:'css', provenance:'repository-original', render:()=>CSS('shilun-archive',
    '<i class="archive-frame"></i><i class="archive-axis"></i><i class="archive-roof"></i><i class="archive-beam"></i><i class="archive-wall"></i><i class="archive-base"></i><i class="archive-measure"></i><i class="archive-seal"></i>') },
  'A26-eh-ridges': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="156" height="60" fill="#f3f0e8"/><g fill="none" stroke="#526d85" stroke-width=".45"><path d="M8 51H148M8 48H148M8 10H148"/><path d="M15 46Q28 43 39 27L55 37 72 16 94 38 107 25 130 43 141 46"/><path d="M15 46 39 33 55 41 72 23 94 43 107 31 130 46"/>'+Array.from({length:22},(_,i)=>'<path d="M'+(17+i*5.5)+' 46l3 -'+(4+Math.min(i,21-i)*.9)+'"/>').join('')+'<path d="M10 8v44M146 8v44" stroke="#a5a49a"/></g><g fill="#526d85"><path d="M69 16l3-4 3 4z"/><rect x="10" y="53" width="18" height=".7"/><rect x="30" y="53" width="9" height=".7" opacity=".45"/></g>','0 0 156 60') },
  'A30-global-map': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect x="1" y="1" width="168" height="64" fill="#edf1ee" stroke="#80938d" stroke-width=".4"/><g fill="none" stroke="#b0c4be" stroke-width=".3">'+Array.from({length:11},(_,i)=>'<path d="M'+(8+i*15.4)+' 6V60"/>').join('')+Array.from({length:7},(_,i)=>'<path d="M8 '+(6+i*9)+'H162"/>').join('')+'</g><g fill="#36675e">'+LAND_ROWS.map((row,y)=>Array.from({length:180},(_,x)=>((parseInt(row[Math.floor(x/4)]??'0',16)>>(3-x%4))&1)===1?'<rect x="'+(8+x*154/180).toFixed(2)+'" y="'+(6+y*54/LAND_ROWS.length).toFixed(2)+'" width=".65" height=".65" rx=".1"/>':'').join('')).join('')+'</g><path d="M8 36H162M85 6V60" fill="none" stroke="#ad8b57" stroke-width=".4" stroke-dasharray="1.3 1.2"/><path d="M8 4v-2M162 4v-2M8 62v2M162 62v2" fill="none" stroke="#80938d" stroke-width=".5"/>','0 0 170 66') },
  'A31-inter-flow': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g transform="translate(88 60)" fill="none" stroke-width=".55">'+Array.from({length:19},(_,i)=>'<ellipse rx="'+(12+i*3.4)+'" ry="'+(6+i*1.5)+'" transform="rotate('+(i*9-65)+')" stroke="'+(i%4===0?'#ad8058':'#607e86')+'" opacity="'+(.9-i*.025).toFixed(2)+'"/>').join('')+'<path d="M-72 0H72M0-48V48" stroke="#aeb6b3" stroke-dasharray="2 2"/><path d="M-64 34Q-32-23 0 0T64-34M-64-34Q-32 23 0 0T64 34" stroke="#365d68" stroke-width=".8"/><g fill="#ad8058" stroke="none"><circle r="1.7"/><circle cx="-64" cy="34" r="1.5"/><circle cx="64" cy="-34" r="1.5"/></g></g><path d="M12 10h8M12 10v8M164 110h-8M164 110v-8" fill="none" stroke="#6d8385" stroke-width=".6"/>','0 0 176 120') },
  'A32-intl-globe': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g transform="translate(46 45)" fill="none" stroke="#42687d" stroke-width=".55"><circle r="35" fill="#eaf0ed"/><circle r="39" stroke="#a1aaa4" stroke-dasharray="1 2"/><ellipse rx="23.3" ry="35"/><ellipse rx="9.3" ry="35"/><ellipse rx="35" ry="12"/><path d="M-35 0H35M0-35V35M-28-21Q0-12 28-21M-28 21Q0 12 28 21"/><ellipse rx="46" ry="15" transform="rotate(-32)" stroke="#b18b57" stroke-width=".8"/><path d="M-31-34 31 34" stroke="#b18b57" stroke-dasharray="1.5 1.5"/><g fill="#b18b57" stroke="none"><circle cx="-27" cy="26" r="1.7"/><circle cx="27" cy="-26" r="1.7"/></g></g><path d="M36 89H56M41 87H51" stroke="#42687d" stroke-width=".65" fill="none"/>','0 0 92 92') },
  'A38-keji-flow': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke-linecap="round">'+Array.from({length:17},(_,i)=>'<path d="M-6 '+(i*6+15)+'H'+(19+i*4)+'L'+(35+i*4)+' '+(i*6-1)+'H'+(103+i*2)+'L'+(123+i*2)+' '+(i*6+19)+'H191" stroke="'+(i%4===0?'#d1c38f':'#75aabd')+'" stroke-width="'+(i%4===0?.8:.4)+'" opacity="'+(i%4===0?.9:.55)+'"/>').join('')+'<rect x="77" y="40" width="31" height="31" rx="2" fill="#152e44" stroke="#9ebec7" stroke-width=".8"/><rect x="82" y="45" width="21" height="21" fill="none" stroke="#d1c38f" stroke-width=".55"/><path d="M87 50h11v11H87zM92.5 50v11M87 55.5h11" stroke="#99c7d1" stroke-width=".6"/>'+Array.from({length:7},(_,i)=>'<path d="M'+(80+i*4)+' 35v5M'+(80+i*4)+' 71v5M72 '+(43+i*4)+'h5M108 '+(43+i*4)+'h5" stroke="#d1c38f" stroke-width=".45"/>').join('')+'</g><g fill="#d4ebeb">'+Array.from({length:12},(_,i)=>'<circle cx="'+(19+i*13)+'" cy="'+(12+(i*17)%85)+'" r=".9"/>').join('')+'</g>','0 0 185 110') },
  'A39-shengtai-leaves': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<g fill="none" stroke="#728775" stroke-width=".65" stroke-linecap="round"><path d="M18 89Q42 66 72 18M37 69Q25 43 25 26M52 48Q74 48 91 36"/><path d="M18 93h76" stroke="#c3c9bb" stroke-dasharray="1 2"/></g>'+
    ([[25,26,-100,18],[38,53,-150,25],[72,18,-50,28],[59,41,-30,22],[91,36,-17,21],[40,68,12,24]] as const).map(([x,y,a,l],i)=>'<g transform="translate('+x+' '+y+') rotate('+a+')"><path d="M0 0Q'+(l*.45)+' -'+(l*.48)+' '+l+' 0Q'+(l*.45)+' '+(l*.35)+' 0 0Z" fill="'+(i%2===0?'#dbe5cf':'#9cb995')+'" stroke="#587a5e" stroke-width=".55"/><path d="M0 0H'+l+Array.from({length:5},(_,j)=>' M'+(l*(j+1)/7)+' 0l'+(l*.16)+' -'+(l*.12)+' M'+(l*(j+1)/7)+' 0l'+(l*.15)+' '+(l*.1)).join('')+'" fill="none" stroke="#587a5e" stroke-width=".34"/></g>').join('')+
    '<path d="M14 8h8M14 8v8M96 86h-8M96 86v-8" fill="none" stroke="#b1bbaa" stroke-width=".5"/>','0 0 110 100') },
  // Signature plates: original editorial compositions, not reproductions,
  // measured surveys, navigational charts, astronomical observations or specimens.
  'A41-ink-landscape-opening': { medium:'css', provenance:'repository-original', render:()=>CSS('ink-scroll',
    '<i class="scroll-mountain far"></i><i class="scroll-mountain left"></i><i class="scroll-mountain right"></i><i class="scroll-water"></i><i class="scroll-boat"></i><i class="scroll-seal"></i>') },
  'V42-huizhou-elevation': { medium:'css', provenance:'repository-original', render:()=>CSS('huizhou-houses',
    '<i class="huizhou-mist"></i>'+[0,1,2].map(n=>'<i class="huizhou-house h'+n+'"></i>').join('')+'<i class="huizhou-ground"></i><i class="huizhou-seal"></i>') },
  'V43-dunhuang-caisson': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="120" height="120" fill="#253e3c"/><rect x="3" y="3" width="114" height="114" fill="none" stroke="#bc9a62" stroke-width=".8"/><rect x="7" y="7" width="106" height="106" fill="#874c3b" stroke="#d8c496" stroke-width=".6"/><g transform="translate(60 60)"><path d="M0-49 49 0 0 49-49 0Z" fill="#d0b37a" stroke="#eed9ad" stroke-width=".6"/><rect x="-31" y="-31" width="62" height="62" fill="#335a58" stroke="#e1c99d" stroke-width=".7"/><circle r="29" fill="#9c553f" stroke="#d7c397" stroke-width=".7"/>'+
    Array.from({length:8},(_,i)=>'<g transform="rotate('+(i*45)+')"><path d="M0-27Q-12-17 0-8Q12-17 0-27Z" fill="#e1c38d" stroke="#493d31" stroke-width=".45"/><path d="M0-23Q-5-16 0-11Q5-16 0-23Z" fill="#547b70"/><path d="M0-49Q-7-42 0-34Q7-42 0-49Z" fill="#763f34" stroke="#3f5149" stroke-width=".45"/></g>').join('')+
    '<circle r="10" fill="#2d514d" stroke="#edd7a0" stroke-width=".8"/><circle r="4.5" fill="#c29c59"/><path d="M0-5 5 0 0 5-5 0Z" fill="#eedcb6"/></g>'+
    Array.from({length:4},(_,i)=>'<g transform="rotate('+(i*90)+' 60 60)"><path d="M10 10H43L10 43Z" fill="#d4b77d"/><path d="M13 13 35 13 13 35Z" fill="#3c6259"/><path d="M17 17h12L17 29Z" fill="#b36048"/><path d="M12 49V71M9 60H15" stroke="#e6cd99" stroke-width=".7"/></g>').join('')+
    '<rect x="1" y="1" width="118" height="118" fill="none" stroke="#d7c397" stroke-width=".4"/>','0 0 120 120') },
  'V44-maritime-rose': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="185" height="150" fill="#edf0e8"/><g fill="none" stroke="#9eafb0" stroke-width=".35">'+Array.from({length:11},(_,i)=>'<path d="M'+(8+i*16.9)+' 8V142"/>').join('')+Array.from({length:9},(_,i)=>'<path d="M8 '+(8+i*16.75)+'H177"/>').join('')+'</g><g transform="translate(92.5 72)" fill="none" stroke="#365c6e"><circle r="51" stroke-width=".55"/><circle r="47" stroke-width=".35"/><circle r="32" stroke-width=".4" stroke-dasharray="1 1.5"/>'+
    Array.from({length:32},(_,i)=>'<path d="M0-47V-'+(i%4===0?51:49)+'" transform="rotate('+(i*11.25)+')" stroke-width=".45"/>').join('')+
    Array.from({length:8},(_,i)=>'<g transform="rotate('+(i*45)+')"><path d="M0 -'+(i%2===0?44:33)+' -5 0 0 5Z" fill="'+(i%2===0?'#30556a':'#a58d61')+'" stroke-width=".45"/><path d="M0 -'+(i%2===0?44:33)+' 5 0 0 5Z" fill="#d4dfdc" stroke-width=".45"/></g>').join('')+
    '<circle r="4" fill="#edf0e8" stroke-width=".8"/></g><g fill="none" stroke="#749499" stroke-width=".7">'+Array.from({length:8},(_,i)=>'<path d="M-5 '+(118+i*4)+'Q25 '+(95+i*5)+' 48 '+(118+i*4)+'T108 '+(118+i*4)+'T190 '+(114+i*4)+'"/>').join('')+'</g><path d="M8 8H177V142H8Z" fill="none" stroke="#365c6e" stroke-width=".65"/>','0 0 185 150') },
  'V45-cosmic-stars': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="185" height="170" fill="#172c43"/><g transform="translate(92.5 79)" stroke="#567382" fill="none" stroke-width=".4"><circle r="64"/><circle r="49"/><circle r="33"/><circle r="17"/><path d="M-73 0H73M0-73V73"/>'+Array.from({length:12},(_,i)=>'<path d="M0-17V-64" transform="rotate('+(i*30)+')"/>').join('')+
    '<ellipse rx="70" ry="32" transform="rotate(-27)" stroke="#c6a76e" stroke-width=".85"/><ellipse rx="58" ry="39" transform="rotate(39)" stroke="#82a8b2" stroke-width=".6" stroke-dasharray="1.8 2"/><circle r="11" fill="#c6a76e" stroke="none"/><circle cx="-39" cy="20" r="4.1" fill="#a8c4cb" stroke="none"/><circle cx="49" cy="-29" r="2.5" fill="#dfd1a9" stroke="none"/></g><g fill="#e0e8df">'+
    Array.from({length:57},(_,i)=>'<circle cx="'+(7+((i*47+11)%171))+'" cy="'+(6+((i*29+17)%145))+'" r="'+(i%9===0?1.05:.42)+'" opacity="'+(i%3===0?.85:.45)+'"/>').join('')+
    '</g><g fill="none" stroke="#d9cfad" stroke-width=".5"><path d="M14 26h6M17 23v6M152 46h6M155 43v6M52 126h6M55 123v6"/></g><path d="M0 162 28 153 46 158 65 146 89 156 113 146 143 158 167 151 185 157V170H0Z" fill="#263f55"/>','0 0 185 170') },
  'A46-urban-skyline': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="200" height="138" fill="#eef0ed"/><g stroke="#b6c1bf" fill="none" stroke-width=".45"><path d="M0 101 100 53 200 101M0 122 100 74 200 122M16 138 100 98 184 138M0 78 100 30 200 78"/><path d="M0 101 76 138M35 84 147 138M75 65 200 126M125 65 0 126M165 84 53 138M200 101 124 138"/></g>'+
    ([[29,82,18,28,10],[55,92,19,50,12],[84,75,20,59,12],[108,94,21,37,12],[135,77,17,48,10],[162,100,19,34,10]] as const).map(([x,y,w,h,d],i)=>'<g stroke="#55666a" stroke-width=".48" stroke-linejoin="round"><path d="M'+x+' '+(y-h)+'h'+w+'l'+d+' -'+(d*.5)+'h-'+w+'Z" fill="#dce3df"/><path d="M'+x+' '+(y-h)+'h'+w+'v'+h+'h-'+w+'Z" fill="'+(i%2===0?'#a8b9b8':'#879d9f')+'"/><path d="M'+(x+w)+' '+(y-h)+'l'+d+' -'+(d*.5)+'v'+h+'l-'+d+' '+(d*.5)+'Z" fill="#617b80"/>'+Array.from({length:Math.floor(h/6)},(_,j)=>'<path d="M'+(x+2)+' '+(y-h+4+j*6)+'h'+(w-4)+'" stroke="#eef0ed" stroke-width=".65"/>').join('')+'</g>').join('')+
    '<path d="M4 112 95 69 101 73 10 116Z M105 102 177 136H189L114 98Z" fill="#bb9060" opacity=".8"/><path d="M8 8H192V130H8Z" fill="none" stroke="#899a97" stroke-width=".4"/>','0 0 200 138') },
  'A48-natural-leaf': { medium:'svg', provenance:'repository-original', render:()=>svg(
    '<rect width="190" height="162" fill="#f3f1e4"/><path d="M8 8H182V154H8Z" fill="none" stroke="#b7b39a" stroke-width=".55"/><g transform="translate(95 143) rotate(-23)"><path d="M0 0Q-2-14 0-28Q-40-44-43-84Q-43-110 0-134Q43-110 43-84Q40-44 0-28" fill="#a7bb91" stroke="#51765a" stroke-width=".8"/><path d="M0-134V0" stroke="#46684e" fill="none" stroke-width="1.15"/>'+
    Array.from({length:12},(_,i)=>{const y=-36-i*7.4;const w=36*Math.sin((i+1)*Math.PI/14);return '<g fill="none" stroke="#56785a" stroke-width=".45"><path d="M0 '+(y+7)+'Q-'+(w*.62).toFixed(1)+' '+(y+2)+' -'+w.toFixed(1)+' '+(y-7)+'M0 '+(y+7)+'Q'+(w*.62).toFixed(1)+' '+(y+2)+' '+w.toFixed(1)+' '+(y-7)+'"/><path d="M-'+(w*.45).toFixed(1)+' '+(y+1)+'l-'+(w*.13).toFixed(1)+' -4M'+(w*.45).toFixed(1)+' '+(y+1)+'l'+(w*.13).toFixed(1)+' -4" opacity=".65"/></g>';}).join('')+
    '</g><g stroke="#7e8f75" fill="none" stroke-width=".5"><path d="M135 29Q152 15 166 29Q152 47 135 29ZM135 29H166M143 29l5-7M150 29l5 7"/><circle cx="150" cy="77" r="15"/><path d="M137 77h26M150 64v26M139 68l22 18M139 86l22-18"/><path d="M134 132h29M134 129v6M163 129v6M140 130v4M146 130v4M152 130v4M158 130v4"/></g><path d="M17 146H65" stroke="#aaa58a" stroke-width=".45"/>','0 0 190 162') },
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
