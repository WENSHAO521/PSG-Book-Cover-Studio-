import { describe, expect, it } from 'vitest';
import { fillPageRefs, resolveRefs } from '../src/interior/engine';
import { hyphenSpans, pageRefHTML } from '../src/interior/render';

describe('頁碼交叉引用 [@名稱:頁]', () => {
  const anchors = new Map([['地圖', '圖 2-1']]);

  it('排版時換成三位數寬的佔位，[@名稱] 照舊換成編號', () => {
    const md = resolveRefs('見[@地圖]，第 [@地圖:頁] 頁', anchors);
    expect(md.startsWith('見圖 2-1，第 ')).toBe(true);
    expect(pageRefHTML(md)).toContain('<span class="ip-pref" data-ref="地圖">000</span>');
  });

  it('EPUB 沒有頁碼時改印編號；找不到的錨點記下並印 ??', () => {
    expect(resolveRefs('[@地圖:page]', anchors, [], false)).toBe('圖 2-1');
    const missing: string[] = [];
    expect(resolveRefs('[@沒有:頁]', anchors, missing)).toBe('??沒有');
    expect(missing).toEqual(['沒有']);
  });

  it('錨點名稱本身有冒號時照舊當編號引用', () => {
    expect(resolveRefs('[@eq:能量]', new Map([['eq:能量', '式（2.1）']]))).toBe('式（2.1）');
  });

  it('分頁後填入錨點所在頁的頁碼', () => {
    const ref = pageRefHTML(resolveRefs('第 [@地圖:頁] 頁', anchors));
    const pages = [
      { folio: '1', frames: [[`<p>${ref}</p>`]], notes: [] },
      { folio: '2', frames: [['<figure class="ip-fig" id="地圖"></figure>']], notes: [] },
    ];
    const [vol] = fillPageRefs([{ pages }]);
    expect(vol!.pages[0]!.frames[0]![0]).toContain('data-ref="地圖">2</span>');
    expect(pages[0]!.frames[0]![0]).toContain('>000<');
  });
});

describe('英文斷字', () => {
  it('七個字母以上的英文詞標上 lang="en"，標籤與短詞不動', () => {
    expect(hyphenSpans('制度供給（<span class="ip-pa">institutional capacity</span>）')).toBe(
      '制度供給（<span class="ip-pa"><span class="ip-en" lang="en">institutional</span> <span class="ip-en" lang="en">capacity</span></span>）');
    expect(hyphenSpans('short words only')).toBe('short words only');
  });
});
