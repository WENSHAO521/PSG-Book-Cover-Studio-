import type { ReactElement } from 'react';
import { PX_PER_MM } from '../core/geometry';
import type { FinishProcess } from '../core/types';
import { lightVector, metalOf } from './model';
import type { FinishSettings, FinishSim } from './model';

/**
 * 材質與光照引擎：以 SVG 濾鏡在瀏覽器原生合成燙金、燙銀、局部 UV、擊凸與壓凹的螢幕模擬效果。
 *
 * - 每個濾鏡只讀取被加工元素自己的像素（SourceGraphic／SourceAlpha），所以加工範圍就是字形、線條或圖形的實際輪廓，
 *   不是外框矩形；元素移動、縮放、改字型時濾鏡自動跟著。
 * - 雜訊（金屬顆粒、拉絲紋、大面積反光起伏）用固定 seed 的 feTurbulence，輸出可重現。
 * - 金屬：模糊的 alpha 當高度圖 → 漫射光（依光源方向的明暗）＋大面積起伏＋拉絲紋 → 五段色階 → 加鏡面高光。
 * - 局部 UV：保留原圖顏色，只加依光源方向的鏡面光與淡淡的光澤帶，不蓋藍色或白色色層。
 * - 擊凸／壓凹：依光源方向位移 alpha，求出受光邊與背光邊的內緣，畫上高光與陰影；擊凸另有落在外側的投影。
 * - 無色（Blind）擊凸／壓凹：不畫元素本身的墨色，只畫凹凸的光影。
 *
 * 濾鏡參數以毫米換算成元素所在座標系的像素：新母版（引擎）以實際毫米排版（96/25.4 px/mm），
 * 文衡封面書脊與舊模板以設計像素排版（PX_PER_MM）。兩組各產生一份（後綴 e／j）。
 */

export type FxKind = 'gold' | 'silver' | 'uv' | 'emboss' | 'deboss' | 'emboss-blind' | 'deboss-blind' | 'mask';
export type FxUnit = 'e' | 'j';
export const UNIT_PX: Record<FxUnit, number> = { e: 96 / 25.4, j: PX_PER_MM };

/** 設定的短雜湊：模擬參數不同的封面（例如並排的兩冊）不共用濾鏡。 */
export function simHash(s: FinishSim): string {
  const str = JSON.stringify(s);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export const fxId = (s: FinishSim, kind: FxKind, unit: FxUnit) => (kind === 'mask' ? 'psgfx-mask' : `psgfx-${simHash(s)}-${kind}-${unit}`);

const r3 = (n: number) => +n.toFixed(3);
const BOX = { x: '-25%', y: '-25%', width: '150%', height: '150%', colorInterpolationFilters: 'sRGB' as const };

/** 一組分量轉換值：五段色階的某個通道。 */
const chan = (ramp: string[], i: 0 | 1 | 2) => ramp.map((h) => r3(parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) / 255)).join(' ');

function metalFilter(id: string, process: 'gold' | 'silver', s: FinishSim, u: number): ReactElement {
  const m = metalOf(process, s)!;
  const L = lightVector(s);
  const light = <feDistantLight azimuth={L.azimuth} elevation={L.elevation} />;
  const sigma = r3((0.12 + 0.14 * m.roughness) * u);
  const grain = r3(1 / ((0.1 + 0.12 * m.roughness) * u));
  // 拉絲紋：沿水平方向拉長
  const brushX = r3(1 / (9 * u));
  const brushY = r3(1 / (0.32 * u));
  const broad = r3(1 / (22 * u));
  const rough = m.roughness;
  return (
    <filter id={id} key={id} {...BOX}>
      <feGaussianBlur in="SourceAlpha" stdDeviation={sigma} result="b" />
      <feTurbulence type="fractalNoise" baseFrequency={grain} numOctaves={2} seed={3} result="g0" />
      <feColorMatrix in="g0" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="g" />
      <feTurbulence type="fractalNoise" baseFrequency={`${brushX} ${brushY}`} numOctaves={1} seed={11} result="s0" />
      <feColorMatrix in="s0" type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" result="s" />
      <feTurbulence type="fractalNoise" baseFrequency={broad} numOctaves={1} seed={29} result="w0" />
      <feColorMatrix in="w0" type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" result="w" />
      {/* 高度圖：邊緣倒角＋微顆粒（顆粒在啞面較明顯） */}
      <feComposite in="b" in2="g" operator="arithmetic" k1={0} k2={1} k3={r3(0.05 + 0.1 * rough)} k4={0} result="h" />
      <feDiffuseLighting in="h" surfaceScale={r3(sigma * 3.2)} diffuseConstant={1} lightingColor="#ffffff" result="d">{light}</feDiffuseLighting>
      <feSpecularLighting in="h" surfaceScale={r3(sigma * 3.2)} specularConstant={m.specular} specularExponent={m.exponent} lightingColor={m.ramp[4]} result="sp">{light}</feSpecularLighting>
      {/* 灰階＝漫射明暗＋大面積反光起伏＋拉絲紋 */}
      <feComposite in="d" in2="w" operator="arithmetic" k1={0} k2={0.82} k3={r3(0.55 - 0.25 * rough)} k4={r3(-0.3 + 0.12 * rough)} result="t1" />
      <feComposite in="t1" in2="s" operator="arithmetic" k1={0} k2={1} k3={r3(0.16 * (1 - rough))} k4={r3(-0.08 * (1 - rough))} result="t2" />
      <feComponentTransfer in="t2" result="metal">
        <feFuncR type="table" tableValues={chan(m.ramp, 0)} />
        <feFuncG type="table" tableValues={chan(m.ramp, 1)} />
        <feFuncB type="table" tableValues={chan(m.ramp, 2)} />
        <feFuncA type="linear" slope={0} intercept={1} />
      </feComponentTransfer>
      <feComposite in="metal" in2="sp" operator="arithmetic" k1={0} k2={1} k3={r3(0.55 + 0.35 * (1 - rough))} k4={0} result="lit" />
      <feComposite in="lit" in2="SourceAlpha" operator="in" />
    </filter>
  );
}

