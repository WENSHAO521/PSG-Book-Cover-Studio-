import { plainSetPrice, resolvePricing } from './bookset';
import { volumePrintSpec } from './colophon';
import { caseDims, effectiveSpec, hardcoverOf } from './hardcover';
import { geometry } from './geometry';
import { paperGroupOf, paperOf } from './papers';
import { authorNames, fullTitle, volumeName } from './project';
import type { Project, Spec } from './types';

/** 一帖的頁數：16 開一帖 16 頁，32 開一帖 32 頁；其他開數以 16 頁計。 */
export const signaturePages = (sheetsPerSheet: number) => (sheetsPerSheet === 8 || sheetsPerSheet === 32 ? sheetsPerSheet : 16);

/** 頁數湊成整帖還差幾頁空白。 */
export function signatureFill(pages: number, sheetsPerSheet: number, signatureOverride?: number): { signature: number; signatures: number; blanks: number } {
  const signature = signatureOverride ?? signaturePages(sheetsPerSheet);
  const signatures = pages > 0 ? Math.ceil(pages / signature) : 0;
  return { signature, signatures, blanks: signatures * signature - Math.max(0, pages) };
}

/** 規格單上的內文用紙：紙名，括號註明地區、克重與每張厚度，方便各地印廠對照。 */
export const paperLabel = (spec: Spec) => {
  const p = paperOf(spec);
  if (!p) return `每張厚 ${spec.paperThickness} mm 的紙`;
  // 厚度寫書稿實際用來算書脊的值（紙種數據更正前的舊書稿也照實寫）
  return `${p.label}（${paperGroupOf(p.id)?.label ?? ''}，約 ${p.gsm} g/m²，每張約 ${spec.paperThickness} mm）`;
};

const BLANK = '＿＿＿＿＿＿';

/** 給印廠的印製規格單（純文字，可貼進郵件或另存）。空白欄由使用者補上。 */
export function specSheet(p: Project, today = new Date()): string {
  const c = p.content;
  const lines: string[] = [];
  const add = (k: string, v: string) => lines.push(`${k}：${v || BLANK}`);
  lines.push('印製規格單', '');
  add('書名', fullTitle(c) || p.name);
  if (c.subtitle.trim()) add('副書名', c.subtitle.trim());
  add('作者', authorNames(c).join('、'));
  add('出版者', c.publisherZh.trim());
  add('日期', `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`);
  const pricing = resolvePricing(p);
  if (pricing.requiresSet) add('全套定價', plainSetPrice(pricing.set));
  lines.push('');
  p.volumes.forEach((v, i) => {
    const s = v.spec;
    const g = geometry(s, 'print');
    const print = volumePrintSpec(p, i);
    const fill = signatureFill(s.pages, print.format, v.pagesPerSheet);
    if (p.volumes.length > 1) lines.push(`【${volumeName(p, i)}】`);
    add('ISBN', v.isbn);
    if (pricing.requiresVolume) add('定價', resolvePricing(p, i).volume);
    add('成品尺寸', `${s.trimWidth} × ${s.trimHeight} mm`);
    add('開數', `1/${print.format}`);
    add('內文頁數', s.pages > 0 ? `${s.pages} 頁${fill.blanks ? `（每帖 ${fill.signature} 頁，共 ${fill.signatures} 帖，含 ${fill.blanks} 頁補白）` : `（每帖 ${fill.signature} 頁，共 ${fill.signatures} 帖）`}` : '');
    add('印張', s.pages > 0 ? `${Math.round((print.sheets ?? 0) * 100) / 100}` : '');
    add('內文用紙', paperLabel(s));
    // 右翻書要讓印廠知道封面、封底在展開面上的位置對調
    if (s.bindingSide === 'right') add('翻頁方向', '右翻（書脊在封面右側；展開面由左到右為前勒口、封面、書脊、封底、後勒口）');
    const hc = hardcoverOf(s);
    if (hc) {
      const d = caseDims(s, hc);
      const cg = geometry(effectiveSpec(s, 'case'), 'print');
      add('裝訂', `精裝${hc.shape === 'round' ? '圓脊' : '方脊'}${s.binding === 'flapped' ? `，帶護封（前勒口 ${s.frontFlap} mm，後勒口 ${s.backFlap} mm）` : ''}`);
      add('書芯厚度', `${s.spine} mm`);
      add('灰板', `${hc.board} mm 厚，${d.boardWidth} × ${d.boardHeight} mm 兩片`);
      add('書脊板', `${d.spine} mm`);
      add('書槽／飄口／包邊', `${hc.hinge} / ${hc.square} / ${hc.wrap} mm`);
      add('書殼展開（含包邊）', `${cg.bleedBox.width} × ${cg.bleedBox.height} mm`);
      if (s.binding === 'flapped') {
        const jg = geometry(effectiveSpec(s, 'jacket'), 'print');
        add('護封展開（淨）', `${jg.trim.width} × ${jg.trim.height} mm，含出血 ${jg.bleedBox.width} × ${jg.bleedBox.height} mm`);
      }
    } else {
      add('裝訂', s.binding === 'flapped' ? `平裝帶勒口（前勒口 ${s.frontFlap} mm，後勒口 ${s.backFlap} mm）` : '平裝無勒口');
      add('書脊厚度', `${s.spine} mm`);
      add('封面展開（淨）', `${g.trim.width} × ${g.trim.height} mm`);
      add('封面含出血', `${g.bleedBox.width} × ${g.bleedBox.height} mm（出血 ${s.bleed} mm）`);
    }
    lines.push('');
  });
  lines.push('請補填：');
  add('封面用紙', '');
  add('封面印色', '四色');
  add('內文印色', '單黑');
  add('後加工（覆膜、燙金、局部 UV、壓紋）', '');
  add('印量', '');
  add('交貨日期與地點', '');
  add('聯絡人與電話', '');
  lines.push('');
  lines.push('交件檔案：');
  lines.push(...p.volumes.map((_, i) => `・${p.volumes.length > 1 ? volumeName(p, i) : ''}封面 PDF（含 TrimBox／BleedBox）`));
  lines.push(...p.volumes.map((_, i) => `・${p.volumes.length > 1 ? volumeName(p, i) : ''}內文 PDF`));
  lines.push('', '輸出為 RGB 向量 PDF，字型已嵌入。如需 CMYK 或 PDF/X-4 請告知所用的色彩設定檔。');
  return lines.join('\n');
}
