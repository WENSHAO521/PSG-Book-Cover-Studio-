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

/** 行內或獨立公式的 HTML（預覽與 PDF）。 */
export function mathHTML(tex: string, display: boolean): string {
  const tag = display ? 'div' : 'span';
  return `<${tag} class="${display ? 'ip-mathd' : 'ip-mi'}" data-tex="${esc(tex)}">${render(tex, display, 'htmlAndMathml')}<!--/m--></${tag}>`;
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
  return html.replace(/<(span|div) class="(ip-mi|ip-mathd)" data-tex="([^"]*)">[\s\S]*?<!--\/m--><\/\1>/g, (_, tag: string, cls: string, tex: string) =>
    `<${tag} class="${cls}">${render(unesc(tex), cls === 'ip-mathd', 'mathml')}</${tag}>`);
}

/** 公式用到的 KaTeX 字型，量版面前先載入，分頁才準。 */
export async function loadMathFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.all(['KaTeX_Main', 'KaTeX_Math', 'KaTeX_Size1', 'KaTeX_Size2', 'KaTeX_AMS'].map((f) => document.fonts.load(`1em ${f}`).catch(() => [])));
}
