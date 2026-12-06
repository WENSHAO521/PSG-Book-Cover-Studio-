import { useEffect } from 'react';
import { autoSpineValue } from '../core/geometry';
import { useEditor } from './store';
import { loadTypesetPages } from '../core/storage';
/** 正文排出的頁數補成偶數，就是印刷頁數。 */
export const printPages = (typeset) => typeset + (typeset % 2);
function applyPages(s, pages) {
    s.pages = pages;
    if (s.autoSpine) {
        const v = autoSpineValue(s);
        if (v !== null)
            s.spine = v;
    }
}
/** 手動把正文排出的頁數（已補成偶數）寫入該冊開本，並改回自動同步；開了自動書脊就順便重算書脊寬度。 */
export function writeVolumePages(edit, volume, pages) {
    edit(`volumes.${volume}.spec.pages`, (p) => {
        const s = p.volumes[volume]?.spec;
        if (!s)
            return;
        applyPages(s, pages);
        delete s.pagesManual;
    });
}
/**
 * 頁數沒有手動填過的冊，排版結果一出來就寫入開本（書脊、版權頁印張跟著算），不進復原紀錄。
 * typeset 依分冊 ID 給正文排出的頁數（未補偶數）。
 */
export function syncTypesetPages(typeset) {
    const { project, sync } = useEditor.getState();
    if (!project)
        return;
    // 還沒有稿件的冊只排得出扉頁、版權頁幾頁，不能拿來算書脊與印張
    const chapters = project.interior?.chapters ?? [];
    typeset = Object.fromEntries(Object.entries(typeset).filter(([id]) => {
        const i = project.volumes.findIndex((v) => v.id === id);
        return i >= 0 && chapters.some((c) => c.volume === i);
    }));
    const todo = project.volumes.some((v) => !v.spec.pagesManual && typeset[v.id] && v.spec.pages !== printPages(typeset[v.id]));
    if (!todo)
        return;
    sync((p) => {
        for (const v of p.volumes) {
            const n = typeset[v.id];
            if (v.spec.pagesManual || !n)
                continue;
            if (v.spec.pages !== printPages(n))
                applyPages(v.spec, printPages(n));
        }
    });
}
/** 開啟書稿、或某冊改回自動同步時，用上次排版存下的頁數同步（不必先打開正文排版）。 */
export function useAutoPageSync(project) {
    const auto = project.volumes.map((v) => (v.spec.pagesManual ? '' : v.id)).join(',');
    useEffect(() => {
        let alive = true;
        void loadTypesetPages(project.id).then((stored) => { if (alive)
            syncTypesetPages(stored); });
        return () => { alive = false; };
    }, [project.id, auto]);
}
