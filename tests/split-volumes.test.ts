import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { MM_TO_PT } from '../src/core/pdfboxes';
import { splitVolumesPdf } from '../src/ui/splitVolumes';

async function pdf(n: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage([170 * MM_TO_PT, 240 * MM_TO_PT]);
  const b = await doc.save();
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}
const meta = { targets: [{ trimWidth: 170, trimHeight: 240, bleed: 0, insets: [0], label: '內文' }], author: '作者' };

describe('全套一次輸出後切成各冊', () => {
  it('依頁數切檔並加框', async () => {
    const r = await splitVolumesPdf(await pdf(6), [{ name: '上冊', pages: 4, title: '書・上冊' }, { name: '下冊', pages: 2, title: '書・下冊' }], meta);
    expect(r.files.map(({name,pages,matched})=>({name,pages,matched}))).toEqual([{ name: '上冊_交印.pdf', pages: 4, matched: 4 }, { name: '下冊_交印.pdf', pages: 2, matched: 2 }]);
    expect(r.files.every(f=>f.fonts.resources.length===0)).toBe(true);
    const zip = await JSZip.loadAsync(r.zip);
    const down = await PDFDocument.load(await zip.file('下冊_交印.pdf')!.async('uint8array'));
    expect(down.getPageCount()).toBe(2);
    expect(down.getTitle()).toBe('書・下冊');
  });
  it('冊名相同或清理後撞名時加序號，不會互相覆蓋', async () => {
    const r = await splitVolumesPdf(await pdf(3), [{ name: 'A/B', pages: 1, title: 'a' }, { name: 'A:B', pages: 1, title: 'b' }, { name: 'A/B', pages: 1, title: 'c' }], meta);
    expect(r.files.map((f) => f.name)).toEqual(['A_B_交印.pdf', 'A_B_2_交印.pdf', 'A_B_3_交印.pdf']);
    expect(Object.keys((await JSZip.loadAsync(r.zip)).files)).toHaveLength(3);
  });
  it('頁數對不上就不切', async () => {
    await expect(splitVolumesPdf(await pdf(5), [{ name: 'a', pages: 4, title: 'a' }, { name: 'b', pages: 2, title: 'b' }], meta)).rejects.toThrow('pages:5:6');
  });
});
