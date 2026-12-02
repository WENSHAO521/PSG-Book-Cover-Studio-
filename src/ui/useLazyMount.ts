import { useEffect, useState, type RefObject } from 'react';

/**
 * 縮圖排隊掛載：每格縮圖都是一整張封面，掛載時要量測自動縮字。捲動時一次湧入十幾格，
 * 同一個任務裡全部畫完會讓頁面凍住；改成一格一個任務，中間讓瀏覽器處理捲動與點擊。
 */
type Job = { el: Element; run: () => void };
const queue: Job[] = [];
let pumping = false;
/** 依版面順序（由上而下、由左而右）先畫前面的格子。 */
function first(): Job | undefined {
  let best = 0;
  for (let i = 1; i < queue.length; i++) {
    if (queue[i]!.el.compareDocumentPosition(queue[best]!.el) & Node.DOCUMENT_POSITION_FOLLOWING) best = i;
  }
  return queue.splice(best, 1)[0];
}
function pump() {
  const next = first();
  if (!next) {
    pumping = false;
    return;
  }
  next.run();
  setTimeout(pump, 0);
}
function enqueue(job: Job) {
  queue.push(job);
  if (!pumping) {
    pumping = true;
    setTimeout(pump, 0);
  }
  return () => {
    const i = queue.indexOf(job);
    if (i >= 0) queue.splice(i, 1);
  };
}

/** 元素進入視窗附近（rootMargin）後，排隊輪到時回傳 true。 */
export function useLazyMount(ref: RefObject<HTMLElement | null>, rootMargin: string): boolean {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    let cancel: (() => void) | null = null;
    const io = new IntersectionObserver((es) => {
      if (cancel || !es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      cancel = enqueue({ el, run: () => setSeen(true) });
    }, { rootMargin });
    io.observe(el);
    return () => {
      io.disconnect();
      cancel?.();
    };
  }, [seen, ref, rootMargin]);
  return seen;
}
