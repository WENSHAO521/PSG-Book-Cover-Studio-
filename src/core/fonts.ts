/** 解析 @font-face 的 unicode-range，例如「U+4E00-4E7F, U+0020, U+30??」。空字串代表全部字元。 */
export function parseUnicodeRange(range: string): [number, number][] {
  if (!range.trim()) return [[0, 0x10ffff]];
  return range
    .split(',')
    .map((part) => {
      const t = part.trim().replace(/^U\+/i, '');
      if (t.includes('?')) return [parseInt(t.replace(/\?/g, '0'), 16), parseInt(t.replace(/\?/g, 'F'), 16)] as [number, number];
      const [a, b] = t.split('-');
      const lo = parseInt(a ?? '', 16);
      return [lo, b ? parseInt(b, 16) : lo] as [number, number];
    })
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
}

export const unquote = (s: string) => s.trim().replace(/^["']|["']$/g, '');

interface Face { family: string; weight: [number, number]; style: string; ranges: [number, number][]; face: FontFace }

// 字型宣告本身不會變，解析結果按 FontFace 物件快取；載入狀態每次即時讀取。
const parsed = new WeakMap<FontFace, Face>();
function info(f: FontFace): Face {
  let hit = parsed.get(f);
  if (!hit) {
    const w = String(f.weight).split(/\s+/).map(Number);
    hit = { family: unquote(f.family), weight: [w[0] ?? 400, w[1] ?? w[0] ?? 400], style: f.style, ranges: parseUnicodeRange(f.unicodeRange), face: f };
    parsed.set(f, hit);
  }
  return hit;
}

export interface TextFontReport {
  /** 文字實際落到的字族中，切片還沒載入的 */
  notLoaded: Set<string>;
  /** 整個字族堆疊都沒有字形的字元（會以系統字型或豆腐方塊顯示） */
  uncovered: Set<string>;
}

/** 某字族在指定字重、字型樣式下，瀏覽器會選用的那一組 face（最接近的字重）。 */
function facesFor(byFamily: Map<string, Face[]>, family: string, weight: number, style: string): Face[] {
  const all = byFamily.get(family) ?? [];
  const sameStyle = all.filter((f) => f.style === style);
  const pool = sameStyle.length ? sameStyle : all;
  const dist = (f: Face) => (weight < f.weight[0] ? f.weight[0] - weight : weight > f.weight[1] ? weight - f.weight[1] : 0);
  const best = Math.min(...pool.map(dist));
  return pool.filter((f) => dist(f) === best);
}

/**
 * 依字族堆疊逐字檢查：每個字從第一個字族往後找，找到有這個字的字族就檢查切片是否已載入；
 * 堆疊裡的網路字型都沒有這個字，就記為缺字。通用字族（serif、sans-serif 等）不算。
 */
export function checkTextFonts(fonts: Iterable<FontFace>, families: string[], weight: number, style: string, text: string, report: TextFontReport) {
  const byFamily = new Map<string, Face[]>();
  for (const f of fonts) {
    const fi = info(f);
    if (!families.includes(fi.family)) continue;
    const list = byFamily.get(fi.family) ?? [];
    list.push(fi);
    byFamily.set(fi.family, list);
  }
  const web = families.filter((f) => byFamily.has(f));
  if (web.length === 0) return;
  const chosen = new Map(web.map((f) => [f, facesFor(byFamily, f, weight, style)] as const));
  for (const ch of new Set(text.replace(/\s+/g, ''))) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x20 || (cp >= 0xfe00 && cp <= 0xfe0f) || cp === 0x200b || cp === 0x200d) continue; // 控制字元與變體選擇符
    let found = false;
    for (const family of web) {
      const covering = chosen.get(family)!.filter((f) => f.ranges.some(([a, b]) => cp >= a && cp <= b));
      if (!covering.length) continue;
      found = true;
      if (!covering.some((f) => f.face.status === 'loaded')) report.notLoaded.add(family);
      break;
    }
    if (!found) report.uncovered.add(ch);
  }
}
