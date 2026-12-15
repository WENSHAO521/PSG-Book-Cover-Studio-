import { useEffect, useMemo, useState } from 'react';
import { checkContent, checkLayout, SEVERITY_ORDER, summarizeFindings } from '../core/preflight';
import type { Finding } from '../core/preflight';
import { loadTypesetChecks, loadTypesetPages, type TypesetCheck } from '../core/storage';
import type { OutputMode, Project } from '../core/types';

/** 排版檢查要量測整個畫布，打字時等停手一下再跑，不在每個按鍵上執行。 */
const LAYOUT_DELAY = 350;
/** 等瀏覽器空閒最多這麼久，忙也照樣檢查，輸出前不會一直停在「檢查中」。 */
const IDLE_WAIT = 600;

/** 合併資料檢查與畫布排版檢查。排版檢查在畫面更新與字型載入後重新執行。 */
export function usePreflight(project: Project, mode: OutputMode, volume: number) {
  const typeset = useTypesetPages(project.id);
  const content = useMemo(() => checkContent(project, mode, volume, typeset), [project, mode, volume, typeset]);
  // 記下排版結果對應的書稿，書稿改過但還沒重新檢查時視為「檢查中」，輸出要等檢查完成
  const [layout, setLayout] = useState<{ findings: Finding[]; for: Project | null; volume: number }>({ findings: [], for: null, volume });
  const first = layout.for === null;
  useEffect(() => {
    let alive = true;
    const run = () => {
      if (!alive) return;
      const jacket = document.querySelector<HTMLElement>('#canvas-jacket .psg-jacket, #canvas-jacket .cm-flat');
      setLayout({ findings: checkLayout(jacket, document.fonts), for: project, volume });
    };
    // 排版檢查要量整個畫布，排在瀏覽器空閒時跑，不跟開頁面、打字搶時間（最多等 IDLE_WAIT）
    let idle = 0;
    const runIdle = () => {
      if (!alive) return;
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(run, { timeout: IDLE_WAIT });
      else run();
    };
    // 第一次（例如剛開啟輸出視窗）不等停手；之後的修改等停手再檢查
    let timer = window.setTimeout(runIdle, first ? 0 : LAYOUT_DELAY);
    const later = () => {
      if (!alive) return;
      window.clearTimeout(timer);
      if (idle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle);
      idle = 0;
      timer = window.setTimeout(runIdle, LAYOUT_DELAY);
    };
    document.fonts?.ready.then(later);
    const onFont = later;
    document.fonts?.addEventListener?.('loadingdone', onFont);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (idle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle);
      document.fonts?.removeEventListener?.('loadingdone', onFont);
    };
    // first 只決定第一次的延遲，不需要因它重跑
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, volume]);
  const pending = layout.for !== project || layout.volume !== volume;
  return useMemo(() => {
    const findings = [...content, ...layout.findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    return { findings, pending, ...summarizeFindings(findings) };
  }, [content, layout, pending]);
}

/** 其他分冊的資料檢查摘要（排版檢查只對畫布上的分冊執行）。 */
export function useVolumeSummaries(project: Project, mode: OutputMode) {
  const typeset = useTypesetPages(project.id);
  return useMemo(
    () => project.volumes.map((_, i) => summarizeFindings(checkContent(project, mode, i, typeset))),
    [project, mode, typeset],
  );
}

const EMPTY: Record<string, number> = {};

/** 內文排版記下的各冊頁數；開啟封面工作區時讀一次。 */
export function useTypesetPages(projectId: string) {
  const [pages, setPages] = useState(EMPTY);
  useEffect(() => {
    let alive = true;
    void loadTypesetPages(projectId).then((v) => { if (alive) setPages(v); });
    return () => { alive = false; };
  }, [projectId]);
  return pages;
}

const NO_CHECKS: Record<string, TypesetCheck> = {};

/** 正文上次排版時的分頁檢查摘要（依分冊 ID）；品質檢查總覽與出版交付讀一次。 */
export function useTypesetChecks(projectId: string) {
  const [checks, setChecks] = useState(NO_CHECKS);
  useEffect(() => {
    let alive = true;
    void loadTypesetChecks(projectId).then((v) => { if (alive) setChecks(v); });
    return () => { alive = false; };
  }, [projectId]);
  return checks;
}
