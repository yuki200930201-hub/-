const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const thresholds=src.slice(src.indexOf('const TOWN_POPULATION_STEPS='),src.indexOf('// インフラ施設の解放レベル。'));
const refresh=src.slice(src.indexOf('function refreshTownLevel('),src.indexOf('function resourceCount('));
const progress=src.slice(src.indexOf('function levelProgressData('),src.indexOf('function costMaterialUnlockLevel('));
const snapshot=src.slice(src.indexOf('function townSnapshot('),src.indexOf('function blankTownSnapshot('));
const grant=src.slice(src.indexOf('function grantFirstLandReward('),src.indexOf('const landColors='));
const exchange=fs.readFileSync(path.join(__dirname,'../trade-exchange.js'),'utf8');
const t=vm.runInNewContext(`
${exchange}
const TOTAL=41472,DEVELOPER_TOWN_LEVEL=80;
let dev=false;
const state={highestTownLevel:1,population:0,level:1,materials:{wood:0},land:{},exchange:TRADE_EXCHANGE.clean()};
const saveWritable=true,guestInfiniteResourcesEnabled=()=>false;
const elements={};
const document={getElementById:id=>elements[id]??={setAttribute(){}}};
const developerResourcesEnabled=()=>dev;
`+thresholds+refresh+progress+snapshot+grant+`
({state,elements,townSnapshot,updateLevelProgressDisplay,grantFirstLandReward,townLevel,restoreTownLevel,reachedTownLevel,levelThreshold,populationForNextLevel,refreshTownLevel,levelProgressData,setDev(v){dev=v}})
`);
const targets=[[1,0],[2,5],[3,20],[4,35],[5,50],[8,125],[10,195],[12,265],
  [15,400],[20,675],[25,1000],[30,1400],[35,1900],[40,2500],[45,3200],
  [50,4000],[55,5000],[60,6125],[62,6625],[65,7375]];
for(const [level,population] of targets)assert.equal(t.levelThreshold(level),population);
for(let level=1;level<=100;level++){
  const end=t.levelThreshold(level+1);
  assert.equal(t.townLevel(end-1),level);
  assert.equal(t.townLevel(end),level+1);
  assert.equal(end-t.levelThreshold(level),t.populationForNextLevel(level));
  assert(t.populationForNextLevel(level+1)>=t.populationForNextLevel(level));
}
const at30=t.levelThreshold(30),at31=t.levelThreshold(31);
assert.equal(t.reachedTownLevel(at30,undefined),30);
assert.equal(t.reachedTownLevel(at30,'80'),30);
assert.equal(t.reachedTownLevel(at30,999999999),30);
t.state.population=at31;assert.equal(t.refreshTownLevel(),31);
t.state.population=at30;assert.equal(t.refreshTownLevel(),31);
assert.equal(t.levelProgressData().remaining,t.levelThreshold(32)-at30);
t.setDev(true);assert.equal(t.refreshTownLevel(),80);
assert.equal(t.state.highestTownLevel,31);
t.setDev(false);assert.equal(t.refreshTownLevel(),31);
t.state.population=t.levelThreshold(32);assert.equal(t.refreshTownLevel(),32);
console.log('Town level: old-save migration, retained peak, true next target, isolated developer override.');

function load(population,saved){
  t.state.population=population;
  t.restoreTownLevel(saved);
  return {...t.levelProgressData()};
}
assert.deepEqual(load(399,{highestTownLevel:14,populationCurveStart:1}),
  {progress:44,required:45,remaining:1,targetPopulation:400});
t.updateLevelProgressDisplay();
assert.equal(t.elements.levelHudRemaining.textContent,'あと1人');
assert.equal(t.elements.levelProgressMeter.max,45);
assert.equal(t.elements.levelHudMeter.value,44);
t.grantFirstLandReward();
assert(!t.state.land.starterGranted);
t.state.population=400;
assert.equal(t.refreshTownLevel(),15);
assert.equal(t.levelProgressData().remaining,55);
t.updateLevelProgressDisplay();
assert.equal(t.elements.levelProgressPopulation.textContent,'現在の人口 400人 ／ 必要な人口 455人');
t.grantFirstLandReward();
t.grantFirstLandReward();
assert.deepEqual(Object.values(t.state.exchange.land),[1,1,1]);
// A town already at Lv.30 keeps its 10 extra people, even across reloads.
assert.deepEqual(load(785,{highestTownLevel:30}),
  {progress:10,required:100,remaining:90,targetPopulation:875});
assert.equal(t.state.populationCurveStart,30);
t.state.population=875;
assert.equal(t.refreshTownLevel(),31);
const saved=JSON.parse(t.townSnapshot());
assert.equal(load(875,saved).targetPopulation,975);
assert.equal(t.state.level,31);
assert.equal(t.state.populationCurveStart,30);
assert.equal(load(750,{highestTownLevel:30}).remaining,125);
assert.equal(t.state.level,30);
assert.equal(load(265,{}).remaining,55);
assert.equal(t.state.level,15);
assert.equal(load(0,{highestTownLevel:1,populationCurveStart:1}).targetPopulation,5);
assert.equal(t.state.level,1);
assert.equal(load(265,{highestTownLevel:12,populationCurveStart:9999}).targetPopulation,310);
assert.equal(t.state.populationCurveStart,1);
console.log('Population: unlock milestones, HUD, new town, old progress, demolition and stable reload.');
