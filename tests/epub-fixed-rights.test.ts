// @vitest-environment jsdom
import { describe,expect,it } from 'vitest';
import { createProject } from '../src/core/project';
import { defaultInterior } from '../src/core/interior';
import { emptySupplementalRight } from '../src/core/publishingRules';
import { fixedRightsReport } from '../src/interior/epubFixedRights';

describe('fixed EPUB actual-image rights preflight',()=>{
  const fixture=()=>{
    const project=createProject('blank');
    const interior=defaultInterior('tc');
    interior.images=[
      {id:'art',name:'章首圖',src:'data:image/png;base64,YQ==',width:1,height:1},
      {id:'overlay',name:'疊加圖',src:'data:image/png;base64,Yg==',width:1,height:1},
      {id:'unused',name:'未使用圖',src:'data:image/png;base64,Yw==',width:1,height:1},
    ];
    const col=project.content.colophon;
    const pages=[{folio:'1',html:'<div class="psg-art is-custom"><img src="'+interior.images[0]!.src+'"></div><div class="ip-ov"><img src="'+interior.images[1]!.src+'"></div>'}];
    const record=(id:string)=>({...emptySupplementalRight(id),target:{kind:'image' as const,id},subject:id,holder:'權利人',basis:'測試授權',medium:'epub' as const,publicText:'Credit '+id,confirmed:true});
    return {col,interior,pages,record};
  };
  it('detects unconfirmed actual artwork and ignores unused assets',()=>{
    const {col,interior,pages,record}=fixture();
    col.rights.supplemental=[{...record('art'),confirmed:false},{...record('unused'),confirmed:false}];
    const out=fixedRightsReport(col,interior,0,pages);
    expect(out.usedImageIds).toEqual(['art','overlay']);
    expect(out.errors.join(' ')).toContain('art');
    expect(out.errors.join(' ')).not.toContain('unused');
    expect(out.warnings.join(' ')).toContain('疊加圖');
  });
  it('requires public credit placement and electronic scope for used images',()=>{
    const {col,interior,pages,record}=fixture();
    col.rights.supplemental=[record('art'),{...record('overlay'),medium:'print'}];
    const out=fixedRightsReport(col,interior,0,pages);
    expect(out.errors.join(' ')).toContain('公開權利聲明未排入正文');
    expect(out.errors.join(' ')).toContain('只有紙質版權利紀錄');
    col.rights.supplemental=[record('art'),record('overlay')];
    pages[0]!.html+='<span class="ip-rights-credit">Credit art</span><span class="ip-rights-credit">Credit overlay</span>';
    expect(fixedRightsReport(col,interior,0,pages).errors).toEqual([]);
  });
});
