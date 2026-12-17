const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const constants=src.match(/^const FIRST_LEVEL_POPULATION=.*$/m)[0];
const thresholds=src.slice(src.indexOf('function populationForNextLevel('),src.indexOf('// インフラ施設の解放レベル。'));
const refresh=src.slice(src.indexOf('function refreshTownLevel('),src.indexOf('function resourceCount('));
const progress=src.slice(src.indexOf('function levelProgressData('),src.indexOf('function updateLevelProgressDisplay('));
const t=vm.runInNewContext(`
const TOTAL=41472,DEVELOPER_TOWN_LEVEL=80;
let dev=false;
const state={highestTownLevel:1,population:0,level:1};
const developerResourcesEnabled=()=>dev;
`+constants+'\n'+thresholds+refresh+progress+`
({state,reachedTownLevel,levelThreshold,refreshTownLevel,levelProgressData,setDev(v){dev=v}})
`);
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
