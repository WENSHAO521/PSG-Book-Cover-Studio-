import { useEffect, useMemo, useState } from 'react';
import { checkContent, checkLayout, SEVERITY_ORDER, summarizeFindings } from '../core/preflight';
import type { Finding } from '../core/preflight';
import type { OutputMode, Project } from '../core/types';

/** 排版檢查要量測整個畫布，打字時等停手一下再跑，不在每個按鍵上執行。 */
const LAYOUT_DELAY = 350;

/** 合併資料檢查與畫布排版檢查。排版檢查在畫面更新與字型載入後重新執行。 */
export function usePreflight(project: Project, mode: OutputMode, volume: number) {
  const content = useMemo(() => checkContent(project, mode, volume), [project, mode, volume]);
  const [layout, setLayout] = useState<Finding[]>([]);
  useEffect(() => {
    let alive = true;
    const run = () => {
      if (!alive) return;
      const jacket = document.querySelector<HTMLElement>('#canvas-jacket .psg-jacket');
      setLayout(checkLayout(jacket, document.fonts));
    };
    let timer = window.setTimeout(run, LAYOUT_DELAY);
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, LAYOUT_DELAY);
    };
    document.fonts?.ready.then(later);
    const onFont = later;
    document.fonts?.addEventListener?.('loadingdone', onFont);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.fonts?.removeEventListener?.('loadingdone', onFont);
    };
  }, [project, volume]);
  return useMemo(() => {
    const findings = [...content, ...layout].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    return { findings, ...summarizeFindings(findings) };
  }, [content, layout]);
}

/** 其他分冊的資料檢查摘要（排版檢查只對畫布上的分冊執行）。 */
export function useVolumeSummaries(project: Project, mode: OutputMode) {
  return useMemo(
    () => project.volumes.map((_, i) => summarizeFindings(checkContent(project, mode, i))),
    [project, mode],
  );
}
