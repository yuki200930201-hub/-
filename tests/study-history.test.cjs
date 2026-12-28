'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const source=read('study-history.js')+'\nStudyHistory';
const S=vm.runInNewContext(source);
const copy=value=>JSON.parse(JSON.stringify(value));

test('old towns never invent attempts from solved, mastery or reviews',()=>{
  const days=S.clean();
  assert.deepEqual(copy(days),{});
  assert.equal(S.rate(S.sum([], 'all')),'—');
  const words={answers:3,correct:1,ms:12345};
  const raw={
    '2026-12-28':{words,reading:{answers:1,correct:2,ms:1},unknown:words},
    '2026-12-29':{words:{...words,ms:-1},reading:{...words,answers:1.5}},
    '2026-02-29':{words},'2026-13-01':{words},
    'bad':{words},solved:14,mastery:{},reviews:{}
  };
  const restored=S.clean(raw);
  assert.deepEqual(copy(restored),{'2026-12-28':{words}});
  S.record(restored,'words',true,100,new Date(2026,11,28));
  assert.equal(words.answers,3);
  assert.equal(restored['2026-12-28'].words.answers,4);
  assert.deepEqual(copy(S.clean(JSON.parse(JSON.stringify(restored)))),copy(restored));
});

test('words, repeat attempts and readings keep separate times and a weighted total',()=>{
  const days=S.clean(),d=new Date(2026,11,28,7);
  S.record(days,'words',false,1250,d);
  S.record(days,'words',true,3000,d);
  S.record(days,'words',true,4500,d);
  S.record(days,'reading',false,70000,d);
  S.record(days,'reading',false,5000,new Date(2026,11,29,1));
  const total=subject=>S.sum(Object.values(days),subject);
  assert.deepEqual(copy(total('words')),{answers:3,correct:2,ms:8750});
  assert.deepEqual(copy(total('reading')),{answers:2,correct:0,ms:75000});
  assert.deepEqual(copy(total('all')),{answers:5,correct:2,ms:83750});
  assert.equal(S.rate(total('all')),'40%');
  assert.equal(S.rate(total('words')),'66.7%');
  assert.equal(S.rate(total('reading')),'0%');
  assert.equal(S.duration(total('all').ms),'1分23秒');
  assert.equal(S.duration(212),'1秒未満');
  assert.equal(S.duration(3600000),'1時間0分');
});

test('local calendar days span leap days and year boundaries without filling missing accuracy with 0%',()=>{
  const days=S.clean();
  S.record(days,'words',true,2000,new Date(2028,1,29,23,59,59));
  S.record(days,'reading',false,40000,new Date(2028,2,1,0,0));
  const entries=S.week(days,'all','2028-03-01');
  assert.equal(entries[0].day,'2028-02-24');
  assert.equal(entries[5].day,'2028-02-29');
  assert.equal(S.week(days,'words','2028-03-01')[6].answers,0);
  assert.equal(S.week(days,'all','2027-01-01')[0].day,'2026-12-26');
  assert.deepEqual(copy(S.scale(entries,'accuracy').heights),[null,null,null,null,null,100,0]);
  assert.deepEqual(copy(S.scale(entries,'ms').heights),[0,0,0,0,0,5,100]);
  assert.ok(S.scale(entries,'answers').heights.every(n=>n>=0&&n<=100));
  assert.ok(S.scale(S.week({},'all','2026-01-01'),'ms').heights.every(n=>n===0));
});

test('only time spent on the submitted question is counted, once',()=>{
  let now=0;
  const timer=S.clock(()=>now);
  timer.begin(true);
  now=3500;
  timer.cancel(); // Dismissed a word.
  now=25000; // Waiting for generation.
  timer.begin(true);
  now+=780;
  timer.visible(false);
  now+=10000;
  timer.visible(false);
  timer.visible(true);
  now+=220;
  timer.visible(true);
  now+=1000;
  assert.equal(timer.finish(),2000);
  now+=300000; // Feedback screen.
  timer.visible(true);
  assert.equal(timer.finish(),0);
  timer.begin(false);
  now+=40000;
  timer.visible(true);
  now+=952;
  assert.equal(timer.finish(),952);
  timer.begin(true);
  now+=12000;
  timer.begin(true); // Replaced an unanswered question.
  now+=100;
  assert.equal(timer.finish(),100);
});

test('foreground, page and modal events pause and resume the same clock',()=>{
  let now=0,covered=false,focus=true;
  const handlers={};
  const window={addEventListener:(name,fn)=>handlers[name]=fn};
  const document={...window,hidden:false,hasFocus:()=>focus,querySelector:()=>covered,querySelectorAll:()=>[{}]};
  class MutationObserver{constructor(onChange){handlers.dialog=onChange;}observe(){}}
  const timer=vm.runInNewContext(source,{document,window,MutationObserver,performance:{now:()=>now}}).bindClock();
  timer.begin();
  now+=250;focus=false;handlers.blur();
  now+=9000;document.hidden=true;handlers.visibilitychange();
  now+=4000;focus=true;handlers.focus();
  now+=3000;document.hidden=false;handlers.visibilitychange();
  now+=750;covered=true;handlers.dialog();
  now+=8000;covered=false;handlers.dialog();
  now+=300;handlers.pagehide();
  now+=22000;handlers.pageshow();
  now+=700;
  assert.equal(timer.finish(),2000);
});
