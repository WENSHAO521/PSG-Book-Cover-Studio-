/**
 * PSD 讀寫（只做這裡需要的部分，依 Adobe 公開的檔案格式說明自行實作）。
 *
 * 讀：合併影像（儲存時勾選「最大化相容性」才有），8、16 位元，RGB、灰階、CMYK；PSD 與 PSB；
 * 另讀解析度、參考線與圖層名稱、是否顯示。圖層本身不重新合成。
 * 寫：8 位元 RGB，含解析度、參考線、圖層與群組。
 */

export interface PsdGuide {
  /** 像素位置 */
  at: number;
  vertical: boolean;
}

export interface PsdLayerInfo {
  name: string;
  visible: boolean;
  /** 是群組本身，不是圖層 */
  group: boolean;
}

export interface PsdImage {
  width: number;
  height: number;
  /** 每英寸像素；檔案沒寫時為 null */
  ppi: number | null;
  guides: PsdGuide[];
  layers: PsdLayerInfo[];
  mode: 'rgb' | 'gray' | 'cmyk';
  /** 縮小倍數：大圖每 step × step 像素平均成一個 */
  step: number;
  /** 縮小後的寬高與 RGBA */
  outWidth: number;
  outHeight: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
}

class Reader {
  at = 0;
  readonly view: DataView;
  constructor(readonly bytes: Uint8Array) { this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }
  private need(n: number) { if (n < 0 || this.at + n > this.bytes.length) throw new Error('PSD 檔案不完整，可能下載或儲存到一半。'); }
  u8() { this.need(1); return this.bytes[this.at++]!; }
  u16() { this.need(2); const v = this.view.getUint16(this.at); this.at += 2; return v; }
  i16() { this.need(2); const v = this.view.getInt16(this.at); this.at += 2; return v; }
  u32() { this.need(4); const v = this.view.getUint32(this.at); this.at += 4; return v; }
  i32() { this.need(4); const v = this.view.getInt32(this.at); this.at += 4; return v; }
  /** PSB 的 8 位元組長度；超過安全整數時視為損壞 */
  u64() { const hi = this.u32(), lo = this.u32(); if (hi > 0x1fffff) throw new Error('PSD 檔案的長度欄位不正確。'); return hi * 4294967296 + lo; }
  ascii(n: number) { this.need(n); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(this.bytes[this.at++]!); return s; }
  skip(n: number) { this.need(n); this.at += n; }
}

export const isPsd = (bytes: Uint8Array) => bytes.length > 26 && bytes[0] === 0x38 && bytes[1] === 0x42 && bytes[2] === 0x50 && bytes[3] === 0x53;

/** 圖層名稱與顯示狀態（由上到下，與 Photoshop 面板相同）。讀不懂的地方就停在那裡，不影響影像。 */
function readLayers(r: Reader, end: number, big: boolean): PsdLayerInfo[] {
  const out: PsdLayerInfo[] = [];
  if (r.at >= end) return out;
  const len = big ? r.u64() : r.u32();
  if (!len) return out;
  const count = Math.abs(r.i16());
  for (let i = 0; i < count && r.at < end; i++) {
    r.skip(16);
    const channels = r.u16();
    r.skip(channels * (big ? 10 : 6));
    if (r.ascii(4) !== '8BIM') break;
    r.skip(6);
    const flags = r.u8();
    r.skip(1);
    const extra = r.u32(), stop = r.at + extra;
    r.skip(r.u32());
    r.skip(r.u32());
    const n = r.u8();
    let name = r.ascii(n);
    r.skip((4 - ((n + 1) % 4)) % 4);
    let group = 0;
    while (r.at + 12 <= stop) {
      const sig = r.ascii(4), key = r.ascii(4);
      if (sig !== '8BIM' && sig !== '8B64') break;
      const wide = big && ['LMsk', 'Lr16', 'Lr32', 'Layr', 'Mt16', 'Mt32', 'Mtrn', 'Alph', 'FMsk', 'lnk2', 'FEid', 'FXid', 'PxSD'].includes(key);
      const size = wide ? r.u64() : r.u32(), next = r.at + size;
      if (key === 'luni') { const c = r.u32(); name = ''; for (let k = 0; k < c; k++) { const u = r.u16(); if (u) name += String.fromCharCode(u); } }
      else if (key === 'lsct') group = r.u32();
      r.at = Math.min(stop, next + (next % 2 ? 1 : 0));
    }
    r.at = stop;
    // 3 是群組結尾的隱形標記，不列出
    if (group !== 3) out.push({ name, visible: !(flags & 2), group: group === 1 || group === 2 });
  }
  return out.reverse();
}

