/** Shared EPUB role CSS and resource-request plan. Publication is still gated.
 * A role's declared Unicode coverage is not proof of shaping or reader support. */
import type {FontRole,InteriorLayout} from '../core/types';
import {isOnlineFontId} from '../core/onlineFontIdentity';
import {parsePinnedBookFamily,pinnedBookFamily} from '../core/onlineFontReference';
import {fontStack,isVertical} from './engine';
type Group='cjk'|'latin'|'slot';
interface Family {family:string;group:Group}
export interface EpubFontRule {selector:string;families:Family[];generic:'serif'|'sans-serif';weight?:number}
export interface EpubFontPlan {rules:EpubFontRule[];css:string}
export interface EpubFontRequests {codes:Map<string,Set<number>>;required:Map<string,Set<number>>;weights:Map<string,Map<number,Set<number>>>}
const generic=(role:FontRole)=>role==='sans'?'sans-serif' as const:'serif' as const;
function roleFamilies(role:FontRole,layout:InteriorLayout):Family[]{
  const cjk=layout.fontFaces?.[role],latin=layout.fontFaces?.[`${role}Latin`];
  return fontStack(role,layout).flatMap(family=>parsePinnedBookFamily(family)?
    [{family,group:family===cjk&&family===latin?'slot' as const:family===cjk?'cjk' as const:family===latin?'latin' as const:'slot' as const}]:[]);
}
function ruleCss(r:EpubFontRule):string{
  return r.selector+'{font-family:'+r.families.map(f=>'"'+f.family+'"').concat(r.generic).join(',')+';font-synthesis:none;'+(r.weight?'font-weight:'+r.weight+';':'')+'}';
}
export function epubFontPlan(layout:InteriorLayout):EpubFontPlan{
  const rules:EpubFontRule[]=[];
  const role=(selector:string,key:FontRole,force=false)=>{
    const families=roleFamilies(key,layout);
    if(families.length||force)rules.push({selector,families,generic:generic(key)});
  };
  const body=roleFamilies(layout.bodyFont,layout);
  const heading=roleFamilies(layout.headFont,layout);
  if(body.length)role('.psg-epub-content,nav#toc',layout.bodyFont);
  if(heading.length||body.length)role('.psg-epub-content h1,.psg-epub-content h2,.psg-epub-content h3,.psg-epub-content h4,.psg-epub-content h5,.psg-epub-content h6,.psg-epub-content .ch-num,nav#toc h1',layout.headFont,true);
  // Preserve explicit vertical editorial Kai roles when that role is pinned.
  if(isVertical(layout))role('.vrtl .psg-epub-content .ch-head.es-CH-10 h1,.vrtl .psg-epub-content .ch-head.es-PART-04 h1,.vrtl .psg-epub-content .ch-head.es-FM-04 h1,.vrtl .psg-epub-content .ip-h.es-SEC-07,.vrtl .psg-epub-content .ip-h.es-SUB-05.ip-h4,.vrtl .psg-epub-content .es-paragraph-PARA-01 .ip-quote,.vrtl .psg-epub-content .es-paragraph-PARA-04 .ip-quote,.vrtl .psg-epub-content .es-character-CHR-01 em,.vrtl .psg-epub-content .es-character-CHR-04 em','kai');
  for(const [key,selector] of [
    ['titlePage','.titlepage,.titlepage h1,.titlepage p'],
    ['colophon','.colophon,.colophon h1,.colophon h2,.colophon p,.colophon th,.colophon td'],
  ] as const){
    const slot=layout.fontSlots?.[key];
    if(!slot||!isOnlineFontId(slot.font))continue;
    const family=pinnedBookFamily(slot.font,slot.onlinePin);
    if(!family)throw Error('EPUB 書稿缺少固定字體指紋：'+slot.font);
    rules.push({selector,families:[{family,group:'slot'}],generic:'serif',...(slot.weight?{weight:slot.weight}:{})});
  }
  return {rules,css:rules.map(ruleCss).join('\n')};
}
const cjk=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\u3000-\u303f\uff01-\uff60]/u;
const textChar=/[\p{Letter}\p{Number}\p{Mark}\u0021-\u007e]/u;
function add(map:Map<string,Set<number>>,family:string,cp:number){
  const set=map.get(family)??new Set<number>();set.add(cp);map.set(family,set);
}
/** Inspect the actual XHTML text and nearest scope, rather than the raw manuscript.
 * Explicit local font-family overrides are collected separately. */
export function collectEpubFontPlanRequests(chapters:readonly string[],plan:EpubFontPlan):EpubFontRequests{
  const codes=new Map<string,Set<number>>(),required=new Map<string,Set<number>>(),weights=new Map<string,Map<number,Set<number>>>();
  if(!plan.rules.length)return {codes,required,weights};
  const parser=new DOMParser();
  const precedence=[...plan.rules].reverse();
  for(const html of chapters){
    const doc=parser.parseFromString(html,'text/html');
    const walker=doc.createTreeWalker(doc.body,4);
    while(walker.nextNode()){
      const node=walker.currentNode,content=node.textContent??'';
      if(!content.trim())continue;
      let el=node.parentElement,rule:EpubFontRule|undefined;
      while(el){
        if(el.matches('script,style,code,pre,math,svg')||el.getAttribute('style')?.match(/(?:^|;)\s*font-family\s*:/i))break;
        rule=precedence.find(r=>el!.matches(r.selector));
        if(rule)break;
        el=el.parentElement;
      }
      if(!rule)continue;
      for(const ch of content){
        if(/\s/u.test(ch))continue;
        const cp=ch.codePointAt(0)!;
        for(const f of rule.families){
          add(codes,f.family,cp);
          if(f.group==='slot'||(f.group==='cjk'?cjk.test(ch):!cjk.test(ch)&&textChar.test(ch))){
            add(required,f.family,cp);
            if(rule.weight){const byWeight=weights.get(f.family)??new Map<number,Set<number>>();const set=byWeight.get(rule.weight)??new Set<number>();set.add(cp);byWeight.set(rule.weight,set);weights.set(f.family,byWeight);}
          }
        }
      }
    }
  }
  return {codes,required,weights};
}
