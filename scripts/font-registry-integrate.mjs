// Local developer command, never run during website build or at runtime.
// Activate exactly the pinned batch only after installed bytes and lockfile match.
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validateCss,validatePlan} from './font-registry-preflight.mjs';
import {verifyInstalled} from './font-registry-installed.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const MAX=1_000_000;
const USES=['title','subtitle','author','role','author2','role2','spine','flap','titlePage','body','colophon'];
const CLASSIFICATION={
  'noto-serif-hk':{scripts:['hant','latin'],category:'classic',base:'serif',native:'Noto Serif HK',note:'香港繁體宋體；地區字形仍須核對。'},
  'biz-udmincho':{scripts:['ja','latin'],category:'classic',base:'serif',native:'BIZ UDMincho',note:'日文通用設計明朝體。'},
  'gowun-dodum':{scripts:['ko','latin'],category:'modern',base:'sans',native:'Gowun Dodum',note:'韓文無襯線，僅有 Regular 字重。'},
  'stix-two-text':{scripts:['latin'],category:'classic',base:'serif',native:'STIX Two Text',latinAlias:true,note:'西文學術襯線，含正常體與斜體；不是數學公式專用字體。'},
};
const LICENSE={id:'OFL-1.1',name:'SIL Open Font License 1.1',url:'https://openfontlicense.org',commercial:true,web:true,redistribute:true,subset:true,pdfEmbed:true};
const LATIN=[[0x20,0x7e],[0xa0,0xb6],[0xb8,0xff],[0x131,0x131],[0x152,0x153]];
const LATIN_EXT=[[0x100,0x130],[0x132,0x151],[0x154,0x24f],[0x1e00,0x1eff]];
function intersectRanges(raw,allowed){
  const result=[];
  for(const token of raw.split(',')){
    const m=/^U\+([0-9a-f]{1,6})(?:-([0-9a-f]{1,6}))?$/i.exec(token.trim());
    check(m,'unsupported Unicode range: '+token);
    const a=parseInt(m[1],16),b=parseInt(m[2]??m[1],16);
    check(a<=b&&b<=0x10ffff,'invalid Unicode range');
    for(const [x,y] of allowed){
      const lo=Math.max(a,x),hi=Math.min(b,y);
      if(lo<=hi)result.push('U+'+lo.toString(16).toUpperCase()+(lo===hi?'':'-'+hi.toString(16).toUpperCase()));
    }
  }
  return [...new Set(result)].join(', ');
}
export function buildCandidateCss(font,cssFiles,assets){
  const classification=CLASSIFICATION[font.id];
  check(classification,font.id+': publishing classification not reviewed');
  const byPath=new Map(assets.map(a=>[a.path,a]));
  const result=[],aliases=[];
  for(const name of font.css){
    const css=cssFiles[name];
    validateCss(font,name,css);
    for(const [,body] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)){
      const urls=[...body.matchAll(/url\(\s*['"]?\.\/(files\/[a-z0-9-]+\.woff2)['"]?\s*\)/gi)].map(m=>m[1]);
      check(urls.length===1,font.id+': expected exactly one WOFF2 per face');
      const asset=byPath.get(urls[0]);
      check(asset&&asset.bytes<=MAX,font.id+': missing or oversized referenced WOFF2 '+urls[0]);
      const get=k=>new RegExp(k+':\\s*([^;]+);').exec(body)?.[1]?.trim();
      const weight=get('font-weight'),style=get('font-style'),range=get('unicode-range');
      // Reconstruct only known descriptors; preserve the original range and every face.
      const declaration=(family,r)=>"@font-face {\n  font-family: '"+family+"';\n  font-style: "+style+";\n  font-display: swap;\n  font-weight: "+weight+";\n  src: url('"+font.package+"/"+asset.path+"') format('"+(font.variant==='variable'?'woff2-variations':'woff2')+"');\n  unicode-range: "+r+";\n}";
      result.push(declaration(font.family,range));
      if(classification.latinAlias){
        const subset=/-(latin-ext|latin)-/.exec(asset.path)?.[1];
        if(subset){
          const narrow=intersectRanges(range,subset==='latin'?LATIN:LATIN_EXT);
          if(narrow)aliases.push(declaration('QJ Latin '+font.family,narrow));
        }
      }
    }
  }
  check(result.length>0,font.id+': no generated faces');
  if(classification.latinAlias)check(aliases.length>0,font.id+': missing Latin-only faces');
  return '/* Generated from verified Fontsource '+font.package+'@'+font.version+'; do not edit. */\n'+[...result,...aliases].join('\n')+'\n';
}
export function buildRegistryModule(plan){
  validatePlan(plan);
  const fonts=plan.candidates.map(font=>{
    const c=CLASSIFICATION[font.id];check(c,font.id+': publishing classification not reviewed');
    const {latinAlias,...fields}=c;
    return {id:font.id,family:font.family,label:font.label,...fields,uses:USES,weights:font.weights,
      ...(font.variant==='variable'?{axes:[{tag:'wght',name:'字重',min:Math.min(...font.weights),max:Math.max(...font.weights),default:400}]}:{}),
      italic:font.styles.includes('italic'),load:'lazy',pkg:font.package,
      source:{name:'Fontsource',url:'https://github.com/fontsource/font-files/tree/'+plan.upstream.commit+'/fonts/'+(font.variant==='variable'?'variable':'google')+'/'+font.id,version:font.version},license:LICENSE};
  });
  const loaders=fonts.map(f=>'  '+JSON.stringify(f.id)+": () => import('../fonts/library/"+f.id+".css'),").join('\n');
  const latin=fonts.filter(f=>CLASSIFICATION[f.id].latinAlias).map(f=>f.family);
  return "// Generated by scripts/font-registry-integrate.mjs; do not hand-edit.\nimport type { LibraryFont } from './fontLibrary';\nexport const REGISTRY_FONTS: LibraryFont[] = "+JSON.stringify(fonts,null,2)+";\nexport const REGISTRY_LOADERS: Record<string, () => Promise<unknown>> = {\n"+loaders+"\n};\nexport const REGISTRY_LATIN_ONLY: string[] = "+JSON.stringify(latin)+";\n";
}
async function main(){
  const [reportPath,...extra]=process.argv.slice(2);
  check(reportPath&&!extra.length,'usage: node scripts/font-registry-integrate.mjs PREFLIGHT_JSON');
  const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
  const json=async p=>JSON.parse(await readFile(p,'utf8'));
  const plan=validatePlan(await json(resolve(root,'config/font-registry-candidates.json')));
  const manifest=await json(resolve(root,'config/font-registry-assets.json'));
  const report=await json(resolve(reportPath));
  const lock=await json(resolve(root,'package-lock.json')),pkg=await json(resolve(root,'package.json'));
  for(const font of plan.candidates){
    check(pkg.dependencies?.[font.package]===font.version&&lock.packages?.['']?.dependencies?.[font.package]===font.version,font.id+': install exact dependency first');
  }
  await verifyInstalled(plan,manifest,root,report,lock);
  const outputs=new Map();
  for(const font of plan.candidates){
    const cssFiles=Object.fromEntries(await Promise.all(font.css.map(async name=>[name,await readFile(resolve(root,'node_modules',font.package,name),'utf8')])));
    const assets=manifest.candidates.find(c=>c.id===font.id).files;
    outputs.set(resolve(root,'src/fonts/library',font.id+'.css'),buildCandidateCss(font,cssFiles,assets));
  }
  outputs.set(resolve(root,'src/core/fontRegistry.generated.ts'),buildRegistryModule(plan));
  // No output is written until every candidate and generated declaration has passed.
  for(const [path,content] of outputs){await mkdir(dirname(path),{recursive:true});await writeFile(path,content);}
  console.log('Verified and generated '+plan.candidates.length+' lazy fonts. Run typecheck, tests, build and publication proofs before committing or deployment.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('Font Registry integration failed: '+e.message);process.exitCode=1;});
