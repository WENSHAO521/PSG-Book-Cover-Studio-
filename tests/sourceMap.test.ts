import { describe, expect, it } from 'vitest';
import { locateInPages, locateInSource, pageText } from '../src/interior/sourceMap';

const md = '# 第一章 转化链\n\n## 问题的提出\n\n国家治理现代化是一个长期过程[^1]，需要**制度能力**的持续转化。\n\n第二段从这里开始，讨论 GDP 与 2025 年的目标。\n\n[^1]: 注释。';

describe('預覽與稿件互相定位', () => {
  it('預覽上點到的字（標點已整理、注碼已移除）能找回原稿位置', () => {
    const at = locateInSource(md, '需要制度能力的持续转化。')!;
    expect(md.slice(at.offset, at.offset + 2)).toBe('需要');
  });

  it('標題帶自動編號時錯開幾個字再找', () => {
    const at = locateInSource(md, '一、问题的提出')!;
    expect(md.slice(at.offset, at.offset + 2)).toBe('问题');
  });

  it('點在段尾時改用前面的字', () => {
    const at = locateInSource(md, '。', '讨论 GDP 与 2025 年的目标')!;
    expect(md.slice(at.offset - 2, at.offset)).toBe('目标');
  });

  it('找不到時回傳 null', () => {
    expect(locateInSource(md, '完全不相干的一段文字')).toBeNull();
  });

  it('稿件游標所在的字排在哪一頁', () => {
    const pages = [
      { index: 4, html: '<p>国家治理现代化是一个长期过程<sup class="ip-fnref">1</sup>，需要</p>' },
      { index: 5, html: '<p>制度能力的持续转化。</p><p>第二段从这里开始，讨论 GDP 与 2025 年的目标。</p>' },
    ];
    expect(locateInPages(pages, md, md.indexOf('长期'))).toBe(4);
    expect(locateInPages(pages, md, md.indexOf('第二段'))).toBe(5);
    expect(locateInPages(pages, md, md.indexOf('的目标') + 3)).toBe(5);
  });

  it('頁面文字去掉注碼與標籤', () => {
    expect(pageText('<p>甲<sup class="ip-fnref">①</sup>乙&amp;丙</p>')).toBe('甲乙&丙');
  });
});

describe('long manuscript format-aware navigation', () => {
  it('ignores local format attributes without losing raw source offsets', () => {
    const md = '開頭文字<span data-psg-format="font=noto-serif-tc;size=14;color=#123456">公共治理的制度能力</span>結尾文字';
    const hit = locateInSource(md,'公共治理的制度能力結尾文字')!;
    expect(hit.offset).toBe(md.indexOf('公共治理'));
    const pages = [{index:1,html:'<p>開頭文字</p>'},{index:2,html:'<p>公共治理的制度能力結尾文字</p>'}];
    expect(locateInPages(pages,md,md.indexOf('data-psg-format'))).toBe(2);
  });
  it('chooses a nearby repeated paragraph on later pages', () => {
    const repeated = '公共治理制度能力研究與學術出版品質。';
    const md = Array.from({length:10},()=>repeated).join('\n\n');
    const pages = Array.from({length:10},(_,i)=>({index:i+1,html:'<p>'+repeated+'</p>'}));
    const caret = md.lastIndexOf(repeated);
    expect(locateInPages(pages,md,caret)).toBe(10);
    expect(locateInSource(md,repeated,'',caret)?.offset).toBe(caret);
  });
});

it('locates the final repeated paragraph in a 199,998-character source', () => {
  const repeated = '公共治理制度能力研究與學術出版品質。';
  const md = Array.from({length:10000},()=>repeated).join('\n\n');
  const pages = Array.from({length:1000},(_,i)=>({index:i+1,html:'<p>'+repeated.repeat(10)+'</p>'}));
  const caret = md.lastIndexOf(repeated);
  expect(md.length).toBeGreaterThan(100000);
  expect(locateInPages(pages,md,caret)).toBe(1000);
  expect(locateInSource(md,repeated,'',caret)?.offset).toBe(caret);
});
