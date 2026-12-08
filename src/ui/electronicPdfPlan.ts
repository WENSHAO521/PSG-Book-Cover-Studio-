import type { OutlineItem } from './pdfFinish';

/** All page indices refer to the final PDF, not the printed body folios. */
export function electronicPdfPlan(bodyPages: number, outline: OutlineItem[], includeSpread: boolean) {
  const spreadPage = bodyPages + 1;
  const backPage = spreadPage + (includeSpread ? 1 : 0);
  return {
    pages: backPage + 1,
    outline: [
      {title:'封面',page:0,level:1},
      ...outline.filter(o=>o.page>=0 && o.page<bodyPages).map(o=>({...o,page:o.page+1})),
      ...(includeSpread ? [{title:'完整封面展開面',page:spreadPage,level:1}] : []),
      {title:'封底',page:backPage,level:1},
    ],
  };
}
