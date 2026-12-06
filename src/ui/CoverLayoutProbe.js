import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { checkLayout } from '../core/preflight';
import { bookOf } from '../core/project';
import { CoverBody } from '../template/CoverBody';
/** 書稿停手多久後重新量測（品質檢查頁不在打字，給短一點即可）。 */
const DELAY = 300;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
/**
 * 在畫面外逐冊排一次封面，量測文字溢出、安全區與缺字，結果與封面設計右側的「印前檢查」相同。
 * 品質檢查與出版交付用它，就不必先開過封面畫布才有「封面版面」結果。
 */
export function useCoverLayout(project) {
    const [results, setResults] = useState({});
    const [volume, setVolume] = useState(null);
    const host = useRef(null);
    // 書稿改過就從第一冊重新量
    useEffect(() => {
        const t = window.setTimeout(() => setVolume(0), DELAY);
        return () => window.clearTimeout(t);
    }, [project]);
    useEffect(() => {
        if (volume === null)
            return;
        let alive = true;
        void (async () => {
            await document.fonts?.ready;
            // 母版的自動縮字在掛載後的效果裡量測，多等幾個畫格讓它收斂
            await nextFrame();
            await nextFrame();
            await new Promise((r) => window.setTimeout(r, 120));
            await document.fonts?.ready;
            if (!alive)
                return;
            const jacket = host.current?.querySelector('.psg-jacket, .cm-flat') ?? null;
            const findings = checkLayout(jacket, document.fonts);
            setResults((r) => ({ ...r, [volume]: { for: project, findings } }));
            setVolume(volume + 1 < project.volumes.length ? volume + 1 : null);
        })();
        return () => { alive = false; };
    }, [volume, project]);
    const probe = volume === null || volume >= project.volumes.length ? null : (_jsx("div", { ref: host, className: "cover-probe", "aria-hidden": "true", children: _jsx(CoverBody, { book: bookOf(project, volume), screen: true }, volume) }));
    return { results, probe };
}
