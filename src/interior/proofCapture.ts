import { interiorOf } from '../core/interior';
import type { Project } from '../core/types';
import { proofPages, type ProofPage } from './proofRounds';
import { customFontSig, runTypeset } from './useTypeset';

/**
 * 照目前的書稿把指定各冊排一次，記下每一頁的校樣文字（存校次或和「目前」對紅時用）。
 * 排版結果有各章快取，預覽排過的書幾乎不必重排。alive() 為 false 時放棄並回傳 null。
 */
export async function captureProofPages(project: Project, volumes: number[], alive: () => boolean = () => true, onProgress: (done: number, total: number) => void = () => undefined): Promise<Record<string, ProofPage[]> | null> {
  const interior = interiorOf(project);
  const fontSig = customFontSig(interior.layout);
  const out: Record<string, ProofPage[]> = {};
  for (const [k, v] of volumes.entries()) {
    const vol = project.volumes[v];
    if (!vol) continue;
    const r = await runTypeset(project, interior, v, fontSig, alive, (p) => onProgress(k + p, volumes.length));
    if (!r || !alive()) return null;
    out[vol.id] = r.result ? proofPages(r.result) : [];
    onProgress(k + 1, volumes.length);
  }
  return out;
}
