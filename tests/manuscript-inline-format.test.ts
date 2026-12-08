import { describe, expect, it } from 'vitest';
import { formatSpan, readFormatSpan, inlineFontFamilies } from '../src/interior/inlineFormat';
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
