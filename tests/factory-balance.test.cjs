'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync(require.resolve('../game.js'),'utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const StudyHistory=vm.runInNewContext(require('node:fs').readFileSync(require.resolve('../study-history.js'),'utf8')+'\nStudyHistory');
const noop=()=>{},state={reviews:{},solved:0,studyHistory:StudyHistory.clean()},feedback={};
const ctx={state,activeProductionFacility:()=> 'factory',quizBasedFactory:()=>true,
  StudyHistory,studyTimer:{finish:()=>1250},
  resourceUnlocked:()=>true,starterGuideAllowsMaterial:()=>true,HIGH_TECH_FACTORY:{id:'high'},
  recordQuizAnswer:noop,MayorMissions:{recordAnswer:noop,measureWords:noop},corrected:[],
  document:{querySelectorAll:()=>[],getElementById:()=>feedback},wordLevel:()=>0,
  update:noop,save:noop,renderProductionChoices:noop,changeResource:(key,n)=>state[key]+=n};
const api=vm.runInNewContext([
  slice('const FACTORY_MIN=','const FACTORY_PREF='),
  src.match(/^function factoryYield.*$/m)[0],
  slice('const FACTORY_WORDS=','const factoryDecks='),
  slice('function factoryWordQuestion(','let state='),
  slice('function answer(opt,btn)',"document.getElementById('speak').addEventListener"),
  '({factoryWordQuestion,answer,min:FACTORY_MIN})'
].join('\n'),ctx);
for(let i=0;i<1900;i++){
  const tier=Math.floor(i/380)+1,q=api.factoryWordQuestion(tier,i);
  assert.equal(new Set(q[2]).size,[0,3,4,4,5,6][tier]);
  assert(q[2].includes(q[1]));
}
for(const [k,min] of Object.entries(api.min)){
  ctx.MATERIALS={[k]:{name:k}};
  ctx.PRODUCTION_CATALOG={[k]:{facility:'factory'}};
  for(let tier=1;tier<=5;tier++){
    ctx.factoryTier=tier;
    const q=api.factoryWordQuestion(tier,(tier-1)*380);
    q.material=k;
    Object.assign(state,{current:q,activeMaterial:k,answered:false,coin:0,[k]:0});
    const before=StudyHistory.sum(Object.values(state.studyHistory),'words');
    api.answer(q[2][1],{classList:{add:noop}});
    assert.equal(state.coin+state[k],0);
    state.answered=false;
    api.answer(q[1]);api.answer(q[1]);
    assert.equal(state[k],tier<min?0:[1,2,3,5,7][tier-min]);
    assert.equal(state.coin,tier<min?0:[0,1,1,2,2,3][tier]);
    const after=StudyHistory.sum(Object.values(state.studyHistory),'words');
    assert.equal(after.answers-before.answers,tier<min?0:2);
    assert.equal(after.correct-before.correct,tier<min?0:1);
    assert.equal(after.ms-before.ms,tier<min?0:2500);
    if(tier>=min)assert(feedback.textContent.includes(k+' +'+state[k]+'、コイン +'+state.coin+'枚'));
  }
}

// Reading rewards use the selected grade, independent of the word quiz tier.
ctx.READING_LEVELS=vm.runInNewContext(require('node:fs').readFileSync(require.resolve('../reading-levels.js'),'utf8')+'\nREADING_LEVELS');
ctx.activeProductionFacility=()=>ctx.HIGH_TECH_FACTORY.id;
ctx.document.querySelector=()=>null;
for(const k of ['insulated_glass','green_panel','reinforced_frame']){
  ctx.MATERIALS={[k]:{name:k}};
  ctx.PRODUCTION_CATALOG={[k]:{facility:ctx.HIGH_TECH_FACTORY.id}};
  for(const [grade,level] of ctx.READING_LEVELS.entries()){
    ctx.readingTier=grade;
    const q=Object.assign(['passage','a',['a','b','c']],{readingKey:level.key,material:k});
    Object.assign(state,{current:q,activeMaterial:k,answered:false,coin:0,[k]:0});
    api.answer('b',{classList:{add:noop}});
    assert.equal(state[k],0);
    state.answered=false;
    api.answer('a');api.answer('a');
    assert.equal(state[k],[1,2,3,5,7][grade]);
    assert.equal(state.coin,0);
    assert(feedback.textContent.includes(state[k]+'個'));
  }
}
const readings=StudyHistory.sum(Object.values(state.studyHistory),'reading');
assert.equal(readings.answers,30);
assert.equal(readings.correct,15);
assert.equal(readings.ms,37500);
assert.equal(StudyHistory.sum(Object.values(state.studyHistory),'all').correct,state.solved);
