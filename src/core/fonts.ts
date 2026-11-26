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

/**
 * 檢查一段文字在指定字族、字重下是否都已有載入的字型切片。
 * 不用 FontFaceSet.check()：本站字型的切片範圍會重疊（例如數字同時出現在兩個切片），
 * 只要其中一片沒載入 check() 就回傳 false，即使畫面已經正確顯示。
 * 回傳 null 表示這個字族不是網路字型（例如系統通用字族），不需要檢查。
 */
export function fontLoadedFor(fonts: Iterable<FontFace>, family: string, weight: number, style: string, text: string): boolean | null {
  const all: Face[] = [];
  for (const f of fonts) {
    const fi = info(f);
    if (fi.family === family) all.push(fi);
  }
  if (all.length === 0) return null;
  const sameStyle = all.filter((f) => f.style === style);
  const pool = sameStyle.length ? sameStyle : all;
  // 瀏覽器選最接近的字重；這裡取距離最近的那一組
  const dist = (f: Face) => (weight < f.weight[0] ? f.weight[0] - weight : weight > f.weight[1] ? weight - f.weight[1] : 0);
  const best = Math.min(...pool.map(dist));
  const faces = pool.filter((f) => dist(f) === best);
  for (const ch of new Set(text.replace(/\s+/g, ''))) {
    const cp = ch.codePointAt(0)!;
    const covering = faces.filter((f) => f.ranges.some(([a, b]) => cp >= a && cp <= b));
    if (covering.length && !covering.some((f) => f.face.status === 'loaded')) return false;
  }
  return true;
}
