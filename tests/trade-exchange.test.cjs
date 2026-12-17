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
  assert.deepEqual(Object.values(x.cost(o)),[3,2,1]);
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
assert.deepEqual(plain(x.housingCost(base)),{iron:3,nail:2,board:1,electronic_parts:2});
assert.deepEqual(plain(x.cost(base)),{iron:3,nail:2,board:1});
assert.deepEqual(plain(x.housingCost({...base,basic:'electronic_parts'})),{electronic_parts:5,nail:2,board:1});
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
const residentialCost = game.slice(game.indexOf('function residentialUpgradeCost('),game.indexOf('function developerResourcesEnabled('));
const highMap=game.match(/^const HIGH_TECH_BY_HOUSING=.*$/m)[0];
const getCost = vm.runInNewContext(read('high-tech-data.js')+'\n'+highMap+'\n'+tokens+'\n'+requirements+'\n'+residentialCost+'\n((id,target)=>residentialUpgradeCost({},{id},target))');
assert.deepEqual(plain(getCost('future_home',1)),{iron:5,glass:4,electronic_parts:2,smart_core:1,insulated_glass:1});
assert.equal(getCost('future_home',2).smart_core,1);
assert.deepEqual(plain(getCost('eco_tower',1)),{iron:6,glass:5,electronic_parts:3,smart_core:1,green_panel:1});
assert.deepEqual(plain(getCost('mega_tower',1)),{iron:7,glass:6,electronic_parts:4,smart_core:1,reinforced_frame:1});
assert.equal(getCost('eco_tower',2).eco_module,1);
assert.equal(getCost('eco_tower',2).smart_core,undefined);
assert.equal(getCost('mega_tower',2).structure_unit,1);
assert.equal(getCost('mega_tower',2).smart_core,undefined);

for(const [id,key] of Object.entries({future_home:'insulated_glass',eco_tower:'green_panel',mega_tower:'reinforced_frame'}))
  for(let level=1;level<=5;level++)assert.equal(getCost(id,level)[key],level);
