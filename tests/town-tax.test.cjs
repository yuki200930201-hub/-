const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const tax=vm.runInNewContext(fs.readFileSync(require.resolve('../town-tax.js'),'utf8')+'\nTOWN_TAX');
const CityStats=vm.runInNewContext(fs.readFileSync(require.resolve('../city-stats.js'),'utf8')+'\nCityStats');
const now=1_800_000_000_000,p=tax.periodMs;
const fresh=()=>tax.reconcile(null,now,true,tax.cap(100,80));
assert.equal(tax.cap(100,80),8);
for(const [pop,cap] of [[50,5],[99,9],[100,10],[101,10],[195,13],[399,21],[400,22],[401,22],[675,27],[1399,41],[1400,42],[1401,42],[2500,53],[4000,68],[6625,94]]){
  assert.equal(tax.cap(pop,100),cap);
}
assert.equal(tax.cap(400,80,10),17.85);
const migrated=tax.reconcile({cap:400,units:300*48,at:now},now,true,tax.cap(4000,100));
assert.equal(tax.collect(migrated,now).amount,300);
assert.equal(migrated.cap,68);
assert.equal(tax.cap(0,100),0);
assert.equal(tax.cap(19,99),1);
assert.equal(tax.quote(fresh(),now+p*5).amount,0);
assert.equal(tax.quote(fresh(),now+p*6).amount,1);
assert.equal(tax.quote(fresh(),now+p*47).amount,7);
assert.equal(tax.quote(fresh(),now+p*48).amount,8);
assert.equal(tax.quote(fresh(),now+p*480).amount,8);
const c=tax.collect(fresh(),now+p*480);
assert.equal(c.amount,8);
assert.equal(tax.collect(c.state,now+p*480).amount,0);
assert.equal(tax.collect(c.state,now+p*486).amount,1);
const early=tax.collect(fresh(),now+p*7);
assert.equal(early.amount,1);
assert.equal(tax.quote(early.state,now+p*12).amount,1);
const reloaded=tax.clean(JSON.parse(JSON.stringify(early.state)));
assert.equal(tax.quote(reloaded,now+p*48).amount,7);
const changed=tax.reconcile(fresh(),now+p*24,true,2);
assert.equal(tax.quote(changed,now+p*50).amount,4);
const demolished=tax.reconcile(fresh(),now+p*24,false,0);
assert.equal(tax.quote(demolished,now+p*144).amount,4);
const rebuilt=tax.reconcile(demolished,now+p*144,true,8);
assert.equal(tax.quote(rebuilt,now+p*150).amount,5);
assert.equal(tax.quote(fresh(),now-10).amount,0);
assert.equal(tax.quote(tax.reconcile(null,now+p*144,true,8),now+p*144).amount,0);
console.log('Tax: rate, 10-minute fractions, 48-tick cap, offline, collection and reloading, changes and demolition.');

const {test}=require('node:test');
test('apply leisure after flooring the infrastructure base, cap the uplift at 5%',()=>{
  assert.equal(tax.cap(100,80,10),8.4);
  assert.equal(tax.cap(19,99,10),1.05);
  assert.equal(tax.cap(10000,100,5),131.2);
  assert.equal(tax.cap(10000,100,10),134.4);
  assert.equal(tax.cap(10000,100,100),134.4);
  assert.equal(tax.cap(10000,100,-1),128);
  assert.equal(tax.cap(10000,0,10),0);
  assert.equal(tax.cap(100,100,.5),10.025);
});
test('a fractional cap pays the full amount across collection and reloads',()=>{
  const start=tax.reconcile(null,now,true,tax.cap(100,100,10));
  assert.equal(tax.quote(start,now+p*48).remainder,.5);
  assert.equal(tax.quote(start,now+p*100).atCap,true);
  const first=tax.collect(start,now+p*100);
  assert.equal(first.amount,10);
  const loaded=tax.clean(JSON.parse(JSON.stringify(first.state)));
  assert.equal(tax.collect(loaded,now+p*100).amount,0);
  const second=tax.collect(loaded,now+p*148);
  assert.equal(second.amount,11);
  assert.equal(tax.quote(second.state,now+p*148).remainder,0);
});
test('old saves earn at the old rate first, lower caps and demolition never confiscate past income',()=>{
  const old={at:now,cap:100,units:0};
  const updated=tax.reconcile(old,now+p*24,true,105);
  assert.equal(tax.quote(updated,now+p*24).amount,50);
  const lowered=tax.reconcile(updated,now+p*48,true,80);
  assert.equal(tax.quote(lowered,now+p*96).amount,102);
  const removed=tax.reconcile(lowered,now+p*96,false,80);
  assert.equal(tax.quote(removed,now+p*999).remainder,.5);
  const rebuilt=tax.reconcile(removed,now+p*999,true,105);
  assert.equal(tax.quote(rebuilt,now+p*999).amount,102);
});
test('frequent collection keeps tiny boosts without rounding each tick',()=>{
  let state=tax.reconcile(null,now,true,tax.cap(100,100,.5)),paid=0;
  for(let i=1;i<=48*40;i++){
    const result=tax.collect(state,now+p*i);
    paid+=result.amount;
    state=tax.clean(JSON.parse(JSON.stringify(result.state)));
  }
  assert.equal(paid,401);
});

