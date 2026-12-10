import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { buildSeparationPdf, dielineLines, maskFromRgba } from '../src/finish/separation';
import { DEFAULT_SPOT } from '../src/finish/model';
import { geometry } from '../src/core/geometry';
import { createProject } from '../src/core/project';

const text = (b: Uint8Array) => Buffer.from(b).toString('latin1');

describe('工藝分版 PDF（專色）', () => {
  it('把白底黑字的分版畫面轉成 1-bit 遮罩，透明處當白紙', () => {
    const w = 10, h = 2;
    const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
    for (const x of [0, 3, 9]) rgba.set([0, 0, 0, 255], x * 4);
    rgba.set([0, 0, 0, 0], (w + 1) * 4); // 透明黑 → 白紙
    const m = maskFromRgba(rgba, w, h);
    expect(m.inked).toBe(3);
    expect(m.bits.length).toBe(4); // 每列 2 位元組
    expect(m.bits[0]).toBe(0b1001_0000);
    expect(m.bits[1]).toBe(0b0100_0000);
    expect(m.bits[2]).toBe(0);
  });

  it('每頁一種工藝：Separation 專色、疊印、TrimBox／BleedBox，刀模是向量線', async () => {
    const p = createProject('sample');
    const g = geometry(p.volumes[0]!.spec, 'print');
    const page = { widthMm: g.page.width, heightMm: g.page.height, trim: { x: g.offset, y: g.offset, width: g.trim.width, height: g.trim.height }, bleed: { x: 0, y: 0, width: g.page.width, height: g.page.height } };
    const rgba = new Uint8ClampedArray(16 * 8 * 4).fill(255);
    rgba.set([0, 0, 0, 255], 0);
    const bytes = await buildSeparationPdf({
      title: '測試', author: 'PSG', now: new Date(0),
      pages: [
        { ...page, plate: 'gold', spot: DEFAULT_SPOT.gold, label: '燙金', mask: maskFromRgba(rgba, 16, 8) },
        { ...page, plate: 'dieline', spot: DEFAULT_SPOT.dieline, label: '刀模', lines: dielineLines(g), lineMm: 0.25 },
      ],
    });
    const s = text(bytes);
    expect(s).toContain('/Separation /Foil_Gold /DeviceCMYK');
    expect(s).toContain('/Separation /Dieline /DeviceCMYK');
    expect(s).toContain('/ImageMask true');
    expect(s).toContain('/OP true');
    expect(s).toContain('/OPM 1');
    expect(s.match(/\/TrimBox/g)?.length).toBe(2);
    expect(s.match(/\/BleedBox/g)?.length).toBe(2);
    expect(s).not.toMatch(/DeviceRGB/);
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    const [a, b] = doc.getPages();
    expect(a!.getSize()).toEqual(b!.getSize());
    // 刀模頁的內容是向量線（m … l S），沒有影像
    const contents = b!.node.Contents();
    const raw = (contents as unknown as { contents: Uint8Array }).contents;
    const ops = inflateSync(Buffer.from(raw)).toString('latin1');
    expect(ops).toMatch(/ m [\d.]+ [\d.]+ l S/);
    expect(ops).not.toContain('Do');
    expect(ops).toContain('/CS0 cs');
  });

  it('精裝書殼的刀模多兩條書槽線', () => {
    const p = createProject('sample');
    const spec = { ...p.volumes[0]!.spec, caseHinge: 7, caseBoard: 2.5 };
    const flat = dielineLines(geometry(p.volumes[0]!.spec, 'print'));
    const cased = dielineLines(geometry(spec, 'print'));
    expect(cased.length).toBe(flat.length + 2);
  });
});
