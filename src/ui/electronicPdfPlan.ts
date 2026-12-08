import type { OutlineItem } from './pdfFinish';

/** Release PDFs contain the front and back cover only. Page indices refer to
 * the final file, not to the original printed folios. */
export function electronicPdfPlan(bodyPages: number, outline: OutlineItem[]) {
  return {
    pages: bodyPages + 2,
    outline: [
      {title:'封面',page:0,level:1},
      ...outline.filter(o=>o.page>=0 && o.page<bodyPages).map(o=>({...o,page:o.page+1})),
      {title:'封底',page:bodyPages+1,level:1},
    ],
  };
}
