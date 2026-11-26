import type { Palette, SpineArtSource, TextureId } from '../core/types';

/** 封面底紋與套書書脊連圖。全部以 SVG 產生，顏色取自書稿配色，不需外部圖檔。 */

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** 底紋拼貼：回傳 CSS background-image 與拼貼尺寸（設計 px）。 */
export function textureCss(id: TextureId, ink: string): { image: string; size: string } | null {
  const s = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  const noise = (freq: string, oct: number, alpha: number) =>
    `<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${oct}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${alpha} 0"/></filter><rect width="100%" height="100%" fill="${ink}" filter="url(#n)"/>`;
  switch (id) {
    case 'none':
      return null;
    case 'paper':
      return { image: svgUrl(s(160, 160, noise('0.85', 3, 0.9))), size: '160px 160px' };
    case 'kraft':
      return { image: svgUrl(s(220, 220, noise('0.012 0.35', 3, 1.2))), size: '220px 220px' };
    case 'linen':
      return {
        image: svgUrl(s(6, 6, `<path d="M0 .5H6M0 3.5H6" stroke="${ink}" stroke-width=".6" opacity=".7"/><path d="M.5 0V6M3.5 0V6" stroke="${ink}" stroke-width=".5" opacity=".45"/>`)),
        size: '6px 6px',
      };
    case 'grid':
      return { image: svgUrl(s(14, 14, `<path d="M0 .25H14M.25 0V14" stroke="${ink}" stroke-width=".5"/>`)), size: '14px 14px' };
    case 'dots':
      return { image: svgUrl(s(8, 8, `<circle cx="2" cy="2" r=".9" fill="${ink}"/><circle cx="6" cy="6" r=".9" fill="${ink}"/>`)), size: '8px 8px' };
    case 'hatch':
      return { image: svgUrl(s(8, 8, `<path d="M-2 2L2 -2M0 8L8 0M6 10L10 6" stroke="${ink}" stroke-width=".6"/>`)), size: '8px 8px' };
    case 'waves': {
      // 青海波：同心半圓交錯排列
      const arcs = (cx: number, cy: number) =>
        [10, 7, 4].map((r) => `<path d="M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${ink}" stroke-width=".7"/>`).join('');
      return { image: svgUrl(s(20, 10, arcs(0, 10) + arcs(20, 10) + arcs(10, 5) + `<path d="M0 10H20" stroke="none"/>`)), size: '20px 10px' };
    }
    case 'cloud': {
      const c = `<path d="M6 18c-3 0-4-4-1-5 0-4 6-5 7-1 3-2 7 1 5 4 3 1 2 5-1 5H6z" fill="none" stroke="${ink}" stroke-width=".8"/><path d="M11 15a2 2 0 1 1 3 0" fill="none" stroke="${ink}" stroke-width=".8"/>`;
      return { image: svgUrl(s(48, 40, c + `<g transform="translate(24 20)">${c}</g>`)), size: '48px 40px' };
    }
  }
}

/** 套書書脊連圖的內建長圖（SVG），寬度等於全部書脊總寬。 */
export function spinePanorama(source: SpineArtSource, palette: Palette, widthPx: number, heightPx: number): string | null {
  const w = Math.max(1, Math.round(widthPx));
  const h = Math.max(1, Math.round(heightPx));
  const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`;
  if (source === 'gradient') {
    return svgUrl(
      wrap(`<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${palette.band}"/><stop offset=".55" stop-color="${palette.accent}"/><stop offset="1" stop-color="${palette.price}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/>`),
    );
  }
  if (source === 'mountains' || source === 'waves') {
    // 三層由遠到近的山巒或浪線，用確定的正弦組合，同一套書每次都畫得一樣
    const layers = source === 'mountains' ? [0.45, 0.6, 0.76] : [0.62, 0.74, 0.86];
    const colors = [palette.accent, palette.band, palette.ink];
    const body = layers
      .map((base, li) => {
        const amp = h * (source === 'mountains' ? 0.12 - li * 0.02 : 0.03);
        const freq = source === 'mountains' ? [1.3, 2.1, 3.2][li]! : [6, 8, 11][li]!;
        const pts: string[] = [];
        for (let x = 0; x <= w; x += Math.max(1, w / 120)) {
          const t = x / w;
          const y = h * base - amp * (Math.sin(t * Math.PI * freq + li) + 0.45 * Math.sin(t * Math.PI * freq * 2.7 + li * 2));
          pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        }
        return `<path d="M0,${h} L${pts.join(' L')} L${w},${h} Z" fill="${colors[li]}" fill-opacity="${0.35 + li * 0.25}"/>`;
      })
      .join('');
    return svgUrl(wrap(`<rect width="${w}" height="${h}" fill="${palette.paper}"/>${body}`));
  }
  return null;
}

/** 把長圖等比放大到蓋滿全部書脊，再算出本冊這一段的背景位置。 */
export function spineSlice(imgW: number, imgH: number, totalPx: number, heightPx: number, offsetPx: number) {
  const scale = Math.max(totalPx / imgW, heightPx / imgH);
  const bw = imgW * scale;
  const bh = imgH * scale;
  return {
    size: `${bw.toFixed(2)}px ${bh.toFixed(2)}px`,
    position: `${(-offsetPx - (bw - totalPx) / 2).toFixed(2)}px ${(-(bh - heightPx) / 2).toFixed(2)}px`,
  };
}

/** 相對亮度（0 黑 – 1 白），用來判斷底色深淺。 */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 1;
  const n = parseInt(m[1]!, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

/** 出版社官方標誌的兩種配色：淺底用深色版，深底用淺色版（白色字與 #cc0000 紅）。 */
const LOGO_DARK = { '--psg-logo-black': '#141414', '--psg-logo-en': '#1e1c1a', '--psg-logo-mark': '#000000', '--psg-logo-red': '#e30613' };
const LOGO_LIGHT = { '--psg-logo-black': '#ffffff', '--psg-logo-en': '#ffffff', '--psg-logo-mark': '#ffffff', '--psg-logo-red': '#cc0000' };

export function logoVars(tone: 'auto' | 'dark' | 'light', background: string): Record<string, string> {
  const light = tone === 'light' || (tone === 'auto' && luminance(background) < 0.2);
  return light ? LOGO_LIGHT : LOGO_DARK;
}
