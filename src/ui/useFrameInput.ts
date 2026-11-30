import { useLayoutEffect, useRef, useState } from 'react';
import { useEditor } from './store';
import { registerContinuousInput } from './continuousInputs';

/** 合併同一畫格的高頻值。控件先反映最後輸入，離開／放手／儲存時同步提交。 */
export function useFrameInput<T extends string | number>(value: T, onChange: (v: T) => void) {
  const [draft, setDraft] = useState<T | null>(null);
  const queued = useRef<{ value: T; projectId: string | undefined } | null>(null);
  const frame = useRef<number | null>(null);
  const latest = useRef(onChange);
  useLayoutEffect(() => { latest.current = onChange; }, [onChange]);
  const flushRef = useRef<(mounted: boolean) => void>(() => undefined);
  const flush = (mounted = true) => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    const item = queued.current;
    queued.current = null;
    if (item && useEditor.getState().project?.id === item.projectId) latest.current(item.value);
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
    if (frame.current === null) frame.current = requestAnimationFrame(() => flushRef.current(true));
  };
  return { value: draft ?? value, update, flush: () => flush(true) };
}
