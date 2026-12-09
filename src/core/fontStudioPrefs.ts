/** Local, UI-only preferences. Never save manuscript excerpts, selection,
 * candidate font, language filters or project contents here. */
export type FontBrowseView='grid'|'list';
export type FontDensity='compact'|'standard'|'large';
export interface FontStudioPrefs {
  view:FontBrowseView;
  density:FontDensity;
  fullPreview?:boolean;
  compareSize:number;
  compareWeight:number;
  compareVertical:boolean;
}
export const FONT_STUDIO_PREFS_KEY='psg-font-studio-prefs-v1';
export function parseFontStudioPrefs(raw:unknown):FontStudioPrefs {
  const x=raw && typeof raw==='object'?raw as Record<string,unknown>:{};
  return {
    view:x.view==='list'?'list':'grid',
    density:x.density==='compact'||x.density==='large'?x.density:'standard',
    ...(typeof x.fullPreview==='boolean'?{fullPreview:x.fullPreview}:{}),
    compareSize:typeof x.compareSize==='number'&&Number.isFinite(x.compareSize)?Math.max(20,Math.min(72,Math.round(x.compareSize/2)*2)):36,
    compareWeight:typeof x.compareWeight==='number'&&[300,400,500,600,700,800,900].includes(x.compareWeight)?x.compareWeight:400,
    compareVertical:x.compareVertical===true,
  };
}
export function readFontStudioPrefs():FontStudioPrefs {
  try {return parseFontStudioPrefs(JSON.parse(localStorage.getItem(FONT_STUDIO_PREFS_KEY)??'null'));}catch{return parseFontStudioPrefs(null);}
}
export function writeFontStudioPrefs(prefs:FontStudioPrefs):void {
  try{localStorage.setItem(FONT_STUDIO_PREFS_KEY,JSON.stringify(parseFontStudioPrefs(prefs)));}catch{/* unavailable storage */}
}
