import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { buildEpub } from '../src/interior/epub';
import { sizedSvg, svgRasterSize } from '../src/interior/epubRaster';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SVG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect width="400" height="200" fill="#cde"/></svg>').toString('base64');
const WEBP = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function book() {
  const p = createProject('sample');
  const interior = defaultInterior('tc');
  interior.chapters = [createChapter('# 第一章 圖例\n\n![向量圖](diagram.svg)\n\n![網頁圖](photo.webp)\n\n![點陣圖](plain.png)\n', 0)];
  interior.images = [
    { id: 'a', name: 'diagram.svg', src: SVG, width: 400, height: 200 },
    { id: 'b', name: 'photo.webp', src: WEBP, width: 1, height: 1 },
    { id: 'c', name: 'plain.png', src: PNG, width: 1, height: 1 },
  ];
  p.interior = interior;
  return p;
}
const opts = { volume: 0, uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') };

describe('EPUB images for every reading system', () => {
  it('packages SVG and WebP as PNG when a rasterizer is given, and keeps PNG as it is', async () => {
    const p = book();
    const seen: string[] = [];
    const r = await buildEpub({ project: p, interior: p.interior!, ...opts, toPng: async (src) => { seen.push(src.split(';')[0]!); return PNG_BYTES; } });
    expect(seen).toEqual(['data:image/svg+xml', 'data:image/webp']);
    const zip = await JSZip.loadAsync(r.bytes);
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).not.toContain('image/svg+xml');
    expect(opf).not.toContain('image/webp');
    expect(opf.match(/media-type="image\/png"/g)).toHaveLength(3);
    const chapter = await zip.file('OEBPS/text/ch001.xhtml')!.async('string');
    expect(chapter).not.toMatch(/src="[^"]+\.(svg|webp)"/);
    for (const name of Object.keys(zip.files).filter((n) => n.startsWith('OEBPS/images/') && !zip.files[n]!.dir)) {
      expect(name).toMatch(/\.png$/);
      expect([...(await zip.file(name)!.async('uint8array')).slice(0, 8)]).toEqual([...PNG_BYTES]);
    }
  });

  it('names the image when PNG conversion fails', async () => {
    const p = book();
    await expect(buildEpub({ project: p, interior: p.interior!, ...opts, toPng: async () => { throw new Error('decode'); } })).rejects.toThrow('EPUB 圖片轉換 PNG 失敗：diagram.svg');
  });

  it('sizes converted vector figures for high-density screens within a bound', () => {
    expect(svgRasterSize(400, 200)).toEqual({ width: 1600, height: 800 });
    expect(svgRasterSize(2400, 1200)).toEqual({ width: 2400, height: 1200 });
    expect(svgRasterSize(800, 4000)).toEqual({ width: 640, height: 3200 });
  });

  it('infers a missing SVG dimension from the other one and the viewBox ratio', () => {
    const ns = 'xmlns="http://www.w3.org/2000/svg"';
    const size = (svg: string) => { const r = sizedSvg(svg); return { width: r.width, height: r.height }; };
    expect(size(`<svg ${ns} height="100" viewBox="0 0 400 200"/>`)).toEqual({ width: 1600, height: 800 });
    expect(size(`<svg ${ns} width="100" viewBox="0 0 400 200"/>`)).toEqual({ width: 1600, height: 800 });
    expect(size(`<svg ${ns} height="400" viewBox="0 0 100 200"/>`)).toEqual({ width: 1600, height: 3200 });
    expect(size(`<svg ${ns} width="300" height="100" viewBox="0 0 400 200"/>`)).toEqual({ width: 1600, height: 533 });
  });
});
