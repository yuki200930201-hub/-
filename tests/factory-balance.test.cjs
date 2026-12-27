'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync(require.resolve('../game.js'),'utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const noop=()=>{},state={reviews:{},solved:0},feedback={};
const ctx={state,activeProductionFacility:()=> 'factory',quizBasedFactory:()=>true,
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
    api.answer(q[2][1],{classList:{add:noop}});
    assert.equal(state.coin+state[k],0);
    state.answered=false;
    api.answer(q[1]);api.answer(q[1]);
    assert.equal(state[k],tier<min?0:[1,2,3,5,7][tier-min]);
    assert.equal(state.coin,tier<min?0:[0,1,1,2,2,3][tier]);
    if(tier>=min)assert(feedback.textContent.includes(k+' +'+state[k]+'、コイン +'+state.coin+'枚'));
  }
}
