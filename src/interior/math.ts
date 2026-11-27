import katex from 'katex';
import 'katex/dist/katex.min.css';

/**
 * LaTeX 公式：用 KaTeX（MIT 授權，字型隨網站部署，離線可用）排成 HTML，另附隱藏的 MathML 給讀屏軟體。
 * 輸出包在帶 data-tex 的外層裡、以 <!--/m--> 結尾，EPUB 匯出時整段換成純 MathML。
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const OPTIONS = { throwOnError: true, strict: 'ignore', trust: false } as const;
const cache = new Map<string, string>();
const LIMIT = 2000;

function render(tex: string, display: boolean, output: 'htmlAndMathml' | 'mathml'): string {
  const key = `${display ? 'D' : 'I'}${output}\u0001${tex}`;
  let html = cache.get(key);
  if (html === undefined) {
    try {
      html = katex.renderToString(tex, { ...OPTIONS, displayMode: display, output });
    } catch (e) {
      // 寫錯的公式照原文顯示並標紅，不讓整章排不出來；品質檢查會列出來
      html = `<span class="ip-math-error" title="${esc(e instanceof Error ? e.message : String(e))}">${esc(display ? `$$${tex}$$` : `$${tex}$`)}</span>`;
    }
    cache.set(key, html);
    if (cache.size > LIMIT) cache.delete(cache.keys().next().value!);
  }
  return html;
}

/**
 * 公式的自然寬度（以外層字級的 em 計）：行內公式取最寬的一段不可斷開的 .base，獨立公式取整式寬。
 * 量不到（沒有 DOM、jsdom）回傳 0。KaTeX 字型還沒載入時量到的寬度不準，只用這一次、不快取。
 */
const widths = new Map<string, number>();
/** .ip-book .katex 的字級倍數（見 interior.css） */
const KATEX_EM = 1.05;
const PROBE_PX = 100;
let probe: HTMLDivElement | null = null;
function naturalWidth(key: string, html: string, display: boolean): number {
  const hit = widths.get(key);
  if (hit !== undefined) return hit;
  if (typeof document === 'undefined' || !document.body) return 0;
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = `position:fixed;left:-30000px;top:0;visibility:hidden;pointer-events:none;width:max-content;white-space:nowrap;font-size:${PROBE_PX}px;line-height:1`;
  }
  if (!probe.isConnected) document.body.appendChild(probe);
  probe.innerHTML = html;
  let px = 0;
  if (display) px = probe.getBoundingClientRect().width;
  else for (const b of probe.querySelectorAll('.katex-html > .base')) px = Math.max(px, b.getBoundingClientRect().width);
  // 探針在 .ip-book 外面，.katex 用的是 KaTeX 預設字級（1.21em）；換算回書裡的 1.05em
  const k = probe.querySelector<HTMLElement>('.katex');
  const katexPx = k ? parseFloat(getComputedStyle(k).fontSize) : 0;
  const em = katexPx > 0 ? (px / katexPx) * KATEX_EM : (px / PROBE_PX) * KATEX_EM;
  probe.innerHTML = '';
  const ready = !document.fonts || document.fonts.check(`1em KaTeX_Main`);
  if (ready) {
    widths.set(key, em);
    if (widths.size > LIMIT) widths.delete(widths.keys().next().value!);
  }
  return em;
}
/** 比這個窄的公式不可能超出任何版心，不加縮放資訊 */
const FIT_MIN_EM = 8;

/**
 * 行內或獨立公式的 HTML（預覽與 PDF）。
 * 夠寬的公式在外層記下自然寬度 --mw，CSS 依所在欄寬（容器查詢單位）把字級縮到剛好放得下，最多縮到一半；
 * 量測頁用同一套 CSS，分頁與實際版面一致。
 */
export function mathHTML(tex: string, display: boolean): string {
  const tag = display ? 'div' : 'span';
  const html = render(tex, display, 'htmlAndMathml');
  const w = html.startsWith('<span class="ip-math-error"') ? 0 : naturalWidth(`${display ? 'D' : 'I'}${tex}`, html, display);
  const style = w > FIT_MIN_EM ? ` style="--mw:${w.toFixed(2)}"` : '';
  return `<${tag} class="${display ? 'ip-mathd' : 'ip-mi'}"${style} data-tex="${esc(tex)}">${html}<!--/m--></${tag}>`;
}

/** 公式寫錯時回傳錯誤說明（品質檢查用），沒錯回傳 null。 */
export function mathError(tex: string, display = false): string | null {
  try {
    katex.renderToString(tex, { ...OPTIONS, displayMode: display });
    return null;
  } catch (e) {
    return (e instanceof Error ? e.message : String(e)).replace(/^KaTeX parse error:\s*/, '');
  }
}

/** EPUB：把公式換成純 MathML（閱讀器支援度不一）。 */
export function mathToMathML(html: string): string {
  return html.replace(/<(span|div) class="(ip-mi|ip-mathd)"(?: style="[^"]*")? data-tex="([^"]*)">[\s\S]*?<!--\/m--><\/\1>/g, (_, tag: string, cls: string, tex: string) =>
    `<${tag} class="${cls}">${render(unesc(tex), cls === 'ip-mathd', 'mathml')}</${tag}>`);
}

/** 公式用到的 KaTeX 字型，量版面前先載入，分頁才準。 */
export async function loadMathFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.all(['KaTeX_Main', 'KaTeX_Math', 'KaTeX_Size1', 'KaTeX_Size2', 'KaTeX_AMS'].map((f) => document.fonts.load(`1em ${f}`).catch(() => [])));
}
