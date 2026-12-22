/**
 * 讀取字型檔資訊（只在匯入自訂字體時動態載入）。
 *
 * 讀取的表：name、OS/2、fvar、cmap（格式 4、12）、maxp。WOFF 用 zlib（DecompressionStream）解壓；
 * WOFF2 的表用 Brotli 整包壓縮；獨立 WASM 解碼器按需載入，限制輸出長度。
 */
import type { FontAxis } from './fontLibrary';
import { CUSTOM_PREFIX } from './fontLibrary';
import { covers, mergeRanges, type CustomFontFormat, type CustomFontMeta } from './customFonts';

/* ---------------- 讀表 ---------------- */

interface Table { tag: string; offset: number; length: number; compLength?: number; data?: Uint8Array }

const tag4 = (v: DataView, o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));

export function sniffFormat(buf: ArrayBuffer): CustomFontFormat | undefined {
  if (buf.byteLength < 12) return undefined;
  const t = tag4(new DataView(buf), 0);
  if (t === 'wOFF') return 'woff';
  if (t === 'wOF2') return 'woff2';
  if (t === 'OTTO') return 'otf';
  if (t === '\0\x01\0\0' || t === 'true') return 'ttf';
  return undefined;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate');
  const stream = new ReadableStream<BufferSource>({ start(c) { c.enqueue(new Uint8Array(data)); c.close(); } }).pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const WANT = new Set(['name', 'OS/2', 'fvar', 'cmap', 'maxp', 'post', 'CFF ', 'glyf']);

/** WOFF2 的已知表標記（規格表 1） */
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function readBase128(v: DataView, o: { p: number }): number {
  let n = 0;
  for (let i = 0; i < 5; i++) {
    const b = v.getUint8(o.p++);
    n = n * 128 + (b & 0x7f);
    if (!(b & 0x80)) return n;
  }
  throw new Error('UIntBase128 太長');
}

type Brotli = (data: Uint8Array, outputSize?: number) => Uint8Array;
let brotliMod: Promise<Brotli> | null = null;
/** Decode only the declared WOFF2 table stream, never unbounded output. */
const MAX_LOCAL_WOFF2_DECODED = 128 * 1024 * 1024;
export function loadBrotli(): Promise<Brotli> {
  if (!brotliMod) {
    // Vite must own the WASM asset URL in both the main and worker graphs.
    brotliMod = Promise.all([
      import('@psg/brotli-wasm/web'),
      import('@psg/brotli-wasm/web/bg.wasm?url'),
    ]).then(async ([api, wasm]) => {
      await api.default({ module_or_path: wasm.default });
      return api;
    }).then(api => {
      const decode: Brotli = (input, size) => {
        if (size === undefined || !Number.isSafeInteger(size) || size < 1 || size > MAX_LOCAL_WOFF2_DECODED) throw Error('WOFF2 解壓限制超出');
        const out = new Uint8Array(size);
        const stream = new api.DecompressStream();
        let consumed = 0, written = 0;
        try {
          while (true) {
            const result = stream.decompress(input.subarray(consumed), Math.min(65536, size - written + 1));
            try {
              const chunk = result.buf;
              const used = result.input_offset;
              if (!Number.isSafeInteger(used) || used < 0 || consumed + used > input.length || written + chunk.length > size) throw Error('WOFF2 解壓長度不一致');
              out.set(chunk, written);
              consumed += used;
              written += chunk.length;
              if (result.code === api.BrotliStreamResultCode.ResultSuccess) {
                if (consumed !== input.length || written !== size) throw Error('WOFF2 解壓長度不一致');
                return out;
              }
              if (result.code !== api.BrotliStreamResultCode.NeedsMoreOutput || (!used && !chunk.length)) throw Error('WOFF2 壓縮區段無效');
            } finally {
              result.free();
            }
          }
        } finally {
          stream.free();
        }
      };
      return decode;
    }).catch(error => { brotliMod = null; throw error; });
  }
  return brotliMod;
}

/** 取出需要的表（未壓縮的位元組）。 */
export async function readTables(buf: ArrayBuffer, brotli?: Brotli, maxDecodedBytes?:number): Promise<Map<string, Uint8Array>> {
  const fmt = sniffFormat(buf);
  const v = new DataView(buf);
  const u8 = new Uint8Array(buf);
  const out = new Map<string, Uint8Array>();
  if (fmt === 'ttf' || fmt === 'otf') {
    const n = v.getUint16(4);
    for (let i = 0; i < n; i++) {
      const r = 12 + i * 16;
      const t = tag4(v, r);
      if (!WANT.has(t)) continue;
      const off = v.getUint32(r + 8);
      const len = v.getUint32(r + 12);
      out.set(t, u8.subarray(off, off + len));
    }
    return out;
  }
  if (fmt === 'woff') {
    const n = v.getUint16(12);
    for (let i = 0; i < n; i++) {
      const r = 44 + i * 20;
      const t = tag4(v, r);
      if (!WANT.has(t)) continue;
      const off = v.getUint32(r + 4);
      const comp = v.getUint32(r + 8);
      const orig = v.getUint32(r + 12);
      const raw = u8.subarray(off, off + comp);
      out.set(t, comp < orig ? await inflate(raw) : raw);
    }
    return out;
  }
  if (fmt === 'woff2') {
    const n = v.getUint16(12);
    const compressed = v.getUint32(20);
    if(maxDecodedBytes!==undefined&&(n===0||n>256||v.getUint32(16)>maxDecodedBytes||compressed>buf.byteLength))throw Error('WOFF2 解壓限制超出');
    const o = { p: 48 };
    const tables: Table[] = [];
    let offset = 0;
    for (let i = 0; i < n; i++) {
      const flags = v.getUint8(o.p++);
      const known = flags & 0x3f;
      let t: string;
      if (known === 63) { t = tag4(v, o.p); o.p += 4; } else t = WOFF2_TAGS[known] ?? '????';
      const xform = (flags >> 6) & 3;
      const orig = readBase128(v, o);
      // glyf/loca 版本 0 是轉換過的；其他表版本 0 是原樣
      const transformed = (t === 'glyf' || t === 'loca') ? xform === 0 : xform !== 0;
      const length = transformed ? readBase128(v, o) : orig;
      tables.push({ tag: t, offset, length });
      offset += length;
      if(maxDecodedBytes!==undefined&&(orig>maxDecodedBytes||offset>maxDecodedBytes))throw Error('WOFF2 解壓限制超出');
    }
    if(maxDecodedBytes!==undefined&&(!offset||!compressed||o.p+compressed>buf.byteLength))throw Error('WOFF2 壓縮區段無效');
    if(!Number.isSafeInteger(offset)||offset<1||offset>MAX_LOCAL_WOFF2_DECODED||!compressed||o.p+compressed>buf.byteLength)throw Error('WOFF2 壓縮區段無效或解壓限制超出');
    if (!brotli) brotli = await loadBrotli();
    const data = brotli(u8.subarray(o.p, o.p + compressed),offset);
    if(data.byteLength!==offset)throw Error('WOFF2 解壓長度不一致');
    for (const t of tables) if (WANT.has(t.tag) && t.tag !== 'glyf') out.set(t.tag, data.subarray(t.offset, t.offset + t.length));
    if (tables.some((t) => t.tag === 'glyf')) out.set('glyf', new Uint8Array(0));
    return out;
  }
  throw new Error('不支援的字型格式（只收 TTF、OTF、WOFF、WOFF2）');
}

/* ---------------- name ---------------- */

function readName(d: Uint8Array): Map<number, string> {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const count = v.getUint16(2);
  const strOff = v.getUint16(4);
  const best = new Map<number, [number, string]>();
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    const pid = v.getUint16(r);
    const eid = v.getUint16(r + 2);
    const lang = v.getUint16(r + 4);
    const nid = v.getUint16(r + 6);
    const len = v.getUint16(r + 8);
    const off = v.getUint16(r + 10);
    const bytes = d.subarray(strOff + off, strOff + off + len);
    let s = '';
    if (pid === 3 || pid === 0) {
      for (let j = 0; j + 1 < bytes.length; j += 2) s += String.fromCharCode((bytes[j]! << 8) | bytes[j + 1]!);
    } else if (pid === 1 && eid === 0) {
      s = String.fromCharCode(...bytes);
    } else continue;
    // 英文（0x409）優先，其次中文（繁 0x404、0xC04、簡 0x804），其餘
    const rank = pid === 3 ? (lang === 0x409 ? 4 : lang === 0x404 || lang === 0xc04 || lang === 0x804 ? 3 : 2) : 1;
    const cur = best.get(nid);
    if (!cur || rank > cur[0]) best.set(nid, [rank, s]);
  }
  return new Map([...best].map(([k, [, s]]) => [k, s]));
}

