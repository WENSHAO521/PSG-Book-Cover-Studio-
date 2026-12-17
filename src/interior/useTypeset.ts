import { linkedRights, linkedPdfRights } from '../core/publishingRules';
import { WeightedLru } from '../core/weightedLru';
import { chapterRole, rolesOf, withRole } from '../core/structure';
import { loadMathFonts } from './math';
import { inlineFontFamilies } from './inlineFormat';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { customFontMeta, customFontsVersion, onCustomFonts } from '../core/customFonts';
import { isCustomFontId } from '../core/fontLibrary';
import {isOnlineFontId,onlineIdFromFamily} from '../core/onlineFontIdentity';
import {onlineFontVersion,onlineFontsVersion,onOnlineFonts} from '../core/fontLoader';
import { chapterTitle, findImage, interiorOf, isUnnumbered } from '../core/interior';
import { volumeName } from '../core/project';
import type { Chapter, Interior, InteriorImage, Project } from '../core/types';
import { termMatcher } from './indexer';
import { combinedTerms, indexList } from './indexes';
import type { IndexHit } from './indexer';
import { composeVolume } from './compose';
import { presentationActive, presentationFontFamilies, presentationLang, PRESENTATION_LABELS } from './presentation';
import { loadColophonFonts } from '../core/colophonPage';
import { assignNumbers, renderLayout } from './styles';
import type { ComposedVolume, SetTocGroup } from './compose';
import { applyCitations, BIB_PLACEHOLDER } from './cite';
import { openingImageOf } from './openingRule';
import { chapterLayout, collectAnchors, fillPageRefs, loadFonts, Measurer, paginateChapterAsync, prepareChapter, resolveChapterName, resolveRefs } from './engine';
import { chapterTitleText } from './markdown';
import type { ChapterLayout, PageSize, PreparedChapter } from './engine';

export interface Typeset {
  running: boolean;
  /** 0–1 */
  progress: number;
  result: ComposedVolume | null;
  /** 排出結果所用的開本 */
  size: PageSize;
  /** 各冊排完的頁數（只有排過的冊才有） */
  totals: Record<number, { pages: number; first: number; last: number }>;
  /** 本冊自動整理的標點處數 */
  fixes: number;
  /** 結果是否對應目前的稿件、版式與分冊（排版中或剛改動時為 false，不能輸出） */
  fresh: boolean;
}

type Inputs = readonly unknown[];
const sameInputs = (a: Inputs | null, b: Inputs) => !!a && a.length === b.length && a.every((x, i) => x === b[i]);

const KIND_ORDER = { front: 0, body: 1, back: 2 } as const;

/** 本冊章節，依書前、正文、書後排序（同類保持原順序）。 */
/** 圖片簽名：替換圖片時 id 不變，所以要帶上尺寸與內容摘要，快取才會失效。 */
// Immer 子物件的引用在未修改時穩定。新圖片物件必須失效，即使檔案長度與尾端完全相同。
const imageVersions = new WeakMap<InteriorImage, number>();
let nextImageVersion = 0;
const imageSig = (img: InteriorImage | undefined) => {
  if (!img) return undefined;
  let v = imageVersions.get(img);
  if (v === undefined) { v = ++nextImageVersion; imageVersions.set(img, v); }
  return `${img.id}:${v}:${img.width}x${img.height}`;
};

/** 一冊的章節（書前、正文、書後依序）。結構（編或章）依全書上下文與映射規則判定後寫進副本，原稿與存檔不變。 */
export function volumeChapters(interior: Interior, volume: number): Chapter[] {
  const roles = rolesOf(interior);
  return interior.chapters
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.volume === volume)
    .sort((a, b) => KIND_ORDER[a.c.kind] - KIND_ORDER[b.c.kind] || a.i - b.i)
    .map(({ c }) => withRole(c, roles));
}

/** 本章改用母版章首：拿掉通用章首設定。 */
const withoutChapterStyle = <T extends { chapterStyle?: unknown }>(l: T): T => {
  const out = { ...l };
  delete out.chapterStyle;
  return out;
};