test('bank owns tax accrual, map tap and collection while keeping the previous balance and mission history',()=>{
  const game=fs.readFileSync(require.resolve('../game.js'),'utf8');
  const slice=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
  const elements=new Map();
  const state={history:CityStats.clean(),grid:[{id:'town_office'},{id:'bank'}],coin:3,
    tax:{at:now,cap:8,units:8*48},missions:{tax:2}};
  let index=0,clock=now+p*48,saveOk=true,unlimited=false,missionsOpened=0;
  const ctx={state,CityStats,openTownMissions(){missionsOpened++;},Date:{now:()=>clock},MAP_COLS:1,TOWN_TAX:tax,
    TownLeisure:{summarize:()=>({total:0}),byId:new Map()},
    document:{getElementById:id=>{
      if(!elements.has(id))elements.set(id,{open:false,addEventListener(name,fn){this[name]=fn;},
        showModal(){this.open=true;},hide(){this.open=false;this.close?.();}});
      return elements.get(id);
    }},
    clearTimeout(){},setTimeout(){return 1;},setMenuOpen(){},setInterval(){return 1;},clearInterval(){},save:()=>saveOk,update(){},toast(){},
    saveWritable:true,infiniteResourcesEnabled:()=>unlimited,
    infiniteResourcesModeLabel:()=>'無限モード',
    MayorMissions:{increment:(old,key,n)=>({...old,[key]:old[key]+n})},
    projectToMap:()=>({x:0,z:0}),mapIndexForWorld:()=>index,meshes:[],getMapIndexAt:()=>index,placementPreview:null,resolveAnchor:i=>i,inspectedLeisureAnchor:null,
    restrictedStarterStep:null,landCellOpen:()=>true,PRODUCTION_FACILITIES:new Set(),
    RESIDENTIAL_LEVELS:{},INFRA_UNLOCK_LEVELS:{},place(){}};
  vm.runInNewContext(slice('const taxDialog=', 'function bindTradeCenter(')+
    slice('function handleMapTap(', '\nfunction '),ctx);
  const dialog=elements.get('taxDialog');
  ctx.handleMapTap(0,0);assert.equal(dialog.open,false,'town office no longer opens tax');
  assert.equal(missionsOpened,1,'town office opens missions');
  index=1;ctx.handleMapTap(0,0);assert.equal(dialog.open,true,'bank opens tax');
  assert.equal(missionsOpened,1);
  assert.equal(elements.get('taxAmount').textContent,'受け取れる税収：8 コイン');
  // A failed save or infinite mode must not spend or duplicate the balance.
  saveOk=false;elements.get('taxCollect').click();assert.equal(state.coin,3);assert.equal(state.missions.tax,2);
  saveOk=true;unlimited=true;elements.get('taxCollect').click();assert.equal(state.coin,3);
  assert.equal(state.history.receipts.length,0);
  unlimited=false;elements.get('taxCollect').click();assert.equal(state.coin,11);assert.equal(state.missions.tax,10);
  elements.get('taxCollect').click();assert.equal(state.coin,11);
  assert.equal(JSON.stringify(state.history.receipts),JSON.stringify([[clock,8]]));
  dialog.hide();
  state.population=100;
  state.grid=[{id:'town_office'}];
  state.tax={at:now,cap:8,units:0};clock=now+p*24;
  ctx.updateBankTax({score:80});
  assert.equal(state.tax.at,0);
  assert.equal(tax.quote(state.tax,now+p*144).amount,4);
  state.grid.push({id:'bank'});clock=now+p*144;
  ctx.updateBankTax({score:80});
  assert.equal(state.tax.at,clock);
  assert.equal(tax.quote(state.tax,now+p*150).amount,5);
});

