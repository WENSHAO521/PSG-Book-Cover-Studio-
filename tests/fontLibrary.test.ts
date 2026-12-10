import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FONT_LIBRARY, familyOf, isFontId, libraryFont, libraryFontByFamily, licenseOk, parseInteriorSlots, parseSlotFont, searchLibrary, snapToWeights, variationSettings } from '../src/core/fontLibrary';
import { lazyIdsWithoutLoader } from '../src/core/fontLoader';
import { fontRecommendationRank, fontSuitability, preferredFontScript } from '../src/core/fontRecommendation';
import { parseFontStudioPrefs } from '../src/core/fontStudioPrefs';
import { TITLE_FONTS, libIdOf, typeFontOfLib, type TypeFont } from '../src/cover/engine/titleFonts';
import { FONT_FACES, cjkFamilies, isFontFace, latinOnlyFamily, parseFontFaces } from '../src/interior/fontFaces';
import { WORLD_SANS, WORLD_SERIF } from '../src/core/worldFonts';
import { parseCoverType } from '../src/cover/engine/coverType';
import { cleanEdit } from '../src/cover/engine/edits';
import { covers, embedding, setCustomFonts, type CustomFontMeta } from '../src/core/customFonts';
import { parseFont, readCmapRanges, sniffFormat } from '../src/core/fontParse';
import { checkFonts, fontUsages, missingCustomFonts, parseFontRefs } from '../src/core/fontChecks';
import { bookClass, bookVars } from '../src/interior/engine';
import { defaultInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { brotliDecompressSync as decompress } from 'node:zlib';

const root = process.cwd();
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');
const fontsCss = read('src/styles/fonts.css');
const ab = (f: string) => { const b = readFileSync(resolve(root, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

describe('統一出版字體庫：登錄表', () => {
  it('每個字族只登錄一次', () => {
    const fams = FONT_LIBRARY.map((f) => f.family);
    const ids = FONT_LIBRARY.map((f) => f.id);
    expect(new Set(fams).size).toBe(fams.length);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('封面書名字體、正文字體、多語言補字字族都在字體庫裡，字重一致', () => {
    for (const f of TITLE_FONTS) {
      if (!('family' in f)) continue;
      const lib = libraryFontByFamily(f.family);
      expect(lib, f.family).toBeDefined();
      for (const w of f.weights ?? []) expect(lib!.weights, `${f.family} ${w}`).toContain(w);
      expect(libIdOf(f.key as TypeFont)).toBe(lib!.id);
    }
    for (const f of FONT_FACES) expect(libraryFontByFamily(f.family), f.family).toBeDefined();
    for (const fam of [...WORLD_SERIF, ...WORLD_SANS]) expect(libraryFontByFamily(fam), fam).toBeDefined();
  });
  it('eager 字體的字重與 fonts.css 載入的完全相同；lazy 字體不進 fonts.css（首屏不多宣告任何 @font-face）', () => {
    const imported = new Map<string, Set<string>>();
    for (const m of fontsCss.matchAll(/@import '@fontsource\/([a-z0-9-]+)\/(\d+)(?:-italic)?\.css'/g)) {
      imported.set(m[1]!, (imported.get(m[1]!) ?? new Set()).add(m[2]!));
    }
    for (const f of FONT_LIBRARY) {
      if (f.load === 'lazy') {
        if (f.pkg) expect(fontsCss, f.id).not.toContain(f.pkg);
        expect(fontsCss).not.toContain(f.family);
        continue;
      }
      if (!f.pkg) continue;
      expect(imported.has(f.pkg), f.pkg).toBe(true);
      expect([...imported.get(f.pkg)!].map(Number).sort((a, b) => a - b), f.pkg).toEqual([...f.weights].sort((a, b) => a - b));
    }
  });
  it('lazy 字體都有載入器', () => {
    expect(lazyIdsWithoutLoader()).toEqual([]);
  });
  it('第一批七款都已登錄', () => {
    for (const id of ['chiron-sung-hk', 'chiron-hei-hk', 'iming', 'literata', 'crimson-pro', 'plex-sans-kr', 'amiri']) {
      const f = libraryFont(id);
      expect(f, id).toBeDefined();
      expect(f!.load).toBe('lazy');
    }
    expect(libraryFont('amiri')!.dir).toBe('rtl');
    expect(libraryFont('literata')!.axes?.map((a) => a.tag)).toEqual(['wght', 'opsz']);
  });
});

describe('Font Studio constrained entry compatibility', () => {
  it('every specialty title font round-trips through its shared library ID', () => {
    for (const f of TITLE_FONTS) {
      if (!('family' in f)) continue;
      const id = libIdOf(f.key as TypeFont);
      expect(id, f.key).toBeDefined();
      expect(typeFontOfLib(id!), f.key).toBe(f.key);
    }
  });
  it('every existing role-specific family remains valid and selectable', () => {
    for (const f of FONT_FACES) {
      const lib = libraryFontByFamily(f.family);
      expect(lib, f.family).toBeDefined();
      expect(lib!.fallbackOnly, f.family).not.toBe(true);
      expect(isFontFace(lib!.family, f.group), f.family).toBe(true);
      for (const role of f.roles) {
        const key = f.group === 'cjk' ? role : `${role}Latin`;
        expect(parseFontFaces({ [key]: lib!.family })).toEqual({ [key]: f.family });
      }
    }
  });
  it('independent role families and custom font references survive legacy parsing', () => {
    const faces = { serif: 'Chiron Sung HK Variable', serifLatin: 'EB Garamond', sans: 'custom:0123456789abcdef' };
    expect(parseFontFaces(faces)).toEqual(faces);
    const cover = { titleFont: 'chironsung', fonts: { subtitle: { font: 'literata', weight: 600, axes: { opsz: 24 } } } };
    expect(parseCoverType(cover)).toEqual(expect.objectContaining(cover));
  });
});

describe('授權', () => {
  it('每款字體庫字體都允許商用、網頁部署、再分發、子集化與 PDF 內嵌', () => {
    for (const f of FONT_LIBRARY) expect(licenseOk(f.license), f.id).toBe(true);
  });
  it('有改名義務的字體以新名稱上站（OFL 保留名稱、IPA 第 3 條）', () => {
    for (const f of FONT_LIBRARY) if (f.license.renamed) expect(f.family).toBe(f.license.renamed);
    const im = libraryFont('iming')!;
    expect(im.license.id).toBe('IPA-1.0');
    expect(im.family).not.toMatch(/I\.?Ming|一點明/i);
    const css = read('src/fonts/chuanming/chuanming.css');
    expect(css).not.toMatch(/font-family:\s*'[^']*(I\.?Ming|一點明)/i);
    expect(readdirSync(resolve(root, 'src/fonts/chuanming/qj-chuanming')).every((n) => !/i\.?ming/i.test(n))).toBe(true);
    expect(read('src/fonts/chuanming/IPA_Font_License_Agreement_v1.0.md')).toContain('IPA');
  });
});

describe('字檔大小（部署上傳限制）', () => {
  const big: string[] = [];
  const walk = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (n === 'source') continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(woff2?|ttf|otf)$/.test(n) && statSync(p).size > 1_000_000) big.push(p);
    }
  };
  it('src/fonts 裡上站的字檔都小於 1 MB', () => {
    walk(resolve(root, 'src/fonts'));
    expect(big).toEqual([]);
  });
  it('字體庫樣式表引用的 Fontsource 字檔都小於 1 MB', () => {
    for (const n of readdirSync(resolve(root, 'src/fonts/library'))) {
      const css = read(`src/fonts/library/${n}`);
      for (const m of css.matchAll(/url\('(@fontsource[^']+)'\)/g)) {
        expect(statSync(resolve(root, 'node_modules', m[1]!)).size, m[1]).toBeLessThanOrEqual(1_000_000);
      }
    }
  });
  it('中文字體不宣告斜體；西文字體有 QJ Latin 西文限定版', () => {
    expect(read('src/fonts/library/chiron-sung-hk.css')).not.toMatch(/font-style:\s*italic/);
    expect(read('src/fonts/library/literata.css')).toContain("font-family: 'QJ Latin Literata Variable'");
    expect(read('src/fonts/library/crimson-pro.css')).toContain("font-family: 'QJ Latin Crimson Pro Variable'");
  });
});

describe('元素字體設定', () => {
  it('只收字體庫或自訂字體 ID', () => {
    expect(parseSlotFont({ font: 'literata', weight: 650, axes: { opsz: 24, bad: 1, wght: 3 } })).toEqual({ font: 'literata', weight: 650, axes: { opsz: 24, wght: 3 } });
    expect(parseSlotFont({ font: 'Comic Sans' })).toBeUndefined();
    expect(parseSlotFont({ font: 'custom:0123456789abcdef' })).toEqual({ font: 'custom:0123456789abcdef' });
    expect(isFontId('custom:xyz')).toBe(false);
  });
  it('封面樣式表的 fonts 讀寫', () => {
    const t = parseCoverType({ titleFont: 'chironsung', fonts: { subtitle: { font: 'literata' }, role: { font: 'nope' }, spine: { font: 'iming' } } });
    expect(t?.titleFont).toBe('chironsung');
    expect(t?.fonts).toEqual({ subtitle: { font: 'literata' }, spine: { font: 'iming' } });
  });
  it('專業編輯的元素字體可選字體庫字體', () => {
    expect(cleanEdit({ font: 'amiri' })?.font).toBe('amiri');
    expect(cleanEdit({ font: 'kai' })?.font).toBe('kai');
    expect(cleanEdit({ font: 'Arial' })).toBeUndefined();
  });
  it('扉頁、版權頁字體', () => {
    expect(parseInteriorSlots({ titlePage: { font: 'chiron-sung-hk', weight: 300 }, colophon: { font: 'x' } })).toEqual({ titlePage: { font: 'chiron-sung-hk', weight: 300 } });
  });
  it('實際字重：靜態字型吸附到實有字重，可變字體在軸範圍內取整百', () => {
    expect(snapToWeights(700, [400])).toBe(400);
    expect(snapToWeights(650, [400, 700])).toBe(700);
    expect(snapToWeights(950, [], { tag: 'wght', name: '', min: 200, max: 900, default: 400 })).toBe(900);
    expect(variationSettings({ opsz: 100, wght: 500 }, libraryFont('literata')!.axes)).toBe('"opsz" 72');
  });
  it('書名字體目錄與字體庫互通', () => {
    expect(typeFontOfLib('chiron-hei-hk')).toBe('chironhei');
    expect(typeFontOfLib('noto-sans-tc')).toBeUndefined();
  });
});

describe('正文字體', () => {
  const layout = { ...defaultInterior('tc').layout };
  it('新字體可選為正文字族，並帶西文限定版', () => {
    expect(isFontFace('Chiron Sung HK Variable', 'cjk')).toBe(true);
    expect(isFontFace('Literata Variable', 'latin')).toBe(true);
    expect(isFontFace('Literata Variable', 'cjk')).toBe(false);
    expect(isFontFace('Cactus Classical Serif', 'cjk')).toBe(true);
    expect(isFontFace('Noto Sans Syriac')).toBe(false);
    expect(latinOnlyFamily('serif', { fontFaces: { serifLatin: 'Literata Variable' } })).toBe('QJ Latin Literata Variable');
    expect(latinOnlyFamily('serif', { fontFaces: { serifLatin: 'Cormorant Garamond' } })).toBe('Cormorant Garamond');
  });
  it('自訂字體 ID 換成它的字族名', () => {
    const l = { ...layout, fontFaces: { serif: 'custom:0123456789abcdef' } };
    expect(cjkFamilies('serif', l)[0]).toBe('PSG Custom 0123456789abcdef');
    expect(parseFontFaces({ serif: 'custom:0123456789abcdef', sans: 'Bogus' })).toEqual({ serif: 'custom:0123456789abcdef' });
  });
  it('扉頁、版權頁獨立字體寫成 CSS 變數與 class', () => {
    const l = { ...layout, fontSlots: { titlePage: { font: 'iming' }, colophon: { font: 'chiron-hei-hk', weight: 350 } } };
    const v = bookVars(l, { width: 170, height: 240 });
    expect(v['--f-titlepage']).toMatch(/^"QJ Chuanming", /);
    expect(v['--f-colophon']).toMatch(/^"Chiron Hei HK Variable", /);
    expect(v['--fw-colophon']).toBe('400');
    expect(bookClass(l)).toContain('has-f-titlepage');
    expect(bookClass(l)).toContain('has-fw-colophon');
    expect(bookClass(layout)).not.toContain('has-f-');
    expect(familyOf('iming')).toBe('QJ Chuanming');
  });
});

describe('自訂字體：讀取字型資訊', () => {
  it('WOFF2（Brotli）：可變字體的名稱、軸、字重與覆蓋範圍', async () => {
    const buf = ab('node_modules/@fontsource-variable/literata/files/literata-latin-opsz-normal.woff2');
    expect(sniffFormat(buf)).toBe('woff2');
    const m = await parseFont(buf, { brotli: (d) => decompress(d) });
    expect(m.family).toMatch(/Literata/);
    expect(m.axes?.map((a) => a.tag).sort()).toEqual(['opsz', 'wght']);
    expect(m.weights[0]).toBe(200);
    expect(m.weights[m.weights.length - 1]).toBe(900);
    expect(covers(m.ranges, 'A'.codePointAt(0)!)).toBe(true);
    expect(covers(m.ranges, '中'.codePointAt(0)!)).toBe(false);
    expect(m.coverage['西文']![0]).toBeGreaterThan(50);
    expect(m.copyright).toMatch(/Literata/);
  });
  it('WOFF（zlib）：靜態字型的字重、阿拉伯文覆蓋', async () => {
    const buf = ab('node_modules/@fontsource/amiri/files/amiri-arabic-700-normal.woff');
    expect(sniffFormat(buf)).toBe('woff');
    const m = await parseFont(buf);
    expect(m.family).toBe('Amiri');
    expect(m.weights).toEqual([700]);
    expect(m.axes).toBeUndefined();
    expect(m.coverage['阿拉伯文']![0]).toBeGreaterThan(20);
    expect(embedding(m.fsType).restricted).toBe(false);
  });
  it('不是字型檔就拒絕', async () => {
    await expect(parseFont(new TextEncoder().encode('hello world!!').buffer)).rejects.toThrow(/字型/);
  });
  it('cmap 格式 4：區段合併', () => {
    // 一個只有 U+0041–0043 的格式 4 子表
    const seg = [[0x41, 0x43], [0xffff, 0xffff]];
    const n = seg.length;
    const sub = new DataView(new ArrayBuffer(16 + n * 8));
    sub.setUint16(0, 4); sub.setUint16(6, n * 2);
    seg.forEach(([a, b], i) => { sub.setUint16(14 + i * 2, b!); sub.setUint16(16 + n * 2 + i * 2, a!); sub.setUint16(16 + n * 4 + i * 2, 1); });
    const cmap = new Uint8Array(12 + sub.byteLength);
    const v = new DataView(cmap.buffer);
    v.setUint16(2, 1); v.setUint16(4, 3); v.setUint16(6, 1); v.setUint32(8, 12);
    cmap.set(new Uint8Array(sub.buffer), 12);
    expect(readCmapRanges(cmap)).toEqual([[0x41, 0x43]]);
  });
  it('fsType 受限時不可內嵌', () => {
    expect(embedding(2).restricted).toBe(true);
    expect(embedding(8).restricted).toBe(false);
  });
});

describe('書稿字體檢查', () => {
  const meta = (id: string, over: Partial<CustomFontMeta> = {}): CustomFontMeta => ({ id, name: '自家明體', family: 'House Ming', format: 'otf', bytes: 1, weights: [400], base: 'serif', fsType: 0, ranges: [[0x20, 0x7e]], glyphs: 1, coverage: {}, importedAt: 1, ...over });
  it('缺少的自訂字體列為錯誤，不靜默換字', () => {
    setCustomFonts([]);
    const p = createProject('blank');
    p.style.coverType = { fonts: { author: { font: 'custom:00000000000000aa' } } };
    p.style.fontRefs = parseFontRefs({ 'custom:00000000000000aa': { name: '自家明體' } });
    expect(fontUsages(p).map((u) => u.where)).toContain('封面．主作者姓名');
    expect(missingCustomFonts(p)).toEqual([{ id: 'custom:00000000000000aa', name: '自家明體', where: ['封面．主作者姓名'] }]);
    const f = checkFonts(p).find((x) => x.id.startsWith('font-missing-'));
    expect(f?.severity).toBe('error');
    setCustomFonts([meta('custom:00000000000000aa')]);
    expect(missingCustomFonts(p)).toEqual([]);
    expect(checkFonts(p).find((x) => x.id.startsWith('font-license-custom'))?.severity).toBe('warning');
    setCustomFonts([meta('custom:00000000000000aa', { fsType: 2, licenseConfirmed: true })]);
    expect(checkFonts(p).find((x) => x.id.startsWith('font-embed-'))?.severity).toBe('error');
    setCustomFonts([]);
  });
  it('繁體書用了只有簡體字形的書法字會警告', () => {
    const p = createProject('blank');
    p.style.script = 'tc';
    if (p.interior) p.interior.layout.language = 'zh-Hant';
    p.style.coverType = { fonts: { spine: { font: 'zhimang' } } };
    expect(checkFonts(p).some((x) => x.id.startsWith('font-script-zhimang'))).toBe(true);
  });
  it('字體庫字體授權通過', () => {
    const p = createProject('blank');
    p.style.coverType = { titleFont: 'chironsung' };
    expect(checkFonts(p).find((x) => x.id === 'font-license')?.severity).toBe('pass');
  });
});

describe('字體瀏覽器篩選', () => {
  it('分類、文字、用途、搜尋與收藏', () => {
    expect(searchLibrary({ category: 'calli' }).every((f) => f.category === 'calli')).toBe(true);
    expect(searchLibrary({ script: 'arabic' }).map((f) => f.id)).toContain('amiri');
    expect(searchLibrary({ use: 'body' }).some((f) => f.uses.includes('body') === false)).toBe(false);
    expect(searchLibrary({ use: 'body' }).map((f) => f.id)).not.toContain('masa');
    expect(searchLibrary({ text: '昭源' }).map((f) => f.id).sort()).toEqual(['chiron-hei-hk', 'chiron-sung-hk']);
    expect(searchLibrary({ category: 'favorites', favorites: new Set(['literata']) }).map((f) => f.id)).toEqual(['literata']);
    expect(searchLibrary({}).some((f) => f.fallbackOnly)).toBe(false);
  });
});

describe('language-aware font recommendations',()=>{
  it('prefers traditional or simplified registry variants without treating overlapping coverage as regional proof',()=>{
    const tc=libraryFont('noto-serif-tc')!,sc=libraryFont('noto-serif-sc')!,jp=libraryFont('noto-serif-jp')!;
    expect(fontSuitability(tc,'hant')).toBe('preferred');
    expect(fontSuitability(sc,'hant')).toBe('covered');
    expect(fontSuitability(jp,'hant')).toBe('other');
    expect(fontRecommendationRank(tc,'hant','body')).toBeLessThan(fontRecommendationRank(sc,'hant','body'));
    expect(fontRecommendationRank(sc,'hans','body')).toBeLessThan(fontRecommendationRank(tc,'hans','body'));
    expect(fontSuitability(undefined,'hant')).toBe('unknown');
  });
  it('uses supported script categories and does not infer coverage for unmapped languages',()=>{
    expect(preferredFontScript('ja')).toBe('ja');
    expect(preferredFontScript('ko')).toBe('ko');
    expect(preferredFontScript('en')).toBe('latin');
    expect(preferredFontScript('ar')).toBe('arabic');
    expect(preferredFontScript('ru')).toBeUndefined();
  });
});

describe('expanded self-hosted publishing choices',()=>{
  const added=['noto-serif-devanagari','noto-sans-devanagari','noto-sans-bengali','noto-sans-tamil','noto-sans-malayalam','noto-sans-khmer','noto-sans-myanmar','noto-serif-tibetan'];
  it('exposes exactly these existing resources as selectable and licensed without changing their IDs',()=>{
    for(const id of added){
      const font=libraryFont(id)!;
      expect(searchLibrary({use:'body'}).some(f=>f.id===id)).toBe(true);
      expect(font.fallbackOnly).toBe(false);
      expect(font.license.id).toBe('OFL-1.1');
      for(const weight of font.weights)expect(fontsCss).toContain('@fontsource/'+font.pkg+'/'+weight+'.css');
      expect(parseSlotFont({font:id})?.font).toBe(id);
    }
    expect(libraryFont('noto-sans-math')?.fallbackOnly).toBe(true);
    expect(libraryFont('noto-sans-symbols-2')?.fallbackOnly).toBe(true);
  });
  it('distinguishes individual scripts and preserves broad filter groups',()=>{
    expect(preferredFontScript('hi')).toBe('deva');
    expect(preferredFontScript('km')).toBe('khmr');
    expect(preferredFontScript('my')).toBe('mymr');
    expect(preferredFontScript('bo')).toBe('tibt');
    expect(searchLibrary({script:'indic'}).map(f=>f.id)).toContain('noto-sans-bengali');
    expect(fontSuitability(libraryFont('noto-sans-bengali'),'deva')).toBe('other');
  });
});
describe('font studio preferences',()=>{
  it('validates UI settings and strips document data',()=>{
    expect(parseFontStudioPrefs({view:'compare',density:'bad',compareSize:999,compareWeight:123,compareVertical:'yes',sample:'private',candidate:'foo'})).toEqual({view:'grid',density:'standard',compareSize:72,compareWeight:400,compareVertical:false});
    expect(parseFontStudioPrefs({view:'list',density:'large',fullPreview:false,compareSize:42,compareWeight:700,compareVertical:true})).toEqual({view:'list',density:'large',fullPreview:false,compareSize:42,compareWeight:700,compareVertical:true});
  });
});