/** 正文章序：預設跨冊連續（上冊排到第九章，下冊從第十章開始）；編號系統可改起始號或每冊、每編重新起算。 */
export function chapterNumbers(interior: Interior, volumeCount: number, volumeIds?: string[]): Map<string, number> {
  const vols = Array.from({ length: volumeCount }, (_, v) => ({
    volumeId: volumeIds?.[v],
    chapters: volumeChapters(interior, v).map((c) => ({ id: c.id, part: c.kind === 'body' && chapterRole(c) === 'part', numbered: c.kind === 'body' && chapterRole(c) !== 'part' && !isUnnumbered(chapterTitle(c.md)) })),
  }));
  return assignNumbers(vols, { ...interior.layout, styles: interior.styles });
}

/** Derive current names without waiting for pagination or changing Markdown. */
export function manuscriptChapterNames(project: Project, interior: Interior, volume: number) {
  const numbers = chapterNumbers(interior, project.volumes.length, project.volumes.map((v) => v.id));
  const layout = renderLayout(interior);
  const scope = { volumeId: project.volumes[volume]?.id };
  return new Map(volumeChapters(interior, volume).map((ch) => [
    ch.id, resolveChapterName(ch, numbers.get(ch.id) ?? 0, layout, chapterTitleText(ch.md), scope),
  ] as const));
}

// 各章排版結果快取：只要章節原文、章號、版式、開本與用到的圖片不變，就不必重排。
const CACHE_LIMIT = 600;
const cache = new WeightedLru<string, ChapterLayout>(CACHE_LIMIT, 48 * 1024 * 1024);
const remember = (k: string, v: ChapterLayout) => {
  const htmlSize = v.pages.reduce((n, p) => n + (p.html?.length ?? 0) + (p.deco?.length ?? 0) + (p.span?.length ?? 0)
    + p.frames.reduce((sum, f) => sum + f.reduce((a, x) => a + x.length, 0), 0)
    + p.notes.reduce((a, x) => a + x.length, 0) + (p.aside?.reduce((a, x) => a + x.length, 0) ?? 0), 0);
  cache.set(k, v, 2 * (k.length + htmlSize) + v.pages.length * 512);
};
const prepCache = new WeightedLru<string, PreparedChapter>(CACHE_LIMIT, 24 * 1024 * 1024);
type Finished = Omit<Typeset, 'fresh'> & { inputs: Inputs | null };
const recentResults: Finished[] = [];
function rememberResult(result: Finished) {
  // 大書不額外保留整本排版；切換工作區的小中型著作可復用已完成結果。
  if (!result.result || result.result.pages.length > 300) return;
  recentResults.unshift(result);
  if (recentResults.length > 2) recentResults.pop();
}

let fontsCss: Promise<unknown> | null = null;
const ensureFontCss = () => (fontsCss ??= import('../styles/fonts.css').catch(() => undefined));

const sizeOf = (p: Project, v: number): PageSize => {
  const spec = p.volumes[Math.min(v, p.volumes.length - 1)]!.spec;
  return { width: spec.trimWidth, height: spec.trimHeight };
};

/** 起始頁碼：自訂，或接續上一冊。回傳需要先排的最早一冊。 */
function chainStart(p: Project, interior: Interior, v: number): number {
  let k = v;
  while (k > 0 && interior.paging[p.volumes[k]!.id]?.startPage === null) k--;
  return k;
}

/** 全書索引排在最後一冊；排最後一冊時要先排完前面各冊才知道頁碼。 */
export const bookIndexIn = (p: Project, interior: Interior, v: number) =>
  p.volumes.length > 1 && v === p.volumes.length - 1 && indexList(interior).some((ix) => ix.enabled && ix.scope === 'book');

/** 各冊頁碼都接續上一冊時，全書索引不必標冊名。 */
export const continuousPaging = (p: Project, interior: Interior) => p.volumes.every((v, i) => i === 0 || interior.paging[v.id]?.startPage === null);

/** 這一冊要不要排總目錄（只有多冊時）。 */
export const hasSetToc = (p: Project, interior: Interior, v: number) =>
  p.volumes.length > 1 && (interior.front.setToc === 'every' || (interior.front.setToc === 'first' && v === 0));