/** 中文名稱（繁、簡）：面板顯示用 */
function readLocalName(d: Uint8Array, nid: number): string | undefined {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const count = v.getUint16(2);
  const strOff = v.getUint16(4);
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    if (v.getUint16(r) !== 3 || v.getUint16(r + 6) !== nid) continue;
    const lang = v.getUint16(r + 4);
    if (lang !== 0x404 && lang !== 0xc04 && lang !== 0x804 && lang !== 0x411 && lang !== 0x412) continue;
    const len = v.getUint16(r + 8);
    const off = v.getUint16(r + 10);
    const bytes = d.subarray(strOff + off, strOff + off + len);
    let s = '';
    for (let j = 0; j + 1 < bytes.length; j += 2) s += String.fromCharCode((bytes[j]! << 8) | bytes[j + 1]!);
    return s;
  }
  return undefined;
}

/* ---------------- cmap ---------------- */

export function readCmapRanges(d: Uint8Array): [number, number][] {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const n = v.getUint16(2);
  let pick = -1;
  let pickRank = -1;
  for (let i = 0; i < n; i++) {
    const pid = v.getUint16(4 + i * 8);
    const eid = v.getUint16(6 + i * 8);
    const off = v.getUint32(8 + i * 8);
    const fmt = v.getUint16(off);
    const rank = fmt === 12 ? 3 : fmt === 4 && (pid === 3 || pid === 0) && (eid === 1 || eid <= 4) ? 2 : -1;
    if (rank > pickRank) { pick = off; pickRank = rank; }
  }
  if (pick < 0) return [];
  const fmt = v.getUint16(pick);
  const out: [number, number][] = [];
  if (fmt === 12) {
    const groups = v.getUint32(pick + 12);
    for (let i = 0; i < groups; i++) {
      const g = pick + 16 + i * 12;
      out.push([v.getUint32(g), v.getUint32(g + 4)]);
    }
  } else {
    const segX2 = v.getUint16(pick + 6);
    const ends = pick + 14;
    const starts = ends + segX2 + 2;
    const deltas = starts + segX2;
    const rangeOffs = deltas + segX2;
    for (let i = 0; i < segX2 / 2; i++) {
      const end = v.getUint16(ends + i * 2);
      const start = v.getUint16(starts + i * 2);
      if (start === 0xffff) continue;
      const ro = v.getUint16(rangeOffs + i * 2);
      if (ro === 0) { out.push([start, end]); continue; }
      // 有 idRangeOffset 的區段要逐字看是不是 0（缺字）
      const delta = v.getUint16(deltas + i * 2);
      let a = -1;
      for (let c = start; c <= end; c++) {
        const addr = rangeOffs + i * 2 + ro + (c - start) * 2;
        const gid = addr + 1 < d.byteLength ? v.getUint16(addr) : 0;
        const ok = gid !== 0 && ((gid + delta) & 0xffff) !== 0;
        if (ok && a < 0) a = c;
        if (!ok && a >= 0) { out.push([a, c - 1]); a = -1; }
      }
      if (a >= 0) out.push([a, end]);
    }
  }
  return mergeRanges(out);
}

