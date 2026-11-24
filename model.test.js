import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialVolume,isbn,dimensions,parseProject,checkProject,History} from './model.js';
const sample=()=>({version:1,authors:[],volumes:[{...initialVolume}]});
test('ISBN supports hyphens and rejects wrong checksum or prefix',()=>{
  assert.deepEqual(isbn('978-7-01-026815-6'),{digits:'9787010268156',valid:true});
  assert.equal(isbn('9787010268157').valid,false);
  assert.equal(isbn('4006381333931').valid,false);
  assert.equal(isbn('9791234567896').valid,true);
});
test('dimensions and asymmetric flaps',()=>{
  assert.deepEqual(dimensions(initialVolume).page,[534,246]);
  assert.deepEqual(dimensions(initialVolume,'proof-bleed').page,[554,266]);
  assert.deepEqual(dimensions(initialVolume,'marks').page,[550,262]);
  assert.deepEqual(dimensions(initialVolume,'digital-clean').page,[528,240]);
  assert.deepEqual(dimensions({...initialVolume,width:148,height:210,front:60,back:55}).page,[445,216]);
  assert.deepEqual(dimensions({...initialVolume,binding:'paperback'}).page,[374,246]);
});
test('pending, invalid and duplicate ISBNs have distinct preflight outcomes',()=>{
  const p=sample();
  assert.equal(checkProject({...p,setISBN:''},0).some(i=>i.status==='unverified'&&i.message.includes('assignment')),true);
  p.volumes.push({...initialVolume,isbn:'9787010268156',name:'下'});
  assert.equal(checkProject(p,0).some(i=>i.status==='error'&&i.message.includes('Duplicate')),true);
  p.volumes[1].isbn='9787010268157';
  assert.equal(checkProject(p,1).some(i=>i.status==='error'&&i.message.includes('Invalid ISBN')),true);
  p.volumes[1].isbn='';p.volumes[1].isbnState='pending';
  assert.equal(checkProject(p,1).some(i=>i.status==='warning'&&i.message.includes('pending')),true);
});
test('versioned JSON and history preserve contributors and volume configuration',()=>{
  const p=parseProject(JSON.stringify(sample())), h=new History(p);
  const next=structuredClone(p);next.authors.push({name:'김 李 A',role:'译',bio:'Author'});
  next.volumes.push({...initialVolume,name:'下册',width:148});
  h.commit(next);assert.deepEqual(parseProject(JSON.stringify(h.present)).authors,next.authors);
  h.undo();assert.equal(h.present.volumes.length,1);h.redo();assert.equal(h.present.volumes[1].width,148);
  assert.throws(()=>parseProject(JSON.stringify({...p,version:2})));
});