test('bank marker follows payable ticks, modes, movement, removal and collection without spending on tap',()=>{
  const game=fs.readFileSync(require.resolve('../game.js'),'utf8');
  const slice=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
  let clock=now+p-5,timer=null,unlimited=false,saveOk=false;
  const elements=new Map();
  const state={grid:[{id:'bank'},null],population:100,coin:3,history:CityStats.clean(),
    missions:{},tax:{at:now,cap:8,units:39,carry:1}};
  const ctx={state,CityStats,MAP_COLS:2,TOWN_TAX:tax,Date:{now:()=>clock},
    TownLeisure:{summarize:()=>({total:0})},MayorMissions:{increment:m=>m},
    saveWritable:true,infiniteResourcesEnabled:()=>unlimited,
    setTimeout:(fn,ms)=>timer={fn,ms},clearTimeout:()=>{timer=null;},
    setInterval:()=>1,clearInterval(){},setMenuOpen(){},save:()=>saveOk,toast(){},
    update:()=>ctx.updateBankTax({score:80}),
    meshes:[-.5,.5].map(x=>({giftAnchor:{matrixWorld:{x}}})),
    innerWidth:200,innerHeight:200,camera:{},restrictedStarterStep:null,placementPreview:null,
    THREE:{Vector3:class{setFromMatrixPosition(m){this.x=m.x;this.y=this.z=0;}project(){}}},
    document:{getElementById(id){
      if(!elements.has(id))elements.set(id,{hidden:true,open:false,style:{},
        addEventListener(k,fn){this[k]=fn;},showModal(){this.open=true;}});
      return elements.get(id);
    }}
  };
  const draw=vm.runInNewContext(slice('const taxDialog=', 'function bindTradeCenter(')+
    'let giftPoint=null;'+slice('function positionCivicMarker(', 'function positionMayorGift(')+
    '(()=>positionCivicMarker(bankGift,bankAnchor,bankReady,bankScreen))',ctx);
  const marker=elements.get('bankGift'),dialog=elements.get('taxDialog');
  ctx.update();draw();
  assert.equal(marker.hidden,true);
  assert.equal(timer.ms,5);
  clock+=5;timer.fn();draw();
  assert.equal(marker.hidden,false);assert.equal(timer,null);
  assert.match(marker.style.transform,/translate\(50px,/);
  state.selected='move';draw();marker.click();assert.equal(dialog.open,false);
  state.selected=null;state.grid.reverse();ctx.update();draw();
  assert.match(marker.style.transform,/translate\(150px,/);
  ctx.placementPreview={};draw();assert.equal(marker.hidden,true);
  ctx.placementPreview=null;ctx.restrictedStarterStep=0;draw();assert.equal(marker.hidden,true);
  ctx.restrictedStarterStep=null;unlimited=true;ctx.update();draw();assert.equal(marker.hidden,true);
  unlimited=false;ctx.saveWritable=false;ctx.update();draw();assert.equal(marker.hidden,true);
  ctx.saveWritable=true;state.grid[1]=null;ctx.update();draw();assert.equal(marker.hidden,true);
  state.grid[1]={id:'bank'};ctx.update();draw();marker.click();
  assert.equal(dialog.open,true);assert.equal(state.coin,3);
  elements.get('taxCollect').click();draw();
  assert.equal(marker.hidden,false);assert.equal(state.coin,3);
  saveOk=true;elements.get('taxCollect').click();draw();
  assert.equal(marker.hidden,true);assert.equal(state.coin,4);
  assert.equal(timer.ms,p);
  state.grid.fill(null);ctx.update();assert.equal(timer,null);
});
