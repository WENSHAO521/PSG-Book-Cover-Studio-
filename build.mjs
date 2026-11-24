import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
const assets=['index.html','studio.css','studio.js','model.js','renderer.js','labels.js','archive.js','catalog.js','library-view.js','export-center.js','original.html'];
await mkdir('dist',{recursive:true});
await Promise.all(assets.map(p=>copyFile(p,'dist/'+p)));
const original=await readFile('original.html','utf8');
const embed=JSON.stringify(original).replace(/</g,'\\u003c');
const js=(await Promise.all(['model.js','renderer.js','labels.js','archive.js','catalog.js','library-view.js','export-center.js','studio.js'].map(async f=>(await readFile(f,'utf8'))
  .replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'')
  .replace(/^const source=await fetch\(.*;$/m,()=> 'const source='+embed+';')))).join('\n').replace(/<\/script/gi,'<\\/script');
const css=await readFile('studio.css','utf8');
const html=(await readFile('index.html','utf8'))
  .replace('<link rel="stylesheet" href="studio.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="studio.js"></script>',()=>'<script type="module">'+js+'</script>');
await writeFile('dist/PSG-Book-Cover-Studio-offline.html',html);