/* ---------------- 覆蓋範圍摘要 ---------------- */

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/** 各文字的代表字集（檢查覆蓋率用；不求完整，只看大致能不能排該語言） */
const SAMPLES: Record<string, () => number[]> = {
  西文: () => [...range(0x41, 0x5a), ...range(0x61, 0x7a), ...range(0x30, 0x39), ...range(0xc0, 0xff)],
  中文常用: () => [...'的一是不了人我在有他這中大來上國個到說們為子和你地出道也時年得就那要下以生會自著去之過家學對可她裡後小麼心多天而能好都然沒日於起還發成事只作當想看文無開手十用主行方又如前所本見經頭面公同三已老從動兩長知民樣現分將外但身些與高意進把法此實回二理美點月明其種聲全工己話兒者向情部正名定女問力機給等幾很業最間新什打便位因重被走電四第門相次東政海口使教西再平真聽世氣信北少關并內加化由卻代軍產入先山五太水萬市眼體別處總才場師書比住員九笑性通目華報立馬命張活難神數件安表原車白應路期叫死常提感金何更反合放做系計或司利受光王果親界及今京務制解各任至清物台象記邊共風戰干接它許八特覺望直服毛林題建南度統色字請交愛讓認算論百吃義科怎元社術結六功指思非流每青管夫連遠資隊跟帶花快條院變聯言權往展該領傳近留紅治決周保達辦運武半候七必城父強步完革深區即求品士轉量空甚眾技輕程告江語英基派滿式李息寫呢識極令黃德收臉錢黨倒未持取設始版雙歷越史商千片容研像找友孩站廣改議形委早房音火際則首單據導影失拿網香似斯專石若兵弟誰校讀志飛觀爭究包組造落視濟喜離雖壞興念查錯負協'].map((c) => c.codePointAt(0)!),
  日文假名: () => [...range(0x3041, 0x3096), ...range(0x30a1, 0x30fa)],
  韓文: () => [...'가나다라마바사아자차카타파하한국어대학교출판사서울문화역사사회정치경제'].map((c) => c.codePointAt(0)!),
  阿拉伯文: () => range(0x0621, 0x064a),
  希伯來文: () => range(0x05d0, 0x05ea),
  希臘文: () => [...range(0x391, 0x3a9), ...range(0x3b1, 0x3c9)],
  西里爾文: () => range(0x410, 0x44f),
};

