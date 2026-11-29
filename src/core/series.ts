import { blankContent, createVolume, parseProject, serializeProject, uid } from './project';
import type { Project } from './types';

/**
 * 書系範本：從一本書取出可沿用的部分（封面模板與配色、開本與紙張、出版社資料、版權頁的固定欄位、內文版式與書前設定），
 * 不含書名、作者、書號、定價與稿件。
 */
export function seriesSeed(p: Project): Project {
  const content = blankContent();
  const c = p.content;
  content.publisherZh = c.publisherZh;
  content.publisherEn = c.publisherEn;
  content.publisherIntro = c.publisherIntro;
  content.publisherUrl = c.publisherUrl;
  content.headings = structuredClone(c.headings);
  content.authorRole = c.authorRole;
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
  const spec = { ...p.volumes[0]!.spec, pages: 0 };
  const seed: Project = {
    ...structuredClone(p),
    content,
    volumes: [{ ...createVolume(spec), format: p.volumes[0]?.format, pagesPerSheet: p.volumes[0]?.pagesPerSheet }],
    set: undefined,
  };
  if (p.interior) seed.interior = { chapters: [], images: [], layout: structuredClone(p.interior.layout), front: structuredClone(p.interior.front), paging: {}, index: { ...structuredClone(p.interior.index), terms: '' } };
  return seed;
}

/** 從書系範本開一本新書。 */
export function fromSeries(seed: Project, name: string): Project {
  const p = parseProject(JSON.parse(serializeProject(seed)), { keepId: false });
  const now = Date.now();
  return { ...p, id: uid(), name, createdAt: now, updatedAt: now };
}
