import { useLayoutEffect, useRef, useState } from 'react';
import { useEditor } from './store';
import { registerContinuousInput } from './continuousInputs';
import { clearCoverDraft, showCoverDraft, type CoverPreviewKey } from './coverPreview';

const COVER_COMMIT_DELAY = 160;

/** 普通控件每幀提交一次；封面高頻控件先獨立預覽，停手或離開時才提交。 */
export function useFrameInput<T extends string | number>(value: T, onChange: (v: T) => void, coverKey?: CoverPreviewKey, settleMs = 0) {
  const [draft, setDraft] = useState<T | null>(null);
  const queued = useRef<{ value: T; projectId: string | undefined } | null>(null);
  const frame = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const owner = useRef(Symbol());
  const latest = useRef(onChange);
  useLayoutEffect(() => { latest.current = onChange; }, [onChange]);
  const flushRef = useRef<(mounted: boolean) => void>(() => undefined);
  const flush = (mounted = true) => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (timer.current !== null) clearTimeout(timer.current);
    frame.current = null;
    timer.current = null;
    const item = queued.current;
    queued.current = null;
    clearCoverDraft(owner.current);
    if (!item) return;
    if (useEditor.getState().project?.id === item.projectId) latest.current(item.value);
    if (mounted) setDraft(null);
  };
  useLayoutEffect(() => { flushRef.current = flush; });
  useLayoutEffect(() => {
    const unregister = registerContinuousInput(() => flushRef.current(true));
    return () => { unregister(); flushRef.current(false); };
  }, []);
  const update = (next: T) => {
    queued.current = { value: next, projectId: useEditor.getState().project?.id };
    setDraft(next);
    if (coverKey) {
      if (frame.current === null) frame.current = requestAnimationFrame(() => {
        frame.current = null;
        const item = queued.current;
        if (item?.projectId && useEditor.getState().project?.id === item.projectId) {
          showCoverDraft({ owner: owner.current, projectId: item.projectId, key: coverKey, value: item.value });
        }
      });
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => flushRef.current(true), COVER_COMMIT_DELAY);
    } else if (settleMs > 0) {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => flushRef.current(true), settleMs);
    } else if (frame.current === null) frame.current = requestAnimationFrame(() => flushRef.current(true));
  };
  return { value: draft ?? value, update, flush: () => flush(true) };
}
