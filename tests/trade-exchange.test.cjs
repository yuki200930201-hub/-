const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const {x,items} = vm.runInNewContext(read('production-data.js')+'\n'+read('trade-exchange.js')+'\n({x:TRADE_EXCHANGE,items:PRODUCTION_ITEMS})');
const plain = value => JSON.parse(JSON.stringify(value));
assert.equal(x.landLevel,15);
assert.equal(x.draw(1),null);
for (const level of [15,30,50]) for (let i=0;i<100;i++){
  const o=x.draw(level);
  assert.notEqual(o.craftedA,o.craftedB);
  assert.equal(items[o.basic].facility,'factory');
  assert.notEqual(items[o.craftedA].facility,'factory');
  assert.notEqual(items[o.craftedB].facility,'factory');
  for (const k of Object.values(o)) assert.ok(items[k].level<=level);
  assert.deepEqual(Object.values(x.cost(o)),[3,1,1]);
}
const order=x.draw(15,()=>0.2);
const invalid={...order,craftedB:order.craftedA};
const cleaned=x.clean({landOrder:order,housingOrder:invalid,land:{survey_map:3,land_deed:-3,development_permit:2.5},park:1});
assert.deepEqual(plain(cleaned.landOrder),plain(order));
assert.equal(cleaned.housingOrder,null);
assert.deepEqual(plain(cleaned.land),{survey_map:3,land_deed:0,development_permit:0});
assert.equal(cleaned.park,1);
assert.equal(x.cost(invalid),null);
assert.equal(x.housingCost(invalid),null);
const base={basic:'iron',craftedA:'nail',craftedB:'board'};
assert.deepEqual(plain(x.housingCost(base)),{iron:4,nail:2,board:1,electronic_parts:2});
assert.deepEqual(plain(x.cost(base)),{iron:3,nail:1,board:1});
assert.deepEqual(plain(x.housingCost({...base,basic:'electronic_parts'})),{electronic_parts:6,nail:2,board:1});
assert.equal(x.parkValue('iron'),null);
assert.ok(x.parkValue('burger')>x.parkValue('nail'));
console.log('Exchange data: 3+2+1 terms, eligible levels and distinct crafts, save normalization, nested park value, three possible housing rewards.');

const game = read('game.js');
const tokens = game.match(/^const FUTURE_UPGRADE_ITEM=.*$/m)[0];
const requirements = game.slice(game.indexOf('const RESIDENTIAL_LEVELS='),game.indexOf('const UPGRADE_SERVICES='));
const choicesCode = game.slice(game.indexOf('function housingExchangeChoices('),game.indexOf('function ensureExchangeOrder('));
const options = vm.runInNewContext(tokens+'\n'+requirements+'\n'+choicesCode+'\nhousingExchangeChoices',{TRADE_EXCHANGE:x});
for(const [level,expected] of [[29,[]],[30,['smart_core']],[42,['smart_core']],[43,['smart_core','eco_module']],[52,['smart_core','eco_module']],[53,['smart_core','eco_module','structure_unit']]]){
  assert.deepEqual(plain(options(level)).map(([id])=>id),expected);
}
// The ordinary cost is rolled once when details open, then combined with fixed items.
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
const state={level:1};
let saves=0;
const {getCost,buildings,levels,previewHousingCost}=vm.runInNewContext([
  read('production-data.js'),read('high-tech-data.js'),read('leisure.js'),
  section('const FUTURE_UPGRADE_ITEM=','function initialMaterials('),
  section('const BUILDINGS=','const ROAD='),requirements,
  section('function seededRandom(','function terrainNoise('),
  section('function materialUnlockLevel(','function canPay('),
  section('function rollHousingMaterials(','function developerResourcesEnabled('),
  '({getCost:residentialUpgradeCost,previewHousingCost,buildings:BUILDINGS,levels:RESIDENTIAL_LEVELS})'
].join('\n'),{TRADE_EXCHANGE:x,state,save:()=>saves++});
const fixed={
  future_home:['insulated_glass','smart_core'],
  eco_tower:['green_panel','eco_module'],
  mega_tower:['reinforced_frame','structure_unit']
};
const totals={
  house:[2,3,5,7,10],tower:[5,8,12,16,22],future_home:[12,18,25,32,40],
  eco_tower:[16,24,32,40,50],mega_tower:[20,30,40,50,65]
};
for(const [id,counts] of Object.entries(totals)){
  const building=buildings.find(b=>b.id===id);
  counts.forEach((units,i)=>{
    const target=i+1,item={seed:37},before=saves;
    state.level=levels[id][i].playerLevel-1;
    assert.equal(getCost(item,building,target,true),null);
    assert.equal(previewHousingCost(item,building,target),null);
    state.level++;
    const preview=plain(previewHousingCost(item,building,target));
    assert.deepEqual(item,{seed:37});
    assert.equal(saves,before);
    assert.equal(getCost(item,building,target),null);
    const cost=plain(getCost(item,building,target,true));
    assert.deepEqual(preview,cost);
    const ordinary=plain(item.nextUpgradeCost);
    assert.equal(Object.values(ordinary).reduce((sum,n)=>sum+n,0),units);
    for(const [key,n] of Object.entries(ordinary)){
      assert.ok(items[key]?.level<=state.level && Number.isInteger(n) && n>0);
    }
    if(id==='house' && target===1)assert.deepEqual(ordinary,{iron:2});
    const [material,token]=fixed[id]||[];
    const extra=material?{[material]:[2,4,6,10,15][i],[target===1?'smart_core':token]:1}:{};
    assert.deepEqual(cost,{...ordinary,...extra});
    if(material){
      const legacy={seed:37,nextUpgradeCost:{iron:11}};
      assert.deepEqual(plain(previewHousingCost(legacy,building,target)),{iron:11,...extra,[material]:target});
    }
    const restored=plain(item);
    state.level=80;
    assert.deepEqual(plain(previewHousingCost(restored,building,target)),cost);
    assert.deepEqual(plain(getCost(restored,building,target,true)),cost);
    const limit=units<=6?2:units<=15?3:units<=30?4:units<=50?5:6;
    for(let seed=1;seed<=100;seed++){
      const sample=previewHousingCost({seed},building,target);
      const keys=Object.keys(sample).filter(k=>items[k]);
      assert.equal(keys.length,limit);
      assert.equal(keys.reduce((sum,k)=>sum+sample[k],0),units);
      assert(keys.filter(k=>items[k].facility!=='factory').length<=1);
    }
    assert.equal(saves,before+1);
  });
}

// Existing early shops can still supply previously fixed orders.
const available=vm.runInNewContext([
 read('production-data.js'),read('high-tech-data.js'),
 section('const FUTURE_UPGRADE_ITEM=','function initialMaterials('),
 section('function materialUnlockLevel(','function canPay('),'resourceUnlocked'
].join('\n'),{TRADE_EXCHANGE:x,state});
for(const [key,facility,level] of [['chair','furniture_store',11],['hat','apparel_store',21]]){
 state.level=level-1;
 state.grid=[];
 assert.equal(available(key),false);
 state.grid.push({id:facility});
 assert.equal(available(key),true);
 state.grid=[];
 state.level++;
 assert.equal(available(key),true);
}
state.level=1;
assert(available('wood'));
for(let seed=1;seed<=100;seed++)assert.deepEqual(plain(previewHousingCost({seed},buildings.find(b=>b.id==='house'),1)),{iron:2});
