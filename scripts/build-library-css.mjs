// 產生字體庫「用到才載入」的字型樣式表：src/fonts/library/<id>.css。
// 來源是 Fontsource 套件的 CSS；這裡只做三件事：
//  1. 去掉大於 1 MB 的字檔（Cloudflare 部署上傳大檔會失敗；被刪的檔只是舊瀏覽器用的整區後備，字元都已由其他切片涵蓋），
//  2. 中日韓字體去掉斜體（中文沒有斜體，避免多宣告上百個 @font-face），
//  3. 西文字體另外宣告「QJ Latin <字族>」：同一份字檔、unicode-range 只含西文字母與數字，中文書裡排在中文字族前面，
//     “”—… 這些中西共用的標點仍由中文字族排成全形（與 fonts.css 既有的 QJ Latin 系列相同）。
// 用法：node scripts/build-library-css.mjs
import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/fonts/library');
const MAX = 1_000_000;
const LATIN_RANGE = 'U+0020-007E, U+00A0-00B6, U+00B8-00FF, U+0131, U+0152-0153';
const LATIN_EXT_RANGE = 'U+0100-0130, U+0132-0151, U+0154-024F, U+1E00-1EFF';

const FONTS = [
  { id: 'chiron-sung-hk', pkg: 'chiron-sung-hk-webfont-truetype', css: ['css/vf.css'], cjk: true, officialFamily: 'Chiron Sung HK' },
  { id: 'chiron-hei-hk', pkg: 'chiron-hei-hk-webfont-truetype', css: ['css/vf.css'], cjk: true, officialFamily: 'Chiron Hei HK' },
  { id: 'plex-sans-kr', pkg: '@fontsource/ibm-plex-sans-kr', css: ['300.css', '400.css', '500.css', '600.css', '700.css'], cjk: true },
  { id: 'literata', pkg: '@fontsource-variable/literata', css: ['opsz.css', 'opsz-italic.css'], latin: true },
  { id: 'crimson-pro', pkg: '@fontsource-variable/crimson-pro', css: ['wght.css', 'wght-italic.css'], latin: true },
  { id: 'amiri', pkg: '@fontsource/amiri', css: ['400.css', '700.css', '400-italic.css', '700-italic.css'] },
];

mkdirSync(OUT, { recursive: true });
const selected=process.argv.slice(2);
if(selected.some(id=>!FONTS.some(f=>f.id===id)))throw Error('Unknown font ID');
for (const f of FONTS.filter(f=>!selected.length||selected.includes(f.id))) {
  const dir = join(ROOT, 'node_modules', f.pkg);
  if(f.officialFamily){
    let css=readFileSync(join(dir,f.css[0]),'utf8');
    const original="font-family: '"+f.officialFamily+" WS'";
    if(!css.includes(original))throw Error('Missing official font family');
    css=css.replaceAll(original,"font-family: '"+f.officialFamily+" Variable'");
    const pattern=/url\('\.\.\/(woff2\/[a-zA-Z0-9_./-]+\.woff2)'\)/g;
    const refs=[...css.matchAll(pattern)].map(m=>m[1]);
    if(!refs.length)throw Error('Missing official font references');
    for(const ref of new Set(refs)){
      if(ref.split('/').includes('..'))throw Error('Invalid official font path');
      const b=readFileSync(join(dir,ref));
      if(b.length>MAX||b.subarray(0,4).toString()!=='wOF2')throw Error('Invalid official font slice: '+ref);
    }
    css=css.replace(pattern,(_,ref)=>"url('"+f.pkg+"/"+ref+"')");
    writeFileSync(join(OUT,f.id+'.css'),css);
    console.log(f.id,new Set(refs).size,'official WOFF2 resources');
    continue;
  }
  const faces = [];
  const dropped = [];
  for (const file of f.css) {
    const css = readFileSync(join(dir, file), 'utf8');
    for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
      const body = m[1];
      const url = /url\(\.\/files\/([^)]+)\)/.exec(body)?.[1];
      if (!url) continue;
      if (f.cjk && /font-style:\s*italic/.test(body)) continue;
      if (statSync(join(dir, 'files', url)).size > MAX) { dropped.push(url); continue; }
      faces.push(body.replace(/url\(\.\/files\/([^)]+)\)/, `url('${f.pkg}/files/$1')`).trim().replace(/\n\s*/g, '\n  '));
    }
  }
  const out = [`/* 由 scripts/build-library-css.mjs 產生，請勿手改。${f.pkg}（SIL OFL 1.1）。用到才載入，見 src/core/fontLoader.ts */`];
  if (dropped.length) out.push(`/* 略過大於 1 MB 的後備字檔：${dropped.join(', ')} */`);
  for (const b of faces) out.push(`@font-face {\n  ${b}\n}`);
  if (f.latin) {
    for (const b of faces) {
      const fam = /font-family:\s*'([^']+)'/.exec(b)[1];
      const sub = /files\/[a-z-]+?-(latin-ext|latin)-/.exec(b)?.[1];
      if (!sub) continue;
      out.push(`@font-face {\n  ${b.replace(/font-family:\s*'[^']+'/, `font-family: 'QJ Latin ${fam}'`).replace(/unicode-range:[^;]*;/, `unicode-range: ${sub === 'latin' ? LATIN_RANGE : LATIN_EXT_RANGE};`)}\n}`);
    }
  }
  writeFileSync(join(OUT, `${f.id}.css`), out.join('\n') + '\n');
  console.log(f.id, faces.length, 'faces', dropped.length ? `dropped ${dropped.join(',')}` : '');
}
