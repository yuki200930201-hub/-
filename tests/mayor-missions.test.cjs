'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>readFileSync(path.join(__dirname,'..',name),'utf8');
const game=read('game.js');
const section=(from,to)=>{
  const i=game.indexOf(from),j=game.indexOf(to,i);
  assert.ok(i>=0&&j>i,from);
  return game.slice(i,j);
};
const {M,types,grades}=vm.runInNewContext(
  ['production-data.js','trade-exchange.js','high-tech-data.js','land-expansion.js','leisure.js','reading-levels.js','mayor-missions.js'].map(read).join('\n')+
  '\n'+section('const MAP_COLS=','const FACTORY_PREF=')+
  section('const MAX_INFRASTRUCTURE_LEVEL=','// 最初に建てられる施設')+
  section('const missionTypes=','const mayorGift=')+
  '({M:MayorMissions,types:missionTypes,grades:READING_LEVELS})');
const copy=value=>JSON.parse(JSON.stringify(value));
function town(){
  return {missions:M.clean(),coin:3,materials:{iron:4,wood:0,electronic_parts:0},
    exchange:{park:0,land:{survey_map:0,land_deed:0,development_permit:0},landOrder:{basic:'iron'}},
    population:0,solved:0,highestTownLevel:1,level:1,grid:[],land:{bought:[],existing:['north-1']}};
}
const full=()=>M.clean({best:Object.fromEntries(M.themes.map(t=>[t.key,t.stages.at(-1).target]))});
const done=m=>M.summary(m).done;

test('40 topics, 200 distinct achievable stages, with exact thresholds and rank rewards',()=>{
  const targets={
    solved:[1,25,100,1000,5000],streak:[3,5,10,20,30],review:[1,10,50,200,500],
    days:[1,3,7,30,100],mastered:[1,10,50,200,500],
    level:[2,8,15,30,62],population:[5,50,250,1000,3000],roads:[5,20,50,100,250],plots:[1,3,5,10,20],
    homes:[1,5,15,30,60],homeTypes:[1,2,3,4,5],topHomes:[1,3,5,10,20],future:[1,3,5,10,20],
    services:[1,2,4,6,7],facilities:[2,5,10,16,25],topFacilities:[1,3,5,10,20],happy:[5,50,100,500,1000],
    parks:[1,2,4,6,8],venues:[1,3,5,8,12],both:[1,5,10,20,40],bonus:[1,3,5,7,10],
    stores:[1,3,5,7,9],craft:[1,10,50,100,300],trade:[1,5,15,30,75],tax:[1,25,100,500,2000]
  };
  for(let i=1;i<=5;i++){
    targets['understand'+i]=[5,25,100,200,380];
    targets['learn'+i]=[1,10,50,100,200];
    targets[grades[i-1].key]=[1,2,3,5,10];
  }
  const ids=new Set();
  assert.equal(M.total,200);
  assert.equal(M.themes.filter(t=>t.category==='study').length,20);
  assert.equal(M.themes.filter(t=>t.category==='town').length,20);
  for(const {category,key,goal,stages} of M.themes){
    assert.equal(goal.split('{}').length,2);
    assert.deepEqual(copy(stages.map(s=>s.target)),targets[key]);
    stages.forEach(({id,target,stars,reward},index)=>{
      assert.ok(!ids.has(id));ids.add(id);
      assert.equal(done(M.clean({best:{[key]:target-1}})),index,key);
      assert.equal(done(M.clean({best:{[key]:target}})),index+1,key);
      assert.equal(reward.coin,(category==='study'?[0,2,5,10,20,40]:[0,1,2,4,8,15])[stars]);
      assert.equal(reward.iron||reward.wood||reward.electronic_parts,(category==='study'?[0,2,3,5,8,12]:[0,1,2,3,5,8])[stars]);
      assert.equal(reward.survey_map,reward.land_deed);
      assert.equal(reward.land_deed,reward.development_permit);
    });
  }
  assert.equal(ids.size,200);
});

test('quiz streaks cross factories and reloads, reset on errors, days and grades count independently',()=>{
  let m=M.clean();
  const day=new Date(2026,11,18,23,59);
  M.recordAnswer(m,false,grades[0].key,day);
  assert.equal(done(m),0);
  M.recordAnswer(m,true,null,day);
  M.recordAnswer(m,true,grades[0].key,day);
  m=M.clean(copy(m));
  M.recordAnswer(m,true,grades[1].key,new Date(2026,11,19,0,1));
  M.recordAnswer(m,true,grades[1].key,day);
  assert.equal(m.best.streak,4);
  assert.equal(m.best.days,2);
  assert.equal(m.best[grades[0].key],1);
  assert.equal(m.best[grades[1].key],2);
  M.recordAnswer(m,false,null,day);
  assert.equal(m.streak,0);
  assert.equal(m.best.streak,4);
  for(let n=0;n<100;n++) M.recordAnswer(m,true,grades[n%5].key,new Date(2027,0,n+1));
  assert.equal(m.days.length,100);
  assert.equal(m.best.streak,30);
  for(const {key} of grades)assert.equal(m.best[key],10);
});

