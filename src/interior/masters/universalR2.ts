/** A01–A06: port of the approved Universal R2 proof compositions.
 * Only decorative elements; content is always rendered by the engine. */
import type { ArtworkPilot } from './editorialArtwork';

const wrap=(name:string,html:string):ArtworkPilot=>({medium:'css',provenance:'repository-original',render:()=>'<div class="ed-artwork u-r2 u-'+name+'" aria-hidden="true">'+html+'</div>'});
const cloud='<div class="cloud">'+Array.from({length:8},(_,i)=>'<i class="c'+(i+1)+'"></i>').join('')+'</div>';
const modianLeaf='<div class="leaf"><div class="columns">'+ '<span></span>'.repeat(4)+'</div></div>';
const modianPlate=modianLeaf+'<div class="bookheart"><i class="blackmouth"></i><span class="heart-title"></span><span class="heart-sub"></span><i class="tail"></i></div>'+modianLeaf+'<span class="seal">'+ '<b></b>'.repeat(4)+'</span>';
export const UNIVERSAL_R2_ART: Record<string,ArtworkPilot> = {
 'A01-wenheng-landscape':wrap('wenheng','<div class="field"><div class="panel"></div><div class="panel"></div></div><i class="axis"></i><i class="beam"></i><i class="weight l"></i><i class="weight r"></i><i class="pivot"></i><span class="stamp"></span>'),
 'A02-yunzhang-band':wrap('yunzhang','<div class="brocade">'+Array.from({length:14},()=>'<div class="motif">'+cloud+'</div>').join('')+'</div><div class="medal"><div class="motif m1">'+cloud+'</div><div class="motif m2">'+cloud+'</div><div class="seal"></div></div>'),
 'A03-shuyuan-circle':wrap('shuyuan','<i class="outer"></i><div class="lintel"></div><i class="gallery left"></i><i class="gallery right"></i><i class="inner"></i><div class="open"><i class="axis"></i></div><i class="steps"></i>'),
 'A04-jinshi-rubbing':wrap('jinshi','<div class="specimen">'+ '<span class="glyph"></span>'.repeat(4)+'</div><i class="grain"></i>'),
 'A18-modian-landscape':wrap('modian',modianPlate),
 'A06-gezhi-landscape':wrap('gezhi','<i class="square"></i><i class="dial"></i><i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i><i class="orbit o1"></i><i class="orbit o2"></i><i class="orbit o3"></i><i class="hub"></i><i class="marker" style="--x:12%;--y:66%"></i><i class="marker" style="--x:45%;--y:27%"></i><i class="inset"></i><i class="ruler"></i><i class="ruler2"></i>'),
};

/** Stable IDs, no legacy visual-version selector. Extend this registry as each new master is accepted. */
export const UNIVERSAL_MASTER_IDS = new Set(['psg-wenheng','psg-yunzhang','psg-shuyuan','psg-jinshi','psg-jingshi','psg-gezhi','psg-modian']);
export const isUniversalMaster = (id:string):boolean => UNIVERSAL_MASTER_IDS.has(id);
