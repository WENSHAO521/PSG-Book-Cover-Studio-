import { cutsSettled } from '../finish/cutMask';
import { toSvg, toJpeg, toPng } from 'html-to-image';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { parseUnicodeRange, unquote } from '../core/fonts';
import { ensureFamilies, isFontRequested, settleFontLoads } from '../core/fontLoader';
import { libraryFontByFamily } from '../core/fontLibrary';
import { onlineIdFromFamily } from '../core/onlineFontIdentity';

export type ImageFormat = 'png' | 'jpeg';
type ImageOptions = { width: number; format: ImageFormat; background: string; select?: (root: HTMLElement) => HTMLElement | null; epub?: boolean };

/** Browser canvas implementations can silently downscale large rasters. */
export function assertRasterDimensions(actual:{width:number;height:number},expected:{width:number;height:number},tolerance=0):void{
  if(![actual.width,actual.height,expected.width,expected.height].every(n=>Number.isFinite(n)&&n>0)||
    Math.abs(actual.width-expected.width)>tolerance||Math.abs(actual.height-expected.height)>tolerance)
    throw Error('輸出像素尺寸不符，可能超出瀏覽器畫布容量。請降低解析度後再試。');
}
async function verifyEncodedImage(url:string,format:ImageFormat,width:number,height:number):Promise<void>{
  if(!url.startsWith('data:image/'+(format==='jpeg'?'jpeg':'png')+';'))throw Error('輸出圖片格式不符');
  const img=new Image();img.src=url;await img.decode();
  assertRasterDimensions({width:img.naturalWidth,height:img.naturalHeight},{width,height});
}


/**
 * 在畫面外渲染一個元件並轉成圖片。等字型與兩個畫格後再擷取，確保書法字與思源字型已載入。
 * select 從渲染結果中挑出要擷取的節點（例如只取封面那一面）。
 */
export async function renderToImage(element: ReactElement, opts: ImageOptions): Promise<string> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    // Commit the isolated React root before selecting a snapshot node. Two RAFs alone do not guarantee a concurrent root has committed.
    flushSync(()=>root.render(createElement('div', { className: 'snapshot-host' }, element)));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // 圖像有效輪廓（工藝遮罩）在背景計算，算完才會掛上 mask-image
    await cutsSettled();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const selected = opts.select?.(host);
    const node = (opts.epub && opts.select ? selected : selected ?? host.firstElementChild?.firstElementChild) as HTMLElement | null;
    if (!node) throw new Error('沒有可輸出的內容');
    if (opts.epub) {
      await import('../styles/fonts.css');
      await (await import('./customFontStore')).loadCustomFontsForExport();
    }
    await fontsSettled(node, opts.epub);
    if (opts.epub) {
      await waitForCoverResources(node);
      await fontsSettled(node, true);
    }
    inlineSvgStyles(node);
    if (opts.epub) {
      node.querySelectorAll<HTMLElement>('.fold, .fold-right, .cm-guides, .cm-over').forEach((mark) => { mark.style.display = 'none'; });
      node.querySelectorAll('.cm-fit[data-over]').forEach((mark) => mark.removeAttribute('data-over'));
      normalizeSvgText(node);
    }
    const fontEmbedCSS = await fontCssFor(node, opts.epub);
    const rect=node.getBoundingClientRect();
    const width=opts.epub?rect.width:node.offsetWidth,height=opts.epub?rect.height:node.offsetHeight;
    if(!(width>0&&height>0&&Number.isSafeInteger(opts.width)&&opts.width>0))throw Error('封面尺寸無效');
    const canvasHeight=Math.round(opts.width*height/width);
    const shot={width,height,canvasWidth:opts.width,canvasHeight,pixelRatio:1,backgroundColor:opts.background,cacheBust:false,quality:0.92,fontEmbedCSS};
    const result=opts.format==='png'?await toPng(node,shot):await toJpeg(node,shot);
    await verifyEncodedImage(result,opts.format,opts.width,canvasHeight);
    return result;
  } finally {
    root.unmount();
    host.remove();
  }
}

/**
 * html-to-image 1.11.13 rounds computed font-size down to an integer and
 * subtracts 0.1px in Chromium's per-property clone path. Restore the exact
 * computed sizes in the serialized SVG, without modifying source layout or
 * relying on a patched node_modules installation. This also preserves the
 * inherited language of CJK and Latin text in the isolated foreignObject.
 */
