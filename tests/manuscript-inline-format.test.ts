import { describe, expect, it } from 'vitest';
import { formatSpan, readFormatSpan, inlineFontFamilies, formatSelection } from '../src/interior/inlineFormat';
import { parseInline, runsText } from '../src/interior/markdown';
import { runsHTML, sliceRuns } from '../src/interior/render';
import { xhtmlFix } from '../src/interior/epub';

describe('manuscript inline formats', () => {
  it('preserves text, flags and nested styles through slicing and publication HTML', () => {
    const source = formatSpan('中文 English 한국어 日本語', {font:'noto-serif-tc',size:14,color:'#9b2335',underline:true,strike:true});
    const runs = parseInline('前' + source + '後');
    expect(runsText(runs)).toBe('前中文 English 한국어 日本語後');
    expect(runs[1]).toMatchObject({font:'noto-serif-tc',size:14,color:'#9b2335',underline:true,strike:true});
    expect(inlineFontFamilies(source)).toEqual(['Noto Serif TC']);
    const html = runsHTML(sliceRuns(runs, 1, 3));
    expect(html).toContain('font-size:14pt');
    expect(html).toContain('color:#9b2335');
    expect(html).toContain('Noto Serif TC');
    expect(html).toContain('<s><u>中文</u></s>');
    expect(xhtmlFix(html)).toBe(html);
  });
  it('keeps nested format and original Markdown emphasis', () => {
    const text = formatSpan('**文字**' + formatSpan('字', {color:'#123456'}), {size:12});
    expect(readFormatSpan(text)?.length).toBe(text.length);
    expect(parseInline(text)).toEqual([{t:'文字',b:true,size:12},{t:'字',size:12,color:'#123456'}]);
  });
  it('rejects unknown font ids and injected CSS', () => {
    expect(formatSpan('文字', {font:'bad;position=absolute',color:'red',size:99})).toBe('文字');
    expect(readFormatSpan('<span data-psg-format="color=red">文字</span>')).toBeUndefined();
  });
});

describe('multi-line format source transactions', () => {
  it('preserves paragraph boundaries, whitespace and unselected text', () => {
    const s = '前綴甲  \n\n  乙後綴';
    const a = formatSelection(s, 2, s.length - 2, 'span', {color:'#123456'})!;
    expect(a.text).toBe('前綴' + formatSpan('甲',{color:'#123456'}) + '  \n\n  ' + formatSpan('乙',{color:'#123456'}) + '後綴');
    const b = formatSelection(a.text,a.start,a.end,'clear')!;
    expect(b.text).toBe(s);
  });
  it('does not modify a partial markup selection, code or structure', () => {
    for (const s of ['# 標題','正文 [^1]','|甲|乙|','\x60\x60\x60\n正文\n\x60\x60\x60']) {
      const start = s.indexOf('正文') >= 0 ? s.indexOf('正文') : 0;
      expect(formatSelection(s,start,s.length,'span',{size:14})).toBeUndefined();
    }
  });
});

describe('adjacent format ranges', () => {
  it('applies a format beside other formatted text and clears mixed complete wrappers', () => {
    const original = '**甲**乙丙';
    const a = formatSelection(original,5,6,'span',{size:14})!;
    expect(a.text).toBe('**甲**' + formatSpan('乙',{size:14}) + '丙');
    const b = formatSelection(a.text,0,a.text.length,'clear')!;
    expect(b.text).toBe('甲乙丙');
  });
  it('renders Markdown strike and preserves nested emphasis', () => {
    expect(parseInline('~~刪除~~')).toEqual([{t:'刪除',strike:true}]);
    const a = formatSelection('**甲**',0,5,'italic')!;
    expect(parseInline(a.text)).toEqual([{t:'甲',b:true,i:true}]);
  });
});

describe('Codex regression: literal source punctuation and balanced emphasis', () => {
  it('does not remove intraword underscores or literal whitespace delimiters', () => {
    for (const s of ['a_b_c','literal ^two words^','literal ~two words~','a_b_']) {
      expect(runsText(parseInline(s))).toBe(s);
      expect(formatSelection(s,0,s.length,'clear')).toBeUndefined();
    }
    expect(formatSelection('a_b_c',1,4,'clear')).toBeUndefined();
  });
  it('clears valid delimiters using publication parser rules', () => {
    for (const s of ['_word_','**word**','^2^','~2~','~~word~~']) {
      const result = formatSelection(s,0,s.length,'clear')!;
      expect(result.text).toBe(runsText(parseInline(s)));
    }
  });
  it('preserves nested same-name HTML emphasis and inline font flags', () => {
    const s = '*one* two';
    const first = formatSelection(s,0,5,'bold')!;
    const second = formatSelection(first.text,0,first.text.length,'bold')!;
    expect(parseInline(second.text)).toEqual([{t:'one',b:true,i:true},{t:' two',b:true}]);
    const colored = formatSpan('one',{color:'#123456',font:'noto-serif-tc'});
    const nested = '<b><b>'+colored+'</b> two</b>';
    expect(parseInline(nested)).toEqual([{t:'one',b:true,color:'#123456',font:'noto-serif-tc'},{t:' two',b:true}]);
    expect(formatSelection(nested,0,nested.length,'clear')?.text).toBe('one two');
  });
});
