'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const game=fs.readFileSync('game.js','utf8');
const route=game.slice(game.indexOf('function acquisitionSource('),game.indexOf('function renderAcquisitionShortages('));
const blocks=['production-data.js','trade-exchange.js','high-tech-data.js'].map(p=>fs.readFileSync(p,'utf8')).join('\n');
const helpers=`
const FUTURE_UPGRADE_ITEM={future_home:'smart_core',eco_tower:'eco_module',mega_tower:'structure_unit'};
const RESIDENTIAL_LEVELS={future_home:[{playerLevel:30}],eco_tower:[{playerLevel:40},{playerLevel:43}],mega_tower:[{playerLevel:50},{playerLevel:53}]};
const MATERIALS={...PRODUCTION_ITEMS,...HIGH_TECH_ITEMS,...Object.fromEntries(Object.entries(TRADE_EXCHANGE.housing).map(([id,name])=>[id,{name,level:0}])),stone:{legacy:true}};
const PRODUCTION_FACILITIES=new Set(['factory',HIGH_TECH_FACTORY.id,...PRODUCTION_STORES.map(x=>x.id)]);
const materialUnlockLevel=k=>HIGH_TECH_ITEMS[k]? RESIDENTIAL_LEVELS[HIGH_TECH_ITEMS[k].housing][0].playerLevel : MATERIALS[k].level;
const exchangeLevel=type=>type==='land'?15:type==='housing'?30:8;
const quizBasedFactory=facility=>facility==='factory'||facility===HIGH_TECH_FACTORY.id;
const state={exchange:{land:{survey_map:2},park:5},materials:{iron:4}};
let developer=false;
const developerResourcesEnabled=()=>developer;
const resourceCount=k=>state.materials[k]||0;
`;
const {source,count,items,state,setDev}=vm.runInNewContext(blocks+helpers+route+'\n({source:acquisitionSource,count:acquisitionCount,items:PRODUCTION_ITEMS,state,setDev:enabled=>{developer=enabled}})');
test('all regular goods route to their producing facility',()=>{
 for(const [id,item] of Object.entries(items)){
   assert.equal(source(id).facility,item.facility);
   assert.equal(source(id).product,id);
   assert.equal(source(id).level,item.level);
   assert.equal(source(id).mode,item.facility==='factory'?'quiz':'craft');
 }
 assert.equal(source('coin').product,'iron');
 assert.equal(source('insulated_glass').facility,'high_tech_factory');
 assert.equal(source('stone'),null);
 assert.equal(source('constructor'),null);
});
test('trade rewards route to the right section and show real unlock levels and separate wallets',()=>{
 for(const [key,mode,level] of [['survey_map','land',15],['smart_core','housing',30],['eco_module','housing',43],['structure_unit','housing',53],['park_coin','park',8]]){
   assert.equal(source(key).facility,'trade_center');
   assert.equal(source(key).mode,mode);
   assert.equal(source(key).level,level);
 }
 assert.equal(count('survey_map'),2);
 assert.equal(count('land_deed'),0);
 assert.equal(count('park_coin'),5);
 assert.equal(count('iron'),4);
});

test('land items and medals are virtual only for the developer after unlock',()=>{
 setDev(true);
 try {
   state.level=7;
   assert.equal(count('park_coin'),5);
   state.level=8;
   assert.equal(count('park_coin'),Infinity);
   assert.equal(count('survey_map'),2);
   state.level=80;
   assert.equal(count('land_deed'),Infinity);
   assert.equal(count('survey_map'),Infinity);
   assert.equal(state.exchange.land.survey_map,2);
   assert.equal(state.exchange.park,5);
 } finally {setDev(false)}
 assert.equal(count('land_deed'),0);
 assert.equal(count('survey_map'),2);
 assert.equal(count('park_coin'),5);
});
