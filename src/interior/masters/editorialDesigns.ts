import type { InteriorLayout } from '../../core/types';

export interface EditorialDesignProfile {
  section: 'plain' | 'center' | 'rule' | 'paired-rule' | 'edge' | 'band';
  subFont: 'serif' | 'sans' | 'kai';
  caption: 'start' | 'center';
  table: 'three-line' | 'ruled' | 'compact' | 'tint';
  toc: 'leaders' | 'grid' | 'quiet' | 'chart';
  headFont: 'serif' | 'sans' | 'kai' | 'mono';
  headAlign: 'center' | 'outer';
  intent: string;
}
type Row = [string, EditorialDesignProfile['section'], EditorialDesignProfile['subFont'], EditorialDesignProfile['caption'], EditorialDesignProfile['table'], EditorialDesignProfile['toc'], EditorialDesignProfile['headFont'], EditorialDesignProfile['headAlign'], string];

/** R2 design vocabulary; independent of decorative opening assets. */
const rows: Row[] = [
  ["wenheng","plain","serif","center","three-line","leaders","serif","outer","Universal 文衡：左對齊朱色節號、衡線、三線表"],
  ["yunzhang","plain","serif","center","three-line","leaders","serif","outer","Universal 雲章：古金節號、青色引文與題簽"],
  ["shuyuan","plain","serif","start","ruled","leaders","serif","outer","Universal 書院：窗格節題、考據旁註與木褐題簽"],
  ["jinshi","plain","serif","start","compact","leaders","serif","outer","Universal 金石：朱印、考據引文與點線目錄"],
  ["jingshi","edge","sans","start","tint","leaders","serif","outer","Universal 經世：朱紅側線、黑體節題與政策研究資料表"],
  ["gezhi","plain","serif","start","three-line","leaders","serif","outer","Universal 格致：青色節號、古銅短線與精密圖譜"],
  ["boya-research","plain","serif","center","three-line","leaders","serif","outer","綜合研究：寬鬆學術層級"],
  ["xueyuan","paired-rule","serif","center","three-line","leaders","sans","center","學位論文：章節層級、正式圖表及居中書眉"],
  ["jingwei","edge","sans","start","compact","grid","sans","outer","現代網格：切口旁註待接入，節題錨定"],
  ["lixing","plain","sans","start","three-line","quiet","sans","outer","極簡：純文字節奏及無點線目錄"],
  ["shuju","rule","sans","start","compact","grid","sans","outer","統計報告：緊湊表與雙欄資料層次"],
  ["guancha","edge","sans","start","tint","grid","sans","center","智庫：摘要欄待接入、分層資料呈現"],
  ["lunzheng","rule","serif","start","three-line","grid","sans","outer","論證：節題明確、子命題採正文襯線"],
  ["celue","band","sans","start","ruled","grid","sans","outer","政策設計：模組節題、制度矩陣"],
  ["pinggu","edge","sans","start","ruled","grid","sans","outer","評估：指標表、細線對照"],
  ["moxing","plain","sans","center","compact","grid","mono","outer","實證模型：公式與黑白統計表"],
  ["qingxu","center","serif","center","three-line","quiet","serif","center","東方散文：輕宋、題辭與疏朗目錄"],
  ["modian","plain","serif","center","three-line","leaders","serif","outer","Universal 墨典：雙線版框、朱色節號與古籍版心"],
  ["yaji","plain","kai","center","three-line","quiet","kai","center","文人詩文：保留段落和詩行節奏"],
  ["cangshu","paired-rule","serif","start","ruled","leaders","serif","center","典籍整理：雙界線與版本著錄"],
  ["fengwu","edge","serif","start","three-line","leaders","serif","outer","文化地理：地名註釋、靠左圖說"],
  ["boya-humanities","plain","serif","start","three-line","quiet","sans","center","通識讀本：簡明圖說與安靜書眉"],
  ["shiyi","center","kai","start","three-line","quiet","serif","center","文學研究：詩行及短章分隔"],
  ["shilun","rule","serif","start","ruled","leaders","serif","outer","史論：史料層次及紀年表"],
  ["collegiate","center","serif","center","three-line","leaders","serif","outer","英式專著：節題與傳統學術圖表"],
  ["english-humanities","plain","serif","start","three-line","leaders","serif","outer","英式人文：長引文與文字主導"],
  ["english-theory","plain","serif","center","compact","grid","serif","outer","英式理論：密集證明及命題"],
  ["modern-academic","rule","sans","start","three-line","grid","sans","outer","現代實證專著：章節與數據分區"],
  ["comparative","edge","serif","start","ruled","leaders","sans","outer","比較研究：雙欄及對照表"],
  ["global-studies","rule","sans","start","tint","grid","serif","outer","區域研究：地圖圖說與資料區分"],
  ["interdisciplinary","edge","sans","center","three-line","grid","sans","outer","跨學科：多元模組、切口註釋待接入"],
  ["international","plain","serif","center","compact","leaders","serif","outer","國際論文集：雙欄與緊湊表"],
  ["hexu","center","serif","center","three-line","quiet","serif","outer","日式學術：章節居中，橫直排另驗"],
  ["dongya","paired-rule","serif","start","three-line","leaders","serif","outer","漢和研究：對讀結構待接入"],
  ["fengya","plain","serif","center","three-line","quiet","serif","center","小開本：輕宋、少修飾"],
  ["chosonhak","rule","serif","center","three-line","leaders","sans","outer","韓式學術：中韓文獻、節題及學術圖表"],
  ["yanxiu","band","sans","start","tint","grid","sans","outer","教材：學習目標與案例欄待接入"],
  ["keji","rule","sans","start","ruled","grid","mono","outer","技術專著：程式碼、公式、工程表"],
  ["shengtai","edge","sans","start","tint","grid","serif","outer","生態研究：環境資料與圖說"],
  ["zonghe","band","sans","center","three-line","grid","sans","center","應用出版：模組化節題與清晰導航"],
  ["ink-landscape","center","kai","center","three-line","quiet","kai","center","水墨：正文疏朗、圖版題跋待接入"],
  ["huizhou","edge","serif","start","ruled","leaders","serif","outer","建築史：測繪著錄與旁註待接入"],
  ["dunhuang","paired-rule","serif","start","three-line","chart","serif","outer","敦煌藝術：圖錄式目錄與作品著錄待接入"],
  ["maritime","rule","serif","start","compact","leaders","sans","outer","海洋史：雙欄、海圖與座標表"],
  ["cosmic","rule","sans","center","compact","grid","mono","outer","科學圖解：公式與星圖索引"],
  ["urban","edge","sans","start","ruled","grid","sans","outer","城市研究：案例側欄與比較矩陣待接入"],
  ["creative-arts","band","sans","start","three-line","grid","sans","center","藝術圖錄：作品著錄與自由網格待接入"],
  ["natural-sciences","rule","serif","start","ruled","leaders","sans","outer","自然史：分類層級、標本圖說與尺度待接入"],
];
export const EDITORIAL_DESIGNS: Readonly<Partial<Record<string, EditorialDesignProfile>>> = Object.fromEntries(
  rows.map(([id, section, subFont, caption, table, toc, headFont, headAlign, intent]) => [
    'psg-' + id, { section, subFont, caption, table, toc, headFont, headAlign, intent },
  ]),
);

