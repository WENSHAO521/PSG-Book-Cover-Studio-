import type { StageRenderer, StageTextures } from './renderer';
import { drawFrame } from './compose';
import type { Frame } from './compose';
import { StageMotion } from './motion';
import type { Script } from './motion';
import { muxMp4 } from './mp4';
import type { Sample } from './mp4';

/**
 * 影片輸出：依腳本一格一格畫出來再編碼（不是側錄畫面），所以電腦慢也不會掉格，只是做得比較久。
 * 編碼用瀏覽器內建的 WebCodecs，優先 H.264；全程在本機完成。
 */

export const FPS = 30;

/** 依序嘗試：H.264 High、Main、Baseline，最後才用 VP9。 */
const CODECS = ['avc1.640033', 'avc1.4d0033', 'avc1.42e033', 'vp09.00.51.08'];

export const canEncode = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

export async function pickCodec(width: number, height: number): Promise<VideoEncoderConfig | null> {
  if (!canEncode()) return null;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = {
      codec, width, height, framerate: FPS, bitrate: Math.round(width * height * FPS * 0.13), latencyMode: 'quality',
      ...(codec.startsWith('avc1') ? { avc: { format: 'avc' as const } } : {}),
    };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config;
    } catch { /* 這種編碼不認得，試下一種 */ }
  }
  return null;
}

export interface ClipInput {
  renderer: StageRenderer;
  script: Script;
  leaves: number;
  width: number;
  height: number;
  frame: Omit<Frame, 'state' | 'view' | 'textures'>;
  /** 封面各面；內頁由 page 依頁碼取 */
  covers: StageTextures;
  page: (index: number | null) => HTMLCanvasElement | undefined;
  signal: AbortSignal;
  onProgress: (ratio: number) => void;
}

export interface Clip {
  blob: Blob;
  /** 實際用的編碼 */
  codec: 'H.264' | 'VP9';
}

export async function makeClip(o: ClipInput): Promise<Clip> {
  const config = await pickCodec(o.width, o.height);
  if (!config) throw new Error(canEncode() ? '這台裝置無法編出這個尺寸的影片，請改用較低的解析度。' : '這個瀏覽器不支援影片輸出。請用新版的 Chrome、Edge 或 Safari。');
  const samples: Sample[] = [];
  let description: Uint8Array | undefined;
  let failure: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === 'key', time: chunk.timestamp });
      const d = meta?.decoderConfig?.description;
      if (d && !description) description = d instanceof ArrayBuffer ? new Uint8Array(d.slice(0)) : new Uint8Array((d as Uint8Array).buffer, (d as Uint8Array).byteOffset, d.byteLength).slice();
    },
    error: (e) => { failure = e; },
  });
  const check = () => {
    if (o.signal.aborted) throw new DOMException('已取消', 'AbortError');
    if (failure) throw failure;
  };
  const canvas = Object.assign(document.createElement('canvas'), { width: o.width, height: o.height });
  try {
    encoder.configure(config);
    const ctx = canvas.getContext('2d')!;
    const motion = new StageMotion(o.leaves, !!o.frame.shape.box.rtl);
    const total = Math.round(o.script.seconds * FPS);
    const cues = [...o.script.cues];
    for (let i = 0; i < total; i++) {
      check();
      const t = i / FPS;
      while (cues.length && cues[0]!.at <= t) cues.shift()!.run(motion);
      if (i) motion.step(1 / FPS);
      if (o.script.view) motion.setView(o.script.view(t));
      const f = motion.faces;
      drawFrame(ctx, o.renderer, o.width, o.height, {
        ...o.frame, state: motion.book, view: motion.view,
        textures: { ...o.covers, left: o.page(f.left), right: o.page(f.right), leafFront: o.page(f.leafFront), leafBack: o.page(f.leafBack) },
      });
      const vf = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(vf, { keyFrame: i % (FPS * 2) === 0 });
      vf.close();
      o.onProgress((i + 1) / total);
      // 讓出主執行緒：畫面更新進度、收編好的畫格；編碼器來不及時等它
      do await new Promise((r) => setTimeout(r, 0)); while (encoder.encodeQueueSize > 6 && !failure && !o.signal.aborted);
    }
    check();
    await encoder.flush();
    check(); // 收尾時才按取消，也不能再下載
    const bytes = muxMp4({ codec: config.codec, width: o.width, height: o.height, fps: FPS, description }, samples);
    return { blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'video/mp4' }), codec: config.codec.startsWith('avc1') ? 'H.264' : 'VP9' };
  } finally {
    if (encoder.state !== 'closed') encoder.close();
    canvas.width = canvas.height = 0;
  }
}
