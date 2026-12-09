import { describe, expect, it } from 'vitest';
import { formatSpan, readFormatSpan, inlineFontFamilies } from '../src/interior/inlineFormat';
import { fontSelectionPreview, formatSelection, publicationFontSample } from '../src/interior/manuscriptFormat';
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

describe('Codex second review: boundary and nested-format safety', () => {
  it('preserves adjacent Markdown emphasis when applying italic or bold', () => {
    for (const [s,start,end] of [['one*two*',0,3],['*one*two',5,8],['one**two**',0,3],['**one**two',7,10]] as const) {
      for (const kind of ['italic','bold'] as const) {
        const edit = formatSelection(s,start,end,kind)!;
        expect(edit).toBeDefined();
        expect(runsText(parseInline(edit.text))).toBe(runsText(parseInline(s)));
      }
    }
  });
  it('rejects clearing or toggling off wrappers that expose block syntax', () => {
    for (const s of ['**1. Introduction**','<b># Heading</b>','**---**','**===**','**- item**','**> quotation**','previous\n**---**']) {
      const start = s.lastIndexOf('\n')+1;
      expect(formatSelection(s,start,s.length,'clear')).toBeUndefined();
      expect(formatSelection(s,start,s.length,'bold')).toBeUndefined();
    }
  });
  it('overrides nested properties and preserves unrelated flags', () => {
    const red = formatSpan('word',{color:'#ff0000',size:14,underline:true});
    const bold = '<b>'+red+'</b>';
    const blue = formatSelection(bold,0,bold.length,'span',{color:'#0000ff'})!;
    expect(parseInline(blue.text)).toEqual([{t:'word',b:true,color:'#0000ff',size:14,underline:true}]);
    const resized = formatSelection(blue.text,0,blue.text.length,'span',{size:18})!;
    expect(parseInline(resized.text)).toEqual([{t:'word',b:true,color:'#0000ff',size:18,underline:true}]);
    const clearUnderline = formatSelection(resized.text,0,resized.text.length,'span',{underline:true})!;
    expect(parseInline(clearUnderline.text)).toEqual([{t:'word',b:true,color:'#0000ff',size:18}]);
  });
  it('toggles mixed nested underline/strike uniformly without touching unselected text', () => {
    const s = '<u>甲</u>~~乙~~丙';
    const underline = formatSelection(s,0,s.length,'span',{underline:true})!;
    expect(parseInline(underline.text).every(r=>r.underline)).toBe(true);
    const off = formatSelection(underline.text,0,underline.text.length,'span',{underline:true})!;
    expect(parseInline(off.text).some(r=>r.underline)).toBe(false);
    expect(parseInline(off.text).find(r=>r.t==='乙')?.strike).toBe(true);
    const strike = formatSelection(off.text,0,off.text.length,'span',{strike:true})!;
    expect(parseInline(strike.text).every(r=>r.strike)).toBe(true);
    const clearStrike = formatSelection(strike.text,0,strike.text.length,'span',{strike:true})!;
    expect(parseInline(clearStrike.text)).toEqual([{t:'甲乙丙'}]);
  });
});

describe('unified emphasis switch regression (PR #132 follow-up)', () => {
  const switches = [
    {kind:'bold',flag:'b',format:{}},
    {kind:'italic',flag:'i',format:{}},
    {kind:'sup',flag:'sup',format:{}},
    {kind:'sub',flag:'sub',format:{}},
    {kind:'span',flag:'underline',format:{underline:true}},
    {kind:'span',flag:'strike',format:{strike:true}},
  ] as const;
  const properties = [{color:'#ff0000'},{size:18},{font:'noto-serif-tc'}] as const;
  const apply = (s:string,kind: Parameters<typeof formatSelection>[3],format: Parameters<typeof formatSelection>[4] = {}) => {
    const edit = formatSelection(s,0,s.length,kind,format);
    expect(edit, 'format transaction: '+kind+' '+s).toBeDefined();
    return edit!.text;
  };
  for (const sw of switches) {
    for (const property of properties) {
      it('toggles '+sw.flag+' through '+Object.keys(property)[0], () => {
        const on = apply('word',sw.kind,sw.format);
        const decorated = apply(on,'span',property);
        const off = apply(decorated,sw.kind,sw.format);
        expect(parseInline(off)).toEqual([{t:'word',...property}]);
        expect(parseInline(apply(off,sw.kind,sw.format))).toEqual([{t:'word',...property,[sw.flag]:true}]);
      });
    }
    for (const other of switches) {
      if (sw.flag === other.flag || (sw.flag === 'sup' && other.flag === 'sub') || (sw.flag === 'sub' && other.flag === 'sup')) continue;
      it('removes '+sw.flag+' but keeps '+other.flag, () => {
        let s = apply('word',sw.kind,sw.format);
        s = apply(s,other.kind,other.format);
        s = apply(s,'span',{color:'#123456',font:'noto-serif-tc',size:14});
        s = apply(s,sw.kind,sw.format);
        expect(parseInline(s)).toEqual([{t:'word',[other.flag]:true,color:'#123456',font:'noto-serif-tc',size:14}]);
      });
    }
    it('normalizes mixed selections across paragraphs: '+sw.flag, () => {
      const first = apply('alpha',sw.kind,sw.format);
      const mixed = first+'\n\nbeta';
      const on = apply(mixed,sw.kind,sw.format);
      for (const line of on.split('\n').filter(Boolean)) expect(parseInline(line).every(r=>r[sw.flag])).toBe(true);
      const off = apply(on,sw.kind,sw.format);
      expect(off).toBe('alpha\n\nbeta');
    });
  }
  it('switches superscript and subscript without retaining the opposing flag', () => {
    const sup = apply('word','sup');
    const sub = apply(sup,'sub');
    expect(parseInline(sub)).toEqual([{t:'word',sub:true}]);
    expect(parseInline(apply(sub,'sup'))).toEqual([{t:'word',sup:true}]);
  });
  it('removes repeated same-name wrappers and avoids newly adjacent delimiters', () => {
    const s = '<b><strong><i>one</i></strong></b>**<i>two</i>**';
    const off = apply(s,'bold');
    expect(parseInline(off)).toEqual([{t:'onetwo',i:true}]);
  });
});

describe('font proof follows publication semantics without modifying source',()=>{
  it('rejects section comments, partial wrappers, code and mixed structural selection',()=>{
    for(const s of ['<!-- section: original-work 王亞南原著 -->','# 章節','~~~\n正文\n~~~','---\ntitle: 書名\n---','正文\n<!-- section: original-work -->','正文 [^1]']){
      expect(fontSelectionPreview(s,0,s.length),s).toBeUndefined();
    }
    expect(fontSelectionPreview('**正文**',2,4)).toBeUndefined();
  });
  it('extracts visible complete formatted words and retains valid existing font selections',()=>{
    const s=formatSpan('**原著**正文',{font:'noto-serif-tc',size:14});
    expect(fontSelectionPreview(s,0,s.length)).toBe('原著正文');
    expect(fontSelectionPreview('前綴正文後綴',2,4)).toBe('正文');
  });
  it('takes published paragraph text, not section comments or inline markers',()=>{
    const md='# 序言\n\n<!-- section: original-work 王亞南原著 -->\n\n**社會經濟結構**及歷史發展。';
    expect(publicationFontSample([{md}])).toBe('社會經濟結構及歷史發展。');
    expect(publicationFontSample([{md:'# 序言\n\n<!-- section: original-work -->'}],'試看')).toBe('試看');
  });
});
