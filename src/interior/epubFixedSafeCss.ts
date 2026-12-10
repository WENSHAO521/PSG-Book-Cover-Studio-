/**
 * 固定版式 EPUB 的樣式表要能通過 EPUBCheck：
 * - EPUB 樣式表不得使用 direction、unicode-bidi，文字方向要寫在 HTML 的 dir 屬性上；
 * - EPUBCheck 的 CSS 解析器不認得 :has(> …)、:nth-child(… of …) 這類新選擇器。
 * 固定版式的每一頁都已排好，所以直接在頁面上找出這些選擇器選到的元素：
 * 方向改成 dir 屬性，新選擇器改成加在元素上的專用 class，畫面與原本一致。
 */
import type { FixedEpubPage } from './epubFixed';

/** EPUBCheck 解析不了的選擇器寫法 */
const UNPARSABLE = /:has\(\s*[>+~]|:nth-(?:last-)?(?:child|of-type)\([^)]*\sof\s/i;
const PSEUDO_ELEMENT = /(::?(?:first-letter|first-line|before|after|marker|placeholder|selection))+$/i;
const FORBIDDEN_DECL = /(?<=^|[;{])\s*(?:direction|unicode-bidi)\s*:[^;}]*;?/gi;

interface Ctx { docs: Document[]; touched: Set<number>; next: number }

/** 在逗號分隔的選擇器清單裡，只切最外層的逗號。 */
function splitSelectors(prelude: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0, quote = '';
  for (let i = 0; i < prelude.length; i++) {
    const c = prelude[i]!;
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) { out.push(prelude.slice(from, i)); from = i + 1; }
  }
  out.push(prelude.slice(from));
  return out.map((s) => s.trim()).filter(Boolean);
}

/** 粗估原選擇器的類別數，改寫後用重複 class 維持差不多的權重。 */
function weight(selector: string): number {
  const ids = (selector.match(/#[\w-]/g) ?? []).length;
  const classes = (selector.match(/\.[\w-]|\[|:(?!:)[\w-]/g) ?? []).length;
  return Math.max(1, Math.min(12, ids * 3 + classes));
}

function matches(ctx: Ctx, selector: string): { page: number; el: Element }[] | null {
  const out: { page: number; el: Element }[] = [];
  try {
    ctx.docs.forEach((doc, page) => doc.body.querySelectorAll(selector).forEach((el) => out.push({ page, el })));
  } catch {
    return null;
  }
  return out;
}

function styleRule(prelude: string, body: string, ctx: Ctx): string {
  const dir = /(?:^|;|\{)\s*direction\s*:\s*(ltr|rtl)\b/i.exec(body)?.[1]?.toLowerCase();
  const cleanBody = body.replace(FORBIDDEN_DECL, '');
  const kept: string[] = [];
  for (const selector of splitSelectors(prelude.replace(/\/\*[\s\S]*?\*\//g, ''))) {
    const pseudo = PSEUDO_ELEMENT.exec(selector)?.[0] ?? '';
    const base = pseudo ? selector.slice(0, -pseudo.length) : selector;
    if (dir && !pseudo) {
      for (const { page, el } of matches(ctx, base) ?? []) { el.setAttribute('dir', dir); ctx.touched.add(page); }
    }
    if (!UNPARSABLE.test(selector)) { kept.push(selector); continue; }
    const hits = matches(ctx, base);
    if (!hits?.length) continue; // 這本書沒有任何元素用到，或瀏覽器也不支援：不影響畫面
    const cls = 'psg-fx-' + ctx.next++;
    for (const { page, el } of hits) { el.classList.add(cls); ctx.touched.add(page); }
    kept.push(('.' + cls).repeat(weight(base)) + pseudo);
  }
  if (!kept.length || !/[^\s;]/.test(cleanBody)) return '';
  return kept.join(',\n') + ' {' + cleanBody + '}';
}

/** 找到從 open（「{」的位置）起對應的「}」。 */
function closing(css: string, open: number): number {
  let depth = 0, quote = '';
  for (let i = open; i < css.length; i++) {
    const c = css[i]!;
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '/' && css[i + 1] === '*') { const end = css.indexOf('*/', i + 2); i = end < 0 ? css.length : end + 1; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return css.length;
}

function block(css: string, ctx: Ctx): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    // 空白與註解原樣保留
    if (/\s/.test(css[i]!)) { out += css[i]; i++; continue; }
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      const stop = end < 0 ? css.length : end + 2;
      out += css.slice(i, stop);
      i = stop;
      continue;
    }
    if (css[i] === '}') { i++; continue; }
    let j = i, quote = '';
    for (; j < css.length; j++) {
      const c = css[j]!;
      if (quote) { if (c === '\\') j++; else if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'") quote = c;
      else if (c === '{' || (c === ';' && css[i] === '@')) break;
    }
    const prelude = css.slice(i, j);
    if (j >= css.length) { out += prelude; break; }
    if (css[j] === ';') { out += prelude + ';'; i = j + 1; continue; }
    const end = closing(css, j);
    const inner = css.slice(j + 1, end);
    if (/^@(?:media|supports|layer|container|document)\b/i.test(prelude.trim())) out += prelude + '{' + block(inner, ctx) + '}';
    else if (prelude.trim().startsWith('@')) out += prelude + '{' + inner + '}';
    else out += styleRule(prelude, inner, ctx);
    i = end + 1;
  }
  return out;
}

/** 改寫樣式表與頁面，使固定版式套件通過 EPUBCheck，同時保持原本的排版結果。 */
export function epubSafeFixedStyles(css: string, pages: readonly FixedEpubPage[]): { css: string; pages: FixedEpubPage[] } {
  const ctx: Ctx = { docs: pages.map((page) => new DOMParser().parseFromString(page.html, 'text/html')), touched: new Set(), next: 1 };
  const safe = block(css, ctx);
  return { css: safe, pages: pages.map((page, i) => (ctx.touched.has(i) ? { ...page, html: ctx.docs[i]!.body.innerHTML } : page)) };
}