/** -webkit-mask-composite 的舊關鍵字 → 標準 mask-composite */
export function normalizeMaskComposite(value: string): string {
  const map: Record<string, string> = { 'source-over': 'add', 'source-in': 'intersect', 'source-out': 'exclude', xor: 'exclude' };
  return value.split(',').map((v) => map[v.trim()] ?? v.trim()).join(', ');
}

const MASK_PROPS = ['mask-image', 'mask-position', 'mask-size', 'mask-repeat', 'mask-origin', 'mask-clip', 'mask-mode'] as const;

/**
 * 漸層遮罩（圖區邊緣淡出）在序列化後要還原成長屬性：html-to-image 逐項複製計算樣式時，
 * mask 簡寫的計算值帶著 -webkit 的 source-in，寫進標準 mask 簡寫不合法，整條宣告被丟掉，淡出就消失了。
 * 只還原漸層遮罩；url() 遮罩的資源已由 html-to-image 內嵌進簡寫，不能換回未內嵌的計算值。
 */
function gradientMask(cs: CSSStyleDeclaration): [string, string][] | null {
  const image = cs.getPropertyValue('mask-image');
  if (!image || image === 'none' || /url\(/i.test(image)) return null;
  const out: [string, string][] = MASK_PROPS.map((p) => [p, cs.getPropertyValue(p)] as [string, string]).filter(([, v]) => v);
  out.push(['mask-composite', normalizeMaskComposite(cs.getPropertyValue('mask-composite'))]);
  return out;
}

export async function fixedLayoutSvg(node: HTMLElement, opts: NonNullable<Parameters<typeof toSvg>[1]>): Promise<string> {
  const marker = 'data-psg-snapshot-font-size';
  const entries = [node, ...node.querySelectorAll<HTMLElement | SVGElement>('*')].filter(
    (el): el is HTMLElement | SVGElement => el instanceof HTMLElement || el instanceof SVGElement,
  ).map((el) => {
    const cs = getComputedStyle(el);
    const author = el.matches('.cm-s-author.cm-v .cm-spine-author-row > span[dir="auto"]')
      && /^[\p{Script=Han}\u3000]+$/u.test(el.textContent ?? '');
    // CJK 字型的直排前進量未必等於 1em。直接量取已排好的文字，
    // 用整列高度除以字數，保留原始字距與次像素精度。
    let advance: number | undefined;
    if (author) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const height = range.getBoundingClientRect().height;
      if (height > 0) advance = height / Array.from(el.textContent ?? '').length;
    }
    return { el, advance, old: el.getAttribute(marker), size: cs.fontSize, mask: gradientMask(cs) };
  });
  const lang = node.closest('[lang]')?.getAttribute('lang') ?? document.documentElement.lang;
  let uri: string;
  try {
    entries.forEach(({el}, i) => el.setAttribute(marker, String(i)));
    uri = await toSvg(node, opts);
  } finally {
    entries.forEach(({el, old}) => old === null ? el.removeAttribute(marker) : el.setAttribute(marker, old));
  }
  const prefix = 'data:image/svg+xml;charset=utf-8,';
  if (!uri.startsWith(prefix)) throw Error('封面點陣化 SVG 格式不符');
  const xml = new DOMParser().parseFromString(decodeURIComponent(uri.slice(prefix.length)), 'image/svg+xml');
  if (xml.querySelector('parsererror')) throw Error('封面點陣化 SVG 無法解析');
  const root = xml.getElementsByTagNameNS('http://www.w3.org/2000/svg', 'foreignObject')[0]?.firstElementChild;
  if (!root) throw Error('封面點陣化版面不存在');
  if (lang && !root.hasAttribute('lang')) {
    root.setAttribute('lang', lang);
    root.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:lang', lang);
  }
  const restored = new Set<number>();
  for (const el of [root, ...root.querySelectorAll('[' + marker + ']')]) {
    if (!el.hasAttribute(marker)) continue;
    const index = Number(el.getAttribute(marker));
    const entry = entries[index];
    if (!entry) throw Error('封面點陣化字級標記不符');
    const style = (el as HTMLElement | SVGElement).style;
    if (entry.size) {
      if (!style) throw Error('封面點陣化字級無法恢復');
      style.setProperty('font-size', entry.size, 'important');
    }
    if (style) snapLayoutSizes(style);
    if (entry.mask && style) {
      style.removeProperty('mask');
      style.removeProperty('-webkit-mask');
      style.removeProperty('-webkit-mask-image');
      style.removeProperty('-webkit-mask-composite');
      for (const [prop, value] of entry.mask) style.setProperty(prop, value, 'important');
    }
    // Chromium 的 foreignObject 偶爾把相鄰直排漢字重疊繪製。只在複本上
    // 讓直排父層負責字距，每格用橫排單字繪製，避免再次經過直排字形定位。
    if (entry.advance !== undefined && entry.advance > 0 && !el.children.length) {
      const advance = entry.advance;
      const cells = Array.from(el.textContent ?? '', (ch) => {
        const cell = xml.createElementNS('http://www.w3.org/1999/xhtml', 'span');
        cell.setAttribute('style', `display:inline-block;writing-mode:horizontal-tb;width:1em;height:${advance}px;line-height:1;letter-spacing:0;vertical-align:middle;white-space:pre`);
        cell.textContent = ch;
        return cell;
      });
      style.setProperty('letter-spacing', '0', 'important');
      el.replaceChildren(...cells);
    }
    el.removeAttribute(marker);
    restored.add(index);
  }
  // Never silently export a different text tree.
  if (restored.size !== entries.length) throw Error('封面點陣化版面複製不完整');
  return prefix + encodeURIComponent(new XMLSerializer().serializeToString(xml.documentElement));
}