/** Required range for a single preview/export. Include every preceding
 * dependency of a continuous chain and the complete set for a set TOC.
 * Independent volumes without set-level material need no unrelated leaves. */
export function requiredVolumeRange(p:Project,interior:Interior,volume:number):{first:number;last:number;needAll:boolean} {
  const chainFirst=bookIndexIn(p,interior,volume)?0:chainStart(p,interior,volume);
  const needAll=Array.from({length:volume-chainFirst+1},(_,i)=>chainFirst+i).some(v=>hasSetToc(p,interior,v));
  return {first:needAll?0:chainFirst,last:needAll?p.volumes.length-1:volume,needAll};
}

/** 由各冊排好的結果整理出總目錄的各組條目。 */
export const setTocGroups = (p: Project, composed: ComposedVolume[]): SetTocGroup[] =>
  composed.map((c, v) => ({ label: volumeName(p, v), entries: c.contents.map(({ level, part, inPart, partIntro, num, text, folio }) => ({ level, num, text, folio, ...(part ? { part } : {}), ...(inPart ? { inPart } : {}), ...(partIntro ? { partIntro } : {}) })) }));

const sameGroups = (a: SetTocGroup[], b: SetTocGroup[]) => JSON.stringify(a) === JSON.stringify(b);

/** Compose all required volumes from the same prepared leaves. Compare the
 * entire set, including the selected volume: it is also a remote group in
 * every other volume. The result is deterministic for a fixed input. */
export function composePreparedVolumes(p: Project, interior: Interior, laid: { m: Measurer; prepared: PreparedChapter[]; layouts: Map<string,ChapterLayout> }[], first: number, last: number, refs: string[] | Map<string, string[]>, needAll: boolean, medium: 'print' | 'pdf' | 'epub' = 'print'): ComposedVolume[] {
  if(first<0||last>=p.volumes.length||last<first||laid.length!==last-first+1||(needAll&&(first!==0||last!==p.volumes.length-1))){
    throw new Error('Invalid prepared volume range');
  }
  const anyBook=indexList(interior).some(ix=>ix.enabled&&ix.scope==='book');
  const volumeLabel=anyBook && p.volumes.length>1 && (!continuousPaging(p,interior)||interior.layout.folioStyle==='roman'||interior.chapters.some(c=>c.kind==='front')) ? (v:number)=>volumeName(p,v) : undefined;
  const composeAll=(groups:SetTocGroup[]|null):ComposedVolume[]=>{
    const prior=new Map<string,IndexHit[]>();
    const out:ComposedVolume[]=[];
    let startPage=interior.paging[p.volumes[first]!.id]?.startPage??1;
    for(let v=first;v<=last;v++){
      const {m,prepared,layouts}=laid[v-first]!;
      const bi=bookIndexIn(p,interior,v);
      const composed=composeVolume({
        project:p,interior,volume:v,chapters:prepared,layouts,startPage,measurer:m,medium,
        // 每個索引各自決定：本冊索引每冊都排；全書索引只排在最後一冊
        index:{include:(d)=>d.scope==='volume'||p.volumes.length===1||(bi&&d.scope==='book'),refs,prior:bi?prior:undefined,volumeLabel},
        setToc:groups&&hasSetToc(p,interior,v)?{groups}:undefined,
      });
      for(const [k,list] of composed.indexHits)prior.set(k,[...(prior.get(k)??[]),...list]);
      out.push(composed);
      const next=p.volumes[v+1]?interior.paging[p.volumes[v+1]!.id]:undefined;
      startPage=next?next.startPage??composed.bodyLast+1:1;
    }
    return out;
  };
  let composed=composeAll(null);
  if(needAll){
    let settled=false;
    for(let pass=0;pass<8;pass++){
      const groups=setTocGroups(p,composed);
      composed=composeAll(groups);
      if(sameGroups(groups,setTocGroups(p,composed))){settled=true;break;}
    }
    if(!settled)for(const c of composed)c.warnings.push('跨冊總目錄分頁未達穩定，請核對各冊實際頁碼後再輸出。');
  }
  return composed;
}

