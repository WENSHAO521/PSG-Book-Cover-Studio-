import { useLayoutEffect, useState } from 'react';
/**
 * 文衡（classic）在小開本的自動調整。版面本身不變，只在放不下時才介入，所以 16 開等原本放得下的開本畫面零改動：
 *
 * - 封底：內容提要太長、把底部出版資訊與條碼擠出版面時，內容提要、關鍵詞與上方留白一起按比例縮小（最小 70%）。
 * - 封面：書名、作者等單行（data-fit）超出寬度時，縮小字級到放得下（最小 40%，原 43 px 書名約縮到 20 pt）。
 *
 * 縮到下限仍放不下時保留下限，交給印前檢查報錯。
 */
export const BACK_MIN = 0.7;
export const LINE_MIN = 0.4;
export function useClassicFit(root, enabled) {
    const [fonts, setFonts] = useState(0);
    useLayoutEffect(() => {
        const f = typeof document !== 'undefined' ? document.fonts : undefined;
        if (!enabled || !f)
            return;
        // 字型切片常連續載入完成，同一畫格只重量一次
        let frame = 0;
        const bump = () => {
            if (!frame)
                frame = requestAnimationFrame(() => { frame = 0; setFonts((n) => n + 1); });
        };
        f.addEventListener?.('loadingdone', bump);
        return () => {
            f.removeEventListener?.('loadingdone', bump);
            cancelAnimationFrame(frame);
        };
    }, [enabled]);
    // 每次渲染都重新量測（文字、開本、字型任一改變都會影響結果）
    useLayoutEffect(() => {
        const el = root.current;
        if (!el)
            return;
        fitBack(el.querySelector(':scope > .back'), enabled);
        fitLines(el, enabled);
        fitSpine(el.querySelector('.spine .mid'), enabled);
    });
    return fonts;
}
const overflows = (back) => back.scrollHeight > back.clientHeight + 1;
function fitBack(back, enabled) {
    if (!back)
        return;
    back.style.removeProperty('--psg-back-k');
    delete back.dataset.fitK;
    if (!enabled || !overflows(back))
        return;
    const set = (k) => {
        back.dataset.fitK = '';
        back.style.setProperty('--psg-back-k', String(k));
    };
    set(BACK_MIN);
    if (overflows(back))
        return;
    let lo = BACK_MIN;
    let hi = 1;
    while (hi - lo > 0.01) {
        const m = (lo + hi) / 2;
        set(m);
        if (overflows(back))
            hi = m;
        else
            lo = m;
    }
    set(Math.floor(lo * 1000) / 1000);
}
function fitLines(root, enabled) {
    for (const el of root.querySelectorAll('.face [data-fit]')) {
        el.style.removeProperty('font-size');
        if (!enabled || el.scrollWidth <= el.clientWidth + 1)
            continue;
        const base = parseFloat(getComputedStyle(el).fontSize);
        let size = Math.max(base * LINE_MIN, (base * el.clientWidth) / el.scrollWidth);
        el.style.fontSize = size + 'px';
        // 字距、圓圈連接字等不完全隨字級等比，再微調一兩次
        for (let i = 0; i < 4 && el.scrollWidth > el.clientWidth + 1 && size > base * LINE_MIN; i++) {
            size = Math.max(base * LINE_MIN, size * 0.97);
            el.style.fontSize = size + 'px';
        }
    }
}
/**
 * 書脊書名：太長時不再被裁掉，縮小字級直到書名在最大長度內放得下、
 * 書名＋作者＋冊次＋出版社整組不超出書脊（最小 50%）。
 */
export const SPINE_MIN = 0.5;
export const SPINE_GAP = 18;
function fitSpine(mid, enabled) {
    const title = mid?.querySelector('.s-title');
    if (!mid || !title)
        return;
    // 書名與作者一起等比縮小，書名仍比作者大
    const author = mid.querySelector('.s-author');
    const els = [title, author].filter((e) => !!e);
    els.forEach((e) => e.style.removeProperty('font-size'));
    if (!enabled)
        return;
    // 作者（或冊次）與下方出版社組合之間至少留 SPINE_GAP px，不能貼在一起
    const press = mid.querySelector('.spine-press');
    const above = press?.previousElementSibling;
    const tight = () => !!press && !!above && press.offsetTop - (above.offsetTop + above.offsetHeight) < SPINE_GAP;
    const over = () => title.scrollHeight > title.clientHeight + 1 || mid.scrollHeight > mid.clientHeight + 1 || tight();
    if (!over())
        return;
    const base = els.map((e) => parseFloat(getComputedStyle(e).fontSize));
    // 作者最多縮到 80%，再擠就只縮書名，免得作者小到看不清
    const set = (k) => els.forEach((e, i) => (e.style.fontSize = base[i] * (i ? Math.max(0.8, k) : k) + 'px'));
    let lo = SPINE_MIN;
    let hi = 1;
    set(lo);
    if (over())
        return;
    while (hi - lo > 0.01) {
        const m = (lo + hi) / 2;
        set(m);
        if (over())
            hi = m;
        else
            lo = m;
    }
    set(lo);
}