test('corrected words and spaced promotions are unique, mastery peaks survive mistakes and old saves',()=>{
  const m=M.clean();
  M.measureWords(m,{1:[3],2:[2],380:[1],381:[4],1900:[5]},380,[2,1,1]);
  assert.equal(m.best.review,4);
  assert.equal(m.best.understand1,2);
  assert.equal(m.best.learn2,1);
  assert.equal(m.best.learn5,1);
  assert.equal(m.best.mastered,1);
  M.measureWords(m,{2:[3],380:[1]},380,[1,2]);
  assert.equal(m.best.review,4);
  assert.equal(m.best.mastered,1);
  assert.equal(m.best.learn5,1);
  const all=Object.fromEntries(Array.from({length:1900},(_,i)=>[i+1,[5]]));
  M.measureWords(m,all,380);
  assert.equal(m.reviewed.length,500);
  assert.equal(done(m),60); // 50 tiered goals + all review and Lv.5 goals
  assert.equal(done(M.clean(copy(m))),60);
});

test('town history counts real buildings, distinct types, coverage overlap and paid plots',()=>{
  const s=town();
  function measure(homes=[],bonus=0,demand=0,score=100){
    return M.measureTown(s,types,{score,totalDemand:demand},{total:bonus,byHome:new Map(homes.map((v,i)=>[i,v]))});
  }
  s.level=80;
  assert.equal(measure(),null);
  assert.equal(done(s.missions),0);
  s.population=5;
  s.grid=[{id:'town_office'},{id:'occupied',anchor:0},{id:'house',residentialLevel:0},{id:'park'}];
  assert.equal(measure(),0);
  assert.equal(s.missions.best.level,1);
  for(const key of ['homes','happy','plots','future'])assert.ok(!s.missions.best[key]);
  s.grid.push({id:'house',houseDesign:'a',residentialLevel:5},{id:'house',houseDesign:'b',residentialLevel:1},
    {id:'eco_tower',residentialLevel:0},{id:'future_home',residentialLevel:1},
    {id:'water_tower',infrastructureLevel:5},{id:'water_tower'},{id:'water_tank'},
    {id:'wind_plant'},{id:'workshop'},{id:'park'},{id:'cafe'});
  s.land.bought.push('north-2');
  measure([{park:1,entertainment:1},{park:0,entertainment:1}],1.9,130,99);
  const best=s.missions.best;
  assert.equal(best.homes,3);assert.equal(best.homeTypes,2);assert.equal(best.topHomes,1);assert.equal(best.future,1);
  assert.equal(best.plots,1);assert.equal(best.services,2);assert.equal(best.facilities,3);assert.equal(best.topFacilities,1);
  assert.equal(best.stores,1);assert.equal(best.parks,1);assert.equal(best.venues,1);
  assert.equal(best.both,1);assert.equal(best.bonus,1.9);assert.ok(!best.happy);
  measure([],0,130,100);assert.equal(best.happy,5);
  const before=copy(best);s.grid=[];s.population=0;
  assert.equal(measure(),null);assert.deepEqual(copy(best),before);
});

test('real building catalogue, 1900 words and action counters can reach all 200 goals',()=>{
  const s=town();
  for(const [id,t] of types) if(t.home||t.service||t.store||t.park||t.venue)
    s.grid.push({id,residentialLevel:5,infrastructureLevel:5});
  s.grid.push(...Array(60).fill({id:'future_home',residentialLevel:5}),...Array(250).fill({id:'road'}));
  s.solved=5000;s.population=3000;s.highestTownLevel=62;s.land.bought=Array(20).fill('plot');
  M.measureTown(s,types,{score:100,totalDemand:100},{total:10,byHome:new Map(Array.from({length:40},(_,i)=>[i,{park:4,entertainment:6}]))});
  M.measureWords(s.missions,Object.fromEntries(Array.from({length:1900},(_,i)=>[i+1,[5]])),380);
  for(let n=1;n<=100;n++) M.recordAnswer(s.missions,true,grades[n%5].key,new Date(2027,0,n));
  for(const [key,num] of [['craft',300],['tax',2000],['trade',75]])s.missions=M.increment(s.missions,key,num);
  assert.equal(done(s.missions),200);
});

