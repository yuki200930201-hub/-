'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {clean,create}=require('../reading-pack.js');
const {levels,bank}=vm.runInNewContext(fs.readFileSync('reading-levels.js','utf8')+'\n({levels:READING_LEVELS,bank:GRADED_READING_BANK})');
test('five independent grades and ascending rewards, retaining the original review key',()=>{
 assert.equal(levels.map(x=>x.label+':'+x.reward).join('|'),'3級:1|準2級:2|2級:3|準1級:4|1級:5');
 assert.equal(levels[0].key,'reading');
 assert.equal(new Set(levels.map(x=>x.key)).size,5);
 assert.equal(bank.length,4);
 assert.equal(clean(bank.flat()).length,16);
 for(const grade of bank){
  assert.equal(grade.length,4);
  const deck=create(grade,[],()=>0);
  const first=deck.next(null,[]);let current=first;const seen=new Set([first]);
  for(let i=0;i<3;i++){current=deck.next(current,[{prompt:first[0],left:3-i}]);assert.ok(!seen.has(current));seen.add(current);}
  assert.equal(deck.next(current,[{prompt:first[0],left:0}]),first);
 }
});
