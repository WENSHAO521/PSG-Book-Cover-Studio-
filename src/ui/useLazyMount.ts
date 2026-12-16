import { useEffect, useState, type RefObject } from 'react';

/**
 * 縮圖排隊掛載：每格縮圖都是一整張封面，掛載時要量測自動縮字。捲動時一次湧入十幾格，
 * 同一個任務裡全部畫完會讓頁面凍住；改成一格一個任務，中間讓瀏覽器處理捲動與點擊。
 */
type Job = { el: Element; run: () => void };
const queue: Job[] = [];
let pumping = false;
/** 打字後這段時間內不畫新的縮圖，把主執行緒留給輸入。 */
const TYPING_PAUSE = 400;
let lastInput = -Infinity;
if (typeof window !== 'undefined') {
  const mark = () => { lastInput = performance.now(); };
  window.addEventListener('keydown', mark, true);
  window.addEventListener('input', mark, true);
  window.addEventListener('compositionupdate', mark, true);
}
/** 依版面順序（由上而下、由左而右）先畫前面的格子。 */
function first(): Job | undefined {
  let best = 0;
  for (let i = 1; i < queue.length; i++) {
    if (queue[i]!.el.compareDocumentPosition(queue[best]!.el) & Node.DOCUMENT_POSITION_FOLLOWING) best = i;
  }
  return queue.splice(best, 1)[0];
}
function pump() {
  const quiet = performance.now() - lastInput;
  if (quiet < TYPING_PAUSE && queue.length) {
    setTimeout(pump, TYPING_PAUSE - quiet);
    return;
  }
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

/** 元素進入視窗附近（rootMargin）後，排隊輪到時回傳 true。enabled 為 false 時先不開始觀察。 */
export function useLazyMount(ref: RefObject<HTMLElement | null>, rootMargin: string, enabled = true): boolean {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (seen || !el || !enabled) return;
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
  }, [seen, ref, rootMargin, enabled]);
  return seen;
}

/**
 * 頁面剛打開時先不做次要的工作：等 delay 毫秒、再等瀏覽器空閒（最多再等 2 秒）才回傳 true。
 * 封面頁底部的母版膠片條每格都是一整張封面，跟主畫布同時畫會讓進頁凍住，所以延到這之後。
 */
export function useAfterIdle(delay = 600): boolean {
  const [ready, setReady] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (ready) return;
    let idle = 0;
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(() => setReady(true), { timeout: 2000 });
      else setReady(true);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [ready, delay]);
  return ready;
}
