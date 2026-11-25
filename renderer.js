import {dimensions,isbn,themes} from './model.js';
export const regions = {
 front:['.face .pinyin','.face .line1','.face .line2','.face .subline','.face .author','.face .wm','.press-logo','.name-zh','.name-en'],
 spine:['.s-title','.s-author','.sp-logo','.sp-zh','.sp-en','.spine .band'],
 back:['.back .sec-label','.back .abstract:nth-of-type(1)','.back .abstract:nth-of-type(2)','.back .abstract:nth-of-type(3)','.back .kw','.meta > div:nth-child(1)','.meta > div:nth-child(2)','.meta > div:nth-child(3)','.price','#isbn-block'],
 frontFlap:['.front-flap .sec-label:nth-child(1)','.front-flap .flap-text:nth-child(2)','.front-flap .flap-text:nth-child(3)','.front-flap .sec-label:nth-child(4)','.value-list li:nth-child(1)','.value-list li:nth-child(2)','.value-list li:nth-child(3)','.front-flap .sec-label:nth-child(6)','.front-flap .flap-text:nth-child(7)'],
 backFlap:['.back-flap .sec-label:nth-child(1)','.bio-list','.back-flap .sec-label:nth-child(3)','.back-flap .flap-text','.press-url']
};
export const selectors = Object.values(regions).flat();
const px = 593 / 240;
const marker = "  // 初始化尺寸与检查状态";
export function prepareSource(source, {googleFonts=false}={}) {
  const template=googleFonts ? source : source.replace(/<link[^>]+https:\/\/fonts\.[^>]+>\s*/g,'');
  return template
    .replace('const FLAP_W_MM = 80;', 'let BACK_MM = 80, FRONT_MM = 80;')
    .replace('const COVER_W_MM = 170;', 'let COVER_W_MM = 170;')
    .replace('const TRIM_H_MM = 240;', 'let TRIM_H_MM = 240;')
    .replaceAll('FLAP_W_MM + COVER_W_MM', 'BACK_MM + COVER_W_MM')
    .replace('COVER_W_MM + FLAP_W_MM).toFixed(2)', 'COVER_W_MM + FRONT_MM).toFixed(2)')
    .replaceAll('FLAP_W_MM', 'BACK_MM')
    .replace(/(<rect x="\$\{fold4 \+ safeFlap\}"[^\n]+)BACK_MM/, '$1FRONT_MM')
    .replace('前勒口 ${BACK_MM}mm', '前勒口 ${FRONT_MM}mm')
    .replace(/height:\s*593px/g, 'height:var(--studio-height,593px)')
    .replace(marker,`  window.studioCover = {
    apply(width,height,back,front,spine,bleed,mode) {
      COVER_W_MM=width; TRIM_H_MM=height; BACK_MM=back; FRONT_MM=front;
      state.spineMm=spine; state.bleedMm=bleed;
      applyDimensionsAndMode(mode);
    }, barcode: renderEAN13
  };
`+marker);
}
export function defaults(doc) {
  return {version:1,setISBN:'',fields:{},styles:{},fonts:[],layers:[],theme:'original',volumes:[],
    authors:[...doc.querySelectorAll('.bio-list li')].map(li=>({name:li.firstElementChild.textContent,role:'编著',bio:li.lastChild.textContent}))};
}
export function blankProject(sample) {
  const p=structuredClone(sample);
  p.title='';
  p.authors=[];
  p.volumes[0]={...p.volumes[0],isbn:'',isbnState:'pending',price:'',priceMode:'hidden'};
  for(const sel of ['.face .pinyin','.face .line1','.face .line2','.face .subline','.face .wm','.s-title',
    '.back .abstract:nth-of-type(1)','.back .abstract:nth-of-type(2)','.back .abstract:nth-of-type(3)',
    '.back .kw','.meta > div:nth-child(2)','.meta > div:nth-child(3)',
    '.front-flap .flap-text:nth-child(2)','.front-flap .flap-text:nth-child(3)',
    ...regions.frontFlap.filter(x=>x.startsWith('.value-list')),'.front-flap .flap-text:nth-child(7)'])
    p.fields[sel]='';
  return p;
}
export const fallbackFontCss = `@font-face{font-family:"Noto Serif SC";src:local("Noto Serif SC"),local("SimSun"),local("Songti SC")}
@font-face{font-family:"Noto Serif TC";src:local("Noto Serif TC"),local("PMingLiU"),local("Songti TC")}
@font-face{font-family:"Noto Sans SC";src:local("Noto Sans SC"),local("Microsoft YaHei"),local("PingFang SC")}`;
export function render(doc, api, p, original, index, mode='print-bleed', preview=true) {
  const v=p.volumes[index], g=dimensions(v,mode);
  api.apply(v.width,v.height,g.back,g.front,v.spine,v.bleed,mode==='marks'?'print-bleed':mode);
  const root=doc.documentElement;
  root.style.setProperty('--studio-height',v.height*px+'px');
  for(const [sel,width] of [['.face',v.width],['.back',v.width],['.front-flap',g.front],['.back-flap',g.back]]){
    const el=doc.querySelector(sel);
    el.style.width=width*px+'px'; el.style.flexBasis=el.style.width; el.style.display=width?'':'none';
  }
  let custom=doc.querySelector('#studio-style');
  if(!custom){custom=doc.createElement('style'); custom.id='studio-style'; doc.head.append(custom);}
  const theme=themes[p.theme]||{};
  const validHex=x=>typeof x==='string' && /^#[0-9a-f]{6}$/i.test(x);
  const safeFont=x=>typeof x==='string' && /^[\p{L}\p{N} _-]{1,60}$/u.test(x);
  custom.textContent=`html,body{margin:0!important;padding:0!important}
  ${preview?'body{background:transparent!important;overflow:hidden} .wrap{min-width:0!important}':''}
  ${preview?'': `@media screen{body{background:#ddd} #print-stage{margin:16px auto}
   .print-sheet{width:${g.page[0]*px}px;height:${g.page[1]*px}px;position:relative;background:white;overflow:hidden}
   .trim-area{position:absolute;left:${g.offset*px}px;top:${g.offset*px}px}}`}
  ${mode==='marks'?'@media print{body.mode-print-bleed .proof-overlay{display:block!important}}':''}
  ${validHex(p.paper||theme.paper)?'.jacket,.face,.back,.flap{background:'+ (p.paper||theme.paper)+'}':''}
  ${validHex(p.accent||theme.accent)?'.subline,.sec-label,.spine .band{color:'+(p.accent||theme.accent)+'} .spine .band{background:'+(p.accent||theme.accent)+'}':''}
  ${p.fonts.filter(x=>safeFont(x.name)&&/^data:(?:font\/[\w.+-]+|application\/octet-stream);base64,[\w+/=]+$/.test(x.data)).map(x=>'@font-face{font-family:"'+x.name+'";src:url("'+x.data+'")}').join('\n')}`;
  if(mode==='marks'){
    doc.querySelector('#dynamic-page-style').textContent=`@page{size:${g.page[0]}mm ${g.page[1]}mm;margin:0}`;
    for(const [key,num] of Object.entries({'page-w':g.page[0],'page-h':g.page[1],'trim-offset-x':g.offset,'trim-offset-y':g.offset}))root.style.setProperty('--'+key+'-mm',num+'mm');
    const overlay=doc.querySelector('#proof-overlay');
    const [w,h]=g.page,[tw,th]=g.trim,o=g.offset;
    const ns='http://www.w3.org/2000/svg', svg=doc.createElementNS(ns,'svg');
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.style.cssText='width:100%;height:100%';
    for(const x of [o,o+tw])for(const y of [o,o+th]){
      const sx=x===o?-1:1, sy=y===o?-1:1;
      const path=doc.createElementNS(ns,'path');
      path.setAttribute('d',`M ${x} ${y+sy*(v.bleed+1)} v ${sy*5} M ${x+sx*(v.bleed+1)} ${y} h ${sx*5}`);
      path.setAttribute('stroke','#000');path.setAttribute('stroke-width','.2');svg.append(path);
    }
    overlay.replaceChildren(svg);overlay.style.display='block';
    const band=doc.querySelector('#bleed-spine-band');
    band.style.left=(g.offset+g.back+v.width)+'mm'; band.style.top=(g.offset+g.trim[1]-40/px)+'mm';
  } else doc.querySelector('#proof-overlay').style.display='';
  for(const sel of selectors){
    const el=doc.querySelector(sel), base=original.querySelector(sel);
    if(!el||!base)continue;
    el.innerHTML=base.innerHTML;
    el.removeAttribute('style');
    const val=Object.hasOwn(p.fields,sel)?p.fields[sel]:undefined;
    if(typeof val==='string')el.textContent=val;
    const style=Object.hasOwn(p.styles,sel)?p.styles[sel]:{};
    if(style?.hidden)el.style.display='none';
    if(validHex(style?.color))el.style.color=style.color;
    if(safeFont(style?.font))el.style.fontFamily='"'+style.font+'"';
    for(const [name,unit,min,max] of [['fontSize','px',8,200],['letterSpacing','px',-5,45],['lineHeight','',.7,4],['fontWeight','',100,900],['opacity','',0,1],['textIndent','px',-20,100],['marginBottom','px',0,200]]){
      const n=style?.[name];if(Number.isFinite(n)&&n>=min&&n<=max)el.style[name]=n+unit;
    }
    if(['left','right','center','justify'].includes(style?.align))el.style.textAlign=style.align;
    if(['horizontal-tb','vertical-rl'].includes(style?.writing))el.style.writingMode=style.writing;
    if(Number.isFinite(style?.x)||Number.isFinite(style?.y)||Number.isFinite(style?.rotation))el.style.transform=`translate(${style.x||0}px,${style.y||0}px) rotate(${style.rotation||0}deg)`;
  }
  if(p.brush!=null && doc.querySelectorAll('.wm-btn')[p.brush]){
    const b=doc.querySelectorAll('.wm-btn')[p.brush], w=doc.querySelector('.face .wm');
    if(b.dataset.font==='none')w.style.opacity=0;
    else{
      const configured=p.styles['.face .wm']||{};
      Object.assign(w.style,{fontFamily:w.style.fontFamily||b.dataset.font,fontSize:w.style.fontSize||b.dataset.size,lineHeight:w.style.lineHeight||b.dataset.lh,fontWeight:w.style.fontWeight||b.dataset.weight,opacity:configured.opacity??b.dataset.opacity});
    }
  }
  if(JSON.stringify(p.authors)!==JSON.stringify(defaults(original).authors)||p.credit!==undefined){
    const names=p.authors.map(a=>a.name).filter(Boolean), author=doc.querySelector('.face .author');
    if(!Object.hasOwn(p.fields,'.face .author')){
      author.textContent=names.join(' ');
      const em=doc.createElement('em'); em.textContent=names.length?' /'+(p.credit??p.authors[0]?.role??''):'';
      author.append(em);
    }
    if(!Object.hasOwn(p.fields,'.s-author')){
      const spine=doc.querySelector('.s-author');spine.textContent='';
      for(let i=0;i<names.length;i+=3){if(i)spine.append(doc.createElement('br'));spine.append(names.slice(i,i+3).join(' '));}
    }
    if(!Object.hasOwn(p.fields,'.bio-list')){
      const list=doc.querySelector('.bio-list');list.replaceChildren();
      for(const a of p.authors){const li=doc.createElement('li'),b=doc.createElement('b');b.textContent=a.name;li.append(b,a.bio);list.append(li);}
    }
  }
  const marks={
    outline:'border:1px solid currentColor;padding:.14em .48em',
    solid:'background:var(--brown);color:var(--white);padding:.16em .5em',
    rule:'border-block-start:1px solid currentColor;padding-block-start:.22em'
  };
  const variant=v.markStyle??'plain';
  for(const [sel,klass] of [['.face .content','studio-volume'],['.s-title','studio-spine-volume']]){
    doc.querySelector('.'+klass)?.remove();
    if(!v.name||variant==='hidden'||(klass==='studio-spine-volume'&&v.markOnSpine===false))continue;
    const tag=doc.createElement('span');
    tag.className=klass;tag.textContent=v.name;
    if(Object.hasOwn(marks,variant)){
      tag.style.cssText='display:inline-block;inline-size:fit-content;margin-block-start:.35em;line-height:1.2;'+marks[variant];
      if(klass==='studio-volume')tag.style.display='table';
    }
    doc.querySelector(sel).append(tag);
  }
  doc.querySelector('.studio-front-meta')?.remove();
  const frontMeta=[p.en,[p.series,p.seriesNo].filter(Boolean).join(' · ')].filter(x=>typeof x==='string'&&x.trim());
  if(frontMeta.length){
    const meta=doc.createElement('p');meta.className='studio-front-meta';meta.textContent=frontMeta.join(' · ');
    doc.querySelector('.face .content').append(meta);
  }
  doc.querySelector('.studio-publication-meta')?.remove();
  const publication=[p.brand,p.date,p.edition,p.impression,p.copyright].filter(x=>typeof x==='string'&&x.trim());
  if(publication.length){
    const meta=doc.createElement('div');meta.className='studio-publication-meta';meta.textContent=publication.join(' · ');
    doc.querySelector('.back .meta').append(meta);
  }
  const block=doc.querySelector('#isbn-block'), bars=doc.querySelector('#ean13-svg'), code=isbn(v.isbn);
  if(!p.styles['#isbn-block']?.hidden){
    block.style.display=v.isbnState==='hidden'||!v.isbn&&v.isbnState!=='pending'?'none':'';
  }
  const visible=v.isbnState==='visible'&&code.valid;
  block.dataset.isbn=code.digits;
  block.querySelector('.isbn-t').textContent=v.isbnState==='pending'?'ISBN 待分配':'ISBN '+v.isbn;
  block.querySelector('.isbn-b').textContent=visible?code.digits.replace(/^(\d)(\d{6})(\d{6})$/,'$1 $2 $3 ＞'):'';
  bars.style.display=visible?'block':'none';bars.setAttribute('aria-label',visible?'EAN-13 '+code.digits:'');
  if(visible)api.barcode(bars,code.digits);else bars.replaceChildren();
  if(visible&&(!preview||v.isbn!==original.querySelector('.isbn-t').textContent.slice(5)||v.barcodeWidth||v.quietLeft||v.quietRight)){
    const shift=Math.max(2,Math.min(30,Number(v.quietLeft)||11))-9;
    const right=Math.max(7,Math.min(30,Number(v.quietRight)||7));
    const left=9+shift;
    const width=Number(v.barcodeWidth)||38;
    bars.setAttribute('viewBox',`0 0 ${left+95+right} 62`);
    for(const rect of bars.children)rect.setAttribute('x',Number(rect.getAttribute('x'))+shift);
    bars.style.width=width*px+'px';bars.style.height=(width/(left+95+right))*72*px+'px';bars.style.background='#fff';
  }
  const price=doc.querySelector('.price');
  if(v.priceMode==='hidden'||p.styles['.price']?.hidden)price.style.display='none';
  else if(v.priceMode==='none')price.textContent='不定价';
  else if(v.price!=='128.00'||v.currency!=='CNY'||v.priceMode!=='single')price.textContent=(v.priceMode==='set'?'整套定价 ':'定价 ')+(v.priceMode==='set'?(p.setPrice||v.price):v.price)+' '+v.currency;
  for(const el of doc.querySelectorAll('#main-jacket [data-psg-logo]')){
    if(typeof p.logo==='string'&&/^data:image\/(png|jpeg|svg\+xml|webp);base64,[\w+/=]+$/.test(p.logo)){
      const img=doc.createElement('img');img.src=p.logo;img.alt='';img.style.cssText='width:100%;height:100%;object-fit:contain';el.replaceChildren(img);
    }else el.replaceChildren(doc.importNode(original.querySelector('#psg-logo-tpl').content,true));
  }
  const jacket=doc.querySelector('#main-jacket');
  jacket.style.position='relative';
  jacket.querySelector('.studio-layers')?.remove();
  const stack=doc.createElement('div');
  stack.className='studio-layers';
  stack.style.cssText='position:absolute;inset:0;z-index:100;pointer-events:none;overflow:hidden';
  for(const layer of p.layers??[]){
    if(layer.hidden)continue;
    const item=doc.createElement('div');
    item.dataset.artwork=layer.id;
    item.style.cssText='position:absolute;display:grid;place-items:center;pointer-events:auto;touch-action:none;cursor:'+(layer.locked?'default':'move');
    Object.assign(item.style,{left:layer.x*px+'px',top:layer.y*px+'px',width:layer.width*px+'px',height:layer.height*px+'px'});
    if(layer.official)item.append(doc.importNode(original.querySelector('#psg-logo-tpl').content,true));
    else {const img=doc.createElement('img');img.src=layer.data;img.alt=layer.name;item.append(img);}
    item.firstElementChild.style.cssText='width:100%;height:100%;object-fit:contain;pointer-events:none';
    item.firstElementChild.setAttribute('draggable','false');
    stack.append(item);
  }
  jacket.append(stack);
  return g;
}
export function inspect(doc, p) {
  const out=[];
  const add=(status,message)=>out.push({status,message});
  for(const sel of selectors){
    const el=doc.querySelector(sel);
    if(!el?.getClientRects().length || !el.textContent.trim() || /\.wm|\.band/.test(sel))continue;
    const panel=el.closest('[data-panel]'), b=el.getBoundingClientRect(), r=panel?.getBoundingClientRect();
    if(r?.width && (b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1||el.scrollHeight>el.clientHeight+2&&el.clientHeight&&getComputedStyleFor(el).overflow!=='visible'))add('warning','Overflow / 内容溢出 '+sel);
  }
  for(const [sel,style] of Object.entries(p.styles)){
    const el=selectors.includes(sel)?doc.querySelector(sel):null;
    if(!style?.font || !el?.getClientRects().length || !el.textContent.trim())continue;
    const expected=style.font.toLowerCase();
    const known=[...doc.fonts].some(f=>f.family.replace(/["']/g,'').toLowerCase()===expected&&f.status==='loaded');
    if(!known)add('error','Font unavailable or unverified / 字体缺失或无法确认 '+style.font);
  }
  for(const layer of p.layers??[]){
    if(layer.hidden||layer.official||layer.data?.startsWith('data:image/svg+xml;'))continue;
    const item=[...doc.querySelectorAll('#main-jacket [data-artwork]')].find(el=>el.dataset.artwork===layer.id);
    const image=item?.querySelector('img');
    if(!image?.naturalWidth||!image.naturalHeight){
      add('unverified','Image resolution unavailable / 无法核查图片分辨率 '+layer.name);continue;
    }
    const scale=Math.min(layer.width/image.naturalWidth,layer.height/image.naturalHeight);
    const dpi=Math.round(25.4/scale);
    if(dpi<300)add('warning','Image '+dpi+' DPI (target 300) / 图片分辨率偏低 '+layer.name);
  }
  add('unverified','Default typefaces and font embedding require PDF inspection / 默认字体和嵌入须核查实际 PDF');
  return out;
}
function getComputedStyleFor(el){return el.ownerDocument.defaultView.getComputedStyle(el);}
export function standalone(doc, g, mode) {
  const html=doc.documentElement.cloneNode(true);
  const stage=html.querySelector('#print-stage');
  stage.removeAttribute('style');
  stage.querySelectorAll('[style]').forEach(el=>{el.style.outline='';el.style.outlineOffset='';});
  html.querySelector('body').replaceChildren(stage);
  html.querySelectorAll('script').forEach(el=>el.remove());
  html.dataset.psgPage=g.page.join(',');
  html.dataset.psgTrim=g.trim.join(',');
  html.dataset.psgOffset=g.offset;
  html.dataset.psgBleed=g.bleed;
  html.dataset.psgMode=mode;
  return '<!doctype html>\n'+html.outerHTML;
}