/** PackBits 解一列；out 長度就是一列的位元組數。 */
function unpack(src: Uint8Array, from: number, to: number, out: Uint8Array) {
  let i = from, o = 0;
  while (i < to && o < out.length) {
    const n = src[i++]!;
    if (n < 128) { for (let k = 0; k <= n && o < out.length && i < to; k++) out[o++] = src[i++]!; }
    else if (n > 128) { const v = src[i++] ?? 0; for (let k = 0; k < 257 - n && o < out.length; k++) out[o++] = v; }
  }
  out.fill(0, o);
}

/** 讀 PSD。maxSide：縮小到長邊不超過這個像素數（整數倍平均），大檔不會佔滿記憶體。 */
export function readPsd(bytes: Uint8Array, maxSide = 6000): PsdImage {
  if (!isPsd(bytes)) throw new Error('這不是 PSD 檔。');
  const r = new Reader(bytes);
  r.skip(4);
  const version = r.u16();
  if (version !== 1 && version !== 2) throw new Error('不認得這個 PSD 版本。');
  const big = version === 2;
  r.skip(6);
  const channels = r.u16(), height = r.u32(), width = r.u32(), depth = r.u16(), modeId = r.u16();
  const mode = modeId === 3 ? 'rgb' : modeId === 1 ? 'gray' : modeId === 4 ? 'cmyk' : null;
  if (!mode) throw new Error('只能讀 RGB、灰階或 CMYK 的 PSD。請在 Photoshop 的「影像 › 模式」轉換後重新儲存。');
  if (depth !== 8 && depth !== 16) throw new Error('只能讀每色版 8 或 16 位元的 PSD。請在「影像 › 模式」改成 8 位元後重新儲存。');
  if (!width || !height || width > 300000 || height > 300000) throw new Error('PSD 的尺寸不正確。');
  const need = mode === 'rgb' ? 3 : mode === 'gray' ? 1 : 4;
  if (channels < need) throw new Error('PSD 的色版不完整。');
  r.skip(r.u32());

  let ppi: number | null = null;
  let merged = true;
  const guides: PsdGuide[] = [];
  const resEnd = r.u32() + r.at;
  while (r.at + 12 <= resEnd) {
    if (r.ascii(4) !== '8BIM') break;
    const id = r.u16(), n = r.u8();
    r.skip(n + (n % 2 ? 0 : 1));
    const size = r.u32(), next = r.at + size + (size % 2);
    if (id === 0x03ed && size >= 8) { const v = r.u32() / 65536; if (v > 1) ppi = v; }
    else if (id === 0x0408 && size >= 16) {
      r.skip(12);
      const count = Math.min(r.u32(), Math.floor((size - 16) / 5));
      for (let i = 0; i < count; i++) { const at = r.i32() / 32; guides.push({ at, vertical: r.u8() === 0 }); }
    } else if (id === 0x0421 && size >= 5) { r.skip(4); merged = r.u8() !== 0; }
    r.at = Math.min(next, resEnd);
  }
  r.at = resEnd;

  const maskLen = big ? r.u64() : r.u32(), maskEnd = r.at + maskLen;
  let layers: PsdLayerInfo[] = [];
  try { layers = readLayers(r, maskEnd, big); } catch { /* 圖層資訊只用來提醒，讀不到就略過 */ }
  r.at = maskEnd;
  if (!merged) throw new Error('這個 PSD 沒有合併影像。請在 Photoshop 重新儲存，並勾選「最大化相容性」。');

  const compression = r.u16();
  if (compression > 1) throw new Error('這個 PSD 的合併影像用了不支援的壓縮方式。請在 Photoshop 重新儲存。');
  const sample = depth / 8, rowBytes = width * sample;
  const starts: number[] = [];
  if (compression === 1) {
    const lens: number[] = [];
    for (let i = 0; i < channels * height; i++) lens.push(big ? r.u32() : r.u16());
    let at = r.at;
    for (const n of lens) { starts.push(at); at += n; }
    starts.push(at);
  } else for (let i = 0; i <= channels * height; i++) starts.push(r.at + i * rowBytes);
  if (starts[need * height]! > bytes.length) throw new Error('PSD 檔案不完整，可能下載或儲存到一半。');

  const step = Math.max(1, Math.ceil(Math.max(width, height) / maxSide));
  const outWidth = Math.max(1, Math.floor(width / step)), outHeight = Math.max(1, Math.floor(height / step));
  const planes = need;
  const rgba = new Uint8ClampedArray(outWidth * outHeight * 4);
  const row = new Uint8Array(rowBytes);
  const sums = new Float32Array(outWidth * planes);
  for (let y = 0; y < outHeight; y++) {
    sums.fill(0);
    for (let c = 0; c < planes; c++) for (let k = 0; k < step; k++) {
      const i = c * height + y * step + k;
      if (compression === 1) unpack(bytes, starts[i]!, starts[i + 1]!, row);
      else row.set(bytes.subarray(starts[i]!, starts[i + 1]!));
      for (let x = 0; x < outWidth; x++) for (let q = 0; q < step; q++) sums[c * outWidth + x]! += row[(x * step + q) * sample]!;
    }
    const n = step * step;
    for (let x = 0; x < outWidth; x++) {
      const o = (y * outWidth + x) * 4, v = (c: number) => sums[c * outWidth + x]! / n;
      if (mode === 'gray') rgba[o] = rgba[o + 1] = rgba[o + 2] = v(0);
      else if (mode === 'rgb') { rgba[o] = v(0); rgba[o + 1] = v(1); rgba[o + 2] = v(2); }
      // PSD 的 CMYK 存反相值（255 為沒有油墨）：螢幕示意用簡單換算
      else { const kk = v(3) / 255; rgba[o] = v(0) * kk; rgba[o + 1] = v(1) * kk; rgba[o + 2] = v(2) * kk; }
      rgba[o + 3] = 255;
    }
  }
  return { width, height, ppi, guides, layers, mode, step, outWidth, outHeight, rgba };
}

