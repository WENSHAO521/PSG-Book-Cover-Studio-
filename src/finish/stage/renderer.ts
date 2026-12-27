import type { MockupPaper } from '../mockup';
import { rng } from '../mockup';
import { bookMesh, placeBook, STRIDE } from './mesh';
import type { BookShape, BookState, Part, Placed, Vec3 } from './mesh';
import type { View } from './motion';

/**
 * 立體翻頁的繪圖（WebGL 1，不使用外部程式庫、模型或材質）。
 * 每一格先從主燈方向畫一張深度圖，再畫書與地面影子；地面只輸出影子的不透明度，所以可以疊在任何背景上，也能輸出透明底。
 */

/** 書本各面的影像。內頁由畫面依翻到的地方補上。 */
export type StageTextures = Partial<Record<'front' | 'back' | 'spine' | 'frontFlap' | 'backFlap' | 'left' | 'right' | 'leafFront' | 'leafBack', HTMLCanvasElement>>;

export interface StageLook {
  paper: MockupPaper;
  /** 內頁與書口的紙色 */
  pageColor: string;
  /** 封面材料側邊的顏色 */
  boardColor: string;
  shadow: boolean;
  /** 影子濃度（依背景深淺） */
  shadowStrength: number;
  /** 影子到畫面邊緣要淡到全透明（透明底用，貼到別的底色上才不會看到切邊） */
  fadeEdge?: boolean;
}

type M4 = number[];
/** 4 × 4 矩陣相乘（行優先儲存，與 WebGL 相同）。 */
export function mul(a: M4, b: M4): M4 {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
  return o;
}
export const apply = (m: M4, p: Vec3): [number, number, number, number] => [0, 1, 2, 3].map((r) => m[r]! * p[0] + m[4 + r]! * p[1] + m[8 + r]! * p[2] + m[12 + r]!) as [number, number, number, number];

const rad = (d: number) => (d * Math.PI) / 180;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function lookAt(eye: Vec3, at: Vec3, up: Vec3): M4 {
  const z = unit(sub(eye, at)), x = unit(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
}

const FOV = 26;

/**
 * 相機：整本書完整入鏡。闔上時以外接球為準，轉動時大小不會忽大忽小；
 * 攤開時改依輪廓在這個角度的投影，書才不會顯得太小。
 */
export function cameraOf(view: View, { target, radius, open, outline, depth }: Pick<Placed, 'target' | 'radius' | 'open' | 'outline' | 'depth'>, aspect: number) {
  const yaw = rad(view.yaw), pitch = rad(view.pitch);
  const half = Math.min(rad(FOV) / 2, Math.atan(Math.tan(rad(FOV) / 2) * aspect));
  const dir: Vec3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const up: Vec3 = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
  const right: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  let fit = (radius * 1.06) / Math.sin(half);
  if (open > 0) {
    const ty = Math.tan(rad(FOV) / 2) * 0.94, tx = ty * aspect;
    let near = 0;
    for (const [x, y] of outline) for (const z of [-depth, depth]) {
      const o: Vec3 = [x, y, z];
      near = Math.max(near, dot(o, dir) + Math.max(Math.abs(dot(o, right)) / tx, Math.abs(dot(o, up)) / ty));
    }
    fit += (near - fit) * open;
  }
  const distance = fit / view.zoom;
  const eye: Vec3 = [target[0] + dir[0] * distance, target[1] + dir[1] * distance, target[2] + dir[2] * distance];
  const near = Math.max(distance - radius * 4, distance * 0.05), far = distance + radius * 8;
  const f = 1 / Math.tan(rad(FOV) / 2);
  const proj: M4 = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  // 平移：在裁切座標整張位移（畫面高度的比例），不改變透視
  const pan: M4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (view.panX * 2) / aspect, view.panY * 2, 0, 1];
  return { matrix: mul(pan, mul(proj, lookAt(eye, target, up))), eye, distance };
}

/** 主燈與補光的方向：跟著相機的水平方向走，書怎麼轉正面都有光。主燈在封面切口那一側，書脊會暗一點。 */
function lightDirs(view: View, rtl: boolean) {
  const y = rad(view.yaw), c = Math.cos(y), s = Math.sin(y), m = rtl ? -1 : 1;
  const turn = (v: Vec3): Vec3 => unit([v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]);
  return { key: turn([0.5 * m, 1.05, 1.0]), fill: turn([-0.9 * m, 0.35, 0.5]) };
}

