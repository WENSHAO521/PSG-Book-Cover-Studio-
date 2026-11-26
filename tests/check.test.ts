import { describe, expect, it } from 'vitest';
import { checkInterior, figureRefs } from '../src/interior/check';
import { proofread } from '../src/interior/proof';
import { createChapter, layoutFor, createImage } from '../src/core/interior';
import { DEFAULT_INTERIOR_TEMPLATE } from '../src/interior/templates';
import { parseChapter } from '../src/interior/markdown';
import { checkTypesetPages } from '../src/core/preflight';
import { createProject } from '../src/core/project';

describe('內文印前檢查', () => {
  const layout = layoutFor(DEFAULT_INTERIOR_TEMPLATE, 'tc');
  const size = { width: 170, height: 240 };
  it('找出缺圖、低解析度與沒用到的圖片', () => {
    const ch = createChapter('# 第一章\n\n![圖說](a.png)\n\n![](missing.png){width=50%}\n', 0);
    const small = createImage('a.png', 'data:image/png;base64,AA', 600, 400);
    const extra = createImage('extra.png', 'data:image/png;base64,AA', 3000, 2000);
    const f = checkInterior({ chapters: [ch], allChapters: [ch], images: [small, extra], layout, size, result: null });
    expect(f.find((x) => x.title.startsWith('缺圖'))?.severity).toBe('error');
    expect(f.find((x) => x.id.startsWith('ppi-'))?.title).toMatch(/a\.png 約 \d+ ppi/);
    expect(f.find((x) => x.id === 'unused')?.title).toContain('1 張');
  });
  it('讀出圖片寬度百分比', () => {
    expect(figureRefs('![x](b.jpg "說明"){width=60%}')).toEqual([{ src: 'b.jpg', width: 60 }]);
  });
});

describe('校對', () => {
  const ch = (md: string) => [{ id: 'c1', md, title: '' }];
  it('繁體稿裡的簡體字', () => {
    const h = proofread(ch('這是一个測試，这裡有问題。'), 'tc');
    expect(h.filter((x) => x.kind === 'script').map((x) => x.title)).toEqual(['簡體字「个」', '簡體字「这」', '簡體字「问」']);
  });
  it('異體字混用、標點不成對、誤疊字', () => {
    const h = proofread(ch('這裏與那裡。他說「好。我們的的書（上'), 'tc');
    expect(h.some((x) => x.kind === 'variant' && x.title.includes('裏'))).toBe(true);
    expect(h.filter((x) => x.kind === 'pair').map((x) => x.title)).toEqual(['「」 不成對', '（） 不成對']);
    const rep = h.find((x) => x.kind === 'repeat')!;
    expect(rep.title).toBe('重複「的的」');
    expect('這裏與那裡。他說「好。我們的的書（上'.slice(rep.offset, rep.offset + rep.length)).toBe('的的');
  });
  it('連結網址與程式碼不檢查', () => {
    expect(proofread(ch('見[網站](http://x.cn/这个)與`这个`。'), 'tc')).toEqual([]);
  });
});

describe('圖片替代文字', () => {
  it('有圖說時取方括號文字', () => {
    const b = parseChapter('# 章\n\n![地圖顯示三條河流](map.png "圖說：河流")').blocks.find((x) => x.type === 'figure');
    expect(b && b.type === 'figure' && b.alt).toBe('地圖顯示三條河流');
  });
});

describe('書脊跟內文頁數', () => {
  it('頁數差很多時報錯', () => {
    const spec = { ...createProject('sample').volumes[0]!.spec, pages: 200, spine: 20, paperThickness: 0.1, bindingAllowance: 0 };
    expect(checkTypesetPages(spec, 199, 'print')).toBeNull();
    expect(checkTypesetPages(spec, 260, 'print')?.severity).toBe('error');
    expect(checkTypesetPages(spec, 204, 'print')?.severity).toBe('warning');
  });
});
