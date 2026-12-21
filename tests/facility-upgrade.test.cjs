'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const source=readFileSync(join(__dirname,'../game.js'),'utf8');
const slice=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
const game=vm.runInNewContext(`
const MAP_COLS=20,MAX=400;
const INFRA_UNLOCK_LEVELS={wind_plant:2,koban:4};
const INFRA_CATEGORY_UNLOCK_LEVELS={powerCapacity:2,policeCapacity:12};
const BUILDINGS=[{id:'wind_plant',powerCapacity:30,coin:4,cols:2,rows:2},
 {id:'koban',policeCapacity:100,coverage:8,coverageType:'police',coin:2,cols:1,rows:1},
 {id:'tower',serviceDemand:40,cols:2,rows:2}];
const RESIDENTIAL_LEVELS={},PRODUCTION_ITEMS={};
const legacyCost=()=>({}),cleanCost=(value,fallback)=>value??fallback;
const residentialStats=(_,building)=>building;
const state={grid:Array(MAX).fill(null),level:2,coin:14};
let saveWritable=true,saveAllowed=true;
const pay=({coin})=>{if(state.coin<coin)return false;state.coin-=coin;return true};
const save=()=>saveAllowed,toast=()=>{},sync=()=>{},update=()=>{};
`+
slice('const MAX_INFRASTRUCTURE_LEVEL=','// 最初に建てられる施設')+
slice('function normalizeCell(','function putMigratedCell(')+
slice('function calculateDemandSupply(','function calculateWaterSupply(')+
slice('function upgradeInfrastructure(','function checkResidentialUpgrade(')+
`({state,normalizeCell,upgradeInfrastructure,calculateDemandSupply,infrastructureLevel,setSave(v){saveAllowed=v}})`);
test('upgrading raises actual allocation capacity and saves independently of the design seed',()=>{
 const item=game.normalizeCell({id:'wind_farm',seed:11});
 assert.equal(game.infrastructureLevel(item),1);
 game.state.grid[22]=item;game.state.grid[28]={id:'tower'};
 const supply=()=>game.calculateDemandSupply('powerCapacity',null);
 assert.equal(supply().capacity,30);assert.equal(supply().servedDemand,0);
 assert.equal(game.upgradeInfrastructure(22,item,2),true);
 assert.equal(game.state.coin,12);assert.equal(supply().capacity,35);
 assert.equal(game.upgradeInfrastructure(22,item,2),false);
 assert.equal(game.upgradeInfrastructure(22,item,3),true);
 assert.equal(game.state.coin,9);assert.equal(supply().capacity,40);assert.equal(supply().servedDemand,40);
 assert.equal(game.upgradeInfrastructure(22,item,5),false);
 assert.equal(game.upgradeInfrastructure(22,item,4),true);
 assert.equal(game.state.coin,5);assert.equal(supply().capacity,45);
 assert.equal(game.upgradeInfrastructure(22,item,5),true);
 assert.equal(game.state.coin,0);assert.equal(supply().capacity,50);
 assert.equal(game.upgradeInfrastructure(22,item,6),false);
 const loaded=game.normalizeCell(JSON.parse(JSON.stringify(item)));
 assert.equal(loaded.infrastructureLevel,5);assert.equal(loaded.seed,11);
 assert.equal(game.infrastructureLevel(game.normalizeCell({id:'wind_plant',infrastructureLevel:900})),1);
});
test('locked or unaffordable upgrades do not change state, and a failed save rolls back',()=>{
 const item={id:'koban',seed:19};game.state.grid[44]=item;
 game.state.level=11;game.state.coin=3;
 assert.equal(game.upgradeInfrastructure(44,item,2),false);
 game.state.level=12;game.state.coin=0;
 assert.equal(game.upgradeInfrastructure(44,item,2),false);
 game.state.coin=3;game.setSave(false);
 assert.equal(game.upgradeInfrastructure(44,item,2),false);
 assert.equal(game.state.coin,3);
 assert.equal(item.infrastructureLevel,undefined);
});