function uvFilter(id: string, s: FinishSim, u: number): ReactElement {
  const L = lightVector(s);
  const g = s.uvGloss / 100;
  const sigma = r3(0.1 * u);
  const sheenX = r3(1 / (28 * u));
  const sheenY = r3(1 / (7 * u));
  return (
    <filter id={id} key={id} {...BOX}>
      <feGaussianBlur in="SourceAlpha" stdDeviation={sigma} result="b" />
      <feSpecularLighting in="b" surfaceScale={r3(sigma * 4)} specularConstant={r3(0.5 + 1.4 * g)} specularExponent={Math.round(18 + 40 * g)} lightingColor="#ffffff" result="sp">
        <feDistantLight azimuth={L.azimuth} elevation={L.elevation} />
      </feSpecularLighting>
      <feComposite in="sp" in2="SourceAlpha" operator="in" result="spm" />
      {/* 光澤帶：低頻起伏取亮部，最多 18% 透明白，模擬光油表面的反射 */}
      <feTurbulence type="fractalNoise" baseFrequency={`${sheenX} ${sheenY}`} numOctaves={1} seed={47} result="n" />
      <feColorMatrix in="n" type="matrix" values={`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  ${r3(0.62 * g)} 0 0 0 ${r3(-0.34 * g)}`} result="sheen0" />
      <feComposite in="sheen0" in2="SourceAlpha" operator="in" result="sheen" />
      {/* 光油讓顏色略深、略飽和（濕潤感），不改色相 */}
      <feComponentTransfer in="SourceGraphic" result="wet">
        <feFuncR type="gamma" amplitude={1} exponent={r3(1 + 0.12 * g)} offset={0} />
        <feFuncG type="gamma" amplitude={1} exponent={r3(1 + 0.12 * g)} offset={0} />
        <feFuncB type="gamma" amplitude={1} exponent={r3(1 + 0.12 * g)} offset={0} />
      </feComponentTransfer>
      <feMerge>
        <feMergeNode in="wet" />
        <feMergeNode in="sheen" />
        <feMergeNode in="spm" />
      </feMerge>
    </filter>
  );
}

