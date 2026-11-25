export const volumeMarkStyles = ['plain','outline','solid','rule','hidden'];
export const initialVolume = {
  name: '', isbn: '978-7-01-026815-6', isbnState: 'visible', pages: 0,
  binding: 'flapped', width: 170, height: 240, spine: 28, front: 80, back: 80, bleed: 3,
  price: '128.00', currency: 'CNY', priceMode: 'single'
};
export const themes = {
  original: {}, academic: {accent:'#24395c',paper:'#f5f7fc'}, humanities:{accent:'#8b382a',paper:'#fbf1df'},
  minimal:{accent:'#303030',paper:'#ffffff'}, science:{accent:'#126a69',paper:'#eaf7f6'},
  policy:{accent:'#563465',paper:'#f6effa'}, collector:{accent:'#734719',paper:'#f9f0dc'}
};
export function isbn(value) {
  const digits = value.replace(/[\s\-]/g, '');
  const format = /^97[89]\d{10}$/.test(digits);
  return { digits, valid: format && [...digits].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10 === 0 };
}
export function dimensions(v, mode = 'print-bleed') {
  const front = v.binding === 'paperback' ? 0 : v.front;
  const back = v.binding === 'paperback' ? 0 : v.back;
  const trim = [back + front + 2 * v.width + v.spine, v.height];
  const bleed = mode === 'digital-clean' ? 0 : v.bleed;
  const margin = mode === 'proof-bleed' ? 10 : mode === 'marks' ? 8 : 0;
  const offset = bleed + margin;
  return {front, back, trim, bleed, margin, offset, page: trim.map(x => +(x + 2 * offset).toFixed(4))};
}
export function checkProject(p, index) {
  const v = p.volumes[index];
  const results = [];
  const add = (status, message) => results.push({status,message});
  if (v.isbnState === 'pending' || !v.isbn.trim()) add('warning','ISBN pending / ISBN 待分配');
  if (v.isbn.trim() && !isbn(v.isbn).valid) add('error','Invalid ISBN-13 / ISBN-13 格式或校验位错误');
  if (v.isbn.trim() && isbn(v.isbn).valid) add('unverified','ISBN assignment / ISBN 获配情况');
  if (p.setISBN && !isbn(p.setISBN).valid) add('error','Invalid set ISBN / 整套 ISBN 无效');
  const numbers = [...p.volumes.map(x=>x.isbn),p.setISBN||''].filter(x=>x.trim()).map(x=>isbn(x).digits);
  if (v.isbnState === 'visible' && v.isbn.trim() && isbn(v.isbn).valid) {
    const left = v.quietLeft || 11, right = v.quietRight || 7;
    const module = (v.barcodeWidth || 38) / (95 + left + right);
    if (left < 11 || right < 7 || module < .264 || module > .66)
      add('error','Barcode module width or quiet zone / 条码模块宽度或静区无效');
  }
  if (new Set(numbers).size !== numbers.length) add('error','Duplicate ISBN / ISBN 重复');
  if (p.volumes.length > 1 && p.volumes.some(x=>!x.name.trim())) add('warning','Missing volume label / 缺少分册标识');
  if (!v.bleed) add('warning','Zero bleed / 未设置出血');
  add('unverified','Barcode scan grade, glyph coverage, color profile / 条码扫描等级、字形覆盖、色彩配置');
  return results;
}
export const imageData = value => typeof value==='string' && /^data:image\/(png|jpeg|svg\+xml|webp);base64,[\w+/=]+$/.test(value);
export function parseProject(json) {
  const p = JSON.parse(json);
  if (p?.version !== 1 || !Array.isArray(p.volumes) || !p.volumes.length || !Array.isArray(p.authors)) throw Error('Unsupported project / 项目格式不受支持');
  const strings = ['name','isbn','isbnState','binding','price','currency','priceMode'];
  for (const v of p.volumes) {
    if (!v || strings.some(k=>typeof v[k] !== 'string') ||
        ['width','height','spine','front','back','bleed','pages'].some(k=>!Number.isFinite(v[k]) || v[k] < 0 || v[k] > (k === 'pages' ? 100000 : 1000)) ||
        v.width < 40 || v.height < 60 || v.spine < 4 || !['flapped','paperback','jacket'].includes(v.binding) ||
        !['visible','hidden','pending'].includes(v.isbnState)) throw Error('Invalid volume / 无效分册');
  }
  if (p.authors.some(x=>!x || ['name','role','bio'].some(k=>typeof x[k]!=='string'))) throw Error('Invalid contributor / 无效贡献者');
  if (p.setISBN != null && typeof p.setISBN !== 'string') throw Error('Invalid set ISBN');
  const layers=p.layers??[];
  if(!Array.isArray(layers)||layers.some(x=>!x||typeof x.id!=='string'||typeof x.name!=='string'||
    !(x.official===true||imageData(x.data))||!Number.isFinite(x.x)||!Number.isFinite(x.y)||
    !Number.isFinite(x.width)||!Number.isFinite(x.height)||x.width<=0||x.height<=0)||
    new Set(layers.map(x=>x.id)).size!==layers.length)throw Error('Invalid artwork layers');
  return {...p,layers,setISBN:p.setISBN||'',fields:p.fields||{},styles:p.styles||{},fonts:Array.isArray(p.fonts)?p.fonts.filter(x=>x && typeof x.data==='string' && /^data:[^,]*;base64,[A-Za-z0-9+/=]+$/.test(x.data)):[]};
}
export class History {
  constructor(initial) { this.present=structuredClone(initial); this.past=[]; this.future=[]; }
  commit(next) { this.past.push(this.present); if(this.past.length>30)this.past.shift(); this.present=structuredClone(next); this.future=[]; }
  undo() { if(this.past.length){this.future.push(this.present);this.present=this.past.pop();} }
  redo() { if(this.future.length){this.past.push(this.present);this.present=this.future.pop();} }
}
