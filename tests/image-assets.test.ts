import { describe, expect, it } from 'vitest';
import { classifyPixels, imageClass, isSafeSvgDataUrl, ppiLevel, requiredPPI, sanitizeSvg, svgDataUrl, svgText } from '../src/core/imageAssets';
import { createChapter, createImage, layoutFor, parseInterior } from '../src/core/interior';
import { checkInterior, imageUses } from '../src/interior/check';
import { DEFAULT_INTERIOR_TEMPLATE } from '../src/interior/templates';
import { replaceImage, restoreImage } from '../src/ui/interiorFiles';
import { compareImages, expectedImages } from '../src/ui/pdfImages';

const px = (r: number, g: number, b: number, n: number) => Array.from({ length: n }, () => [r, g, b, 255]).flat();

const EVIL = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="40mm" height="20mm" onload="alert(1)">
  <script>alert(1)</script>
  <style>@import url(https://evil.example/x.css);</style>
  <foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
  <a xlink:href="javascript:alert(1)"><rect width="10" height="10" fill="red" onclick="alert(2)"/></a>
  <image href="https://evil.example/a.png" width="5" height="5"/>
  <image href="data:image/png;base64,iVBORw0KGgo=" width="5" height="5"/>
  <use href="#r"/>
  <rect id="r" width="5" height="5" style="fill:url(https://evil.example/p)"/>
  <circle cx="20" cy="10" r="5" filter="url(#blur)"/>
</svg>`;

describe('SVG 安全過濾', () => {
  it('移除腳本、事件、外部連結與嵌入 HTML，保留圖形', () => {
    const r = sanitizeSvg(EVIL)!;
    expect(r).not.toBeNull();
    expect(r.svg).not.toMatch(/script|onload|onclick|foreignObject|evil\.example|javascript:/i);
    expect(r.svg).toContain('<rect');
    expect(r.svg).toContain('<circle');
    expect(r.svg).toContain('href="#r"');
    expect(r.embeddedRasters).toBe(1);
    expect(r.removed).toEqual(expect.arrayContaining(['腳本', '嵌入的 HTML', '事件屬性', '外部圖片連結', '超連結']));
    expect(r.rasterRisk.length).toBe(1);
    // 40 mm × 20 mm 換成 CSS 像素
    expect(r.width).toBe(151);
    expect(r.height).toBe(76);
    expect(r.svg).toContain('viewBox=');
    expect(isSafeSvgDataUrl(svgDataUrl(r.svg))).toBe(true);
  });
  it('不是 SVG 回傳 null', () => {
    expect(sanitizeSvg('<html><body>x</body></html>')).toBeNull();
    expect(sanitizeSvg('not xml <')).toBeNull();
  });
  it('讀檔防線：含腳本或外部連結的 SVG data URL 一律拒收', () => {
    expect(isSafeSvgDataUrl(svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>'))).toBe(true);
    expect(isSafeSvgDataUrl(svgDataUrl('<svg><script>x</script></svg>'))).toBe(false);
    expect(isSafeSvgDataUrl(svgDataUrl('<svg onload="x"></svg>'))).toBe(false);
    expect(isSafeSvgDataUrl(svgDataUrl('<svg><image href="http://a/b.png"/></svg>'))).toBe(false);
    expect(isSafeSvgDataUrl(svgDataUrl('<svg><rect style="fill:url(http://a/b)"/></svg>'))).toBe(false);
    expect(isSafeSvgDataUrl('data:image/svg+xml;utf8,<svg/>')).toBe(false);
  });
  it('中文內容 UTF-8 往返不失真', () => {
    const s = '<svg xmlns="http://www.w3.org/2000/svg"><text>圖一\u3000示意</text></svg>';
    expect(svgText(svgDataUrl(s))).toBe(s);
  });
});

describe('圖片分類與印廠要求', () => {
  it('依像素分出線稿、掃描稿、照片', () => {
    expect(classifyPixels([...px(255, 255, 255, 92), ...px(0, 0, 0, 8)])).toBe('line');
    // 泛黃紙底＋深色字跡＋中間調
    expect(classifyPixels([...px(232, 222, 196, 70), ...px(200, 192, 170, 20), ...px(60, 55, 50, 10)])).toBe('scan');
    expect(classifyPixels([...px(30, 120, 200, 50), ...px(200, 60, 40, 50)])).toBe('photo');
  });
  it('SVG 一律是向量；舊圖沒有分類視為照片；向量不要求解析度', () => {
    const svg = createImage('a.svg', svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"/>'), 100, 100);
    expect(imageClass(svg)).toBe('vector');
    expect(requiredPPI(svg)).toBe(0);
    const old = createImage('a.png', 'data:image/png;base64,AA', 100, 100);
    expect(imageClass(old)).toBe('photo');
    expect(requiredPPI({ ...old, kind: 'line' })).toBe(600);
    expect(requiredPPI({ ...old, kind: 'scan' }, { scan: 500 })).toBe(500);
    expect(ppiLevel(300, 300)).toBe('ok');
    expect(ppiLevel(200, 300)).toBe('warning');
    expect(ppiLevel(149, 300)).toBe('error');
  });
});

describe('讀書稿：圖片欄位遷移', () => {
  const svgSrc = svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
  it('舊書稿的點陣圖原樣保留，不加新欄位', () => {
    const it0 = parseInterior({ images: [{ id: 'i1', name: 'a.png', src: 'data:image/png;base64,AA', width: 10, height: 10 }] }, 'tc', 1)!;
    expect(it0.images).toEqual([{ id: 'i1', name: 'a.png', src: 'data:image/png;base64,AA', width: 10, height: 10 }]);
    expect(it0.printImages).toBeUndefined();
  });
  it('收下安全的 SVG、類型、原檔資訊、替換紀錄與印廠要求；擋掉不安全的 SVG', () => {
    const it1 = parseInterior({
      printImages: { photo: 350, line: 1200, scan: 'x' },
      images: [
        { id: 'v', name: 'v.svg', src: svgSrc, width: 10, height: 10, kind: 'photo', origin: { name: 'v.svg', type: 'image/svg+xml', bytes: 99, width: 10, height: 10, changed: true, hash: 'abcdef0123456789abcdef0123456789' } },
        { id: 'p', name: 'p.png', src: 'data:image/png;base64,AA', width: 10, height: 10, kind: 'scan', kindManual: true, autoKind: 'photo', history: [{ src: 'data:image/jpeg;base64,AA', width: 5, height: 5, at: 1 }, { src: 'javascript:x', width: 1, height: 1 }] },
        { id: 'bad', name: 'bad.svg', src: svgDataUrl('<svg><script>1</script></svg>'), width: 10, height: 10 },
      ],
    }, 'tc', 1)!;
    expect(it1.images.map((i) => i.id)).toEqual(['v', 'p']);
    expect(it1.images[0]!.kind).toBe('vector');
    expect(it1.images[0]!.origin?.hash).toBe('abcdef0123456789abcdef0123456789');
    expect(it1.images[1]).toMatchObject({ kind: 'scan', kindManual: true, autoKind: 'photo' });
    expect(it1.images[1]!.history).toHaveLength(1);
    expect(it1.printImages).toEqual({ photo: 350, line: 1200, scan: 400 });
  });
});

describe('非破壞性替換', () => {
  it('保留 id、檔名與手動類型；舊版可還原', () => {
    const a = { ...createImage('fig.png', 'data:image/png;base64,AA', 100, 100), kind: 'scan' as const, kindManual: true };
    const b = { ...createImage('new-upload.jpg', 'data:image/jpeg;base64,BB', 2000, 2000), kind: 'photo' as const };
    const r = replaceImage(a, b, 5);
    expect(r).toMatchObject({ id: a.id, name: 'fig.png', src: b.src, kind: 'scan', kindManual: true, autoKind: 'photo' });
    expect(r.history).toEqual([{ src: a.src, width: 100, height: 100, kind: 'scan', kindManual: true, at: 5 }]);
    const back = restoreImage(r);
    expect(back).toMatchObject({ id: a.id, name: 'fig.png', src: a.src, width: 100, kind: 'scan', kindManual: true });
    expect(back.history).toBeUndefined();
    // 最多留兩個舊版本
    const r3 = replaceImage(replaceImage(r, b, 6), b, 7);
    expect(r3.history).toHaveLength(2);
  });
});

describe('印前檢查：向量圖與印廠要求', () => {
  const layout = layoutFor(DEFAULT_INTERIOR_TEMPLATE, 'tc');
  const size = { width: 170, height: 240 };
  const ch = createChapter('# 第一章\n\n![](v.svg)\n\n![](s.png)\n', 0);
  const vec = createImage('v.svg', svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"/>'), 40, 30);
  it('向量圖再小也不報解析度；掃描稿依掃描要求判斷', () => {
    const scan = { ...createImage('s.png', 'data:image/png;base64,AA', 1500, 1000), kind: 'scan' as const };
    const f = checkInterior({ chapters: [ch], allChapters: [ch], images: [vec, scan], layout, size, result: null });
    expect(f.some((x) => x.id === `ppi-${vec.id}`)).toBe(false);
    const finding = f.find((x) => x.id === `ppi-${scan.id}`);
    expect(finding?.detail).toContain('掃描稿要求 400 ppi');
    // 換成數碼快印要求就過了
    const f2 = checkInterior({ chapters: [ch], allChapters: [ch], images: [vec, scan], layout, size, result: null, printSpec: { scan: 250 } });
    expect(f2.some((x) => x.id === `ppi-${scan.id}`)).toBe(false);
    const uses = imageUses({ chapters: [ch], images: [vec, scan], layout, size });
    expect(uses.find((u) => u.image === vec)).toMatchObject({ ppi: 0, need: 0, level: 'ok' });
  });
  it('SVG 含濾鏡會提醒列印時可能部分點陣化', () => {
    const risky = { ...vec, notes: ['含濾鏡效果（模糊、陰影等），列印 PDF 時這部分可能被點陣化'] };
    const f = checkInterior({ chapters: [ch], allChapters: [ch], images: [risky], layout, size, result: null });
    expect(f.find((x) => x.id === `raster-risk-${vec.id}`)?.severity).toBe('warning');
  });
});

describe('交印 PDF 圖片核對', () => {
  const png = { src: 'data:image/png;base64,AA', width: 1200, height: 800 };
  const svg = { src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AA"/></svg>'), width: 10, height: 10 };
  it('從頁面 HTML 統計預期圖片', () => {
    const e = expectedImages([`<img src="${png.src}"><img src="${svg.src}">`, `<div style="background:url('/plates/a.jpg')"></div>`, `<img src="${png.src}">`], [png, svg]);
    expect(e).toEqual({ rasters: [{ width: 1200, height: 800 }], extra: 2, vectors: 1 });
  });
  it('多出來對不上的點陣圖視為向量圖被點陣化', () => {
    const exp = { rasters: [{ width: 1200, height: 800 }], extra: 0, vectors: 2 };
    const ok = compareImages([{ width: 1200, height: 800, colorSpace: 'DeviceRGB', page: 3 }], exp);
    expect(ok).toMatchObject({ matched: 1, vectorsKept: true });
    const bad = compareImages([{ width: 1201, height: 799, colorSpace: 'DeviceRGB', page: 3 }, { width: 900, height: 900, colorSpace: 'DeviceRGB', page: 5 }], exp);
    expect(bad.vectorsKept).toBe(false);
    expect(bad.unexpected).toEqual([{ width: 900, height: 900, colorSpace: 'DeviceRGB', page: 5 }]);
  });
});

describe('審查修正', () => {
  it('SVG 內部 url() 帶引號或空白也保留，外部的照樣移除', () => {
    const r = sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"/><clipPath id="c"/></defs>
      <style>.a{fill:url( '#g' )} .b{fill:url("#g")}</style>
      <rect fill="url('#g')" clip-path="url( #c)" style="fill:url( &quot;#g&quot; );stroke:red"/>
      <rect fill="url( 'https://evil.example/x' )"/></svg>`)!;
    expect(r.svg).toContain(`fill="url('#g')"`);
    expect(r.svg).toContain('clip-path="url( #c)"');
    expect(r.svg).toContain('stroke:red');
    expect(r.svg).toContain('<style>');
    expect(r.svg).not.toContain('evil.example');
    expect(isSafeSvgDataUrl(svgDataUrl(r.svg))).toBe(true);
  });
  it('替換後還原：提醒與自動類型一起回來，存檔讀回也一樣', () => {
    const a = { ...createImage('a.svg', svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"/>'), 10, 10), kind: 'vector' as const, notes: ['含濾鏡效果（模糊、陰影等），列印 PDF 時這部分可能被點陣化'] };
    const b = createImage('b.png', 'data:image/png;base64,AA', 10, 10);
    const back = restoreImage(replaceImage(a, b, 1));
    expect(back.notes).toEqual(a.notes);
    const p = { ...createImage('p.png', 'data:image/png;base64,AA', 10, 10), kind: 'scan' as const, kindManual: true, autoKind: 'photo' as const };
    const replaced = replaceImage(p, { ...b, src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"/>'), kind: 'vector' }, 2);
    const parsed = parseInterior({ images: [replaced] }, 'tc', 1)!.images[0]!;
    const restored = restoreImage(parsed);
    expect(restored).toMatchObject({ kind: 'scan', kindManual: true, autoKind: 'photo' });
  });
});