test('individual and bulk rewards are atomic, safe on failed storage, idempotent on reload',()=>{
  const s=town();s.missions=full();
  const original=copy(s);
  assert.ok(M.collect(s,'all',()=>false).error);
  assert.deepEqual(copy(s),original);
  assert.throws(()=>M.collect(s,'all',()=>{throw Error('QuotaExceededError')}),/QuotaExceededError/);
  assert.deepEqual(copy(s),original);
  let saves=0;
  const ok=()=>{saves++;return true};
  assert.ok(M.collect(s,'fake',ok).error);
  assert.equal(saves,0);
  const gain=M.collect(s,'solved-1',ok).gain;
  assert.deepEqual(copy(gain),{coin:2,iron:2});
  assert.equal(s.coin,5);
  assert.ok(M.collect(s,'solved-1',ok).error);
  assert.equal(saves,1);
  assert.equal(M.collect(s,'all',ok).count,199);
  assert.equal(saves,2);
  assert.equal(s.coin,3+2414);
  assert.equal(s.materials.iron+s.materials.wood+s.materials.electronic_parts,4+1075);
  assert.equal(s.exchange.park,32);
  assert.deepEqual(copy(s.exchange.land),{survey_map:8,land_deed:8,development_permit:8});
  assert.equal(s.exchange.landOrder.basic,'iron');
  s.missions=M.clean(copy(s.missions));
  assert.equal(done(s.missions),200);assert.equal(M.summary(s.missions).pending.length,0);
  assert.ok(M.collect(s,'all',ok).error);assert.equal(saves,2);
});

test('bad saved entries do not grant fabricated rewards or hide unclaimed real goals',()=>{
  const s=town();
  s.missions=M.clean({best:{tax:'2000',solved:-1,level:Infinity,craft:1.9,bonus:NaN},days:[null,null],
    streak:-1,claimed:['fake','solved-1','solved-1'],reviewed:[-1,0,1,1,1901]});
  assert.deepEqual(copy(s.missions.claimed),['solved-1']);
  assert.deepEqual(copy(s.missions.reviewed),[1]);
  assert.equal(done(s.missions),2);
  assert.deepEqual(copy(M.summary(s.missions).pending.map(stage=>stage.id)),['review-1']);
  assert.ok(M.collect(s,'review-1',()=>true).gain);
  assert.ok(M.collect(s,'all',()=>true).error);
  s.missions=full();s.coin=Number.MAX_SAFE_INTEGER;
  const before=copy(s);
  assert.ok(M.collect(s,'all',()=>true).error);
  assert.deepEqual(copy(s),before);
});

test('town office owns the gift and reward claims, preserving old town history across moves and rebuilding',()=>{
  const state=town();
  state.grid=[{id:'mayor_residence'}];
  state.missions=M.clean({best:{solved:25},claimed:['solved-1']});
  let open=false,saves=0;
  const notices=[],gift={hidden:true,style:{},addEventListener(name,fn){this[name]=fn;}};
  const dialog={open(){open=true;},isOpen:()=>open,notify:(n,built)=>notices.push([n,built])};
  const ctx={state,MayorMissions:M,missionTypes:types,leisure:{total:0,byHome:new Map()},
    document:{getElementById:()=>gift},createMayorDialog:()=>dialog,saveWritable:true,
    infiniteResourcesEnabled:()=>false,townCloud:null,placementPreview:null,restrictedStarterStep:null,
    starterGuideOpen:false,starterFinishPending:false,closeLeisureDetails(){},setMenuOpen(){},
    save(){saves++;return true;},update:()=>refresh(),
    meshes:[-.5,.5].map(x=>({giftAnchor:{matrixWorld:{x,y:.25}}})),
    innerWidth:200,innerHeight:200,camera:{},THREE:{Vector3:class{
      setFromMatrixPosition(p){this.x=p.x;this.y=p.y;this.z=0;}project(){}
    }}};
  const api=vm.runInNewContext(section('const mayorGift=','function update(){')+
    '({updateMissions,positionMayorGift,claimMission})',ctx);
  function refresh(){api.updateMissions({score:100,totalDemand:0});api.positionMayorGift();}
  refresh();
  state.solved=100;refresh();
  assert.deepEqual(notices,[[1,false]]);
  gift.click();assert.equal(open,false);assert.equal(gift.hidden,true);
  assert.equal(M.summary(state.missions).pending.length,2);
  state.grid.push({id:'town_office'});refresh();
  assert.equal(gift.hidden,false);
  assert.equal(gift.style.transform,'translate(150px,75px) translate(-50%,-75%)');
  ctx.meshes[1].giftAnchor.matrixWorld.y=.5;
  api.positionMayorGift();
  assert.equal(gift.style.transform,'translate(150px,50px) translate(-50%,-75%)');
  gift.click();assert.equal(open,true);
  assert.ok(api.claimMission('solved-1').error);
  assert.equal(api.claimMission('solved-2').count,1);
  state.grid[1]=null;refresh();
  assert.equal(gift.hidden,true);
  assert.ok(api.claimMission('all').error);
  assert.equal(saves,1);
  open=false;
  state.missions=M.clean(copy(state.missions));
  state.grid[0]={id:'town_office'};state.grid[1]={id:'mayor_residence'};refresh();
  assert.match(gift.style.transform,/translate\(50px,/);
  state.solved=1000;refresh();
  assert.deepEqual(notices.at(-1),[1,true]);
  state.selected='move';refresh();gift.click();
  assert.equal(open,false);assert.equal(gift.hidden,true);
  state.selected=null;refresh();gift.click();
  assert.equal(api.claimMission('all').count,2);
  assert.equal(gift.hidden,true);
  assert.equal(saves,2);
  assert.equal(M.summary(state.missions).pending.length,0);
});