/** Box sizes html-to-image copies from getComputedStyle. */
const SIZE_PROPS = ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'inline-size', 'block-size', 'min-inline-size', 'min-block-size', 'max-inline-size', 'max-block-size'];

/**
 * getComputedStyle prints used sizes to three decimals, but Chromium lays out in
 * 1/64 px units: 221.65625px comes back as "221.656px", which lays out one unit
 * short (221.640625px). A vertical spine author block sized to its longest line
 * then wraps that line in the raster copy, squashing 「陳霏霏 編著」 into an extra
 * column. Every computed px value is within 0.0005px of a layout unit, so
 * rounding to the nearest 1/64 px restores the exact size.
 */
export function snapLayoutSizes(style: CSSStyleDeclaration): void {
  for (const prop of SIZE_PROPS) {
    const value = style.getPropertyValue(prop).trim();
    const m = /^(-?\d+(?:\.\d+)?)px$/.exec(value);
    if (!m) continue;
    const exact = Math.round(Number(m[1]) * 64) / 64;
    const text = `${exact}px`;
    if (text !== value) style.setProperty(prop, text, style.getPropertyPriority(prop));
  }
}

/**
 * 在畫面外渲染並轉成畫布（印刷用的高解析度點陣）。pixelRatio 為輸出像素與 CSS 像素之比，
 * 例如 300 dpi 是 300 / 96。select 挑出要擷取的節點。
 */
