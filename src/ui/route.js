import { useEffect, useState } from 'react';
import { flushContinuousInputs } from './continuousInputs';
export const INTERIOR_TABS = ['text', 'images', 'design', 'chapters', 'pages', 'refs', 'index', 'check'];
/** 封面設計的分頁；分冊、開本、書目與版權頁在出版資訊。 */
export const COVER_SECTIONS = ['cover', 'spine', 'back', 'flaps', 'style'];
const OLD_COVER_SECTIONS = ['cover', 'spine', 'back', 'flaps', 'volumes', 'spec', 'style', 'colophon'];
/** 各工作區有哪些子面板；第一個是預設。 */
export const WORKSPACE_PANELS = {
    info: ['book', 'volumes', 'spec', 'colophon', 'set'],
    manuscript: ['text', 'images'],
    cover: COVER_SECTIONS,
    layout: ['design', 'chapters', 'pages', 'refs', 'index'],
    check: ['overview', 'interior', 'cover'],
    deliver: ['all'],
};
export const WORKSPACES = Object.keys(WORKSPACE_PANELS);
export function projectRoute(id, ws, panel) {
    const panels = WORKSPACE_PANELS[ws];
    return { view: 'project', id, ws, panel: panel && panels.includes(panel) ? panel : panels[0] };
}
/** 內文的分頁屬於哪個工作區：稿件與插圖在稿件管理，檢查在品質檢查，其餘在正文排版。 */
export function interiorTabRoute(id, tab) {
    if (tab === 'text' || tab === 'images')
        return projectRoute(id, 'manuscript', tab);
    if (tab === 'check')
        return projectRoute(id, 'check', 'interior');
    return projectRoute(id, 'layout', tab);
}
/**
 * 路由放在網址的 hash：#/ 是書庫，#/p/<id>/<工作區>/<面板> 是書稿。
 * 舊網址（#/book、#/layout、#/set、#/colophon）照樣能開，對應到新工作區的同一個面板。
 */
export function parseRoute(hash) {
    const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    const id = parts[1] ? decodeURIComponent(parts[1]) : '';
    if (!id)
        return { view: 'library' };
    if (parts[0] === 'p') {
        const ws = WORKSPACES.includes(parts[2]) ? parts[2] : 'cover';
        return projectRoute(id, ws, parts[3]);
    }
    // 舊網址
    if (parts[0] === 'book') {
        const sec = OLD_COVER_SECTIONS.includes(parts[2] ?? '') ? parts[2] : 'cover';
        return sec === 'volumes' || sec === 'spec' || sec === 'colophon' ? projectRoute(id, 'info', sec) : projectRoute(id, 'cover', sec);
    }
    if (parts[0] === 'layout')
        return interiorTabRoute(id, INTERIOR_TABS.includes(parts[2]) ? parts[2] : 'text');
    if (parts[0] === 'set')
        return projectRoute(id, 'info', 'set');
    if (parts[0] === 'colophon')
        return projectRoute(id, 'info', 'colophon');
    return { view: 'library' };
}
export function routeHref(r) {
    if (r.view === 'library')
        return '#/';
    return `#/p/${encodeURIComponent(r.id)}/${r.ws}/${r.panel}`;
}
export function navigate(r, replace = false) {
    flushContinuousInputs();
    const href = routeHref(r);
    if (replace)
        history.replaceState(null, '', href);
    else
        location.hash = href;
    if (replace)
        window.dispatchEvent(new HashChangeEvent('hashchange'));
}
export function useRoute() {
    const [route, setRoute] = useState(() => parseRoute(location.hash));
    useEffect(() => {
        const on = () => { flushContinuousInputs(); setRoute(parseRoute(location.hash)); };
        window.addEventListener('hashchange', on);
        return () => window.removeEventListener('hashchange', on);
    }, []);
    // 舊網址打開後換成新網址，收藏與分享的都是新格式；不留下一筆多餘的上一頁
    useEffect(() => {
        const canonical = routeHref(route);
        if (route.view === 'project' && location.hash !== canonical)
            history.replaceState(null, '', canonical);
    }, [route]);
    return route;
}
/** 畫布或檢查項目點到的欄位該到哪裡編輯：分冊、開本、版權頁與全套在出版資訊，其餘在封面設計。 */
export function fieldRoute(projectId, section) {
    if (section === 'set' || section === 'volumes' || section === 'spec' || section === 'colophon' || section === 'book')
        return projectRoute(projectId, 'info', section);
    return projectRoute(projectId, 'cover', section);
}
let pending = null;
export function requestAction(a) {
    pending = a;
}
export function takeAction(a) {
    if (pending !== a)
        return false;
    pending = null;
    return true;
}
