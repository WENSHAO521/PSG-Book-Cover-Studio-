import { useEffect, useMemo, useState } from 'react';
import { checkContent, checkLayout, SEVERITY_ORDER, summarizeFindings } from '../core/preflight';
import type { Finding } from '../core/preflight';
import type { OutputMode, Project } from '../core/types';

/** 合併資料檢查與畫布排版檢查。排版檢查在畫面更新與字型載入後重新執行。 */
export function usePreflight(project: Project, mode: OutputMode) {
  const content = useMemo(() => checkContent(project, mode), [project, mode]);
  const [layout, setLayout] = useState<Finding[]>([]);
  useEffect(() => {
    let alive = true;
    const run = () => {
      if (!alive) return;
      const jacket = document.querySelector<HTMLElement>('#canvas-jacket .psg-jacket');
      setLayout(checkLayout(project, jacket, document.fonts));
    };
    const frame = requestAnimationFrame(run);
    document.fonts?.ready.then(run);
    const onFont = () => run();
    document.fonts?.addEventListener?.('loadingdone', onFont);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      document.fonts?.removeEventListener?.('loadingdone', onFont);
    };
  }, [project]);
  return useMemo(() => {
    const findings = [...content, ...layout].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    return { findings, ...summarizeFindings(findings) };
  }, [content, layout]);
}
