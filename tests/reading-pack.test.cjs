'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {create,clean}=require('../reading-pack.js');
const starter=vm.runInNewContext(fs.readFileSync('reading-bank.js','utf8')+'\nAI_READING_BANK');
const fallback=vm.runInNewContext(fs.readFileSync('high-tech-data.js','utf8')+'\nHIGH_TECH_QUIZ');
test('preloaded original questions rotate without a repeat before the first pass; reviews take priority',()=>{
 assert.equal(starter.length,6);
 const deck=create(starter,fallback,()=>0);
 const seen=new Set();let item;
 for(let i=0;i<starter.length;i++){
   item=deck.next(item,[]);assert.ok(!seen.has(item));seen.add(item);
 }
 assert.notEqual(deck.next(item,[]),item);
 assert.equal(deck.next(item,[{prompt:starter[0][0],left:0}]),starter[0]);
 assert.equal(deck.next(item,[{prompt:fallback[0][0],left:0}]),fallback[0]);
 assert.equal(create(undefined,fallback,()=>0).next(null,[]),fallback[0]);
 assert.equal(deck.next(item,starter.map(row=>({prompt:row[0],left:1}))),fallback[0]);
 assert.equal(clean([starter[0],starter[0],['bad']]).length,1);
});
