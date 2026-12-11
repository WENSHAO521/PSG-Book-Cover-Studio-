import { GUJI_COLORS, gujiLeafSVG, type GujiParams } from './guji';

const MM = 72 / 25.4;

/** gujiLeafSVG 的圖形轉成 PDF 路徑（只有 rect 與 path 兩種，由本專案自己產生） */
function shapes(svg: string): { d: string; fill: boolean; stroke?: number }[] {
  const out: { d: string; fill: boolean; stroke?: number }[] = [];
  for (const m of svg.matchAll(/<(rect|path) ([^>]*)\/>/g)) {
    const a = Object.fromEntries([...m[2]!.matchAll(/([a-z-]+)="([^"]*)"/g)].map((x) => [x[1]!, x[2]!]));
    if (m[1] === 'rect') {
      const x = +a.x!, y = +a.y!, w = +a.width!, h = +a.height!;
      out.push({ d: `M${x} ${y}H${x + w}V${y + h}H${x}Z`, fill: true });
    } else out.push({ d: a.d!, fill: a.fill !== 'none', ...(a.fill === 'none' ? { stroke: +(a['stroke-width'] ?? 0.3) } : {}) });
  }
  return out;
}

/** 整葉版框 PDF（向量、單色）：給線裝書印版框底紙用 */
export async function gujiLeafPDF(p: GujiParams, margin = 15): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const leaf = gujiLeafSVG(p, margin);
  const doc = await PDFDocument.create();
  doc.setTitle('古籍版框');
  doc.setProducer('全景印務');
  const page = doc.addPage([leaf.width * MM, leaf.height * MM]);
  const hex = GUJI_COLORS[p.color].hex;
  const color = rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  // 線寬與路徑同在毫米座標（scale 先套用，再設線寬）
  for (const s of shapes(leaf.svg)) {
    page.drawSvgPath(s.d, { x: 0, y: page.getHeight(), scale: MM, ...(s.fill ? { color } : { borderColor: color, borderWidth: s.stroke ?? 0.3 }) });
  }
  return doc.save();
}