const VERT = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec2 aUv; attribute float aAo;
uniform mat4 uCamera, uModel, uLight;
varying vec3 vPos, vNormal; varying vec2 vUv; varying float vAo; varying vec4 vLight;
void main() {
  vec4 p = uModel * vec4(aPos, 1.0);
  vPos = p.xyz; vNormal = mat3(uModel) * aNormal; vUv = aUv; vAo = aAo;
  vLight = uLight * vec4(p.xyz + normalize(vNormal) * 0.9, 1.0);
  gl_Position = uCamera * p;
}`;

const DEPTH_FRAG = `
precision highp float;
void main() {
  vec4 k = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * gl_FragCoord.z);
  k -= k.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
  gl_FragColor = k;
}`;

const SHADOW = `
precision highp float;
uniform sampler2D uShadow; uniform float uTexel;
float depthAt(vec2 uv) { return dot(texture2D(uShadow, uv), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
float lit(vec2 uv, float z) {
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 1.0;
  return step(z, depthAt(uv));
}`;

const FRAG = `${SHADOW}
varying vec3 vPos, vNormal; varying vec2 vUv; varying float vAo; varying vec4 vLight;
uniform sampler2D uTex; uniform float uUseTex; uniform vec3 uColor; uniform vec3 uEye, uKey, uFill;
uniform vec2 uGloss; uniform float uGround;
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - vPos);
  vec4 t = texture2D(uTex, vUv);
  vec3 base = mix(uColor, uUseTex > 1.5 ? uColor * t.rgb : t.rgb, min(uUseTex, 1.0));
  vec3 q = vLight.xyz / vLight.w * 0.5 + 0.5;
  float sum = 0.0;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) sum += lit(q.xy + vec2(float(i), float(j)) * uTexel * 1.6, q.z - 0.0012);
  float seen = sum / 25.0;
  float nl = dot(n, uKey);
  float key = max(nl, 0.0) * mix(1.0, seen, smoothstep(0.0, 0.15, nl));
  float light = 0.58 + 0.5 * key + 0.14 * max(dot(n, uFill), 0.0);
  light *= vAo * (1.0 - 0.2 * exp(-max(vPos.y, 0.0) / uGround));
  float h = max(dot(n, normalize(uKey + v)), 0.0);
  float spec = uGloss.x * pow(h, uGloss.y) * mix(0.35, 1.0, seen);
  gl_FragColor = vec4(min(base * light + spec, 1.0), 1.0);
}`;

/** 地面：只輸出黑色與影子的不透明度（預乘）。 */
const FLOOR_VERT = `
attribute vec3 aPos; uniform mat4 uCamera, uLight; varying vec2 vXZ; varying vec4 vLight;
void main() { vXZ = aPos.xz; vLight = uLight * vec4(aPos, 1.0); gl_Position = uCamera * vec4(aPos, 1.0); }`;
const FLOOR_FRAG = `${SHADOW}
varying vec2 vXZ; varying vec4 vLight; uniform vec4 uFoot; uniform float uSoft, uStrength, uReach; uniform vec3 uFrame;
void main() {
  vec3 q = vLight.xyz / vLight.w * 0.5 + 0.5;
  vec2 d2 = abs(vXZ - uFoot.xy) - uFoot.zw;
  float d = length(max(d2, 0.0));
  float spread = uTexel * mix(1.0, 6.5, clamp(d / (uSoft * 9.0), 0.0, 1.0));
  float sum = 0.0;
  for (int i = -4; i <= 4; i++) for (int j = -4; j <= 4; j++) sum += lit(q.xy + vec2(float(i), float(j)) * spread, q.z - 0.0015);
  float thrown = 1.0 - sum / 81.0;
  float contact = 0.5 * exp(-d / (uSoft * 0.35)) + 0.28 * exp(-d / (uSoft * 1.6));
  float a = 1.0 - (1.0 - 0.34 * thrown) * (1.0 - contact);
  a *= smoothstep(uReach, uReach * 0.55, length(vXZ - uFoot.xy));
  vec2 e = min(gl_FragCoord.xy, uFrame.xy - gl_FragCoord.xy);
  if (uFrame.z > 0.0) a *= smoothstep(4.0, uFrame.z, min(e.x, e.y));
  gl_FragColor = vec4(0.0, 0.0, 0.0, clamp(a * uStrength, 0.0, 1.0));
}`;

/** 覆膜質感：反光強度與集中程度。 */
const GLOSS: Record<MockupPaper, [number, number]> = { gloss: [0.3, 90], matte: [0.09, 14], linen: [0.035, 8], kraft: [0.025, 8] };

const rgb = (hex: string): Vec3 => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1]!, 16) : 0xf5f1e8;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** 不小於 n 的 2 的次方，不超過上限（WebGL 1 的多層縮圖需要 2 的次方尺寸）。 */
export const potSize = (n: number, max: number) => Math.min(max, 2 ** Math.ceil(Math.log2(Math.max(2, n))));

type Program = { id: WebGLProgram; u: Record<string, WebGLUniformLocation | null>; a: Record<string, number> };
type Surface = HTMLCanvasElement;
const makeCanvas = (w: number, h: number): Surface => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** 書口的紙層：一張張紙邊的深淺細線，可上下左右無縫重複。 */
export function edgePattern(make: (w: number, h: number) => Surface = makeCanvas): Surface {
  const W = 64, H = 512;
  const c = make(W, H);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const r = rng(7);
  let y = 0;
  while (y < H) {
    // 一張紙約 0.1 mm，對應 4 到 5 像素：紙邊亮、紙縫暗
    const n = 3 + Math.floor(r() * 3);
    const tone = 230 + r() * 25;
    for (let k = 0; k < n && y < H; k++, y++) {
      for (let x = 0; x < W; x++) {
        const v = (k === n - 1 ? tone - 70 : tone) + (r() - 0.5) * 7;
        const i = (y * W + x) * 4;
        img.data[i] = v; img.data[i + 1] = v - 2; img.data[i + 2] = v - 6; img.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** 顯示卡上同時保留的貼圖張數。 */
const TEXTURES = 16;

export class StageRenderer {
  readonly gl: WebGLRenderingContext;
  private readonly main: Program;
  private readonly depth: Program;
  private readonly floor: Program;
  private readonly buffer: WebGLBuffer;
  /** 依影像本身快取，翻頁時同一頁換到另一面不必重新上傳；太久沒用的先丟掉。 */
  private readonly tex = new Map<Surface, { id: WebGLTexture; used: number }>();
  private readonly edge: Surface;
  private frame = 0;
  private readonly shadowTex: WebGLTexture;
  private readonly shadowFbo: WebGLFramebuffer;
  private readonly shadowSize: number;
  private readonly aniso: { ext: EXT_texture_filter_anisotropic; max: number } | null;
  readonly maxTexture: number;
  private readonly make: (w: number, h: number) => Surface;

  constructor(readonly canvas: Surface, options: { gl?: WebGLRenderingContext; make?: (w: number, h: number) => Surface } = {}) {
    const gl = options.gl ?? canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true });
    if (!gl) throw new Error('這個瀏覽器沒有開啟 WebGL，無法顯示立體翻頁。請開啟硬體加速，或改用其他場景。');
    this.gl = gl;
    this.make = options.make ?? makeCanvas;
    this.maxTexture = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    this.aniso = ext ? { ext, max: Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) } : null;
    this.main = this.program(VERT, FRAG);
    this.depth = this.program(VERT, DEPTH_FRAG);
    this.floor = this.program(FLOOR_VERT, FLOOR_FRAG);
    this.buffer = gl.createBuffer()!;
    this.shadowSize = Math.min(2048, this.maxTexture);
    this.shadowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.shadowSize, this.shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shadowFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shadowTex, 0);
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.shadowSize, this.shadowSize);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.edge = edgePattern(this.make);
    this.upload(this.edge, true);
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl;
    const id = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`立體翻頁的著色器無法編譯：${gl.getShaderInfoLog(s) ?? ''}`);
      gl.attachShader(id, s);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`立體翻頁的著色器無法連結：${gl.getProgramInfoLog(id) ?? ''}`);
    const u: Program['u'] = {}, a: Program['a'] = {};
    for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(id, i)!.name; u[n] = gl.getUniformLocation(id, n); }
    for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_ATTRIBUTES); i++) { const n = gl.getActiveAttrib(id, i)!.name; a[n] = gl.getAttribLocation(id, n); }
    return { id, u, a };
  }

  private upload(source: Surface, repeat = false) {
    const gl = this.gl;
    const hit = this.tex.get(source);
    if (hit) { hit.used = this.frame; return; }
    if (this.tex.size >= TEXTURES) {
      const [old, t] = [...this.tex].filter(([k]) => k !== this.edge).reduce((a, b) => (b[1].used < a[1].used ? b : a));
      gl.deleteTexture(t.id);
      this.tex.delete(old);
    }
    const w = potSize(source.width, this.maxTexture), h = potSize(source.height, this.maxTexture);
    let pixels = source;
    if (w !== source.width || h !== source.height) {
      pixels = this.make(w, h);
      const ctx = pixels.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, w, h);
    }
    const id = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, id);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.pixels(pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.ext.TEXTURE_MAX_ANISOTROPY_EXT, this.aniso.max);
    if (pixels !== source) pixels.width = pixels.height = 0;
    this.tex.set(source, { id, used: this.frame });
  }

  /** 上傳影像（測試環境可覆寫）。 */
  protected pixels(source: Surface) {
    const gl = this.gl;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  /** 畫一格。畫布先設成要輸出的像素尺寸。 */
  render(width: number, height: number, shape: BookShape, state: BookState, view: View, look: StageLook, textures: StageTextures) {
    const gl = this.gl;
    if (gl.isContextLost()) throw new Error('顯示卡暫時無法繼續畫立體書。請先切到其他場景，再回到立體翻頁。');
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) throw new Error('這台裝置畫不出這麼大的圖。請把尺寸調小後再試。');
    this.frame++;
    for (const c of Object.values(textures)) if (c) this.upload(c);

    const batches = bookMesh(shape, state);
    const placed = placeBook(shape, state);
    const cam = cameraOf(view, placed, width / height);
    const dirs = lightDirs(view, !!shape.box.rtl);
    // 主燈的正交投影：剛好罩住書與它的影子
    const reach = placed.radius * 1.5;
    const t = placed.target;
    const L = lookAt([t[0] + dirs.key[0] * reach * 2, t[1] + dirs.key[1] * reach * 2, t[2] + dirs.key[2] * reach * 2], t, [0, 1, 0]);
    const light = mul([1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -1 / (reach * 2), 0, 0, 0, -1, 1], L);

    // 所有三角形放進同一個緩衝區
    const total = batches.reduce((n, b) => n + b.data.length, 0);
    const all = new Float32Array(total);
    let at = 0;
    const ranges = batches.map((b) => { all.set(b.data, at); const r = { part: b.part, first: at / STRIDE, count: b.data.length / STRIDE }; at += b.data.length; return r; });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.DYNAMIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.use(this.depth);
    gl.uniformMatrix4fv(this.depth.u.uCamera!, false, light);
    gl.uniformMatrix4fv(this.depth.u.uModel!, false, placed.matrix);
    gl.drawArrays(gl.TRIANGLES, 0, total / STRIDE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.activeTexture(gl.TEXTURE0);

    const p = this.main;
    this.use(p);
    gl.uniformMatrix4fv(p.u.uCamera!, false, cam.matrix);
    gl.uniformMatrix4fv(p.u.uModel!, false, placed.matrix);
    gl.uniformMatrix4fv(p.u.uLight!, false, light);
    gl.uniform3fv(p.u.uEye!, cam.eye);
    gl.uniform3fv(p.u.uKey!, dirs.key);
    gl.uniform3fv(p.u.uFill!, dirs.fill);
    gl.uniform1f(p.u.uGround!, Math.max(4, shape.box.h * 0.04));
    gl.uniform1i(p.u.uTex!, 0);
    gl.uniform1i(p.u.uShadow!, 1);
    gl.uniform1f(p.u.uTexel!, 1 / this.shadowSize);
    const page = rgb(look.pageColor), board = rgb(look.boardColor);
    for (const r of ranges) {
      const m = this.material(r.part, textures, look.paper, page, board);
      gl.uniform3fv(p.u.uColor!, m.color);
      gl.uniform2fv(p.u.uGloss!, m.gloss);
      gl.uniform1f(p.u.uUseTex!, m.use);
      gl.bindTexture(gl.TEXTURE_2D, this.tex.get(m.tex)!.id);
      gl.drawArrays(gl.TRIANGLES, r.first, r.count);
    }

    if (look.shadow) {
      const f = this.floor;
      const R = placed.radius * 3;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(f.id);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-R, 0, -R, R, 0, -R, R, 0, R, -R, 0, -R, R, 0, R, -R, 0, R]), gl.DYNAMIC_DRAW);
      for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
      gl.enableVertexAttribArray(f.a.aPos!);
      gl.vertexAttribPointer(f.a.aPos!, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(f.u.uCamera!, false, cam.matrix);
      gl.uniformMatrix4fv(f.u.uLight!, false, light);
      gl.uniform4fv(f.u.uFoot!, placed.foot);
      gl.uniform1f(f.u.uSoft!, shape.box.h * 0.055);
      gl.uniform1f(f.u.uReach!, R * 0.95);
      gl.uniform3f(f.u.uFrame!, width, height, look.fadeEdge ? 4 + Math.min(width, height) * 0.08 : 0);
      gl.uniform1f(f.u.uStrength!, look.shadowStrength);
      gl.uniform1i(f.u.uShadow!, 1);
      gl.uniform1f(f.u.uTexel!, 1 / this.shadowSize);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  private use(p: Program) {
    const gl = this.gl;
    gl.useProgram(p.id);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    for (const [name, size, off] of [['aPos', 3, 0], ['aNormal', 3, 3], ['aUv', 2, 6], ['aAo', 1, 8]] as const) {
      const loc = p.a[name];
      if (loc === undefined || loc < 0) continue;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, off * 4);
    }
  }

  /** 每種材質的貼圖、底色與反光。還沒準備好的內頁先以空白紙代替。 */
  private material(part: Part, textures: StageTextures, paper: MockupPaper, page: Vec3, board: Vec3): { tex: Surface; use: number; color: Vec3; gloss: [number, number] } {
    if (part === 'edge') return { tex: this.edge, use: 2, color: page, gloss: [0, 1] };
    if (part === 'board') return { tex: this.edge, use: 0, color: board, gloss: [0.02, 8] };
    if (part === 'inside') return { tex: this.edge, use: 0, color: [page[0] * 0.97, page[1] * 0.97, page[2] * 0.96], gloss: [0.02, 10] };
    const cover = part === 'front' || part === 'back' || part === 'spine' || part === 'frontFlap' || part === 'backFlap';
    const image = textures[part];
    return { tex: image ?? this.edge, use: image ? 1 : 0, color: cover ? board : page, gloss: cover ? GLOSS[paper] : [0.02, 10] };
  }

  dispose() {
    const gl = this.gl;
    for (const { id } of this.tex.values()) gl.deleteTexture(id);
    this.tex.clear();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/**
 * 畫面上的一點落在書的哪裡：闔上時點到封面回傳 cover，攤開時點到還沒翻的一邊回傳 next、已翻過的一邊回傳 prev。
 * x、y 是畫面上的比例（0 到 1，左上角為原點）。
 */
export function hitBook(shape: BookShape, state: BookState, view: View, aspect: number, x: number, y: number): 'cover' | 'next' | 'prev' | null {
  const placed = placeBook(shape, state);
  const cam = cameraOf(view, placed, aspect);
  const m = shape.box.rtl ? -1 : 1;
  const h = shape.box.h / 2, w = shape.box.w;
  const inside = (x0: number, x1: number, z: number) => {
    const pts = ([[x0, h, z], [x1, h, z], [x1, -h, z], [x0, -h, z]] as Vec3[]).map((p) => {
      const a = apply(placed.matrix, [p[0] * m, p[1], p[2]]);
      const c = apply(cam.matrix, [a[0], a[1], a[2]]);
      return [(c[0] / c[3] + 1) / 2, (1 - c[1] / c[3]) / 2] as const;
    });
    let hit = false;
    for (let i = 0, j = 3; i < 4; j = i++) {
      const a = pts[i]!, b = pts[j]!;
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  };
  const top = shape.box.t - shape.box.board;
  if (state.cover < 0.5) {
    // 封面背對觀看者時不算點到
    const facing = Math.cos((view.yaw * Math.PI) / 180) * Math.cos((view.pitch * Math.PI) / 180);
    return (state.pose > 0.5 || facing > 0.1) && inside(0, w, top) ? 'cover' : null;
  }
  const right = inside(0, w, (1 - state.turned) * shape.box.t), left = inside(-w, 0, state.turned * shape.box.t);
  return right ? 'next' : left ? 'prev' : null;
}
