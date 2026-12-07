import { interiorOf } from '../core/interior';
import type { Project } from '../core/types';
import { proofPages, styleSignature, type ProofPage } from './proofRounds';
import { renderLayout } from './styles';
import { customFontSig, runTypeset } from './useTypeset';

/**
 * 照目前的書稿把指定各冊排一次，記下每一頁的校樣文字（存校次或和「目前」對紅時用）。
 * 排版結果有各章快取，預覽排過的書幾乎不必重排。alive() 為 false 時放棄並回傳 null。
 */
export async function captureProofPages(project: Project, volumes: number[], alive: () => boolean = () => true, onProgress: (done: number, total: number) => void = () => undefined): Promise<Record<string, ProofPage[]> | null> {
  const interior = interiorOf(project);
  const fontSig = customFontSig(interior.layout);
  // 字體、行距等經 CSS 變數套到頁面上，頁面 HTML 裡看不到：照實際套用的版式算指紋
  const styleSig = styleSignature(renderLayout(interior));
  const out: Record<string, ProofPage[]> = {};
  for (const [k, v] of volumes.entries()) {
    const vol = project.volumes[v];
    if (!vol) continue;
    const r = await runTypeset(project, interior, v, fontSig, alive, (p) => onProgress(k + p, volumes.length));
    if (!r || !alive()) return null;
    out[vol.id] = r.result ? proofPages(r.result, styleSig) : [];
    onProgress(k + 1, volumes.length);
  }
  return out;
}
