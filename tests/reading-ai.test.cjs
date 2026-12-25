'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const pack=require('../reading-pack.js');
const read=name=>fs.readFileSync(name+'.js','utf8');
const lessons=vm.runInNewContext(['reading-levels','reading-bank','high-tech-data'].map(read).join('\n')+
  '\n({levels:READING_LEVELS,grades:GRADED_READING_BANK,starter:AI_READING_BANK,legacy:HIGH_TECH_QUIZ})');
const {levels,grades,starter,legacy}=lessons;
const decks=new Map(levels.map(({key},i)=>[key,i?pack.create(grades[i-1],[]):pack.create(starter,legacy)]));
const source=['reading-local','reading-scenes','reading-ai'].map(read).join('\n');
function generator(LanguageModel,timeout){
  const ctx={LanguageModel,AbortController,setTimeout,clearTimeout};
  vm.runInNewContext(source,ctx);
  return ctx.TownReadingAI.create(levels,decks,pack,timeout);
}
const signal=new AbortController().signal;
test('compact model generates valid unseen passages per grade with no network or native API',async()=>{
  const ai=generator();
  for(const [grade,{key}] of levels.entries()){
    const seen=new Set(decks.get(key).all.map(row=>row[3]));
    for(let i=0;i<41;i++){
      const {row,source}=await ai.generate(grade,[],signal);
      assert.equal(source,'小型AI');
      assert.ok(pack.isLive(key,row));
      assert.ok(!seen.has(row[3]));
      seen.add(row[3]);
    }
  }
});

const example={
  passage:starter[0][3].replace('The town','The town council'),
  choices:starter[0][2],answer:starter[0][1]
};
const correct='ABC'[[...example.choices].sort().indexOf(example.answer)];
function mock(){
  return {
    status:'available',created:0,closed:0,question:example,verdict:correct,
    async availability(){return this.status;},
    async create(){
      this.created++;
      return {
        prompt:async(_,opts)=>{
          if(this.hang)return new Promise(()=>{});
          return JSON.stringify(opts.responseConstraint.type==='object'?this.question:this.verdict);
        },
        destroy:()=>{this.closed++;}
      };
    }
  };
}
test('native passage needs an independent answer check and cannot repeat pending, recent or previous reviews',async()=>{
  const model=mock(),ai=generator(model);
  const {row,source}=await ai.generate(2,[],signal);
  assert.equal(source,'端末AI');
  assert.equal(row[3],example.passage);
  assert.equal(model.created,2);
  assert.equal(model.closed,2);
  assert.equal((await ai.generate(2,[],signal)).source,'小型AI');
  const pending=pack.liveRow(levels[1].key,example);
  assert.equal((await ai.generate(1,[{prompt:pending[0]}],signal)).source,'小型AI');
  assert.equal((await ai.generate(0,[],signal,pack.liveRow('reading',example))).source,'小型AI');
  assert.equal(model.closed,model.created);
});
test('no download, invalid output, a wrong verdict, timeout and cancellation all release sessions',async()=>{
  const model=mock(),ai=generator(model,30);
  model.status='downloadable';
  assert.equal((await ai.generate(1,[],signal)).source,'小型AI');
  assert.equal(model.created,0);
  model.status='available';
  model.question={...example,passage:'___.'};
  assert.equal((await ai.generate(1,[],signal)).source,'小型AI');
  assert.equal(model.created,1);
  model.question=example;
  model.verdict='X';
  assert.equal((await ai.generate(1,[],signal)).source,'小型AI');
  model.hang=true;
  assert.equal((await ai.generate(1,[],signal)).source,'小型AI');
  const controller=new AbortController();
  const request=ai.generate(0,[],controller.signal);
  await new Promise(resolve=>setImmediate(resolve));
  controller.abort();
  assert.equal(await request,null);
  assert.equal(await ai.generate(1,[],controller.signal),null);
  assert.equal(model.created,model.closed);
});
test('only valid generated reviews survive a reload, retain their original question and count same-grade answers',async()=>{
  const game=read('game');
  const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
  const state={reviews:{}};
  const {record,restore}=vm.runInNewContext(section('const REVIEW_GAP=','const wordNumbers=')+
    section('function recordQuizAnswer(','function nextFactoryWord(')+
    '\n({record:recordQuizAnswer,restore:restoreReviews})',
    {state,FACTORY_WORDS:[],WORDS_PER_TIER:380,readingDecks:decks,READING_PACK:pack});
  const row=pack.liveRow('reading',example);
  record('reading',row[0],false,row);
  state.reviews=restore(JSON.parse(JSON.stringify(state.reviews)));
  const saved=state.reviews.reading[0];
  assert.deepEqual(saved.reading,JSON.parse(JSON.stringify(row)));
  record('reading2','another',true);
  assert.equal(saved.left,3);
  for(const next of starter.slice(0,3))record('reading',next[0],true,next);
  assert.equal(saved.left,0);
  record('reading',row[0],false,saved.reading);
  assert.equal(state.reviews.reading[0].left,3);
  record('reading',row[0],true,saved.reading);
  assert.equal(state.reviews.reading.length,0);
  const old={prompt:legacy[0][0],left:2};
  const restored=restore({reading:[old,{...saved,reading:[...row.slice(0,3),'___']},saved,saved],reading2:[saved]});
  assert.equal(restored.reading.length,2);
  assert.equal(restored.reading[0].prompt,old.prompt);
  assert.equal(restored.reading[1].reading[3],row[3]);
  assert.equal(restored.reading2.length,0);
});
