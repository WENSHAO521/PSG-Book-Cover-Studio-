/**
 * 最小的 MP4 封裝：單一視訊軌，把瀏覽器編好的畫格包成可播放的檔案。索引放在檔頭，上傳到網站可以邊載邊播。
 * 支援 H.264（avc1）與 VP9（vp09），依 ISO/IEC 14496-12、14496-15 與 VP9 的 ISO 媒體格式規格寫入。
 */

export interface Sample {
  data: Uint8Array;
  key: boolean;
  /** 顯示時間（微秒） */
  time: number;
}

export interface Track {
  codec: string;
  width: number;
  height: number;
  fps: number;
  /** H.264 的 avcC 內容（編碼器回傳的 description） */
  description?: Uint8Array;
}

const SCALE = 90000;
const text = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u8 = (...v: number[]) => Uint8Array.from(v);
const u16 = (...v: number[]) => Uint8Array.from(v.flatMap((n) => [(n >>> 8) & 255, n & 255]));
const u32 = (...v: number[]) => Uint8Array.from(v.flatMap((n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]));

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
function box(type: string, ...parts: Uint8Array[]): Uint8Array {
  const body = concat(parts);
  return concat([u32(body.length + 8), text(type), body]);
}
const full = (type: string, version: number, flags: number, ...parts: Uint8Array[]) => box(type, u32(((version << 24) | flags) >>> 0), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** 連續相同的值合併成（次數、值）。 */
export function runs(values: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const v of values) {
    const last = out[out.length - 1];
    if (last && last[1] === v) last[0]++;
    else out.push([1, v]);
  }
  return out;
}

function sampleEntry(t: Track): Uint8Array {
  const avc = t.codec.startsWith('avc1');
  if (avc && !t.description?.length) throw new Error('編碼器沒有回傳 H.264 的參數，無法寫成 MP4。');
  let config: Uint8Array;
  if (avc) config = box('avcC', t.description!);
  else {
    // vp09.<profile>.<level>.<bit depth>
    const [, profile = '00', level = '40', depth = '08'] = t.codec.split('.');
    // 4:2:0、限定範圍、BT.709
    config = full('vpcC', 1, 0, u8(Number(profile), Number(level), (Number(depth) << 4) | (1 << 1) | 0, 1, 1, 1), u16(0));
  }
  return box(avc ? 'avc1' : 'vp09',
    u8(0, 0, 0, 0, 0, 0), u16(1), new Uint8Array(16), u16(t.width, t.height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff),
    config, box('colr', text('nclx'), u16(1, 1, 1), u8(0)), box('pasp', u32(1, 1)));
}

/** 封裝成 MP4。samples 依編碼順序排列；第一格必須是關鍵格。 */
export function muxMp4(track: Track, samples: Sample[]): Uint8Array {
  if (!samples.length) throw new Error('沒有錄到任何畫面。');
  if (!samples[0]!.key) throw new Error('影片的第一格不是關鍵格。');
  const step = Math.round(SCALE / track.fps);
  const duration = step * samples.length;
  // 有些編碼器會調動畫格順序：解碼時間照順序給，再用 ctts 記下顯示時間的差
  const start = Math.min(...samples.map((s) => s.time));
  const offsets = samples.map((s, i) => Math.round(((s.time - start) / 1e6) * track.fps) * step - i * step);
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const reordered = offsets.some((o) => o !== 0);

  const stbl = (dataAt: number) => box('stbl',
    full('stsd', 0, 0, u32(1), sampleEntry(track)),
    full('stts', 0, 0, u32(1, samples.length, step)),
    ...(reordered ? [full('ctts', 1, 0, u32(runs(offsets).length), ...runs(offsets).map(([n, v]) => u32(n, v >>> 0)))] : []),
    full('stss', 0, 0, u32(keys.length, ...keys)),
    full('stsc', 0, 0, u32(1, 1, samples.length, 1)),
    full('stsz', 0, 0, u32(0, samples.length), concat(samples.map((s) => u32(s.data.length)))),
    full('stco', 0, 0, u32(1, dataAt)));

  const moov = (dataAt: number) => box('moov',
    full('mvhd', 0, 0, u32(0, 0, SCALE, duration, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(2)),
    box('trak',
      full('tkhd', 0, 3, u32(0, 0, 1, 0, duration, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(track.width * 65536, track.height * 65536)),
      box('mdia',
        full('mdhd', 0, 0, u32(0, 0, SCALE, duration), u16(0x55c4, 0)),
        full('hdlr', 0, 0, u32(0), text('vide'), u32(0, 0, 0), text('VideoHandler\0')),
        box('minf',
          full('vmhd', 0, 1, u16(0, 0, 0, 0)),
          box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          stbl(dataAt)))));

  const ftyp = box('ftyp', text('isom'), u32(0x200), text('isom'), text('iso2'), text(track.codec.startsWith('avc1') ? 'avc1' : 'iso6'), text('mp41'));
  const size = samples.reduce((n, s) => n + s.data.length, 0);
  const head = ftyp.length + moov(0).length + 8;
  return concat([ftyp, moov(head), u32(size + 8), text('mdat'), ...samples.map((s) => s.data)]);
}
