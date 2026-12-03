/**
 * 正文圖片的大小與佈局：讀寫圖片那一行 `![圖說](圖檔){…}` 的屬性。
 * 佈局：置中（預設）、圖左文右、圖右文左（繞排）、單獨成頁、跨欄（雙欄時放頁頂、橫跨兩欄）。
 * 大小：寬度佔欄寬的百分比；繞排時另用一組較窄的值，避免旁邊每行只剩幾個字。
 */
export type FigureLayout = 'center' | 'left' | 'right' | 'page' | 'span';
export type FigureSize = 'small' | 'medium' | 'large' | 'full';

export const FIGURE_LAYOUTS: { id: FigureLayout; name: string; hint: string }[] = [
  { id: 'center', name: '置中', hint: '圖單獨一段、置中，上下是正文' },
  { id: 'left', name: '圖左文右', hint: '圖靠左，文字從右邊排起，過了圖再回到整欄' },
  { id: 'right', name: '圖右文左', hint: '圖靠右，文字從左邊排起，過了圖再回到整欄' },
  { id: 'page', name: '單獨成頁', hint: '大圖、地圖、插頁，自己佔一頁' },
  { id: 'span', name: '跨欄', hint: '雙欄版式時放在下一頁頁頂、橫跨兩欄' },
];

export const FIGURE_SIZES: { id: FigureSize; name: string; width: number; wrapWidth: number }[] = [
  { id: 'small', name: '小', width: 40, wrapWidth: 33 },
  { id: 'medium', name: '中', width: 60, wrapWidth: 45 },
  { id: 'large', name: '大', width: 80, wrapWidth: 60 },
  { id: 'full', name: '滿版', width: 100, wrapWidth: 60 },
];

const FIG_LINE = /^(\s*!\[[^\]]*\]\([^)]*\))(\{[^}]*\})?\s*$/;

export const isFigureLine = (line: string) => FIG_LINE.test(line);

/** 圖片那一行目前的佈局與寬度 */
export function readFigure(line: string): { layout: FigureLayout; width?: number } | undefined {
  const m = FIG_LINE.exec(line);
  if (!m) return undefined;
  const a = m[2] ?? '';
  const layout: FigureLayout = /wrap\s*=\s*["']?left|圖左文右|图左文右/i.test(a) ? 'left'
    : /wrap\s*=\s*["']?right|圖右文左|图右文左/i.test(a) ? 'right'
    : /place\s*=\s*["']?page|單獨成頁|单独成页|獨立成頁|独立成页/i.test(a) ? 'page'
    : /place\s*=\s*["']?span|跨欄|跨栏/i.test(a) ? 'span' : 'center';
  const w = /width\s*=\s*["']?(\d{1,3})%/.exec(a)?.[1];
  return { layout, ...(w ? { width: Number(w) } : {}) };
}

/** 最接近這個寬度的大小檔位 */
export function sizeOf(layout: FigureLayout, width: number | undefined): FigureSize {
  const wrap = layout === 'left' || layout === 'right';
  if (width === undefined) return wrap ? 'medium' : 'full';
  let best = FIGURE_SIZES[0]!;
  for (const s of FIGURE_SIZES) if (Math.abs((wrap ? s.wrapWidth : s.width) - width) < Math.abs((wrap ? best.wrapWidth : best.width) - width)) best = s;
  return best.id;
}

/** 改寫圖片那一行的佈局與大小，保留錨點（#名稱）等其他屬性 */
export function writeFigure(line: string, layout: FigureLayout, size: FigureSize): string {
  const m = FIG_LINE.exec(line);
  if (!m) return line;
  const keep = (m[2] ?? '').replace(/^\{|\}$/g, '')
    .replace(/\b(?:width|wrap|place)\s*=\s*["']?[^\s"'}]*["']?/gi, '')
    .replace(/圖左文右|图左文右|圖右文左|图右文左|單獨成頁|单独成页|獨立成頁|独立成页|跨欄|跨栏/g, '')
    .trim().split(/\s+/).filter(Boolean);
  const s = FIGURE_SIZES.find((x) => x.id === size)!;
  const wrap = layout === 'left' || layout === 'right';
  const width = wrap ? s.wrapWidth : s.width;
  const attrs = [...keep, ...(width < 100 || wrap ? [`width=${width}%`] : []), ...(wrap ? [`wrap=${layout}`] : []), ...(layout === 'page' || layout === 'span' ? [`place=${layout}`] : [])];
  return m[1]! + (attrs.length ? `{${attrs.join(' ')}}` : '');
}
