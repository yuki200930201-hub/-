'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(join(__dirname,'..',name),'utf8');
const game=read('game.js');
const get=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
const api=vm.runInNewContext(read('leisure.js')+'\n'+read('production-data.js')+'\n'+read('high-tech-data.js')+'\n'+
`const INDUSTRY_BUILD_LIMIT=1;const PRODUCTION_FACILITIES=new Set();
const state={level:1};
let enabled=[],road=true,affordable=true;
const calculateDemandSupply=(key)=>({servedAnchors:new Set(enabled.includes(key)?[44]:[])});
const hasAdjacentRoad=()=>road,canPay=()=>affordable;`+
get('const INFRA_UNLOCK_LEVELS=','const FACTORY_MIN=')+
get('function legacyCost(','// Save only ordinary materials.')+
get('const MAX_INFRASTRUCTURE_LEVEL=','// 解放案内は施設ID単位')+
get('function calculateResidentSatisfaction(','function updateSatisfactionDisplay(')+
get('function checkResidentialUpgrade(','function showResidentialDetails(')+
`({state,constructionCost,infrastructureCapacity,infrastructureUpgradeCost,requiredConstructionLevel,BUILDINGS,infrastructureUnlockLevel,infrastructureUnlocked,
  checkResidentialUpgrade,calculateResidentSatisfaction,setServices(v){enabled=v},
  setCosts(v){affordable=v},setRoad(v){road=v}})`);
const expected={
 waterCapacity:[2,6,15],powerCapacity:[2,4,7,10,14,22,35],fireCapacity:[5,10,20],
 sewageCapacity:[8,13,23],policeCapacity:[12,17,27],garbageCapacity:[14,19,29],healthCapacity:[16,21,31]
};
const value=(b)=>api.requiredConstructionLevel(api.BUILDINGS.find(x=>x.id===b));
test('all 25 facilities honor both the category floor and the existing higher limits',()=>{
 for(const [key,levels] of Object.entries(expected)){
   const actual=Array.from(api.BUILDINGS.filter(b=>b[key]>0).map(api.requiredConstructionLevel)).sort((a,b)=>a-b);
   assert.deepEqual(actual,levels,key);
   assert.equal(api.infrastructureUnlockLevel(key),levels[0]);
   api.state.level=levels[0]-1;assert.equal(api.infrastructureUnlocked(key),false);
   api.state.level=levels[0];assert.equal(api.infrastructureUnlocked(key),true);
 }
 assert.equal(value('trade_center'),8);
 assert.equal(value('future_home'),30);
});
const req=()=>({playerLevel:4});
test('the nine police, health and fire facilities have 8, 16 and 24 cell radii',()=>{
  const actual=Object.fromEntries(api.BUILDINGS.filter(b=>b.coverage&&!b.leisureCost).map(b=>[b.id,b.coverage]));
  assert.deepEqual(actual,{
    koban:8,police_station:16,police_hq:24,
    clinic:8,hospital:16,university_hospital:24,
    small_fire_station:8,fire_station:16,central_fire_station:24
  });
});
const keys=x=>Array.from(x,service=>service.capacityKey);
const supply=['waterCapacity','powerCapacity'];
function upgrade(target=3){return api.checkResidentialUpgrade(44,target,req(),{iron:1},{id:'house'});}
test('upgrade requires the target stage services only once they are available',()=>{
 api.state.level=7;api.setServices(supply);
 assert.equal(upgrade().canUpgrade,true);
 assert.deepEqual(keys(upgrade().locked),['sewageCapacity','garbageCapacity']);
 api.state.level=8;
 assert.deepEqual(keys(upgrade().missing),['sewageCapacity']);
 assert.equal(upgrade().canUpgrade,false);
 api.setServices([...supply,'sewageCapacity']);
 assert.equal(upgrade().canUpgrade,true);
 api.state.level=13;
 assert.equal(upgrade().canUpgrade,true);
 api.state.level=14;
 assert.deepEqual(keys(upgrade().missing),['garbageCapacity']);
 assert.equal(upgrade().canUpgrade,false);
 api.setServices([...supply,'sewageCapacity','garbageCapacity']);
 assert.equal(upgrade().canUpgrade,true);
 assert.equal(upgrade(2).canUpgrade,true);
 api.setCosts(false);assert.equal(upgrade().canUpgrade,false);api.setCosts(true);
 api.setRoad(false);assert.equal(upgrade(1).canUpgrade,false);api.setRoad(true);
});
test('unavailable services retain their full satisfaction score until their unlock',()=>{
 const supplies=Object.fromEntries(['water','power','fire','sewage','police','garbage','health'].map(key=>[key,{servedDemand:0,totalDemand:20}]));
 for(const [level,score] of [[1,100],[2,53],[4,53],[5,45],[8,32],[12,16],[14,11],[16,0]]){
   api.state.level=level;
   assert.equal(api.calculateResidentSatisfaction(supplies).score,score,'town Lv.'+level);
 }
});

test('construction, upgrade costs and capacity across all 25 facilities',()=>{
 for(const key of Object.keys(expected)){
   const sites=api.BUILDINGS.filter(b=>b[key]);
   for(const site of sites){
     const prices=[2,3,4,5].map(level=>api.infrastructureUpgradeCost(site,level).coin);
     assert.deepEqual(prices,[20,25,30,35].map(p=>Math.max(1,Math.floor((site.coin*p+50)/100))));
     if(site.coin===15)assert.deepEqual(prices,[3,4,5,5]);
     const capacities=[1,2,3,4,5].map(level=>api.infrastructureCapacity(site,key,level));
     assert.deepEqual(capacities,[1,1.25,1.5,1.75,2].map(f=>Math.round(site[key]*f)));
   }
   const pairs=sites.map(b=>[api.constructionCost(b).coin,api.infrastructureCapacity(b,key,1)]).sort((a,b)=>a[1]-b[1]);
   assert.deepEqual(Array.from(pairs),key==='powerCapacity'?[[4,40],[6,70],[8,100],[10,140],[13,200],[19,320],[26,500]]:[[3,100],[7,220],[15,500]]);
 }
});

test('administration, industry and leisure progression',()=>{
 for(const [id,level] of Object.entries({town_office:2,storage_center:3,bank:5,trade_center:8,mayor_residence:10,city_hall:15,
   furniture_store:11,apparel_store:21,botanical:26,central_park:38,funfair:45,theme_park:55})){
   assert.equal(value(id),level,id);
 }
});
