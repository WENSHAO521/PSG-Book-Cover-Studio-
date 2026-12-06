import { blankContent, createVolume, parseProject, serializeProject, uid } from './project';
import { autoSpineValue } from './geometry';
/**
 * 書系範本：從一本書取出可沿用的部分（封面模板與配色、開本與紙張、出版社資料、版權頁的固定欄位、內文版式與書前設定），
 * 不含書名、作者、書號、定價與稿件。
 */
export function seriesSeed(p) {
    const content = blankContent();
    const c = p.content;
    content.publisherZh = c.publisherZh;
    content.publisherEn = c.publisherEn;
    content.publisherIntro = c.publisherIntro;
    content.publisherUrl = c.publisherUrl;
    content.headings = structuredClone(c.headings);
    // 沿用第一位貢獻者的角色（例如主編、編著），不帶姓名
    const role = c.contributors[0]?.roles;
    if (role?.length && content.contributors[0])
        content.contributors[0].roles = structuredClone(role);
    // 署名設定沿用，但自訂整段署名含本書人名，不帶入新書
    if (c.credits) {
        const { custom: _custom, ...rest } = structuredClone(c.credits);
        void _custom;
        content.credits = rest;
    }
    content.meta = [...c.meta];
    content.qr = { ...c.qr };
    content.colophon = { ...content.colophon, place: c.colophon.place, designer: c.colophon.designer, printer: c.colophon.printer, mark: c.colophon.mark, sheetsPerSheet: c.colophon.sheetsPerSheet, notice: c.colophon.notice, edition: c.colophon.edition, printing: c.colophon.printing };
    content.colophon.language = c.colophon.language;
    content.colophon.jurisdiction = c.colophon.jurisdiction;
    content.colophon.imprint = c.colophon.imprint;
    content.colophon.catalog.mode = c.colophon.catalog.mode === 'official' ? 'publisher' : c.colophon.catalog.mode;
    content.colophon.catalog.customTitle = c.colophon.catalog.customTitle;
    content.colophon.layout = { ...c.colophon.layout };
    content.colophon.rights = {
        ...c.colophon.rights, workConfirmed: false, editionConfirmed: false, licenseConfirmed: false, workYear: '', workHolder: '', editionYear: '', editionHolder: '',
    };
    delete content.colophon.rights.supplemental;
    delete content.colophon.rights.legacyDisabled;
    delete content.colophon.rights.legacyBackup;
    const spec = { ...p.volumes[0].spec, pages: 0 };
    const seed = {
        ...structuredClone(p),
        content,
        volumes: [{ ...createVolume(spec), format: p.volumes[0]?.format, pagesPerSheet: p.volumes[0]?.pagesPerSheet }],
        set: undefined,
    };
    if (p.interior)
        seed.interior = { chapters: [], images: [], layout: structuredClone(p.interior.layout), front: structuredClone(p.interior.front), paging: {}, index: { ...structuredClone(p.interior.index), terms: '' } };
    return seed;
}
/** 從書系範本開一本新書。 */
export function fromSeries(seed, name) {
    const p = parseProject(JSON.parse(serializeProject(seed)), { keepId: false });
    const now = Date.now();
    return { ...p, id: uid(), name, createdAt: now, updatedAt: now };
}
/**
 * 把書系範本套用到已經在做的書（給 immer 的 edit 用，直接改 p）：
 * 換上封面樣式、各冊開本與紙張、出版社資料、版權頁固定欄位與內文版式；
 * 保留書名、作者、書號、定價、頁數、稿件、圖片與索引詞。
 */
export function applySeries(p, seed) {
    const s = seed.content;
    const c = p.content;
    // 封面：模板、配色、水印樣式等整組換上；用字（繁簡）跟著這本書，免得書名與稿件用字對不上
    p.style = { ...structuredClone(seed.style), script: p.style.script };
    c.publisherZh = s.publisherZh;
    c.publisherEn = s.publisherEn;
    c.publisherIntro = s.publisherIntro;
    c.publisherUrl = s.publisherUrl;
    c.headings = structuredClone(s.headings);
    c.meta = [...s.meta];
    c.qr = { ...s.qr };
    const col = c.colophon;
    const sc = s.colophon;
    Object.assign(col, {
        place: sc.place, designer: sc.designer, printer: sc.printer, mark: sc.mark, sheetsPerSheet: sc.sheetsPerSheet, notice: sc.notice,
        language: sc.language, jurisdiction: sc.jurisdiction, imprint: sc.imprint, layout: { ...sc.layout },
    });
    col.catalog = { ...col.catalog, customTitle: sc.catalog.customTitle };
    col.rights = { ...col.rights, mode: sc.rights.mode, cc: sc.rights.cc, publisher: sc.rights.publisher, url: sc.rights.url, editionUsesPublisher: sc.rights.editionUsesPublisher };
    // 開本：尺寸、裝幀、紙張與勒口照書系，頁數與書脊試算跟著這本書
    const spec = seed.volumes[0]?.spec;
    if (spec)
        for (const v of p.volumes) {
            const { pages, pagesManual } = v.spec;
            // 手動／自動頁數照這本書原本的設定，不沿用書系來源書的
            const next = structuredClone(spec);
            delete next.pagesManual;
            v.spec = { ...next, pages, ...(pagesManual ? { pagesManual } : {}) };
            const spine = v.spec.autoSpine ? autoSpineValue(v.spec) : null;
            if (spine !== null)
                v.spec.spine = spine;
            if (seed.volumes[0]?.format)
                v.format = seed.volumes[0].format;
            if (seed.volumes[0]?.pagesPerSheet)
                v.pagesPerSheet = seed.volumes[0].pagesPerSheet;
        }
    if (seed.interior && !p.interior)
        p.interior = { chapters: [], images: [], layout: { ...structuredClone(seed.interior.layout), script: p.style.script }, front: structuredClone(seed.interior.front), paging: {}, index: { ...structuredClone(seed.interior.index), terms: '' } };
    else if (seed.interior && p.interior) {
        p.interior.layout = { ...structuredClone(seed.interior.layout), script: p.interior.layout.script };
        p.interior.front = structuredClone(seed.interior.front);
        p.interior.index = { ...structuredClone(seed.interior.index), terms: p.interior.index.terms };
    }
}