export async function renderToCanvas(element: ReactElement, opts: { pixelRatio: number; background: string; physicalSizeMm?: { width: number; height: number }; select?: (root: HTMLElement) => HTMLElement | null; inspectLayout?: (node: HTMLElement) => void; inspectSerializedLayout?: (uri: string) => Promise<void> }): Promise<HTMLCanvasElement> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    // Commit the isolated React root before selecting a snapshot node. Two RAFs alone do not guarantee a concurrent root has committed.
    flushSync(()=>root.render(createElement('div', { className: 'snapshot-host' }, element)));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // An explicit print-sheet selector must never fall back to a wrapper or
    // unrelated node: the resulting image could be valid but incorrectly laid out.
    const node = (opts.select ? opts.select(host) : host.firstElementChild?.firstElementChild) as HTMLElement | null;
    if (!node) throw new Error('沒有可輸出的內容');
    // Print capture and native PDF share text-font preparation.
    await prepareCoverPrintFonts(node);
    await waitForCoverResources(node);
    await fontsSettled(node, true);
    inlineSvgStyles(node);
    const fontEmbedCSS = await fontCssFor(node, true);
    const width=opts.physicalSizeMm ? opts.physicalSizeMm.width * 96 / 25.4 : node.offsetWidth;
    const height=opts.physicalSizeMm ? opts.physicalSizeMm.height * 96 / 25.4 : node.offsetHeight;
    if(!(width>0&&height>0&&Number.isFinite(opts.pixelRatio)&&opts.pixelRatio>0))throw Error('封面尺寸無效');
    if(opts.physicalSizeMm){
      const rect=node.getBoundingClientRect();
      if(Math.abs(rect.width-width)>1||Math.abs(rect.height-height)>1)throw Error('封面實際版面與印張物理尺寸不符');
    }
    const expected={width:Math.round(width*opts.pixelRatio),height:Math.round(height*opts.pixelRatio)};
    if(expected.width>16384||expected.height>16384)throw Error('輸出像素尺寸超出瀏覽器畫布容量。請降低解析度後再試。');
    // Optional synchronous diagnostic at the actual prepared pre-serialization layout.
    opts.inspectLayout?.(node);
    const uri=await fixedLayoutSvg(node,{backgroundColor:opts.background,cacheBust:false,fontEmbedCSS,width,height});
    // Only an explicitly requested diagnostic observes the exact serialized SVG.
    if(opts.inspectSerializedLayout)await opts.inspectSerializedLayout(uri);
    // SVG foreignObject content and its embedded fonts may not have been
    // painted when decode() alone resolves. Wait for the image load and a
    // paint opportunity before reading the raster (as html-to-image does).
    const img=await new Promise<HTMLImageElement>((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>{void image.decode().then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(image))),reject);};
      image.onerror=()=>reject(Error('封面點陣化圖像載入失敗'));
      image.src=uri;
    });
    const canvas=document.createElement('canvas');
    try {
      canvas.width=expected.width;
      canvas.height=expected.height;
      assertRasterDimensions(canvas,expected);
      const ctx=canvas.getContext('2d');
      if(!ctx)throw Error('無法建立封面點陣畫布');
      ctx.fillStyle=opts.background;
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      return canvas;
    } catch(e) {canvas.width=canvas.height=0;throw e;}
  } finally {
    root.unmount();
    host.remove();
  }
}

/**
 * 等字型到齊：字體庫「用到才載入」的字族先插入樣式表（掃描節點實際用到的字族），
 * 再等兩個畫格讓瀏覽器發出切片請求，最後等 document.fonts.ready。量到的、擷取到的都是正式字型。
 */
async function fontsSettled(node: HTMLElement, strict = false) {
  const families = usedFamilies(node);
  await ensureFamilies(families);
  await settleFontLoads();
  // Online fonts are always fail-closed, even for ordinary PNG or print canvas.
  for(const family of families){
    const id=onlineIdFromFamily(family);
    if(id&&(!isFontRequested(id)||![...(document.fonts??[])].some(face=>unquote(face.family)===family)))throw Error('找不到封面固定版本字體：'+family);
  }
  if (strict) for (const family of families) {
    const def = libraryFontByFamily(family.replace(/^QJ Latin /, ''));
    if (def?.load === 'lazy' && !isFontRequested(def.id)) throw new Error(`封面字型載入失敗：${family}`);
    if (family.startsWith('PSG Custom ') && ![...(document.fonts ?? [])].some((face) => unquote(face.family) === family)) {
      throw new Error(`找不到封面自訂字型：${family}`);
    }
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await document.fonts?.ready;
  await waitForOnlineSnapshotFonts(node);
}

/** CSS font matching may choose the nearest weight or substitute normal for italic.
 * For a fixed face, do not treat that as an exact descriptor match. */
export function matchesSnapshotFace(face:Pick<FontFace,'family'|'weight'|'style'|'status'>,family:string,weight:string,style:string):boolean{
  const normalWeight=(v:string)=>v==='normal'?400:v==='bold'?700:Number(v);
  const w=normalWeight(weight),[lo,hi=lo]=face.weight.trim().split(/\s+/).map(normalWeight);
  return face.status==='loaded'&&unquote(face.family)===family&&face.style===style&&Number.isFinite(w)&&w>=lo!&&w<=hi!;
}
/** Load the actual computed online family/weight/style for visible text.
 * A registered face or fonts.ready alone does not prove it loaded successfully. */
export async function waitForOnlineSnapshotFonts(node: HTMLElement): Promise<void> {
  const requests=new Map<string,{family:string;font:string;weight:string;style:string;chars:Set<string>}>();
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const el=walker.currentNode.parentElement,text=walker.currentNode.textContent??'';
    if(!el||!text.trim())continue;
    const cs=getComputedStyle(el);
    if(cs.display==='none'||cs.visibility==='hidden')continue;
    for(const family of cs.fontFamily.split(',').map(unquote)){
      if(!onlineIdFromFamily(family))continue;
      const font=`${cs.fontStyle||'normal'} ${cs.fontWeight||'400'} ${cs.fontSize||'16px'} "${family}"`;
      const req=requests.get(font)??{family,font,weight:cs.fontWeight||'400',style:cs.fontStyle||'normal',chars:new Set<string>()};
      for(const ch of text)if(!/\s/u.test(ch))req.chars.add(ch);
      requests.set(font,req);
    }
  }
  if(!requests.size)return;
  if(!document.fonts)throw Error('瀏覽器無法確認封面固定版本字體');
  for(const {family,font,weight,style,chars} of requests.values()){
    try{
      const faces=await document.fonts.load(font,[...chars].join(''));
      if(!faces.length||faces.some(face=>!matchesSnapshotFace(face,family,weight,style)))throw Error('找不到已載入的固定版本字體');
    }catch(error){throw new Error('封面固定版本字體載入失敗：'+family,{cause:error});}
  }
}

