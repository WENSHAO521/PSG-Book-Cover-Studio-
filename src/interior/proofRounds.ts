/**
 * 校次（一校、二校、三校…）與逐頁對紅。
 * 存校次時把每一頁印出的文字記下來（不存整頁 HTML，只存文字與版面指紋），
 * 兩個校次逐頁對照：哪幾頁改了字、哪幾頁只是走版（字沒改，前後頁的字移過來）、哪幾頁只是版式變了。
 * 逐字比對沿用「原文與排版差異」的 diffChars 與分類規則。
 */
import type { ComposedPage, ComposedVolume } from './compose';
import { diffChars } from './sourceDiff';

/** 一頁的校樣紀錄。 */
export interface ProofPage {
  /** 頁面上印的頁碼 */
  folio: string;
  /** 所屬章節 id（扉頁、目錄、索引等沒有） */
  chapter?: string;
  /** 頁面印出的正文文字（不含書眉、頁碼、頁腳注），空白已收成一格 */
  text: string;
  /** 頁腳注文字（注釋跟著正文換頁，分開比對才不會被當成改字） */
  notes?: string;
  /** 版面指紋：去掉文字後的版面結構，加上書眉與頁碼 */
  look: string;
}

/** 一個校次：第幾校、名稱、各冊（以分冊 id 為鍵）的逐頁紀錄。 */
export interface ProofRound {
  n: number;
  name: string;
  note?: string;
  pages: Record<string, ProofPage[]>;
}

const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 第 n 校的預設名稱：一校、二校…十校，之後用阿拉伯數字。 */
export const roundName = (n: number) => (n >= 1 && n <= 10 ? `${NUM[n]}校` : `第 ${n} 校`);

/** 下一個校次的序號。 */
export const nextRoundNumber = (rounds: { n: number }[]) => rounds.reduce((m, r) => Math.max(m, r.n), 0) + 1;

/** 32 位元 FNV-1a，只用來判斷版面有沒有變。 */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '' };
/** HTML 轉成純文字：拿掉標籤、注音小字（rt）、樣式，解開實體，空白收成一格。 */
export function htmlText(html: string): string {
  return html
    .replace(/<(style|script|rt|rp)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(cp) && cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : m;
      }
      return ENT[e.toLowerCase()] ?? m;
    })
    .replace(/[\u00ad\u200b\u2060\ufeff]/g, '')
    .replace(/[\s\u00a0]+/g, ' ')
    // 中日韓文字之間的空白多半是排版斷行留下的，不算字
    .replace(/(?<=[\u3000-\u9fff\uf900-\uffef]) (?=[\u3000-\u9fff\uf900-\uffef])/gu, '')
    .trim();
}

/**
 * 一頁排版結果轉成校樣紀錄。styleSig：全書版式（字體、行距、版心等經 CSS 變數套用、不在頁面 HTML 裡的設定）的指紋，
 * 改了版式但分頁沒變時也能標出「版式」。
 */
export function proofPage(p: ComposedPage, styleSig = ''): ProofPage {
  const parts = p.html !== undefined ? [p.html] : [p.span ?? '', ...p.frames.flat(), ...(p.aside ?? [])];
  const html = parts.join('\n');
  const notes = p.html !== undefined ? '' : htmlText(p.notes.join('\n'));
  const look = fnv1a(JSON.stringify([
    styleSig, p.kind, p.recto, p.showHead ? p.head : '', p.showFolio ? p.folioMark ?? p.folio : '',
    html.replace(/>[^<]*</g, '><'), p.notes.join('').replace(/>[^<]*</g, '><'), p.deco ?? '', p.overlayBelow ?? '', p.overlayAbove ?? '', p.frames.length,
  ]));
  return { folio: p.folio, ...(p.chapter ? { chapter: p.chapter } : {}), text: htmlText(html), ...(notes ? { notes } : {}), look };
}

export const proofPages = (v: ComposedVolume, styleSig = ''): ProofPage[] => v.pages.map((p) => proofPage(p, styleSig));
/** 全書版式指紋（交給 proofPages）。 */
export const styleSignature = (layout: unknown) => fnv1a(JSON.stringify(layout));

// ---------- 逐頁對紅 ----------
export type PageStatus = 'text' | 'punct' | 'number' | 'reflow' | 'style' | 'same' | 'added' | 'removed';
export const PAGE_STATUS_LABEL: Record<PageStatus, string> = {
  text: '改字', punct: '改標點', number: '頁碼注號', reflow: '走版', style: '版式', same: '未改', added: '新增頁', removed: '刪去頁',
};