function reliefFilter(id: string, kind: 'emboss' | 'deboss', blind: boolean, s: FinishSim, u: number): ReactElement {
  const L = lightVector(s);
  const k = s.relief / 100;
  const w = r3((0.12 + 0.38 * k) * u);
  const sig = r3(w * 0.55);
  const dx = r3(L.x * w);
  const dy = r3(L.y * w);
  const hiA = r3(0.35 + 0.45 * k);
  const shA = r3(0.3 + 0.4 * k);
  const raised = kind === 'emboss';
  return (
    <filter id={id} key={id} {...BOX}>
      {/* 受光側內緣（alpha 減去往背光方向移動的自己）與背光側內緣 */}
      <feOffset in="SourceAlpha" dx={-dx} dy={-dy} result="o1" />
      <feComposite in="SourceAlpha" in2="o1" operator="out" result="near0" />
      <feOffset in="SourceAlpha" dx={dx} dy={dy} result="o2" />
      <feComposite in="SourceAlpha" in2="o2" operator="out" result="far0" />
      <feGaussianBlur in="near0" stdDeviation={sig} result="near1" />
      <feComposite in="near1" in2="SourceAlpha" operator="in" result="near" />
      <feGaussianBlur in="far0" stdDeviation={sig} result="far1" />
      <feComposite in="far1" in2="SourceAlpha" operator="in" result="far" />
      <feFlood floodColor="#ffffff" floodOpacity={hiA} result="white" />
      <feFlood floodColor="#000000" floodOpacity={shA} result="black" />
      <feComposite in="white" in2={raised ? 'near' : 'far'} operator="in" result="hi" />
      <feComposite in="black" in2={raised ? 'far' : 'near'} operator="in" result="sh" />
      {raised ? (
        <>
          <feOffset in="SourceAlpha" dx={r3(-dx * 0.9)} dy={r3(-dy * 0.9)} result="c0" />
          <feGaussianBlur in="c0" stdDeviation={r3(sig * 1.5)} result="c1" />
          <feComposite in="c1" in2="SourceAlpha" operator="out" result="c2" />
          <feColorMatrix in="c2" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${r3(0.22 + 0.28 * k)} 0`} result="cast" />
        </>
      ) : (
        <>
          {/* 壓凹：凹面整體略暗 */}
          <feFlood floodColor="#000000" floodOpacity={r3(0.05 + 0.08 * k)} result="dim0" />
          <feComposite in="dim0" in2="SourceAlpha" operator="in" result="dim" />
        </>
      )}
      <feMerge>
        {raised && <feMergeNode in="cast" />}
        {!blind && <feMergeNode in="SourceGraphic" />}
        {!raised && <feMergeNode in="dim" />}
        <feMergeNode in="sh" />
        <feMergeNode in="hi" />
      </feMerge>
    </filter>
  );
}

/** 分版遮罩：元素的實際輪廓印成 100% 黑，邊緣二值化成乾淨的黑白遮罩（不含元素的底色或外框）。 */
function maskFilter(): ReactElement {
  return (
    <filter id="psgfx-mask" key="psgfx-mask" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="a" />
      <feComponentTransfer in="a"><feFuncA type="table" tableValues="0 0 1 1" /></feComponentTransfer>
    </filter>
  );
}

const KINDS: Exclude<FxKind, 'mask'>[] = ['gold', 'silver', 'uv', 'emboss', 'deboss', 'emboss-blind', 'deboss-blind'];

/**
 * 工藝濾鏡定義：放在要擷取或列印的封面節點內（畫布、輸出印張），html-to-image 擷取時一併帶入。
 * effect 為 false 時只放分版遮罩。
 */
export function FinishDefs({ settings, effect = true }: { settings: FinishSettings; effect?: boolean }) {
  const s = settings.sim;
  const filters: ReactElement[] = [maskFilter()];
  if (effect) {
    for (const unit of ['e', 'j'] as FxUnit[]) {
      const u = UNIT_PX[unit];
      for (const kind of KINDS) {
        const id = fxId(s, kind, unit);
        if (kind === 'gold' || kind === 'silver') filters.push(metalFilter(id, kind, s, u));
        else if (kind === 'uv') filters.push(uvFilter(id, s, u));
        else filters.push(reliefFilter(id, kind.startsWith('emboss') ? 'emboss' : 'deboss', kind.endsWith('blind'), s, u));
      }
    }
  }
  return (
    <svg className="psg-fx-defs" width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <defs>{filters}</defs>
    </svg>
  );
}

/** 一組工藝在預覽中的濾鏡鏈（依工序順序：金屬 → 局部 UV → 凹凸）。 */
export function filterChain(s: FinishSim, processes: FinishProcess[], blind: boolean, unit: FxUnit): string {
  const has = (p: FinishProcess) => processes.includes(p);
  const metal = has('gold') ? 'gold' : has('silver') ? 'silver' : null;
  const out: string[] = [];
  if (metal) out.push(fxId(s, metal, unit));
  if (has('uv')) out.push(fxId(s, 'uv', unit));
  const relief = has('emboss') ? 'emboss' : has('deboss') ? 'deboss' : null;
  // 有金屬或 UV 時凹凸不可能無色（印了墨或上了光，無色設定不生效）
  if (relief) out.push(fxId(s, (blind && !metal && !has('uv') ? `${relief}-blind` : relief) as FxKind, unit));
  return out.map((id) => `url(#${id})`).join(' ');
}
