import { useEffect, useRef, useState, type ReactNode } from 'react';
import { checkLayout, type Finding } from '../core/preflight';
import { bookOf } from '../core/project';
import type { Project } from '../core/types';
import { CoverBody } from '../template/CoverBody';

/** 書稿停手多久後重新量測（品質檢查頁不在打字，給短一點即可）。 */
const DELAY = 300;

export interface CoverLayoutResult {
  /** 量測時的書稿；書稿改過但還沒重量時視為量測中。 */
  for: Project;
  findings: Finding[];
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * 在畫面外逐冊排一次封面，量測文字溢出、安全區與缺字，結果與封面設計右側的「印前檢查」相同。
 * 品質檢查與出版交付用它，就不必先開過封面畫布才有「封面版面」結果。
 */
export function useCoverLayout(project: Project): { results: Record<number, CoverLayoutResult>; probe: ReactNode } {
  const [results, setResults] = useState<Record<number, CoverLayoutResult>>({});
  const [volume, setVolume] = useState<number | null>(null);
  const host = useRef<HTMLDivElement>(null);

  // 書稿改過就從第一冊重新量
  useEffect(() => {
    const t = window.setTimeout(() => setVolume(0), DELAY);
    return () => window.clearTimeout(t);
  }, [project]);

  useEffect(() => {
    if (volume === null) return;
    let alive = true;
    void (async () => {
      await document.fonts?.ready;
      // 母版的自動縮字在掛載後的效果裡量測，多等幾個畫格讓它收斂
      await nextFrame();
      await nextFrame();
      await new Promise((r) => window.setTimeout(r, 120));
      await document.fonts?.ready;
      if (!alive) return;
      const jacket = host.current?.querySelector<HTMLElement>('.psg-jacket, .cm-flat') ?? null;
      const findings = checkLayout(jacket, document.fonts);
      setResults((r) => ({ ...r, [volume]: { for: project, findings } }));
      setVolume(volume + 1 < project.volumes.length ? volume + 1 : null);
    })();
    return () => { alive = false; };
  }, [volume, project]);

  const probe = volume === null || volume >= project.volumes.length ? null : (
    <div ref={host} className="cover-probe" aria-hidden="true">
      <CoverBody key={volume} book={bookOf(project, volume)} screen />
    </div>
  );
  return { results, probe };
}
