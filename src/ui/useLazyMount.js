import { useEffect, useState } from 'react';
const queue = [];
let pumping = false;
/** 依版面順序（由上而下、由左而右）先畫前面的格子。 */
function first() {
    let best = 0;
    for (let i = 1; i < queue.length; i++) {
        if (queue[i].el.compareDocumentPosition(queue[best].el) & Node.DOCUMENT_POSITION_FOLLOWING)
            best = i;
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
function enqueue(job) {
    queue.push(job);
    if (!pumping) {
        pumping = true;
        setTimeout(pump, 0);
    }
    return () => {
        const i = queue.indexOf(job);
        if (i >= 0)
            queue.splice(i, 1);
    };
}
/** 元素進入視窗附近（rootMargin）後，排隊輪到時回傳 true。 */
export function useLazyMount(ref, rootMargin) {
    const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
    useEffect(() => {
        const el = ref.current;
        if (seen || !el)
            return;
        let cancel = null;
        const io = new IntersectionObserver((es) => {
            if (cancel || !es.some((e) => e.isIntersecting))
                return;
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