/** 本書用到的自訂字體與是否已安裝（裝上或移除後，排版結果與各章快取都要作廢重量）。 */
export function customFontSig(layout: Interior['layout']): string {
  const ids = [...Object.values(layout.fontFaces ?? {}), ...Object.values(layout.fontSlots ?? {}).map((s) => s?.font)].filter((v): v is string => isCustomFontId(v));
  return [...new Set(ids)].sort().map((id) => `${id}${customFontMeta(id) ? '+' : '-'}`).join(',');
}

/** Cache keys change only for the online families referenced in this book. */
export function onlineTypesetSig(layout:Interior['layout']):string{
  const ids=[...Object.values(layout.fontFaces??{}).map(f=>f?onlineIdFromFamily(f):undefined),...Object.values(layout.fontSlots??{}).map(s=>s?.font)].filter(isOnlineFontId);
  return [...new Set(ids)].sort().map(id=>id+'@'+onlineFontVersion(id)).join(',');
}

/** 排一冊（連同頁碼接續、總目錄需要的其他冊）。alive() 回傳 false 時中途放棄，回傳 null。
 * 正文排版預覽與校次記錄（另存各頁文字供對紅）共用。 */
export async function runTypeset(project: Project, source: Interior, volume: number, fontSig: string, alive: () => boolean, onProgress: (p: number) => void = () => undefined, medium: 'print' | 'pdf' | 'epub' = 'print'): Promise<{ composed: ComposedVolume[]; first: number; result: ComposedVolume | null; totals: Typeset['totals']; fixes: number } | null> {
  await ensureFontCss();
  await (document.fonts?.ready ?? Promise.resolve());
  if (!alive()) return null;
  const p = project;
  const layout = renderLayout(source);
  const numbers = chapterNumbers(source, p.volumes.length, p.volumes.map((v) => v.id));
  // 交叉引用：有 [@名稱] 時才掃全書的錨點
  const anchors = source.chapters.some((c) => c.md.includes('[@'))
    ? collectAnchors(p.volumes.flatMap((_, v) => volumeChapters(source, v)), numbers, layout, p.volumes.map((v) => v.id))
    : new Map<string, string>();
  // 引文與參考文獻（CSL）：換掉 [@書目鍵]，書目放進 {{參考文獻}} 或書末
  const cited = source.bib?.entries.length || source.chapters.some((c) => BIB_PLACEHOLDER.test(c.md))
    ? await applyCitations(source, p.volumes.length, layout.script, new Set(anchors.keys()), volumeChapters)
    : { interior: source, warnings: [] as string[] };
  if (!alive()) return null;
  const interior = cited.interior;
  // 各索引的詞表合成一份標記規則（非主索引的索引詞帶「ID::」前綴），參見條目依索引分開
  const terms = combinedTerms(indexList(interior));
  const matcher = termMatcher(terms.rules);
  // 詞與歸入的索引詞都影響標記，別名改歸別的詞時也要重排
  const termsSig = matcher ? JSON.stringify(terms.rules) : '';
  const rights = medium === 'pdf' ? linkedPdfRights(p.content.colophon) : linkedRights(p.content.colophon, medium);
  const imageRightsSig = JSON.stringify([...rights.image]);
  const imagesSig = interior.images.map(imageSig).join(',');
  const {first,last,needAll}=requiredVolumeRange(p,interior,volume);
  const totals: Typeset['totals'] = {};
  let fixes = 0;
  const all = Array.from({ length: last - first + 1 }, (_, i) => volumeChapters(interior, first + i));
  const total = all.reduce((n, l) => n + l.length, 0) || 1;
  let done = 0;
  let lastProgress = performance.now();
  let lastYield = lastProgress;
  const laid: { m: Measurer; prepared: PreparedChapter[]; layouts: Map<string, ChapterLayout> }[] = [];
  // 單章改欄數時另用一個量測器（依版式與開本）
  const extra = new Map<string, Measurer>();
  try {
    // 第一步：各冊逐章排版（有快取）
    for (let v = first; v <= last; v++) {
      const vsize = sizeOf(p, v);
      const m = new Measurer(layout, vsize);
      const chapters = all[v - first]!;
      const prepared: PreparedChapter[] = [];
      const layouts = new Map<string, ChapterLayout>();
      laid.push({ m, prepared, layouts });
      for (const ch of chapters) {
        const missingRefs: string[] = [];
        const md = resolveRefs(ch.md, anchors, missingRefs);
        // 解析與標點整理也有快取：改一章時其他章不必重新解析
        const pkey = JSON.stringify([layout, p.volumes[v]!.id, ch.id, ch.kind, chapterRole(ch), numbers.get(ch.id) ?? 0, md, ch.importTitle, termsSig, imagesSig, rights.chapter.get(ch.id), imageRightsSig, ch.opts?.art]);
        let base = prepCache.get(pkey);
        if (!base) {
          base = prepareChapter(md === ch.md ? ch : { ...ch, md }, numbers.get(ch.id) ?? 0, layout, interior.images, matcher, rights, { volumeId: p.volumes[v]!.id });
          prepCache.set(pkey, base, 2 * pkey.length + 8 * base.text.length + 512 * base.blocks.length);
        }
        const pc: PreparedChapter = { ...base, warnings: [...base.warnings] };
        for (const id of new Set(missingRefs)) pc.warnings.push(`「${pc.title}」的 [@${id}] 找不到：交叉引用要在圖、表或標題後面加 {#${id}}；引用文獻要先在「文獻」分頁匯入鍵為 ${id} 的條目`);
        if (ch === chapters[0] && v === volume) pc.warnings.push(...cited.warnings);
        prepared.push(pc);
        if (v === volume) fixes += pc.fixes;
        const openingId = openingImageOf(layout, { kind: pc.kind, part: pc.part, specialRole: pc.specialRole, art: pc.artImage, verticalImage: pc.es?.verticalImage, chapterStyle: pc.es?.chapterStyle }, (id) => interior.images.some((i) => i.id === id))?.id;
        const imgSig = [...pc.blocks.flatMap((b) => (b.type === 'figure' ? [imageSig(findImage(interior.images, b.src)) ?? `missing:${b.src}`] : [])), ...(openingId ? [imageSig(interior.images.find(i => i.id === openingId)) ?? `missing:${openingId}`] : [])].join(',');
        const key = JSON.stringify([fontSig, layout, vsize, ch.id, pc.number, ch.kind, pc.part ?? false, md, ch.importTitle, imgSig, termsSig, pc.credits, pc.blocks.flatMap((block) => block.type === 'figure' ? [block.credits] : []), pc.artImage]);
        const own = chapterLayout(layout, vsize, ch.opts);
        if (own.refused) pc.warnings.push(`「${pc.title}」的欄數例外沒有套用：${own.refused}。`);
        // 樣式系統：本章（或本冊、本類頁面）的章首構圖與全書不同時，本章用自己的通用章首設定排
        const csOwn = pc.es?.chapterStyle;
        const cl = csOwn === undefined ? own.layout : csOwn === null ? withoutChapterStyle(own.layout) : { ...own.layout, chapterStyle: csOwn };
        const ckey = cl === layout ? key : JSON.stringify([key, cl.columns, cl.chapterStyle ?? null]);
        let cm = m;
        if (cl !== layout) {
          const mk = JSON.stringify([cl.columns, vsize, cl.chapterStyle ? 'cs' : 'master']);
          cm = extra.get(mk) ?? new Measurer(cl, vsize);
          extra.set(mk, cm);
        }
        let l = cache.get(ckey);
        if (!l) {
          await loadFonts(layout, pc.text, inlineFontFamilies(md));
          if (md.includes('$')) await loadMathFonts();
          if (!alive()) return null;
          // 分段排、隨時讓出主執行緒；排到一半稿件又改了就放棄這次
          const out = await paginateChapterAsync(pc, cm, cl, interior.images, alive);
          if (!out || !alive()) return null;
          l = out;
          remember(ckey, l);
          // 讓出主執行緒，打字不卡
          await new Promise((r) => setTimeout(r, 0));
          if (!alive()) return null;
        }
        layouts.set(ch.id, l);
        done++;
        const now = performance.now();
        if (done === total || now - lastProgress >= 80) {
          lastProgress = now;
          onProgress(done / total);
        }
        // 即使全部命中快取，長書的章節整理也不能持續佔用主執行緒。
        if (now - lastYield >= 12) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          lastYield = performance.now();
          if (!alive()) return null;
        }
      }
    }
    // 版權頁自動適配要用實際字體量度：先等版權頁字體到位
    if (interior.front.colophon || medium !== 'print') {
      for (let v = first; v <= last; v++) await loadColophonFonts(p, v, false, medium).catch(() => undefined);
      if (!alive()) return null;
    }
    const gift = interior.front.presentation;
    if (presentationActive(gift, medium)) {
      const lang = presentationLang(layout);
      const labels = PRESENTATION_LABELS[lang];
      const families = presentationFontFamilies(gift, lang);
      const text = [gift.recipient, gift.message, gift.giver, gift.date, gift.recipientHonorific ?? labels.to, gift.giverHonorific ?? labels.from, ...labels.date].join(' ');
      await loadFonts(layout, text, families);
      if (!alive()) return null;
    }
    // 頁碼交叉引用 [@名稱:頁]：分頁完成後填入錨點所在頁的頁碼
    const composed=fillPageRefs(composePreparedVolumes(p,interior,laid,first,last,terms.refs,needAll,medium)) as ReturnType<typeof composePreparedVolumes>;
    composed.forEach((c, i) => { totals[first + i] = { pages: c.pages.length, first: c.bodyFirst, last: c.bodyLast }; });
    return { composed, first, result: composed[volume - first] ?? null, totals, fixes };
  } finally {
    for (const l of laid) l.m.destroy();
    for (const x of extra.values()) x.destroy();
  }
}

