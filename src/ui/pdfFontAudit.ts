import type {PDFDocument as Doc, PDFDict as PdfDictionary} from 'pdf-lib';

/** Resource-level diagnostics. Neither resource presence nor ToUnicode proves
 * that the page's text operators use the expected glyphs or extract correctly. */
export interface PdfFontResource {
  name:string;subtype:string;embedded:boolean;toUnicode:boolean;pages:number[];
}
export interface PdfFontReport {
  resources:PdfFontResource[];
  textResourcePages:number[];
  missingTextResourcePages:number[];
  unembedded:number;
  unmapped:number;
}
export async function auditPdfFonts(doc:Doc,expectedTextPages:readonly number[]=[]):Promise<PdfFontReport>{
  const {PDFDict,PDFName,PDFArray,PDFRawStream}=await import('pdf-lib');
  const n=(s:string)=>PDFName.of(s);
  const resolve=(dict:PdfDictionary,key:string)=>{
    const entry=dict.get(n(key));return entry===undefined?undefined:doc.context.lookup(entry);
  };
  const nonempty=(v:unknown)=>v instanceof PDFRawStream&&v.getContents().length>0;
  const found=new Map<unknown,PdfFontResource>();
  const textResourcePages:number[]=[];
  for(const [index,page] of doc.getPages().entries()){
    const visited=new Set<unknown>();
    let hasFont=false;
    const inspect=(resource:unknown,depth:number):void=>{
      if(!(resource instanceof PDFDict)||visited.has(resource))return;
      if(depth>64||visited.size>=10000)throw Error('pdf-font-resource-limit');
      visited.add(resource);
      const fonts=resolve(resource,'Font');
      if(fonts instanceof PDFDict)for(const [key,ref] of fonts.entries()){
        const font=doc.context.lookup(ref);
        hasFont=true;
        const identity=font??ref;
        let row=found.get(identity);
        if(!row){
          const subtype=font instanceof PDFDict?font.get(n('Subtype'))?.toString()??'unknown':'unknown';
          let embedded=false,toUnicode=false;
          if(font instanceof PDFDict){
            toUnicode=nonempty(resolve(font,'ToUnicode'));
            if(subtype==='/Type3'){
              const procs=resolve(font,'CharProcs');
              embedded=procs instanceof PDFDict&&procs.entries().length>0&&procs.entries().every(([,r])=>nonempty(doc.context.lookup(r)));
            }else{
              const descendants=resolve(font,'DescendantFonts');
              const faces=subtype==='/Type0'?(descendants instanceof PDFArray?Array.from({length:descendants.size()},(_,i)=>descendants.lookup(i)):[]):[font];
              embedded=faces.length>0&&faces.every(face=>{
                if(!(face instanceof PDFDict))return false;
                const descriptor=resolve(face,'FontDescriptor');
                return descriptor instanceof PDFDict&&['FontFile','FontFile2','FontFile3'].some(k=>nonempty(resolve(descriptor,k)));
              });
            }
          }
          row={name:font instanceof PDFDict?(font.get(n('BaseFont'))?.toString()??font.get(n('Name'))?.toString()??key.toString()):key.toString(),subtype,embedded,toUnicode,pages:[]};
          found.set(identity,row);
        }
        if(row.pages.at(-1)!==index+1)row.pages.push(index+1);
      }
      const objects=resolve(resource,'XObject');
      if(objects instanceof PDFDict)for(const [,ref] of objects.entries()){
        const obj=doc.context.lookup(ref);
        if(obj instanceof PDFRawStream&&obj.dict.get(n('Subtype'))?.toString()==='/Form')inspect(resolve(obj.dict,'Resources'),depth+1);
      }
    };
    inspect(page.node.Resources(),0);
    if(hasFont)textResourcePages.push(index+1);
  }
  const resources=[...found.values()];
  const present=new Set(textResourcePages);
  return {resources,textResourcePages,missingTextResourcePages:[...new Set(expectedTextPages)].filter(p=>!present.has(p)),unembedded:resources.filter(r=>!r.embedded).length,unmapped:resources.filter(r=>!r.toUnicode).length};
}

/** Expected text-bearing pages, based on final rendered HTML; covers can be
 * excluded by the caller. Ignore SVG metadata and decorative image labels. */
export function expectedPdfTextPages(html:readonly string[],offset=0):number[]{
  const parser=new DOMParser();
  return html.flatMap((value,i)=>{
    const doc=parser.parseFromString(value,'text/html');
    doc.querySelectorAll('svg,script,style,template,[hidden],[aria-hidden="true"]').forEach(el=>el.remove());
    return /[\p{L}\p{N}]/u.test(doc.body.textContent??'')?[i+1+offset]:[];
  });
}
