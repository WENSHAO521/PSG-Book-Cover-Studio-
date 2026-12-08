import type { Colophon, Interior } from '../core/types';
import { supplementalRightReady } from '../core/publishingRules';
import type { FixedEpubPage } from './epubFixed';

/** Inspect actual composed leaves, including custom opening art, vertical
 * opening art, special chapter art and overlays. This deliberately does not
 * equate a confirmed credit or absence of a record with legal clearance. */
export function fixedRightsReport(col:Colophon,interior:Interior,volume:number,pages:readonly FixedEpubPage[]) {
  const errors=new Set<string>();
  const warnings=new Set<string>();
  const bySource=new Map<string,string[]>();
  for(const img of interior.images) {
    const ids=bySource.get(img.src)??[];
    ids.push(img.id);
    bySource.set(img.src,ids);
  }
  const used=new Set<string>();
  const credits=new Set<string>();
  const normalize=(s:string)=>s.replace(/\s+/gu,' ').trim();
  const parser=new DOMParser();
  for(const page of pages){
    const doc=parser.parseFromString(page.html,'text/html');
    for(const img of Array.from(doc.body.querySelectorAll('img'))){
      const ids=bySource.get(img.getAttribute('src')??'')??[];
      for(const id of ids)used.add(id);
    }
    for(const credit of Array.from(doc.body.querySelectorAll('.ip-rights-credit')))credits.add(normalize(credit.textContent??''));
  }
  const records=col.rights.supplemental??[];
  for(const right of records){
    if(!right.target || (right.medium!=='epub'&&right.medium!=='all'))continue;
    const target=right.target;
    const active=target.kind==='image'?used.has(target.id):interior.chapters.some(ch=>ch.id===target.id&&ch.volume===volume);
    if(!active)continue;
    const subject=right.subject.trim()||target.id;
    if(!right.confirmed||!supplementalRightReady(right)){
      errors.add('固定版式 EPUB：請確認使用素材的權利紀錄：'+subject);
      continue;
    }
    // The existing shared renderer can attach chapter and figure credits.
    // A custom decoration or overlay may have no credit placement yet.
    // Refuse to silently omit the required public statement.
    if(right.publicText.trim()&&!credits.has(normalize(right.publicText)))errors.add('固定版式 EPUB：使用素材的公開權利聲明未排入正文：'+subject);
  }
  for(const id of used){
    const relevant=records.filter(r=>r.target?.kind==='image'&&r.target.id===id);
    const electronic=relevant.some(r=>r.medium==='epub'||r.medium==='all');
    const label=interior.images.find(i=>i.id===id)?.name??id;
    if(!electronic&&relevant.some(r=>r.medium==='print'))errors.add('固定版式 EPUB：圖片只有紙質版權利紀錄，請確認電子書使用權：'+label);
    else if(!electronic)warnings.add('固定版式 EPUB：圖片未建立個別電子書權利紀錄，請確認使用權：'+label);
  }
  return {errors:[...errors],warnings:[...warnings],usedImageIds:[...used]};
}