/** EPUB 必須等目前實際文字和圖片可讀，失敗時中止匯出。 */
async function waitForCoverTextFonts(node: HTMLElement) {
  if (!document.fonts) throw new Error('瀏覽器無法確認封面字型');
  const textByFont = new Map<string, Set<string>>();
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent ?? '';
    const el = walker.currentNode.parentElement;
    if (!el || !text.trim()) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const font = `${cs.fontStyle || 'normal'} ${cs.fontWeight || '400'} ${cs.fontSize || '16px'} ${cs.fontFamily}`;
    const chars = textByFont.get(font) ?? new Set<string>();
    for (const ch of text) chars.add(ch);
    textByFont.set(font, chars);
  }
  await Promise.all([...textByFont].map(([font, chars]) => document.fonts.load(font, [...chars].join(''))));
  await document.fonts.ready;
}

/** Native print and raster capture resolve the same font faces and text runs. */
export async function prepareCoverPrintFonts(node:HTMLElement):Promise<void>{
  await import('../styles/fonts.css');
  await (await import('./customFontStore')).loadCustomFontsForExport();
  await fontsSettled(node,true);
  await waitForCoverTextFonts(node);
  await fontsSettled(node,true);
}

async function waitForCoverResources(node: HTMLElement) {
  await cutsSettled();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await waitForCoverTextFonts(node);
  const urls = new Set<string>();
  const elements = [node, ...node.querySelectorAll('*')];
  for (const el of elements) {
    if (el instanceof HTMLImageElement && (el.currentSrc || el.src)) urls.add(el.currentSrc || el.src);
    if (typeof SVGImageElement !== 'undefined' && el instanceof SVGImageElement) {
      const href = el.href.baseVal;
      if (href) urls.add(href);
    }
    const background = getComputedStyle(el).backgroundImage;
    for (const match of background.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) urls.add(match[1]!);
  }
  await Promise.all([...urls].map(async (url) => {
    let objectUrl = '';
    try {
      // html-to-image also has to read each image to embed it in the SVG copy.
      // Merely displaying a cross-origin image does not guarantee that access.
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      objectUrl = URL.createObjectURL(await response.blob());
      const img = new Image();
      img.src = objectUrl;
      await img.decode();
    } catch (error) {
      throw new Error('封面圖片載入失敗：' + url.slice(0, 100), { cause: error });
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }));
}

/** 保持字形自然寬度，只在字間分配多餘空間；太長時等比縮小字級。 */
export function normalizeSvgText(root: HTMLElement) {
  const bounds = root.getBoundingClientRect();
  root.querySelectorAll<SVGTextContentElement>('svg text[lengthAdjust="spacingAndGlyphs"]').forEach((text) => {
    const rect = text.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.right <= bounds.left || rect.left >= bounds.right || rect.bottom <= bounds.top || rect.top >= bounds.bottom) return;
    const target = Number(text.getAttribute('textLength'));
    if (!(target > 0) || typeof text.getComputedTextLength !== 'function') throw new Error('無法量測封面 SVG 文字');
    text.removeAttribute('textLength');
    text.removeAttribute('lengthAdjust');
    let natural = text.getComputedTextLength();
    if (!(natural > 0)) throw new Error('無法量測封面 SVG 文字');
    if (natural > target) {
      const size = Number.parseFloat(getComputedStyle(text).fontSize);
      if (!(size > 0)) throw new Error('無法量測封面 SVG 字級');
      text.style.fontSize = `${size * target / natural}px`;
      natural = text.getComputedTextLength();
    }
    const count = [...(text.textContent ?? '')].length;
    if (count > 1 && natural < target) {
      const existing = Number.parseFloat(getComputedStyle(text).letterSpacing) || 0;
      const spacing = existing + (target - natural) / (count - 1);
      text.style.letterSpacing = `${spacing}px`;
      const measured = text.getComputedTextLength();
      if (measured > 0) text.style.letterSpacing = `${spacing + (target - measured) / count}px`;
    }
  });
}