/**
 * delay：內容改動後等多久才開始重排（毫秒）。稿件管理只用排版結果顯示頁數與檢查摘要，
 * 打字時不必搶著重排：長章節每次重排都要反覆量版面，打字停頓一下就開排會讓輸入一頓一頓。
 */
export function useTypeset(project: Project, volume: number, medium: 'print' | 'pdf' | 'epub' = 'print', delay = 220): Typeset {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const interior = useMemo(() => interiorOf(project), [project.interior, project.style.script]);
  const source = interior;
  const size = sizeOf(project, volume);
  // 版權頁與扉頁會用到的書稿資料；書名是未填題名時的回退值。
  const { content, volumes, set, id, name } = project;
  // 自訂字體裝上或移除時重排（只看本書用到的那幾款，其他書稿不受影響）
  useSyncExternalStore(onCustomFonts, customFontsVersion, customFontsVersion);
  useSyncExternalStore(onOnlineFonts,onlineFontsVersion,onlineFontsVersion);
  const fontSig=customFontSig(interior.layout)+'|'+onlineTypesetSig(interior.layout);
  const inputs: Inputs = [interior, content, volumes, set, volume, id, name, fontSig, medium];
  const [state, setState] = useState<Finished>(() => recentResults.find(r => sameInputs(r.inputs, inputs)) ?? { running: true, progress: 0, result: null, size, totals: {}, fixes: 0, inputs: null });
  useEffect(() => {
    let alive = true;
    const runInputs = inputs;
    const reused = recentResults.find(r => sameInputs(r.inputs, runInputs));
    if (reused) { setState(reused); return; }
    const timer = setTimeout(() => {
      void run();
    }, delay);
    const run = async () => {
      setState((s) => ({ ...s, running: true }));
      const out = await runTypeset(project, source, volume, fontSig, () => alive, (progress) => setState((s) => ({ ...s, progress })), medium);
      if (!out || !alive) return;
      const finished = { running: false, progress: 1, result: out.result, size: sizeOf(project, volume), totals: out.totals, fixes: out.fixes, inputs: runInputs };
      rememberResult(finished);
      setState(finished);
    };
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // project 只在相關部分變動時重排
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interior, content, volumes, set, volume, id, name, fontSig, medium, delay]);

  const { inputs: done, ...rest } = state;
  return { ...rest, fresh: !state.running && sameInputs(done, inputs) };
}