/** 一處改動（以新校樣為準）。 */
/** text 改字、punct 改標點、number 只有頁碼或注號變了（目錄、索引頁碼與每頁重新起算的注號，多半是走版帶出來的） */
export interface ProofMark { kind: 'text' | 'punct' | 'number'; before: string; after: string; context: string; note?: boolean }
/** 新校樣一頁的文字，切成未改、新增、刪去三種片段（刪去的字標在原位置）。 */
export interface ProofSeg { t: '=' | '+' | '-'; s: string }

export interface PageCompare {
  /** 在新校樣第幾張（0 起）；刪去頁為舊校樣的位置 */
  index: number;
  folio: string;
  /** 舊校樣同一張的頁碼（頁碼變了才有） */
  prevFolio?: string;
  chapter?: string;
  status: PageStatus;
  marks: ProofMark[];
  segs: ProofSeg[];
  /** 頁腳注 */
  noteSegs: ProofSeg[];
}

export interface RoundCompare {
  pages: PageCompare[];
  counts: Record<PageStatus, number>;
  /** 新校樣沒有、舊校樣有的章節 */
  removedChapters: string[];
}

const SPACE_ONLY = /^[\s\u3000\u00a0]*$/u;
const LETTER = /[\p{L}\p{N}]/u;
/** 注號：圈號、上標數字 */
const NOTE_MARK = /^[\s\u00b2\u00b3\u00b9\u2070-\u2079\u2460-\u24ff\u2776-\u2793\u3251-\u325f\u32b1-\u32bf]+$/u;
/** 頁碼：數字或短的羅馬數字 */
const FOLIO = /^(?:[\s\d.,–-]+|\s*[ivxlcdm]{1,6}\s*)$/i;
/**
 * 只是頁碼或注號換了：兩邊都有字，且都是注號（任何頁），或都是頁碼（只在目錄、索引這類不屬於章節的頁）。
 * 正文裡把「2024」改成「2025」仍算改字。
 */
const renumbered = (before: string, after: string, loose: boolean) =>
  !!before.trim() && !!after.trim() && ((NOTE_MARK.test(before) && NOTE_MARK.test(after)) || (loose && FOLIO.test(before) && FOLIO.test(after)));

/** 連續同一章的頁合成一組（沒有章節的頁依出現次序編號），兩校以組對齊後逐字比對。 */
function groups(pages: ProofPage[]): Map<string, number[]> {
  const out = new Map<string, number[]>();
  let loose = 0;
  let prev: string | undefined | null = null;
  pages.forEach((p, i) => {
    let key: string;
    if (p.chapter) key = `c:${p.chapter}`;
    else {
      if (prev !== undefined) loose++;
      key = `~${loose}`;
    }
    prev = p.chapter;
    const list = out.get(key);
    if (list) list.push(i);
    else out.set(key, [i]);
  });
  return out;
}

type Op = ReturnType<typeof diffChars>[number];
/** 依句切開（句末標點後斷開）。 */
const sentences = (s: string) => s.match(/[^。！？；!?;.]*(?:[。！？；!?;.]+[」』）”’]*|$)\s*/gu)?.filter(Boolean) ?? [];

/**
 * 整章逐字比對：先以句為單位對齊（每句編成一個私用區字元再用同一套 Myers 比對），
 * 只在改過的句子裡逐字比對。整章改很多處時也不會退回「整章替換」，記憶體也有上限。
 */
export function diffText(a: string, b: string): Op[] {
  const sa = sentences(a);
  const sb = sentences(b);
  const ids = new Map<string, string>();
  const enc = (list: string[]) => list.map((x) => {
    let c = ids.get(x);
    if (c === undefined) { c = String.fromCodePoint(0xf0000 + (ids.size % 0x1fffd)); ids.set(x, c); }
    return c;
  }).join('');
  const ea = enc(sa);
  const eb = enc(sb);
  if (ids.size > 0x1fffd) return diffChars(a, b, 1500);
  const coarse = diffChars(ea, eb, 3000);
  const out: Op[] = [];
  let i = 0;
  let j = 0;
  for (let k = 0; k < coarse.length;) {
    if (coarse[k]!.t === '=') {
      for (const c of sa[i]!) out.push({ t: '=', c });
      i++; j++; k++;
      continue;
    }
    let del = '';
    let ins = '';
    for (; k < coarse.length && coarse[k]!.t !== '='; k++) {
      if (coarse[k]!.t === '-') del += sa[i++]!;
      else ins += sb[j++]!;
    }
    for (const op of diffChars(del, ins, 1500)) out.push(op);
  }
  return out;
}

