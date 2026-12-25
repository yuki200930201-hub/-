'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const read=file=>require('node:fs').readFileSync(require.resolve('../'+file),'utf8');
const source=read('city-stats.js')+'\nCityStats';
const S=vm.runInNewContext(source);
test('old saves start without fabricated history, changes only and 60 records per metric',()=>{
  let h=S.clean();
  S.record(h,0,100,1);S.record(h,0,100,2);S.record(h,12,100,3);
  assert.equal(h.population.length,2);assert.equal(h.happiness.length,1);
  for(let i=4;i<=80;i++){
    S.record(h,i,i,i);h=S.receipt(h,2,i);
  }
  const raw=JSON.stringify(h);
  for(const list of Object.values(S.clean(JSON.parse(raw)))){
    assert.equal(list.length,60);assert.equal(list[0][0],21);
  }
  assert.equal(S.clean({population:['bad'],happiness:[[0,120]],receipts:[[1,-5]]}).happiness.length,0);
  assert.equal(S.clean().receipts.length,0);
});
test('city charts switch metrics, inspect records and distinguish missing demand and locked services',()=>{
  const elements={};
  function el(){return {style:{},setAttribute(k,v){this[k]=v;},addEventListener(k,f){this[k]=f;},showModal(){this.open=true;}};}
  const tabs=['population','happiness','receipts','infra'].map(metric=>({...el(),dataset:{metric}}));
  const document={getElementById:id=>elements[id]??=el(),querySelectorAll:()=>tabs};
  const open=vm.runInNewContext(source,{document}).bind();
  const h=S.clean();
  S.record(h,0,100,1);
  const supply={totalDemand:0,rows:[{emoji:'',name:'水道',unlocked:true,servedDemand:2,rate:2/3},{emoji:'',name:'医療',unlocked:false,unlockLevel:16}]};
  open(h,supply);
  assert.match(elements.cityChart.innerHTML,/circle/);
  assert.doesNotMatch(elements.cityChart.innerHTML,/NaN|Infinity/);
  tabs[2].click();assert.equal(elements.cityPlot.hidden,true);
  tabs[3].click();assert.match(elements.cityBars.innerHTML,/需要なし.*Lv.16で解放/);
  supply.totalDemand=3;
  for(let n=2;n<=41;n++)S.record(h,n,100-n,n);
  open(S.receipt(h,9,42),supply);
  assert.equal(elements.cityCursor.max,29);
  elements.cityRange.value='10';elements.cityRange.change();
  assert.equal(elements.cityCursor.max,9);
  elements.cityCursor.value='0';elements.cityCursor.input();
  assert.match(elements.cityPoint.textContent,/32人/);
  tabs[1].click();assert.match(elements.cityChart.innerHTML,/polyline/);
  assert.match(elements.cityPoint.textContent,/59%/);
  tabs[2].click();assert.match(elements.cityChart.innerHTML,/rect/);
  assert.match(elements.cityValue.textContent,/9 コイン/);
  tabs[3].click();assert.match(elements.cityBars.innerHTML,/66.7%/);
});
test('city hall plot and visible roof open charts and tools still take priority',()=>{
  const game=read('game.js'),part=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
  const grid=Array(12).fill({id:'occupied',anchor:0});grid[0]={id:'city_hall'};grid[9]=null;
  const hall={visible:true,userData:{buildingId:'city_hall',cellIndex:0}};
  const events=[],ctx={state:{grid,history:{},selected:null},meshes:[hall],currentSupply:{},placementPreview:null,
    restrictedStarterStep:null,starterGuideSteps:[{}],inspectedLeisureAnchor:null,landCellOpen:()=>true,
    projectToMap:x=>({x}),mapIndexForWorld:p=>p.x,setMenuOpen(){},
    raycaster:{intersectObject:()=>[{}],intersectObjects:()=>[{object:hall}]},
    openCityStats:(h,s)=>{assert.equal(h,ctx.state.history);assert.equal(s,ctx.currentSupply);events.push('stats');},
    place:()=>events.push('tool')};
  const tap=vm.runInNewContext(part('function resolveAnchor(','function clearBuilding(')+
    part('function buildingHit(','function heldBuildingAt(')+part('function handleMapTap(','function previewHit(')+'handleMapTap',ctx);
  for(let i=0;i<=9;i++)tap(i,0);
  assert.deepEqual(events.splice(0),Array(10).fill('stats'));
  ctx.restrictedStarterStep=0;tap(0,0);ctx.restrictedStarterStep=null;
  ctx.state.selected='move';tap(0,0);assert.deepEqual(events,['tool']);
});
