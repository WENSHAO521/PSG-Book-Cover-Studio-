import { linkedRights } from '../core/publishingRules';
import { chapterRole } from '../core/structure';
import { loadMathFonts } from './math';
import { useEffect, useMemo, useState } from 'react';
import { chapterTitle, findImage, indexOf, interiorOf, isUnnumbered } from '../core/interior';
import { volumeName } from '../core/project';
import type { Chapter, Interior, InteriorImage, Project } from '../core/types';
import { parseTerms, termMatcher } from './indexer';
import type { IndexHit } from './indexer';
import { composeVolume } from './compose';
import type { ComposedVolume, SetTocGroup } from './compose';
import { applyCitations, BIB_PLACEHOLDER } from './cite';
import { collectAnchors, loadFonts, Measurer, paginateChapterAsync, prepareChapter, resolveRefs } from './engine';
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
const imageSig = (img: InteriorImage | undefined) => (img ? `${img.id}:${img.width}x${img.height}:${img.src.length}:${img.src.slice(-32)}` : undefined);

export function volumeChapters(interior: Interior, volume: number): Chapter[] {
  return interior.chapters
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.volume === volume)
    .sort((a, b) => KIND_ORDER[a.c.kind] - KIND_ORDER[b.c.kind] || a.i - b.i)
    .map(({ c }) => c);
}

/** 正文章序跨冊連續：上冊排到第九章，下冊從第十章開始。 */
export function chapterNumbers(interior: Interior, volumeCount: number): Map<string, number> {
  const out = new Map<string, number>();
  let n = 0;
  for (let v = 0; v < volumeCount; v++) for (const c of volumeChapters(interior, v)) if (c.kind === 'body' && chapterRole(c) !== 'part' && !isUnnumbered(chapterTitle(c.md))) out.set(c.id, ++n);
  return out;
}

// 各章排版結果快取：只要章節原文、章號、版式、開本與用到的圖片不變，就不必重排。
const cache = new Map<string, ChapterLayout>();
const CACHE_LIMIT = 600;
const remember = (k: string, v: ChapterLayout) => {
  cache.set(k, v);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
};

const prepCache = new Map<string, PreparedChapter>();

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
export const bookIndexIn = (p: Project, interior: Interior, v: number) => {
  const ix = indexOf(interior);
  return ix.enabled && ix.scope === 'book' && p.volumes.length > 1 && v === p.volumes.length - 1;
};

/** 各冊頁碼都接續上一冊時，全書索引不必標冊名。 */
export const continuousPaging = (p: Project, interior: Interior) => p.volumes.every((v, i) => i === 0 || interior.paging[v.id]?.startPage === null);

/** 這一冊要不要排總目錄（只有多冊時）。 */
export const hasSetToc = (p: Project, interior: Interior, v: number) =>
  p.volumes.length > 1 && (interior.front.setToc === 'every' || (interior.front.setToc === 'first' && v === 0));

/** 由各冊排好的結果整理出總目錄的各組條目。 */
export const setTocGroups = (p: Project, composed: ComposedVolume[]): SetTocGroup[] =>
  composed.map((c, v) => ({ label: volumeName(p, v), entries: c.contents.map(({ level, part, inPart, num, text, folio }) => ({ level, num, text, folio, ...(part ? { part } : {}), ...(inPart ? { inPart } : {}) })) }));

const sameGroups = (a: SetTocGroup[], b: SetTocGroup[]) => JSON.stringify(a) === JSON.stringify(b);