/** 逐頁對紅：old 是前一校，next 是這一校；以這一校的每一頁為準，最後補上被刪去的頁。 */
export function compareRounds(old: ProofPage[], next: ProofPage[]): RoundCompare {
  const segs: ProofSeg[][] = next.map(() => []);
  const noteSegs: ProofSeg[][] = next.map(() => []);
  const marks: ProofMark[][] = next.map(() => []);
  const ga = groups(old);
  const gb = groups(next);
  // 正文與頁腳注各自成一條文字流比對：注釋隨正文換頁時不會被當成改字
  const stream = (field: 'text' | 'notes', out: ProofSeg[][]) => {
    const push = (page: number, t: ProofSeg['t'], c: string) => {
      const list = out[page]!;
      const last = list[list.length - 1];
      if (last && last.t === t) last.s += c;
      else list.push({ t, s: c });
    };
    for (const [key, bIdx] of gb) {
      const aIdx = ga.get(key) ?? [];
      const textB = bIdx.map((i) => [...(next[i]![field] ?? '')]);
      const flatB = textB.flat();
      // 每個字屬於哪一頁
      const owner: number[] = [];
      const pageStart = new Map<number, number>();
      const pageEnd = new Map<number, number>();
      textB.forEach((chars, k) => {
        pageStart.set(bIdx[k]!, owner.length);
        chars.forEach(() => owner.push(bIdx[k]!));
        pageEnd.set(bIdx[k]!, owner.length);
      });
      const textA = aIdx.map((i) => old[i]![field] ?? '').join('');
      const ops = diffText(textA, flatB.join(''));
      let pos = 0;
      let k = 0;
      while (k < ops.length) {
        const op = ops[k]!;
        if (op.t === '=') { push(owner[pos]!, '=', op.c); pos++; k++; continue; }
        // 一段連續改動；純刪去標在前一個字所在的頁
        let changed = '';
        const start = pos;
        const run: { t: '+' | '-'; c: string; page: number }[] = [];
        const delPage = owner[Math.max(0, pos - 1)] ?? bIdx[0]!;
        while (k < ops.length && ops[k]!.t !== '=') {
          const o = ops[k]!;
          changed += o.c;
          if (o.t === '-') run.push({ t: '-', c: o.c, page: owner[pos] ?? delPage });
          else { run.push({ t: '+', c: o.c, page: owner[pos]! }); pos++; }
          k++;
        }
        if (SPACE_ONLY.test(changed)) {
          for (const r of run) if (r.t === '+') push(r.page, '=', r.c);
          continue;
        }
        // 跨頁的改動（例如新增一整章）每頁各記一處，前後文只取那一頁的字
        let at = start;
        for (let j = 0; j < run.length;) {
          const pg = run[j]!.page;
          let before = '';
          let after = '';
          const from = at;
          for (; j < run.length && run[j]!.page === pg; j++) {
            const r = run[j]!;
            push(pg, r.t, r.c);
            if (r.t === '-') before += r.c;
            else { after += r.c; at++; }
          }
          if (!before && !after) continue;
          const lo = Math.max(pageStart.get(pg) ?? 0, from - 8);
          const hi = Math.min(pageEnd.get(pg) ?? flatB.length, at + 8);
          const kind = renumbered(before, after, !next[pg]!.chapter) ? 'number' : LETTER.test(before + after) ? 'text' : 'punct';
          marks[pg]!.push({ kind, before, after, context: flatB.slice(lo, hi).join(''), ...(field === 'notes' ? { note: true } : {}) });
        }
      }
    }
  };
  stream('text', segs);
  stream('notes', noteSegs);
  const pages: PageCompare[] = next.map((p, i) => {
    const prev = old[i];
    const m = marks[i]!;
    const status: PageStatus = m.some((x) => x.kind === 'text') ? 'text'
      : m.some((x) => x.kind === 'punct') ? 'punct'
      : m.length ? 'number'
      : !prev ? 'added'
      : prev.text !== p.text || (prev.notes ?? '') !== (p.notes ?? '') ? 'reflow'
      : prev.look !== p.look || prev.folio !== p.folio ? 'style'
      : 'same';
    return {
      index: i, folio: p.folio, ...(prev && prev.folio !== p.folio ? { prevFolio: prev.folio } : {}), ...(p.chapter ? { chapter: p.chapter } : {}),
      status, marks: m, segs: segs[i]!.length ? segs[i]! : [{ t: '=', s: p.text }], noteSegs: noteSegs[i]!,
    };
  });
  for (let i = next.length; i < old.length; i++) {
    const p = old[i]!;
    pages.push({ index: i, folio: p.folio, ...(p.chapter ? { chapter: p.chapter } : {}), status: 'removed', marks: [], segs: [{ t: '-', s: p.text }], noteSegs: p.notes ? [{ t: '-', s: p.notes }] : [] });
  }
  const counts = { text: 0, punct: 0, number: 0, reflow: 0, style: 0, same: 0, added: 0, removed: 0 } as Record<PageStatus, number>;
  for (const p of pages) counts[p.status]++;
  const removedChapters = [...ga.keys()].filter((k) => k.startsWith('c:') && !gb.has(k)).map((k) => k.slice(2));
  return { pages, counts, removedChapters };
}