// ---------- SVG 樣式內嵌 ----------
// html-to-image 會整棵複製 <svg>，卻只把計算後樣式寫到 <svg> 本身，裡面的 rect、path、text
// 靠 class 套的 fill、字型等全部遺失（例如 QR Code 的白底與黑點都變成預設的黑色，整塊塗黑）。
// 擷取前把這些屬性寫成行內樣式；畫面外的這份渲染擷取完就丟掉，改動不影響編輯畫面。
const SVG_PROPS = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
  'stroke-linecap', 'stroke-linejoin', 'opacity', 'visibility', 'display',
  'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline',
];

export function inlineSvgStyles(root: HTMLElement) {
  root.querySelectorAll('svg *').forEach((el) => {
    if (!(el instanceof SVGElement)) return;
    const cs = getComputedStyle(el);
    for (const name of SVG_PROPS) {
      const v = cs.getPropertyValue(name);
      if (v) el.style.setProperty(name, v);
    }
  });
}

export async function downloadDataUrl(name: string, dataUrl: string) {
  // 大圖的 data URL 有些瀏覽器會丟掉檔名，轉成 Blob 網址再下載
  const blob = await (await fetch(dataUrl)).blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

// ---------- 字型嵌入 ----------
// 中文網路字型依 unicode-range 切成上百個檔，全部嵌入會發出數百個請求。
// 這裡只挑「節點用到的字族」且「字元範圍與節點文字有交集」的切片，轉成 data URL。

const fontData = new Map<string, Promise<string>>();

function toDataUrl(url: string): Promise<string> {
  // Blob URLs are leased by the local font runtime. Never retain their
  // encoded contents in the global built-in asset cache.
  const local=url.startsWith('blob:');
  let hit = local ? undefined : fontData.get(url);
  if (!hit) {
    hit = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => new Promise<string>((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result));
        fr.onerror = () => rej(fr.error);
        fr.readAsDataURL(b);
      }));
    if(!local){hit.catch(() => fontData.delete(url));fontData.set(url, hit);}
  }
  return hit;
}

function usedFamilies(node: HTMLElement): Set<string> {
  const set = new Set<string>();
  const add = (el: Element) => getComputedStyle(el).fontFamily.split(',').forEach((f) => set.add(unquote(f)));
  add(node);
  node.querySelectorAll('*').forEach(add);
  return set;
}

/** 一條 @font-face 規則與它涵蓋的字元範圍。 */
interface FaceRule { family: string; rule: CSSFontFaceRule; base: string; ranges: [number, number][]; explicit: boolean }