export function coverageOf(ranges: [number, number][]): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  for (const [k, gen] of Object.entries(SAMPLES)) {
    const cps = gen();
    const hit = cps.filter((c) => covers(ranges, c)).length;
    if (hit) out[k] = [hit, cps.length];
  }
  return out;
}

/* ---------------- 整合 ---------------- */

/** 從字檔內容算出 ID（SHA-1 前 16 碼）：同一個檔案匯入兩次只存一份。 */
export async function fontIdOf(buf: ArrayBuffer): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-1', buf));
  return CUSTOM_PREFIX + [...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 讀出字型資訊。 */
export async function parseFont(buf: ArrayBuffer, opts: { brotli?: Brotli } = {}): Promise<Omit<CustomFontMeta, 'id' | 'importedAt'>> {
  const format = sniffFormat(buf);
  if (!format) throw new Error('看不出這是字型檔（只收 TTF、OTF、WOFF、WOFF2）');
  const t = await readTables(buf, opts.brotli);
  const nameT = t.get('name');
  if (!nameT) throw new Error('字型缺少 name 表');
  const names = readName(nameT);
  const family = names.get(16) || names.get(1) || '未命名字體';
  const local = readLocalName(nameT, 16) ?? readLocalName(nameT, 1);
  let weights = [400];
  let italic = false;
  let fsType = 0;
  let base: 'serif' | 'sans' = 'serif';
  const os2 = t.get('OS/2');
  if (os2 && os2.byteLength >= 64) {
    const v = new DataView(os2.buffer, os2.byteOffset, os2.byteLength);
    const wc = v.getUint16(4);
    weights = [Math.min(900, Math.max(100, Math.round((wc || 400) / 100) * 100))];
    fsType = v.getUint16(8);
    // PANOSE：bFamilyType 2（文字）時 bSerifStyle 11–13 是無襯線
    const serif = v.getUint8(33);
    if (v.getUint8(32) === 2 && serif >= 11 && serif <= 13) base = 'sans';
    italic = !!(v.getUint16(62) & 1);
  }
  const sub = (names.get(17) || names.get(2) || '').toLowerCase();
  if (/sans|gothic|hei|黑|ゴシック|고딕/i.test(family + sub)) base = 'sans';
  let axes: FontAxis[] | undefined;
  const fvar = t.get('fvar');
  if (fvar && fvar.byteLength >= 16) {
    const v = new DataView(fvar.buffer, fvar.byteOffset, fvar.byteLength);
    const arrOff = v.getUint16(4);
    const count = v.getUint16(8);
    const size = v.getUint16(10);
    const fixed = (o: number) => v.getInt32(o) / 65536;
    axes = [];
    for (let i = 0; i < count; i++) {
      const o = arrOff + i * size;
      const tag = tag4(v, o);
      const nm = names.get(v.getUint16(o + 18)) || tag;
      axes.push({ tag, name: AXIS_NAME[tag] ?? nm, min: fixed(o + 4), default: fixed(o + 8), max: fixed(o + 12) });
    }
    const wAxis = axes.find((a) => a.tag === 'wght');
    if (wAxis) {
      const ws: number[] = [];
      for (let x = Math.ceil(wAxis.min / 100) * 100; x <= wAxis.max; x += 100) ws.push(x);
      if (ws.length) weights = ws;
    }
    if (!axes.length) axes = undefined;
  }
  const cmap = t.get('cmap');
  const ranges = cmap ? readCmapRanges(cmap) : [];
  const maxp = t.get('maxp');
  const glyphs = maxp && maxp.byteLength >= 6 ? new DataView(maxp.buffer, maxp.byteOffset, maxp.byteLength).getUint16(4) : 0;
  return {
    name: local && local !== family ? `${local}（${family}）` : family,
    family, subfamily: names.get(17) || names.get(2) || undefined, version: names.get(5)?.replace(/^Version\s*/i, '') || undefined,
    license: names.get(13) || undefined, licenseUrl: names.get(14) || undefined, copyright: names.get(0) || undefined,
    format, bytes: buf.byteLength, weights, axes, italic, base, fsType, ranges, glyphs, coverage: coverageOf(ranges),
  };
}

const AXIS_NAME: Record<string, string> = { wght: '字重', wdth: '字寬', opsz: '光學尺寸', ital: '斜體', slnt: '傾斜', GRAD: '字級補償' };

