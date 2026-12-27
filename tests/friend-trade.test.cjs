'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
require('../friend-trade.js');
const read=file=>fs.readFileSync(file,'utf8');
const code=read('game.js');
const section=(a,b)=>code.slice(code.indexOf(a),code.indexOf(b,code.indexOf(a)));
const model=vm.runInNewContext([
  read('production-data.js'),read('high-tech-data.js'),read('trade-exchange.js'),
  section('const FUTURE_UPGRADE_ITEM=', 'function initialMaterials('),
  section('const RESIDENTIAL_LEVELS=', 'const UPGRADE_SERVICES='),
  section('function materialUnlockLevel(', 'function resourceUnlocked('),
  section('function acquisitionSource(', 'function acquisitionCount('),
  'const developerResourcesEnabled=()=>false; const TRADE_CENTER={id:"trade_center",unlockLevel:8};',
  section('const TRADE_MAX_QUANTITY=', 'const TRADE_CENTER='),
  section('const exchangeLevel=type=>','function exchangeTypes('),
  section('function quizBasedFactory(', 'function productionRecipe(').split('\n')[0],
  section('const friendTrade=window.TownFriendTrade','function applyFriendTrade('),'friendTrade'
].join('\n'),{window:{TownFriendTrade}});
const town=()=>({grid:[{id:'trade_center'}],highestTownLevel:53,wood:20,materials:{wood:20,structure_unit:4},coin:50,
  exchange:{land:{survey_map:8},park:2}});
const post={kind:'post',seller:'seller',quantity:3,total:10,item:'wood'};
test('all 71 listings use the same unlock levels on the client and in Rules',()=>{
  const rules=read('firestore.rules');
  const levels=JSON.parse('{'+rules.split('function requiredLevel(item)')[1].split('return {')[1].split('}.get(item')[0].replaceAll("'",'"')+'}');
  assert.equal(model.goods.length,71);
  assert.deepEqual(Object.fromEntries(model.goods.map(item=>[item.id,item.level])),levels);
  for(const item of model.goods){
    const t=town(),order={...post,item:item.id,quantity:1};
    const bag=item.land?t.exchange.land:t.materials;
    bag[item.id]=1;
    t.highestTownLevel=Math.max(item.level,8)-1;
    assert.throws(()=>model.quote(t,order,'seller'));
    assert.throws(()=>model.quote(t,{...order,kind:'buy'},'buyer'));
    t.highestTownLevel++;
    model.apply(t,model.quote(t,order,'seller'));
    assert.equal(bag[item.id],0);
    model.apply(t,model.quote(t,{...order,kind:'cancel'},'seller'));
    assert.equal(bag[item.id],1);
  }
});
test('escrow, cancellation, payment and collection apply the total once, including land items',()=>{
  const seller=town(),buyer=town();
  const order={...post,item:'survey_map'};
  const before=model.balances(seller);
  model.apply(seller,model.quote(seller,order,'seller'));
  assert.equal(model.matches(seller,before),false);
  assert.equal(seller.exchange.land.survey_map,5);
  model.apply(buyer,model.quote(buyer,{...order,kind:'buy'},'buyer'));
  assert.deepEqual([buyer.exchange.land.survey_map,buyer.coin,seller.coin],[11,40,50]);
  model.apply(seller,model.quote(seller,{...order,kind:'collect'},'seller'));
  assert.deepEqual([seller.exchange.land.survey_map,seller.coin,seller.exchange.park],[5,60,2]);
  model.apply(seller,model.quote(seller,post,'seller'));
  assert.equal(seller.wood,17);
  assert.equal(model.matches(seller,model.balances(seller)),true);
});
test('no self-purchase, locked, unknown or invalid trades or unsafe arithmetic',()=>{
  const t=town();
  for(const item of ['coin','stone','park_coin','constructor','__proto__','bad'])assert.throws(()=>model.quote(t,{...post,item},'seller'));
  for(const quantity of [-1,0,1.5,21,100,'3',NaN,Infinity])assert.throws(()=>model.quote(t,{...post,quantity},'seller'));
  for(const total of [-1,0,1.5,'3',NaN,Infinity,Number.MAX_SAFE_INTEGER])assert.throws(()=>model.quote(t,{...post,total},'seller'));
  assert.throws(()=>model.quote(t,{...post,kind:'buy'},'seller'));
  assert.throws(()=>model.quote(t,{...post,kind:'cancel'},'buyer'));
  assert.throws(()=>model.quote(t,{...post,kind:'collect'},'buyer'));
  assert.throws(()=>model.quote(t,{...post,kind:'buy',total:51},'buyer'));
  assert.throws(()=>model.quote({...t,grid:[]},post,'seller'));
  assert.deepEqual(t,town());
});

test('sales watch queries only one confirmed sold lot belonging to the active seller',()=>{
  let emit,failed,stopped=false;
  const fire={
    collection:(_,name,owner,sub)=>[name,owner,sub].join('/'),
    query:(...args)=>args,where:(...args)=>args,limit:n=>n,
    onSnapshot(query,options,next,error){
      assert.deepEqual(query,['friendMarkets/alice/listings',['status','==','sold'],1]);
      assert.equal(options.includeMetadataChanges,true);
      emit=next;failed=error;
      return ()=>{stopped=true;};
    }
  };
  const seen=[],fail=()=>seen.push('error');
  const stop=model.connect(fire,{}).watchSales('alice',value=>seen.push(value),fail);
  const sold={id:'a'.repeat(20),data:()=>({item:'wood',quantity:1,total:7,status:'sold'})};
  emit({docs:[],metadata:{}});
  emit({docs:[sold],metadata:{fromCache:true}});
  emit({docs:[sold],metadata:{}});
  emit({docs:[],metadata:{hasPendingWrites:true}});
  emit({docs:[sold],metadata:{}});
  emit({docs:[],metadata:{}});
  failed();
  assert.deepEqual(seen,[false,false,true,true,false,'error']);
  stop();assert.equal(stopped,true);
});