export function useTypeset(project: Project, volume: number): Typeset {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const interior = useMemo(() => interiorOf(project), [project.interior, project.style.script]);
  const source = interior;
  const size = sizeOf(project, volume);
  const [state, setState] = useState<Omit<Typeset, 'fresh'> & { inputs: Inputs | null }>({ running: true, progress: 0, result: null, size, totals: {}, fixes: 0, inputs: null });

  // 版權頁與扉頁會用到的書稿資料
  const { content, volumes, set } = project;
  const inputs: Inputs = [interior, content, volumes, set, volume];
  useEffect(() => {
    let alive = true;
    const runInputs = inputs;
    const timer = setTimeout(() => {
      void run();
    }, 220);
    const run = async () => {
      setState((s) => ({ ...s, running: true }));
      await ensureFontCss();
      await (document.fonts?.ready ?? Promise.resolve());
      if (!alive) return;
      const p = project;
      const layout = source.layout;
      const numbers = chapterNumbers(source, p.volumes.length);
      // 交叉引用：有 [@名稱] 時才掃全書的錨點
      const anchors = source.chapters.some((c) => c.md.includes('[@'))
        ? collectAnchors(p.volumes.flatMap((_, v) => volumeChapters(source, v)), numbers, layout)
        : new Map<string, string>();
      // 引文與參考文獻（CSL）：換掉 [@書目鍵]，書目放進 {{參考文獻}} 或書末
      const cited = source.bib?.entries.length || source.chapters.some((c) => BIB_PLACEHOLDER.test(c.md))
        ? await applyCitations(source, p.volumes.length, layout.script, new Set(anchors.keys()), volumeChapters)
        : { interior: source, warnings: [] as string[] };
      if (!alive) return;
      const interior = cited.interior;
      const ix = indexOf(interior);
      const terms = ix.enabled ? parseTerms(ix.terms) : { rules: [], refs: [] };
      const matcher = termMatcher(terms.rules);
      // 詞與歸入的索引詞都影響標記，別名改歸別的詞時也要重排
      const termsSig = matcher ? JSON.stringify(terms.rules) : '';
      const rights = linkedRights(content.colophon, 'print');
      const imageRightsSig = JSON.stringify([...rights.image]);
      const imagesSig = interior.images.map(imageSig).join(',');
      const bookIndex = bookIndexIn(p, interior, volume);
      const setTocAt = (v: number) => hasSetToc(p, interior, v);
      // 本冊或要先排的前面各冊有總目錄時，要排完全書才知道各冊的章節頁碼（總目錄會改變那一冊的頁數與書前頁碼）
      const chainFirst = bookIndex ? 0 : chainStart(p, interior, volume);
      const needAll = Array.from({ length: volume - chainFirst + 1 }, (_, i) => chainFirst + i).some(setTocAt);
      const first = needAll ? 0 : chainFirst;
      const last = needAll ? p.volumes.length - 1 : volume;
      const volumeLabel = ix.scope === 'book' && !continuousPaging(p, interior) ? (v: number) => volumeName(p, v) : undefined;
      const totals: Typeset['totals'] = {};
      let fixes = 0;
      const all = Array.from({ length: last - first + 1 }, (_, i) => volumeChapters(interior, first + i));
      const total = all.reduce((n, l) => n + l.length, 0) || 1;
      let done = 0;
      const laid: { m: Measurer; prepared: PreparedChapter[]; layouts: Map<string, ChapterLayout> }[] = [];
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
            const pkey = JSON.stringify([layout, ch.id, ch.kind, chapterRole(ch), numbers.get(ch.id) ?? 0, md, termsSig, imagesSig, rights.chapter.get(ch.id), imageRightsSig]);
            let base = prepCache.get(pkey);
            if (!base) {
              base = prepareChapter(md === ch.md ? ch : { ...ch, md }, numbers.get(ch.id) ?? 0, layout, interior.images, matcher, rights);
              prepCache.set(pkey, base);
              if (prepCache.size > CACHE_LIMIT) prepCache.delete(prepCache.keys().next().value!);
            }
            const pc: PreparedChapter = { ...base, warnings: [...base.warnings] };
            for (const id of new Set(missingRefs)) pc.warnings.push(`「${pc.title}」的 [@${id}] 找不到：交叉引用要在圖、表或標題後面加 {#${id}}；引用文獻要先在「文獻」分頁匯入鍵為 ${id} 的條目`);
            if (ch === chapters[0] && v === volume) pc.warnings.push(...cited.warnings);
            prepared.push(pc);
            if (v === volume) fixes += pc.fixes;
            const imgSig = pc.blocks.flatMap((b) => (b.type === 'figure' ? [imageSig(findImage(interior.images, b.src)) ?? `missing:${b.src}`] : [])).join(',');
            const key = JSON.stringify([layout, vsize, pc.number, ch.kind, pc.part ?? false, md, imgSig, termsSig, pc.credits, pc.blocks.flatMap((block) => block.type === 'figure' ? [block.credits] : [])]);
            let l = cache.get(key);
            if (!l) {
              await loadFonts(layout, pc.text);
              if (md.includes('$')) await loadMathFonts();
              if (!alive) return;
              // 分段排、隨時讓出主執行緒；排到一半稿件又改了就放棄這次
              const out = await paginateChapterAsync(pc, m, layout, interior.images, () => alive);
              if (!out || !alive) return;
              l = out;
              remember(key, l);
              // 讓出主執行緒，打字不卡
              await new Promise((r) => setTimeout(r, 0));
              if (!alive) return;
            }
            layouts.set(ch.id, l);
            done++;
            setState((s) => ({ ...s, progress: done / total }));
          }
        }
        // 第二步：組冊（扉頁、目錄、頁碼、索引）；頁碼接續上一冊
        const composeAll = (groups: SetTocGroup[] | null): ComposedVolume[] => {
          const prior = new Map<string, IndexHit[]>();
          const out: ComposedVolume[] = [];
          let startPage = interior.paging[p.volumes[first]!.id]?.startPage ?? 1;
          for (let v = first; v <= last; v++) {
            const { m, prepared, layouts } = laid[v - first]!;
            const bi = bookIndexIn(p, interior, v);
            const composed = composeVolume({
              project: p, interior, volume: v, chapters: prepared, layouts, startPage, measurer: m,
              index: { include: ix.scope === 'volume' || p.volumes.length === 1 || bi, refs: terms.refs, prior: bi ? prior : undefined, volumeLabel },
              setToc: groups && setTocAt(v) ? { groups } : undefined,
            });
            for (const [k, list] of composed.indexHits) prior.set(k, [...(prior.get(k) ?? []), ...list]);
            out.push(composed);
            // 下一冊若接續本冊
            const nextPaging = p.volumes[v + 1] ? interior.paging[p.volumes[v + 1]!.id] : undefined;
            startPage = !nextPaging ? 1 : nextPaging.startPage ?? composed.bodyLast + 1;
          }
          return out;
        };
        let composed = composeAll(null);
        if (needAll) {
          // 總目錄只影響書前的羅馬數字頁碼；各冊都排總目錄時，再排一輪讓書前章節的頁碼一致
          // 只有第一冊排總目錄時，別冊的頁碼不受影響，排一輪就夠
          const passes = interior.front.setToc === 'every' ? 3 : 1;
          for (let pass = 0; pass < passes; pass++) {
            const groups = setTocGroups(p, composed);
            composed = composeAll(groups);
            if (sameGroups(groups.filter((_, i) => i !== volume), setTocGroups(p, composed).filter((_, i) => i !== volume))) break;
          }
        }
        composed.forEach((c, i) => { totals[first + i] = { pages: c.pages.length, first: c.bodyFirst, last: c.bodyLast }; });
        const result = composed[volume - first] ?? null;
        if (alive) setState({ running: false, progress: 1, result, size: sizeOf(p, volume), totals, fixes, inputs: runInputs });
      } finally {
        for (const l of laid) l.m.destroy();
      }
    };
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // project 只在相關部分變動時重排
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interior, content, volumes, set, volume]);

  const { inputs: done, ...rest } = state;
  return { ...rest, fresh: !state.running && sameInputs(done, inputs) };
}