/** Horizontal masters only; vertical needs its own acceptance. */
export function editorialDesignClass(layout: Pick<InteriorLayout, 'template' | 'masterRevision' | 'direction'>): string {
  const p = layout.direction !== 'vertical' ? EDITORIAL_DESIGNS[layout.template] : undefined;
  if (!p) return '';
  return ['psg-design-r2', 'ed-sec-' + p.section, 'ed-sub-' + p.subFont, 'ed-cap-' + p.caption,
    'ed-table-' + p.table, 'ed-toc-' + p.toc, 'ed-head-' + p.headFont, 'ed-head-align-' + p.headAlign].join(' ');
}

/** R5 component profile: orthogonal physical and typographic rules, applied
 * only to authored elements, never used to synthesize manuscript content. */
export type ComponentTreatment = 'classic' | 'plain' | 'rule' | 'frame' | 'band' | 'archive';
export type ComponentFocus = 'argument' | 'evidence' | 'policy' | 'data' | 'literature' | 'catalogue' | 'learning' | 'technical';
export interface EditorialComponentProfile {
  treatment: ComponentTreatment;
  focus: ComponentFocus;
  padding: number;
  rhythm: number;
  recordShare: number;
  legend: 'list' | 'compact';
}
type ComponentRow = [string,ComponentTreatment,ComponentFocus,number,number,number,EditorialComponentProfile['legend']];
const componentRows: ComponentRow[] = [
  ['wenheng','classic','argument',.9,1,40,'list'],
  ['yunzhang','frame','literature',.8,1.1,42,'list'],
  ['shuyuan','archive','evidence',.65,.9,46,'compact'],
  ['jinshi','archive','catalogue',.45,.75,48,'compact'],
  ['jingshi','rule','policy',.8,1,44,'list'],
  ['gezhi','classic','argument',.85,1.1,38,'list'],
  ['boya-research','classic','evidence',1,1.15,42,'list'],
  ['xueyuan','frame','argument',.7,.95,40,'compact'],
  ['jingwei','rule','evidence',.6,.85,42,'compact'],
  ['lixing','plain','argument',.35,.85,36,'list'],
  ['shuju','rule','data',.45,.7,44,'compact'],
  ['guancha','band','policy',.65,.9,45,'compact'],
  ['lunzheng','rule','argument',.75,1.05,40,'list'],
  ['celue','band','policy',.9,1.05,46,'list'],
  ['pinggu','frame','data',.55,.8,48,'compact'],
  ['moxing','plain','data',.4,.75,38,'compact'],
  ['qingxu','plain','literature',1.1,1.25,35,'list'],
  ['modian','archive','literature',1,1.1,38,'list'],
  ['yaji','plain','literature',1.25,1.3,36,'list'],
  ['cangshu','frame','catalogue',.8,.9,48,'compact'],
  ['fengwu','archive','evidence',.85,1.05,42,'list'],
  ['boya-humanities','plain','learning',.85,1.15,40,'list'],
  ['shiyi','classic','literature',1.2,1.3,36,'list'],
  ['shilun','rule','evidence',.75,.95,46,'list'],
  ['collegiate','classic','argument',.8,1.15,39,'list'],
  ['english-humanities','plain','literature',.9,1.2,40,'list'],
  ['english-theory','plain','argument',.5,.8,37,'compact'],
  ['modern-academic','rule','data',.65,.9,42,'compact'],
  ['comparative','frame','evidence',.65,.95,50,'list'],
  ['global-studies','band','evidence',.7,1,44,'list'],
  ['interdisciplinary','rule','technical',.6,.95,40,'list'],
  ['international','classic','data',.45,.8,41,'compact'],
  ['hexu','classic','literature',.9,1.1,40,'list'],
  ['dongya','archive','evidence',.7,1,50,'list'],
  ['fengya','plain','literature',.7,1.25,34,'list'],
  ['chosonhak','rule','evidence',.8,1.1,43,'list'],
  ['yanxiu','frame','learning',.95,1.1,45,'list'],
  ['keji','band','technical',.6,.8,38,'compact'],
  ['shengtai','rule','data',.75,1,43,'list'],
  ['zonghe','band','learning',.85,1.05,42,'list'],
  ['ink-landscape','plain','catalogue',1.15,1.35,32,'list'],
  ['huizhou','archive','catalogue',.7,.95,44,'list'],
  ['dunhuang','frame','catalogue',.85,1.1,35,'list'],
  ['maritime','rule','evidence',.55,.85,40,'compact'],
  ['cosmic','plain','technical',.45,.8,35,'compact'],
  ['urban','band','policy',.75,.9,48,'compact'],
  ['creative-arts','band','catalogue',1,1.15,33,'list'],
  ['natural-sciences','archive','technical',.65,.85,45,'compact'],
];
export const EDITORIAL_COMPONENTS: Readonly<Partial<Record<string,EditorialComponentProfile>>> = Object.fromEntries(
  componentRows.map(([id,treatment,focus,padding,rhythm,recordShare,legend])=>['psg-'+id,{treatment,focus,padding,rhythm,recordShare,legend}]),
);
export function editorialComponentClass(layout: Pick<InteriorLayout,'template'|'direction'>): string {
  const p=layout.direction!=='vertical'?EDITORIAL_COMPONENTS[layout.template]:undefined;
  return p?'psg-components-r5 ec-'+p.treatment+' ec-focus-'+p.focus+' ec-legend-'+p.legend:'';
}
export function editorialComponentVars(layout: Pick<InteriorLayout,'template'|'direction'>): Record<string,string> {
  const p=layout.direction!=='vertical'?EDITORIAL_COMPONENTS[layout.template]:undefined;
  return p?{'--ec-padding':p.padding+'em','--ec-rhythm':String(p.rhythm),'--ec-record':p.recordShare+'fr','--ec-image':(100-p.recordShare)+'fr'}:{};
}

