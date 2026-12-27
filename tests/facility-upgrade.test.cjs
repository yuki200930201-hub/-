'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const source=readFileSync(join(__dirname,'../game.js'),'utf8');
const slice=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
const game=vm.runInNewContext(`
const MAP_COLS=20,MAX=400;
const INFRA_UNLOCK_LEVELS={plant:2,wind_plant:2,koban:4};
const INFRA_CATEGORY_UNLOCK_LEVELS={powerCapacity:2,policeCapacity:12};
const BUILDINGS=[{id:'wind_plant',powerCapacity:30,coin:4,cols:2,rows:2},
 {id:'koban',policeCapacity:100,coverage:8,coverageType:'police',coin:2,cols:1,rows:1},
 {id:'tower',serviceDemand:40,cols:2,rows:2}];
const RESIDENTIAL_LEVELS={},PRODUCTION_ITEMS={};
const legacyCost=()=>({}),cleanCost=(value,fallback)=>value??fallback;
const residentialStats=(_,building)=>building;
const state={grid:Array(MAX).fill(null),level:2,coin:4};
let saveWritable=true,saveAllowed=true;
const document={getElementById:()=>({focus(){}})},resourceLabel=()=>state.coin,canPay=c=>state.coin>=c.coin;
const showActionConfirm=(title,msg,details,label,confirm)=>{state.dialog={details,confirm}};
const pay=({coin})=>{if(state.coin<coin)return false;state.coin-=coin;return true};
const save=()=>saveAllowed,toast=()=>{},sync=()=>{},update=()=>{};
`+
slice('const MAX_INFRASTRUCTURE_LEVEL=','// 最初に建てられる施設')+
slice('function normalizeCell(','function putMigratedCell(')+
slice('function calculateDemandSupply(','function calculateWaterSupply(')+
slice('function showInfrastructureDetails(','function checkResidentialUpgrade(')+
`({state,BUILDINGS,showInfrastructureDetails,createSupplyPreview,normalizeCell,upgradeInfrastructure,calculateDemandSupply,collectSupply,allocateSupply,infrastructureLevel,setSave(v){saveAllowed=v}})`);
test('upgrading raises actual allocation capacity and saves independently of the design seed',()=>{
 const item=game.normalizeCell({id:'wind_farm',seed:11});
 assert.equal(game.infrastructureLevel(item),1);
 game.state.grid[22]=item;game.state.grid[28]={id:'tower'};
 const supply=()=>game.calculateDemandSupply('powerCapacity',null);
 assert.equal(supply().capacity,30);assert.equal(supply().servedDemand,0);
 assert.equal(game.upgradeInfrastructure(22,item,2),true);
 assert.equal(game.state.coin,3);assert.equal(supply().capacity,38);
 assert.equal(game.upgradeInfrastructure(22,item,2),false);
 assert.equal(game.upgradeInfrastructure(22,item,3),true);
 assert.equal(game.state.coin,2);assert.equal(supply().capacity,45);assert.equal(supply().servedDemand,40);
 assert.equal(game.upgradeInfrastructure(22,item,5),false);
 assert.equal(game.upgradeInfrastructure(22,item,4),true);
 assert.equal(game.state.coin,1);assert.equal(supply().capacity,53);
 assert.equal(game.upgradeInfrastructure(22,item,5),true);
 assert.equal(game.state.coin,0);assert.equal(supply().capacity,60);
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

test('move previews reset capacity, respect upgrades and remove the source without changing the town',()=>{
 const grid=game.state.grid=Array(400).fill(null);
 grid[385]={id:'koban'};
 for(const i of [206,208,210,367])grid[i]={id:'tower'};
 const snapshot=game.collectSupply('policeCapacity');
 const before=JSON.stringify(grid);
 const preview=i=>game.allocateSupply(snapshot,'police',385,i);
 assert.deepEqual([...preview(204).servedBySelected],[206,208]);
 assert.deepEqual([...preview(385).servedBySelected],[367]);
 assert.equal(preview(204).servedDemand,80);
 assert.equal(JSON.stringify(grid),before);
 grid[385].infrastructureLevel=3;
 const upgraded=game.allocateSupply(game.collectSupply('policeCapacity'),'police',385,204);
 assert.equal(upgraded.servedBySelected.size,3);
 grid[204]=grid[385];grid[385]=null;
 const actual=game.calculateDemandSupply('policeCapacity','police');
 assert.deepEqual(actual.servedAnchors,upgraded.servedAnchors);
 assert.equal(actual.servedDemand,120);
});

test('equidistant providers use destination order and a second provider picks up excess demand',()=>{
 const grid=game.state.grid=Array(400).fill(null);
 grid[385]={id:'koban'};grid[213]={id:'koban'};
 grid[208]={id:'tower'};
 const preview=()=>game.allocateSupply(game.collectSupply('policeCapacity'),'police',385,204);
 assert.equal(preview().servedBySelected.has(208),true);
 grid[205]={id:'tower'};grid[245]={id:'tower'};
 const projected=preview();
 assert.equal(projected.servedBySelected.has(208),false);
 assert.equal(projected.servedAnchors.has(208),true);
 grid[204]=grid[385];grid[385]=null;
 assert.deepEqual(game.calculateDemandSupply('policeCapacity','police').servedAnchors,projected.servedAnchors);
});

test('new service preview uses level one, respects capacity, and leaves the town untouched',()=>{
 const grid=game.state.grid=Array(400).fill(null);
 for(const i of [206,208,210,387])grid[i]={id:'tower'};
 const before=JSON.stringify(grid);
 const site=game.BUILDINGS.find(b=>b.id==='koban');
 const {source,supply,capacity}=game.createSupplyPreview(site);
 const preview=i=>game.allocateSupply(supply,site.coverageType,source,i);
 assert.equal(capacity,100);
 assert.deepEqual([...preview(204).servedBySelected],[206,208]);
 assert.deepEqual([...preview(385).servedBySelected],[387]);
 assert.equal(preview(204).servedDemand,80);
 assert.equal(JSON.stringify(grid),before);
 assert.equal(game.calculateDemandSupply('policeCapacity','police').servedHomes,0);
 grid[204]={id:site.id};
 assert.deepEqual(preview(204).servedAnchors,game.calculateDemandSupply('policeCapacity','police').servedAnchors);
});

test('new and upgraded providers share demand, resolving ties in final map order',()=>{
 const grid=game.state.grid=Array(400).fill(null);
 grid[213]={id:'koban',infrastructureLevel:5};
 grid[208]={id:'tower'};
 grid[211]={id:'tower'};
 const site=game.BUILDINGS.find(b=>b.id==='koban');
 const {source,supply}=game.createSupplyPreview(site);
 const preview=game.allocateSupply(supply,site.coverageType,source,204);
 assert.equal(preview.capacity,300);
 assert.deepEqual([...preview.servedBySelected],[208]);
 assert.equal(preview.servedHomes,2);
 assert.equal(preview.servedAnchors.has(211),true);
});

test('confirmation uses the same price as payment on a large facility',()=>{
 game.BUILDINGS.push({id:'plant',powerCapacity:500,coin:15,upgradeBase:7});
 const item={id:'plant'};
 game.state.grid[0]=item;
 game.state.coin=17;
 game.setSave(true);
 for(const fee of [3,4,5,5]){
   const before=game.state.coin;
   game.showInfrastructureDetails(0);
   assert(game.state.dialog.details.includes('費用：コイン '+fee+'（'));
   game.state.dialog.confirm();
   assert.equal(game.state.coin,before-fee);
 }
 assert.equal(item.infrastructureLevel,5);
});
