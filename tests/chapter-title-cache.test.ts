import { describe, expect, it } from 'vitest';
import { chapterTitleText, parseChapter } from '../src/interior/markdown';

describe('chapterTitleText', () => {
  it('與整章解析得到的章名相同', () => {
    for (const md of ['# 第一章 緒論\n\n正文。', '前言文字\n\n# **加粗**章名 {#ch1}\n\n正文', '沒有章名的稿件', '']) {
      expect(chapterTitleText(md)).toBe(parseChapter(md).titleText);
    }
  });

  it('同一份原稿重複取用時結果不變，改稿後跟著更新', () => {
    const md = '# 原章名\n\n' + '正文。'.repeat(1000);
    expect(chapterTitleText(md)).toBe('原章名');
    expect(chapterTitleText(md)).toBe('原章名');
    expect(chapterTitleText(md.replace('原章名', '新章名'))).toBe('新章名');
  });
});
