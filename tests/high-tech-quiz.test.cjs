const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const data=fs.readFileSync(path.join(__dirname,'../high-tech-data.js'),'utf8');
const {factory,items,quiz}=vm.runInNewContext(data+'\n({factory:HIGH_TECH_FACTORY,items:HIGH_TECH_ITEMS,quiz:HIGH_TECH_QUIZ})');
assert.equal(factory.unlockLevel,30);
assert.deepEqual(Object.keys(items),['insulated_glass','green_panel','reinforced_frame']);
assert.equal(new Set(Object.values(items).map(x=>x.housing)).size,3);
assert.ok(quiz.length>=10);
assert.equal(new Set(quiz.map(q=>q[3])).size,quiz.length);
assert.equal(quiz.length,12);
assert.equal(new Set(quiz.map(q=>q[0])).size,quiz.length);
assert.equal(quiz[0][0],'Why does Mia open the windows in the morning?','saved reading review ID');
for(const [q,correct,options,passage] of quiz){
  assert.ok(q.endsWith('?')); // Stable legacy review identifier, not shown.
  assert.equal(passage.split('___').length,2);
  assert.ok(!passage.toLowerCase().includes(correct.toLowerCase()),'the complete answer is not already printed');
  assert.ok(options.every(choice=>/^[A-Za-z][A-Za-z ]+$/.test(choice)));
  assert.equal(options.length,3);
  assert.equal(new Set(options).size,3);
  assert.equal(options.filter(answer=>answer===correct).length,1);
  assert.ok(passage.split(/\s+/).length>=55);
}
console.log('High-tech factory: Lv.30, three housing materials and twelve original passages with one blank and three English options each.');

const production=fs.readFileSync(path.join(__dirname,'../production-data.js'),'utf8');
const {recipe,catalog}=vm.runInNewContext(production+'\n'+data+'\n({recipe:highTechExchangeRecipe,catalog:PRODUCTION_ITEMS})');
for(const id of Object.keys(items)){
  assert.equal(recipe(id,49),null);
  const offer=recipe(id,50);
  assert.equal(offer.amount,1);
  assert.equal(Object.keys(offer.cost).length,3);
  assert.equal(offer.cost.electronic_parts,5);
  for(const [k,count] of Object.entries(offer.cost)){
    assert.ok(catalog[k]&&catalog[k].level<=50);
    assert.ok(Number.isInteger(count)&&count>0);
  }
}
assert.equal(recipe('smart_core',50),null);
assert.equal(recipe('toString',50),null);
console.log('High-tech exchange: only three valid recipes, gated at Lv.50, no locked or recursive ingredients.');