function faceRules(strict: boolean): FaceRule[] {
  const out: FaceRule[] = [];
  const sheets = [...document.styleSheets];
  const visited = new Set<CSSStyleSheet>();
  for (const sheet of sheets) {
    if (visited.has(sheet)) continue;
    visited.add(sheet);
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // 讀不到的跨網域樣式表略過
    }
    for (const rule of [...rules]) {
      if (strict && typeof CSSImportRule !== 'undefined' && rule instanceof CSSImportRule && rule.styleSheet) {
        sheets.push(rule.styleSheet);
        continue;
      }
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const range = rule.style.getPropertyValue('unicode-range');
      out.push({ family: unquote(rule.style.getPropertyValue('font-family')), rule, base: sheet.href ?? location.href, ranges: parseUnicodeRange(range), explicit: !!range.trim() });
    }
  }
  return out;
}

/**
 * 每個字實際會用到哪些字族：依元素的字體堆疊順序，找第一個有切片涵蓋這個字的網路字型。
 * 字體堆疊裡常列著十幾個多語言後備字族（思源黑體繁、簡、日、韓……），以前全部嵌入，
 * 一張封面就塞進幾十 MB 字型，擷取時整個畫面卡住好幾秒。
 * 沒有 unicode-range 的整套字型（自訂字型）不保證每個字都有，仍把後面的字族一起帶上；
 * 系統字型與通用字族無法判斷，也繼續往後找，維持原本的保守做法。
 */
export function neededFaces(node: HTMLElement, faces: readonly FaceRule[]): Map<string, Set<number>> {
  const byFamily = new Map<string, FaceRule[]>();
  for (const face of faces) byFamily.set(face.family, [...(byFamily.get(face.family) ?? []), face]);
  const needed = new Map<string, Set<number>>();
  const stacks = new Map<string, string[]>();
  const add = (el: Element, text: string) => {
    const css = getComputedStyle(el).fontFamily;
    let stack = stacks.get(css);
    if (!stack) { stack = css.split(',').map(unquote).filter(Boolean); stacks.set(css, stack); }
    for (const ch of text + ' ') {
      const code = ch.codePointAt(0)!;
      for (const family of stack) {
        const covering = byFamily.get(family)?.filter((f) => f.ranges.some(([a, b]) => code >= a && code <= b));
        if (!covering?.length) continue;
        const set = needed.get(family) ?? new Set<number>();
        set.add(code);
        needed.set(family, set);
        if (covering.some((f) => f.explicit)) break;
      }
    }
  };
  add(node, '');
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const parent = t.parentElement;
    if (parent && t.nodeValue) add(parent, t.nodeValue);
  }
  return needed;
}

async function fontCssFor(node: HTMLElement, strict = false): Promise<string> {
  const faces = faceRules(strict);
  const needed = neededFaces(node, faces);
  const jobs: (() => Promise<string>)[] = [];
  const onlineFamilies=new Set([...needed.keys()].filter(f=>!!onlineIdFromFamily(f)));
  const embeddedOnline=new Set<string>();
  for (const { family, rule, base, ranges } of faces) {
    const codes = needed.get(family);
    if (!codes || ![...codes].some((c) => ranges.some(([a, b]) => c >= a && c <= b))) continue;
    const m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(rule.style.getPropertyValue('src'));
    if (!m) continue;
    const url = new URL(m[1]!, base).href;
    if(onlineFamilies.has(family)){
      if(!url.startsWith('blob:'))throw Error('固定版本字體資源不是本機 Blob：'+family);
      embeddedOnline.add(family);
    }
    const st = rule.style;
    const head = `font-family:"${family}";font-style:${st.getPropertyValue('font-style') || 'normal'};font-weight:${st.getPropertyValue('font-weight') || '400'};`;
    const range = st.getPropertyValue('unicode-range');
    jobs.push(() => toDataUrl(url).then((data) => `@font-face{${head}src:url("${data}");${range ? `unicode-range:${range};` : ''}}`, (error: unknown) => {
      if (strict||onlineFamilies.has(family)) throw new Error(`封面字型載入失敗：${family}`, { cause: error });
      return '';
    }));
  }
  // Limit simultaneous asset reads. Preserve stylesheet order and strict failure semantics.
  const result:string[]=new Array(jobs.length);
  let next=0;
  await Promise.all(Array.from({length:Math.min(8,jobs.length)},async()=>{
    while(next<jobs.length){const i=next++;result[i]=await jobs[i]!();}
  }));
  for(const family of onlineFamilies)if(!embeddedOnline.has(family))throw Error('封面固定版本字體未找到可內嵌切片：'+family);
  return result.join('\n');
}