/** R6 contents profiles: measured hierarchy, not a second page-number source.
 * All lengths are relative to the actual body font size. */
export interface EditorialTocProfile {
  treatment: 'traditional'|'aligned'|'quiet'|'catalogue'|'chapter-rule'|'section-rule';
  font: 'head'|'body'|'sans'|'kai';
  leading: number;
  indent: number;
  chapterGap: number;
  partGap: number;
  folioWidth: number;
  leader: 'dotted'|'solid'|'dashed';
  number: 'natural'|'aligned';
}
type TocRow = [string,EditorialTocProfile['treatment'],EditorialTocProfile['font'],number,number,number,number,number,EditorialTocProfile['leader'],EditorialTocProfile['number']];
const tocRows: TocRow[] = [
  ['wenheng','traditional','head',2.15,1.8,.55,1.05,2.6,'dotted','natural'],
  ['yunzhang','traditional','head',2.05,2,.65,1.2,2.6,'dotted','natural'],
  ['shuyuan','chapter-rule','body',1.65,1.5,.45,.9,2.8,'dotted','aligned'],
  ['jinshi','aligned','sans',1.65,1.15,.3,.7,3,'dotted','aligned'],
  ['jingshi','chapter-rule','sans',2.05,1.5,.55,1.1,3,'dotted','aligned'],
  ['gezhi','aligned','head',2.15,1.65,.5,.95,2.8,'dotted','aligned'],
  ['boya-research','traditional','body',1.9,1.8,.6,1.1,2.6,'dotted','natural'],
  ['xueyuan','traditional','head',1.8,2,.45,1,3,'dotted','aligned'],
  ['jingwei','aligned','sans',1.55,1.3,.4,.85,3.2,'dotted','aligned'],
  ['lixing','quiet','sans',1.9,1.4,.65,1.2,2.6,'dotted','natural'],
  ['shuju','aligned','sans',1.45,1.1,.3,.75,3.4,'dotted','aligned'],
  ['guancha','chapter-rule','sans',1.6,1.4,.55,1,3.1,'dotted','aligned'],
  ['lunzheng','chapter-rule','head',1.75,1.5,.6,1.05,2.8,'dotted','aligned'],
  ['celue','section-rule','sans',1.7,1.4,.65,1.15,3.2,'dotted','aligned'],
  ['pinggu','aligned','sans',1.55,1.2,.35,.8,3.3,'dotted','aligned'],
  ['moxing','aligned','sans',1.5,1.3,.3,.8,3.1,'dotted','aligned'],
  ['qingxu','quiet','body',2.1,1.7,.8,1.4,2.5,'dotted','natural'],
  ['modian','traditional','body',2.08,1.8,.75,1.3,2.5,'dotted','natural'],
  ['yaji','quiet','kai',2.15,1.6,.85,1.45,2.4,'dotted','natural'],
  ['cangshu','catalogue','head',1.75,1.7,.6,1.1,3,'dotted','aligned'],
  ['fengwu','traditional','body',1.85,1.6,.55,1.05,2.7,'dotted','natural'],
  ['boya-humanities','quiet','body',1.95,1.5,.65,1.15,2.6,'dotted','natural'],
  ['shiyi','quiet','kai',2.2,1.7,.85,1.5,2.4,'dotted','natural'],
  ['shilun','chapter-rule','head',1.75,1.8,.55,1.15,3,'dotted','aligned'],
  ['collegiate','traditional','head',1.85,1.65,.6,1.1,2.7,'dotted','natural'],
  ['english-humanities','traditional','body',1.95,1.55,.7,1.25,2.7,'dotted','natural'],
  ['english-theory','aligned','body',1.55,1.4,.4,.85,2.8,'dotted','aligned'],
  ['modern-academic','chapter-rule','sans',1.65,1.35,.5,1,3.2,'dotted','aligned'],
  ['comparative','section-rule','head',1.8,1.55,.6,1.15,3,'dotted','aligned'],
  ['global-studies','chapter-rule','sans',1.7,1.45,.55,1.1,3.1,'dotted','aligned'],
  ['interdisciplinary','aligned','sans',1.65,1.25,.45,.95,3.2,'dotted','aligned'],
  ['international','traditional','body',1.6,1.45,.4,.9,2.9,'dotted','natural'],
  ['hexu','quiet','head',1.95,1.7,.7,1.25,2.6,'dotted','natural'],
  ['dongya','traditional','head',1.85,1.9,.6,1.15,2.8,'dotted','aligned'],
  ['fengya','quiet','body',2.05,1.35,.75,1.3,2.4,'dotted','natural'],
  ['chosonhak','traditional','head',1.8,1.7,.55,1.1,2.9,'dotted','aligned'],
  ['yanxiu','section-rule','sans',1.8,1.45,.7,1.25,3.1,'dotted','aligned'],
  ['keji','aligned','sans',1.5,1.2,.35,.8,3.3,'dotted','aligned'],
  ['shengtai','chapter-rule','sans',1.75,1.4,.55,1.05,3,'dotted','aligned'],
  ['zonghe','section-rule','sans',1.7,1.5,.65,1.2,3,'dotted','aligned'],
  ['ink-landscape','quiet','kai',2.2,1.8,.9,1.5,2.5,'dotted','natural'],
  ['huizhou','catalogue','head',1.8,1.6,.65,1.2,2.9,'dotted','aligned'],
  ['dunhuang','catalogue','head',1.95,1.7,.8,1.35,3,'dotted','natural'],
  ['maritime','aligned','body',1.65,1.3,.45,.95,3,'dotted','aligned'],
  ['cosmic','aligned','sans',1.55,1.25,.35,.85,3.4,'dotted','aligned'],
  ['urban','chapter-rule','sans',1.65,1.35,.55,1.05,3.3,'dotted','aligned'],
  ['creative-arts','catalogue','sans',1.9,1.4,.8,1.4,3.2,'dotted','natural'],
  ['natural-sciences','catalogue','body',1.7,1.5,.5,1,3.1,'dotted','aligned'],
];
export const EDITORIAL_TOCS: Readonly<Partial<Record<string,EditorialTocProfile>>> = Object.fromEntries(
  tocRows.map(([id,treatment,font,leading,indent,chapterGap,partGap,folioWidth,leader,number])=>['psg-'+id,{treatment,font,leading,indent,chapterGap,partGap,folioWidth,leader,number}]),
);
export function editorialTocClass(layout: Pick<InteriorLayout,'template'|'direction'>): string {
  const p=layout.direction!=='vertical'?EDITORIAL_TOCS[layout.template]:undefined;
  return p?'psg-toc-r6 et-'+p.treatment+' et-num-'+p.number:'';
}
export function editorialTocVars(layout: Pick<InteriorLayout,'template'|'direction'>): Record<string,string> {
  const p=layout.direction!=='vertical'?EDITORIAL_TOCS[layout.template]:undefined;
  return p?{'--et-font':'var(--f-'+p.font+')','--et-leading':String(p.leading),'--et-indent':p.indent+'em','--et-chapter-gap':p.chapterGap+'em','--et-part-gap':p.partGap+'em','--et-folio-width':p.folioWidth+'em','--et-leader':p.leader}:{};
}