// ---------- 寫 ----------

export interface PsdLayer {
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  /** 單色（不必準備整張像素）或 RGBA 像素；都沒有時是空白圖層 */
  solid?: [number, number, number];
  rgba?: Uint8ClampedArray;
  /** 0 到 1 */
  opacity?: number;
  hidden?: boolean;
}
export interface PsdGroup { name: string; hidden?: boolean; layers: PsdLayer[] }

export interface PsdDocument {
  width: number;
  height: number;
  ppi: number;
  guides: PsdGuide[];
  /** 由下到上 */
  layers: (PsdLayer | PsdGroup)[];
  /** 合併後的樣子（RGBA，整張大小） */
  composite: Uint8ClampedArray;
}

class Writer {
  private parts: Uint8Array[] = [];
  length = 0;
  raw(b: Uint8Array) { this.parts.push(b); this.length += b.length; return this; }
  bytes(...v: number[]) { return this.raw(Uint8Array.from(v)); }
  u16(v: number) { return this.bytes((v >>> 8) & 255, v & 255); }
  u32(v: number) { return this.bytes((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  ascii(s: string) { return this.raw(Uint8Array.from(s, (c) => c.charCodeAt(0) & 255)); }
  /** 長度在前的一段 */
  block(w: Writer) { this.u32(w.length); return this.append(w); }
  append(w: Writer) { for (const p of w.parts) this.raw(p); return this; }
  done(): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(this.length);
    let at = 0;
    for (const p of this.parts) { out.set(p, at); at += p.length; }
    return out;
  }
}

/** PackBits 壓一列。 */
export function pack(row: Uint8Array): Uint8Array {
  const out: number[] = [];
  const n = row.length;
  let i = 0;
  while (i < n) {
    let run = 1;
    while (i + run < n && run < 128 && row[i + run] === row[i]) run++;
    if (run >= 3) { out.push(257 - run, row[i]!); i += run; continue; }
    const from = i;
    i += run;
    while (i < n && i - from < 128 && !(i + 2 < n && row[i] === row[i + 1] && row[i] === row[i + 2])) i++;
    out.push(i - from - 1);
    for (let k = from; k < i; k++) out.push(row[k]!);
  }
  return Uint8Array.from(out);
}

/** 一個色版的壓縮資料：各列長度與內容。 */
function packPlane(width: number, height: number, get: (row: Uint8Array, y: number) => void, same: boolean): { sizes: number[]; rows: Uint8Array[] } {
  const row = new Uint8Array(width);
  const sizes: number[] = [], rows: Uint8Array[] = [];
  let last: Uint8Array | null = null;
  for (let y = 0; y < height; y++) {
    if (!last || !same) { get(row, y); last = pack(row); }
    sizes.push(last.length);
    rows.push(last);
  }
  return { sizes, rows };
}

const pad2 = (n: number) => n + (n % 2);
const unicode = (s: string) => { const w = new Writer().u32(s.length); for (let i = 0; i < s.length; i++) w.u16(s.charCodeAt(i)); return w; };

function layerRecord(l: PsdLayer, divider: 0 | 1 | 3): { record: Writer; data: Writer } {
  const empty = !l.solid && !l.rgba;
  const w = empty ? 0 : l.width, h = empty ? 0 : l.height;
  const data = new Writer(), lens: number[] = [];
  for (const c of [3, 0, 1, 2]) {
    const ch = new Writer();
    if (empty) ch.u16(0);
    else {
      ch.u16(1);
      const { sizes, rows } = packPlane(w, h, (row, y) => {
        if (l.solid) row.fill(c === 3 ? 255 : l.solid[c]!);
        else for (let x = 0; x < w; x++) row[x] = l.rgba![(y * w + x) * 4 + c]!;
      }, !!l.solid);
      sizes.forEach((s) => ch.u16(s));
      rows.forEach((x) => ch.raw(x));
    }
    lens.push(ch.length);
    data.append(ch);
  }
  const record = new Writer().u32(l.top).u32(l.left).u32(l.top + h).u32(l.left + w).u16(4);
  [0xffff, 0, 1, 2].forEach((id, i) => record.u16(id).u32(lens[i]!));
  record.ascii('8BIM').ascii(divider === 1 ? 'pass' : 'norm').bytes(Math.round((l.opacity ?? 1) * 255), 0, (l.hidden ? 2 : 0) | 8 | (divider ? 16 : 0), 0);
  const extra = new Writer().u32(0).u32(0);
  // 舊式名稱只能是單位元組，中文名稱寫在 luni
  const legacy = l.name.replace(/[^\x20-\x7e]/g, '_').slice(0, 31);
  extra.bytes(legacy.length).ascii(legacy);
  while (extra.length % 4) extra.bytes(0);
  const uni = unicode(l.name);
  while (uni.length % 4) uni.bytes(0);
  extra.ascii('8BIM').ascii('luni').block(uni);
  if (divider) {
    const s = new Writer().u32(divider);
    if (divider === 1) s.ascii('8BIM').ascii('pass');
    extra.ascii('8BIM').ascii('lsct').block(s);
  }
  record.block(extra);
  return { record, data };
}

/** 寫出 PSD（8 位元 RGB）。 */
export function writePsd(doc: PsdDocument): Uint8Array<ArrayBuffer> {
  const { width, height } = doc;
  if (width > 30000 || height > 30000) throw new Error('PSD 單邊最多 30000 像素，請降低解析度。');
  const out = new Writer().ascii('8BPS').u16(1).raw(new Uint8Array(6)).u16(3).u32(height).u32(width).u16(8).u16(3).u32(0);

  const res = new Writer();
  const resource = (id: number, w: Writer) => { res.ascii('8BIM').u16(id).u16(0).block(w); if (w.length % 2) res.bytes(0); };
  resource(0x03ed, new Writer().u32(Math.round(doc.ppi * 65536)).u16(1).u16(2).u32(Math.round(doc.ppi * 65536)).u16(1).u16(2));
  const g = new Writer().u32(1).u32(576).u32(576).u32(doc.guides.length);
  for (const x of doc.guides) g.u32(Math.round(x.at * 32)).bytes(x.vertical ? 0 : 1);
  resource(0x0408, g);
  resource(0x0421, new Writer().u32(1).bytes(1).append(unicode('PSG Book Cover Studio')).append(unicode('PSG Book Cover Studio')).u32(1));
  out.block(res);

  const records: { record: Writer; data: Writer }[] = [];
  const none = { left: 0, top: 0, width: 0, height: 0 };
  for (const l of doc.layers) {
    if ('layers' in l) {
      records.push(layerRecord({ name: '</Layer group>', ...none }, 3));
      for (const x of l.layers) records.push(layerRecord(x, 0));
      records.push(layerRecord({ name: l.name, ...none, hidden: l.hidden }, 1));
    } else records.push(layerRecord(l, 0));
  }
  const info = new Writer().u16(records.length);
  records.forEach((x) => info.append(x.record));
  records.forEach((x) => info.append(x.data));
  if (info.length % 2) info.bytes(0);
  const mask = new Writer().u32(pad2(info.length)).append(info).u32(0);
  out.block(mask);

  out.u16(1);
  const planes = [0, 1, 2].map((c) => packPlane(width, height, (row, y) => { for (let x = 0; x < width; x++) row[x] = doc.composite[(y * width + x) * 4 + c]!; }, false));
  const sizes = new Uint8Array(planes.length * height * 2);
  planes.forEach((p, c) => p.sizes.forEach((s, y) => { const o = (c * height + y) * 2; sizes[o] = s >>> 8; sizes[o + 1] = s & 255; }));
  out.raw(sizes);
  planes.forEach((p) => p.rows.forEach((x) => out.raw(x)));
  return out.done();
}
