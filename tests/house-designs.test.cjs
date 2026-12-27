'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const read=file=>readFileSync(join(__dirname,'..',file),'utf8');
const source=read('game.js');
function section(from,to){
  const i=source.indexOf(from),j=source.indexOf(to,i);
  assert.ok(i>=0&&j>i,from);
  return source.slice(i,j);
}
const TownHouses=vm.runInNewContext(read('house-designs.js')+'\nTownHouses');
const TownTowers=vm.runInNewContext(read('tower-designs.js')+'\nTownTowers');
const TownSmartHomes=vm.runInNewContext(read('smart-home-designs.js')+'\nTownSmartHomes');
const TownEcoTowers=vm.runInNewContext(read('eco-tower-designs.js')+'\nTownEcoTowers');
const TownMegaTowers=vm.runInNewContext(read('mega-tower-designs.js')+'\nTownMegaTowers');
const BUILDINGS=[
  {id:'house',name:'家',cols:2,rows:2,pop:5},
  {id:'tower',name:'ビル',cols:2,rows:2,pop:25},
  {id:'future_home',name:'スマートハウス',cols:3,rows:3,pop:100},
  {id:'eco_tower',name:'エコタワー',cols:3,rows:3,pop:140},
  {id:'mega_tower',name:'メガタワー',cols:3,rows:3,pop:200}
];
const RESIDENTIAL_LEVELS=Object.fromEntries(BUILDINGS.map(({id})=>[id,Array(5).fill({})]));
const noop=()=>{};
function element(){
  return {
    style:{},dataset:{},children:[],open:false,
    addEventListener(k,f){this[k]=f},setAttribute(k,v){this[k]=v},
    append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},
    showModal(){this.open=true},close(){this.open=false}
  };
}
function picker(){
  const nodes={housePickerTitle:element(),housePickerHint:element(),housePickerNote:element(),housePicker:element(),houseChoices:element(),houseLevels:element()};
  const state={selected:null,level:1};
  const calls=[];
  const open=vm.runInNewContext(section('function homeCatalog(','function renderMenu(')+'openHousePicker',{
    TownHouses,TownTowers,TownSmartHomes,TownEcoTowers,TownMegaTowers,BUILDINGS,RESIDENTIAL_LEVELS,state,placementDesign:null,
    requiredConstructionLevel:b=>b.id==='mega_tower'?50:b.id==='eco_tower'?40:b.id==='future_home'?30:1,starterGuideAllowsTool:()=>true,
    document:{createElement:element,getElementById:id=>nodes[id]},
    selectBuildTool:(b,id)=>calls.push([b.id,id])
  });
  return {open,nodes,calls,state};
}
test('picker previews every level without placing anything, then passes only the chosen design',()=>{
  const {open,nodes,calls}=picker();
  assert.equal(TownHouses.byId.size,10);
  open();
  assert.equal(nodes.houseChoices.children.length,10);
  assert.equal(nodes.houseLevels.children.length,5);
  const samples=new Set();
  for(const level of nodes.houseLevels.children){
    level.click();
    for(const card of nodes.houseChoices.children)samples.add(card.children[1].style.backgroundPosition);
  }
  assert.equal(samples.size,50);
  nodes.housePicker.close();
  assert.deepEqual(calls,[]);
  for(const [index,design] of TownHouses.designs.entries()){
    open();
    nodes.houseLevels.children[4].click();
    nodes.houseChoices.children[index].click();
    assert.equal(nodes.housePicker.open,false);
    assert.deepEqual(calls[index],['house',design.id]);
  }
});
function town(){
  const state={grid:[],selected:'house',level:1,population:0};
  return vm.runInNewContext(
    section('function residentialLevel(','function residentialStats(')+
    section('function normalizeCell(','function putMigratedCell(')+
    section('function buildBuildingAt(','function demolishAt(')+
    section('function moveBuildingTo(','function checkMoveDestination(')+
    '({state,normalizeCell,buildBuildingAt,moveBuildingTo})',{
      TownHouses,TownTowers,TownSmartHomes,TownEcoTowers,TownMegaTowers,BUILDINGS,RESIDENTIAL_LEVELS,state,MAP_COLS:16,PRODUCTION_ITEMS:{iron:{}},
      cleanCost:(v,fallback)=>v??fallback,legacyCost:()=>({}),infrastructureCapacityKey:()=>null,
      checkBuildingPlacement:()=>({valid:true}),constructionCost:()=>({}),pay:()=>true,
      infiniteResourcesEnabled:()=>false,refreshTownLevel:()=>1,queueLevelUnlocks:()=>false,
      updateMoveHighlight:noop,clearBuilding:i=>state.grid[i]=null,save:noop,toast:noop,sync:noop,update:noop
    });
}
test('all ten styles stay on their own free plots, through save, upgrade levels and moving',()=>{
  for(const {id} of TownHouses.designs){
    const {state,buildBuildingAt,normalizeCell,moveBuildingTo}=town();
    assert.equal(buildBuildingAt(17,BUILDINGS[0],456,id),true);
    assert.equal(state.grid[17].residentialLevel,0);
    assert.equal(state.population,0);
    assert.equal(state.grid[34].anchor,17);
    const item=state.grid[17];
    item.nextUpgradeCost={iron:2};
    for(let l=0;l<=5;l++){
      item.residentialLevel=l;
      const restored=normalizeCell(JSON.parse(JSON.stringify(item)));
      assert.equal(restored.houseDesign,id);
      assert.equal(restored.seed,456);
      assert.equal(restored.residentialLevel,l);
      assert.equal(restored.nextUpgradeCost.iron,2);
    }
    moveBuildingTo(17,40,item,BUILDINGS[0]);
    assert.equal(state.grid[40].houseDesign,id);
    assert.equal(state.grid[40].residentialLevel,5);
  }
});
test('no implicit selection, old or invalid styles retain the original seed, towers ignore house styles',()=>{
  const {state,buildBuildingAt,normalizeCell}=town();
  for(const key of [undefined,null,'unknown','__proto__',1]){
    assert.equal(buildBuildingAt(17,BUILDINGS[0],456,key),false);
    assert.equal(state.grid[17],undefined);
    const saved=normalizeCell({id:'house',residentialLevel:3,seed:86,houseDesign:key});
    assert.equal(saved.seed,86);
    assert.equal(saved.residentialLevel,3);
    assert.equal('houseDesign' in saved,false);
  }
  assert.equal('houseDesign' in normalizeCell({id:'tower',houseDesign:'coast'}),false);
});

test('each family has five distinct, equally sized draw intervals, independent of materials',()=>{
  let roll;
  const draw=vm.runInNewContext(read('house-designs.js')+'\nTownHouses.drawPattern',{Math:{floor:Math.floor,random:()=>roll}});
  for(const design of TownHouses.designs){
    const names=new Set();
    for(const [i,pattern] of [...'ABCDE'].entries()){
      for(const offset of [0,.5,.999999]){
        roll=(i+offset)/5;
        assert.equal(draw(),pattern);
      }
      const style=TownHouses.resolve(design,pattern);
      assert.equal(style.id,design.id);
      assert.equal(style.pattern,pattern);
      assert.ok(style.shape&&style.label);
      names.add(style.label);
    }
    assert.equal(names.size,5);
  }
});
test('the preview pattern persists on the free lot, all upgrades, move and reload',()=>{
  for(const {id} of TownHouses.designs)for(const pattern of 'ABCDE'){
    const {state,buildBuildingAt,normalizeCell,moveBuildingTo}=town();
    assert.ok(buildBuildingAt(17,BUILDINGS[0],456,id,pattern));
    for(let l=0;l<=5;l++){
      const item=state.grid[17];
      assert.equal(item.housePattern,pattern);
      item.residentialLevel=l;
      state.grid[17]=normalizeCell(JSON.parse(JSON.stringify(item)));
      assert.equal(state.grid[17].housePattern,pattern);
    }
    moveBuildingTo(17,40,state.grid[17],BUILDINGS[0]);
    const moved=normalizeCell(state.grid[40]);
    assert.equal(moved.housePattern,pattern);
    assert.equal(moved.houseDesign,id);
    assert.equal(moved.seed,456);
  }
});
test('old or malformed pattern data never triggers random selection on load',()=>{
  const {normalizeCell}=town();
  const item={id:'house',houseDesign:'log',residentialLevel:3,seed:27};
  for(const housePattern of [undefined,null,0,'a','F','__proto__',{},['B']]){
    const restored=normalizeCell({...item,housePattern});
    assert.equal(restored.houseDesign,'log');
    assert.equal('housePattern' in restored,false);
    const base=TownHouses.byId.get('log');
    assert.equal(TownHouses.resolve(base,housePattern),base);
  }
  assert.equal('housePattern' in normalizeCell({...item,id:'tower',housePattern:'A'}),false);
  assert.equal('housePattern' in normalizeCell({...item,houseDesign:'invalid',housePattern:'D'}),false);
});

test('tower picker shows 50 previews, passes the selected tower ID, then switches back to houses',()=>{
  const {open,nodes,calls}=picker();
  assert.equal(TownTowers.byId.size,10);
  const positions=new Set();
  for(const [i,design] of TownTowers.designs.entries()){
    open('tower');
    assert.match(nodes.housePickerTitle.textContent,/ビル/);
    const card=nodes.houseChoices.children[i];
    assert.equal(card.children[2].textContent,design.name);
    assert.match(card.children[1].className,/tower-picture/);
    for(const stage of nodes.houseLevels.children){
      stage.click();
      positions.add(card.children[1].style.backgroundPosition);
    }
    assert.equal(calls.length,i);
    card.click();
    assert.deepEqual(calls[i],['tower',design.id]);
  }
  assert.equal(positions.size,50);
  open('house');
  assert.match(nodes.housePickerHint.textContent,/ランダム/);
  assert.doesNotMatch(nodes.houseChoices.children[0].children[1].className,/tower-picture/);
});

test('tower plots keep their own design across all levels, save/load and relocation',()=>{
  for(const {id} of TownTowers.designs){
    const {state,buildBuildingAt,normalizeCell,moveBuildingTo}=town();
    state.selected='tower';
    assert.equal(buildBuildingAt(17,BUILDINGS[1],456,id),true);
    const plot=state.grid[17];
    assert.equal(plot.residentialLevel,0);
    assert.equal(state.grid[34].anchor,17);
    assert.equal(state.population,0);
    assert.equal(plot.towerDesign,id);
    assert.equal('houseDesign' in plot||'housePattern' in plot,false);
    for(let level=0;level<=5;level++){
      plot.residentialLevel=level;
      const restored=normalizeCell(JSON.parse(JSON.stringify(plot)));
      assert.equal(restored.towerDesign,id);
      assert.equal(restored.residentialLevel,level);
      assert.equal(restored.seed,456);
    }
    moveBuildingTo(17,40,plot,BUILDINGS[1]);
    assert.equal(state.grid[40].towerDesign,id);
    assert.equal(state.grid[40].residentialLevel,5);
  }
});

test('legacy towers retain their seeds, invalid choices never place a plot or leak to houses',()=>{
  const {state,buildBuildingAt,normalizeCell}=town();
  state.selected='tower';
  for(const key of [undefined,null,'__proto__','red-roof',42]){
    assert.equal(buildBuildingAt(17,BUILDINGS[1],456,key),false);
    assert.equal(state.grid[17],undefined);
    const restored=normalizeCell({id:'tower',towerDesign:key,seed:112,residentialLevel:4});
    assert.equal('towerDesign' in restored,false);
    assert.equal(restored.seed,112);
    assert.equal(restored.residentialLevel,4);
  }
  assert.equal('towerDesign' in normalizeCell({id:'house',towerDesign:'marina'}),false);
});

test('tower choices use five equal random intervals and keep the letter from preview to Lv.5',()=>{
  let roll;
  const draw=vm.runInNewContext(read('tower-designs.js')+'\nTownTowers.drawPattern',{Math:{floor:Math.floor,random:()=>roll}});
  for(const [i,p] of [...'ABCDE'].entries()){
    for(const offset of [0,.5,.999999]){
      roll=(i+offset)/5;
      assert.equal(draw(),p);
    }
    for(const design of TownTowers.designs){
      const {state,buildBuildingAt,normalizeCell,moveBuildingTo}=town();
      state.selected='tower';
      assert.ok(buildBuildingAt(17,BUILDINGS[1],456,design.id,p));
      for(let level=0;level<=5;level++){
        state.grid[17].residentialLevel=level;
        const saved=JSON.stringify(state.grid[17]);
        const plot=state.grid[17]=normalizeCell(JSON.parse(saved));
        assert.equal(plot.towerDesign,design.id);
        assert.equal(plot.towerPattern,p);
        assert.equal(plot.residentialLevel,level);
        assert.equal(plot.seed,456);
        assert.ok(!('housePattern' in plot));
      }
      moveBuildingTo(17,40,state.grid[17],BUILDINGS[1]);
      assert.equal(normalizeCell(state.grid[40]).towerPattern,p);
    }
  }
});
test('legacy tower saves keep their original appearance and unrelated patterns are ignored',()=>{
  const {normalizeCell}=town();
  const base=TownTowers.byId.get('cube');
  const item={id:'tower',seed:17,towerDesign:base.id,housePattern:'A',residentialLevel:4};
  for(const towerPattern of [undefined,null,'X','a',1,{},['B'],'__proto__']){
    const cell=normalizeCell({...item,towerPattern});
    assert.equal(cell.towerDesign,base.id);
    assert.equal(cell.seed,17);
    assert.ok(!('housePattern' in cell||'towerPattern' in cell));
    assert.equal(TownTowers.resolve(base,towerPattern),base);
  }
  assert.ok(!('towerPattern' in normalizeCell({...item,towerDesign:'unknown',towerPattern:'E'})));
  assert.ok(!('towerPattern' in normalizeCell({...item,id:'house',towerPattern:'B'})));
});
test('all 250 tower models have distinct shapes, increasing heights and named patterns',()=>{
  // Record primitive dimensions and positions without requiring WebGL or a local Three.js install.
  class Primitive{constructor(...args){this.args=args}}
  const THREE={CylinderGeometry:class Cylinder extends Primitive{},ConeGeometry:class Cone extends Primitive{},SphereGeometry:class Sphere extends Primitive{}};
  const towers=vm.runInNewContext(read('tower-designs.js')+'\nTownTowers',{THREE});
  const models=new Set();
  for(const d of towers.designs){
    const labels=new Set();
    for(const pattern of towers.patterns){
      const style=towers.resolve(d,pattern);
      assert.equal(style.pattern,pattern);
      assert.ok(style.label);
      labels.add(style.label);
      let height=0;
      for(let level=1;level<=5;level++){
        const calls=[];
        const record=(kind,n)=>(...args)=>calls.push([kind,...args.slice(0,n)]);
        const parts={
          cube:{},part:(shape,x,y,z,w,h,depth,color,rx=0,rz=0)=>calls.push([shape.constructor.name,...(shape.args||[]),x,y,z,w,h,depth,rx,rz]),
          block:record('block',6),tree:record('tree',4),bush:record('bush',4),flowers:record('flowers',4),finish:()=>calls
        };
        const model=towers.geometry(d,level,parts,pattern);
        assert.ok(model.every(call=>call.slice(1).every(v=>typeof v==='boolean'||Number.isFinite(v))));
        const top=Math.max(...model.map(call=>call.length===7?call[2]+call[5]:0));
        assert.ok(top>height,d.id+' '+pattern+' '+level);
        height=top;
        models.add(JSON.stringify(model));
      }
    }
    assert.equal(labels.size,5);
  }
  assert.equal(models.size,250);
});

test('smart homes unlock at Lv.30 with five choices, a random pattern and 25 sample previews',()=>{
  const {open,nodes,calls,state}=picker();
  state.level=29;
  open('future_home');
  assert.equal(nodes.housePicker.open,false);
  state.level=30;
  assert.deepEqual(Array.from(TownSmartHomes.floors),[0,2,3,5,7,8]);
  assert.equal(TownSmartHomes.byId.size,5);
  assert.deepEqual(Array.from(TownSmartHomes.patterns),[...'ABCDE']);
  for(const [i,d] of TownSmartHomes.designs.entries()){
    open('future_home');
    assert.match(nodes.housePickerTitle.textContent,/スマートハウス/);
    assert.match(nodes.housePickerHint.textContent,/ランダム/);
    assert.match(nodes.housePickerNote.textContent,/パターンA/);
    assert.match(nodes.housePickerNote.textContent,/3×3/);
    assert.equal(nodes.houseChoices.children.length,5);
    assert.equal(nodes.houseLevels.children.length,5);
    const card=nodes.houseChoices.children[i];
    assert.equal(card.children[2].textContent,d.name);
    assert.match(card.children[1].className,/smart-home-picture/);
    for(const [j,level] of nodes.houseLevels.children.entries()){
      level.click();
      assert.equal(card.children[1].style.backgroundPosition,i*25+'% '+j*25+'%');
    }
    assert.equal(calls.length,i);
    card.click();
    assert.deepEqual(calls[i],['future_home',d.id]);
  }
  open('tower');
  assert.match(nodes.housePickerHint.textContent,/ランダム/);
  assert.equal(nodes.houseChoices.children.length,10);
});

test('smart home patterns use equal intervals and have five distinct labels per design',()=>{
  let roll;
  const draw=vm.runInNewContext(read('smart-home-designs.js')+'\nTownSmartHomes.drawPattern',{Math:{floor:Math.floor,random:()=>roll}});
  for(const [i,pattern] of TownSmartHomes.patterns.entries()){
    for(const offset of [0,.5,.999999]){
      roll=(i+offset)/5;
      assert.equal(draw(),pattern);
    }
  }
  for(const design of TownSmartHomes.designs){
    const names=new Set();
    for(const pattern of TownSmartHomes.patterns){
      const style=TownSmartHomes.resolve(design,pattern);
      assert.equal(style.pattern,pattern);
      assert.ok(style.label);
      names.add(style.label);
    }
    assert.equal(names.size,5);
  }
});

test('smart home lots keep the previewed pattern, ID and material seed through levels 0–5, saves and moves',()=>{
  for(const {id} of TownSmartHomes.designs)for(const pattern of TownSmartHomes.patterns){
    const {state,buildBuildingAt,normalizeCell,moveBuildingTo}=town();
    state.selected='future_home';
    assert.ok(buildBuildingAt(17,BUILDINGS[2],347,id,pattern));
    assert.equal(state.grid[17].residentialLevel,0);
    assert.equal(state.population,0);
    for(const offset of [1,2,16,17,18,32,33,34])assert.equal(state.grid[17+offset].anchor,17);
    for(let level=0;level<=5;level++){
      state.grid[17].residentialLevel=level;
      const plot=state.grid[17]=normalizeCell(JSON.parse(JSON.stringify(state.grid[17])));
      assert.equal(plot.smartHomeDesign,id);
      assert.equal(plot.smartHomePattern,pattern);
      assert.equal(plot.residentialLevel,level);
      assert.equal(plot.seed,347);
      assert.ok(!('towerPattern' in plot||'housePattern' in plot||'towerDesign' in plot||'houseDesign' in plot));
    }
    moveBuildingTo(17,72,state.grid[17],BUILDINGS[2]);
    assert.equal(normalizeCell(state.grid[72]).smartHomeDesign,id);
    assert.equal(normalizeCell(state.grid[72]).smartHomePattern,pattern);
    assert.equal(state.grid[106].anchor,72);
  }
});

test('existing smart home designs keep the original A appearance without rerolling',()=>{
  const {normalizeCell}=town();
  const item={id:'future_home',smartHomeDesign:'ring',seed:358,nextUpgradeCost:{iron:3}};
  for(const smartHomePattern of [undefined,null,0,'','X','a',['C'],'__proto__']){
    for(const residentialLevel of [0,4]){
      const cell=normalizeCell({...item,residentialLevel,smartHomePattern,housePattern:'D'});
      assert.equal(cell.smartHomePattern,'A');
      assert.equal(cell.smartHomeDesign,'ring');
      assert.equal(cell.residentialLevel,residentialLevel);
      assert.equal(cell.seed,358);
      assert.equal(cell.nextUpgradeCost.iron,3);
      assert.equal(cell.upgradeCostVersion,undefined);
      assert.equal(normalizeCell({...cell,upgradeCostVersion:2}).upgradeCostVersion,2);
      assert.ok(!('housePattern' in cell));
    }
  }
  for(const id of ['house','tower','eco_tower','mega_tower']){
    assert.ok(!('smartHomePattern' in normalizeCell({...item,id,smartHomePattern:'B'})));
  }
});

test('invalid new choices fail and legacy smart homes retain the seed-based model',()=>{
  const {state,buildBuildingAt,normalizeCell}=town();
  state.selected='future_home';
  const old={id:'future_home',residentialLevel:4,seed:317};
  for(const smartHomeDesign of [null,undefined,0,'cube','__proto__',['ring']]){
    assert.equal(buildBuildingAt(17,BUILDINGS[2],317,smartHomeDesign),false);
    assert.equal(state.grid[17],undefined);
    const restored=normalizeCell({...old,smartHomeDesign,smartHomePattern:'E',towerDesign:'cube'});
    assert.equal(restored.seed,317);
    assert.equal(restored.residentialLevel,4);
    assert.ok(!('smartHomeDesign' in restored||'smartHomePattern' in restored||'towerDesign' in restored));
  }
  assert.ok(!('smartHomeDesign' in normalizeCell({id:'house',smartHomeDesign:'garden'})));
});

for(const [type,catalog,field,unlock,ids] of [
  ['eco_tower',TownEcoTowers,'ecoTowerDesign',40,['forest','leaf','water','wind','sakura']],
  ['mega_tower',TownMegaTowers,'megaTowerDesign',50,['crown','wave','garden','diamond','gate']]
]){
  const building=BUILDINGS.find(b=>b.id===type);
  test(type+' preview tiles cover 5 direct choices and 5 stages at town level '+unlock,()=>{
    const {open,nodes,calls,state}=picker();
    state.level=unlock-1;
    open(type);
    assert.equal(nodes.housePicker.open,false);
    state.level=unlock;
    if(type==='eco_tower')assert.deepEqual(Array.from(catalog.floors),[0,3,5,7,9,11]);
    else assert.deepEqual(Array.from(catalog.floors,row=>Array.from(row)),[[],[4],[7,8],[11,11],[13,15],[17,17]]);
    assert.deepEqual(Array.from(catalog.byId.keys()),ids);
    assert.equal(catalog.drawPattern,undefined);
    for(const [i,design] of catalog.designs.entries()){
      open(type);
      assert.ok(nodes.housePickerTitle.textContent.includes(building.name));
      assert.doesNotMatch(nodes.housePickerHint.textContent,/ランダム/);
      assert.match(nodes.housePickerNote.textContent,/3×3/);
      assert.equal(nodes.houseChoices.children.length,5);
      assert.equal(nodes.houseLevels.children.length,5);
      const card=nodes.houseChoices.children[i];
      assert.equal(card.children[2].textContent,design.name);
      assert.ok(card.children[1].className.includes(type.replace('_','-')+'-picture'));
      for(const [j,level] of nodes.houseLevels.children.entries()){
        level.click();
        assert.equal(card.children[1].style.backgroundPosition,i*25+'% '+j*25+'%');
      }
      assert.equal(calls.length,i);
      card.click();
      assert.deepEqual(calls[i],[type,design.id]);
    }
  });
  test(type+' preserves the selected model and cost on all six plot stages and relocation',()=>{
    for(const {id} of catalog.designs){
      const {state,buildBuildingAt,normalizeCell,moveBuildingTo}=town();
      state.selected=type;
      assert.ok(buildBuildingAt(17,building,956,id,'D'));
      assert.equal(state.grid[17].residentialLevel,0);
      assert.equal(state.population,0);
      for(const offset of [1,2,16,17,18,32,33,34])assert.equal(state.grid[17+offset].anchor,17);
      state.grid[17].nextUpgradeCost={iron:4};
      for(let level=0;level<=5;level++){
        state.grid[17].residentialLevel=level;
        const cell=state.grid[17]=normalizeCell(JSON.parse(JSON.stringify(state.grid[17])));
        assert.equal(cell[field],id);
        assert.equal(cell.residentialLevel,level);
        assert.equal(cell.seed,956);
        assert.equal(cell.nextUpgradeCost.iron,4);
        assert.ok(!('housePattern' in cell||'towerPattern' in cell||'smartHomeDesign' in cell));
      }
      moveBuildingTo(17,72,state.grid[17],building);
      assert.equal(normalizeCell(state.grid[72])[field],id);
      assert.equal(state.grid[106].anchor,72);
    }
  });
  test('unknown styles do not create new plots or overwrite legacy '+type,()=>{
    const {state,buildBuildingAt,normalizeCell}=town();
    state.selected=type;
    for(const invalid of [null,undefined,0,'ring','__proto__',[ids[0]]]){
      assert.equal(buildBuildingAt(17,building,23,invalid),false);
      assert.equal(state.grid[17],undefined);
      for(const residentialLevel of [0,4]){
        const cell=normalizeCell({id:type,residentialLevel,seed:23,[field]:invalid,smartHomeDesign:'ring'});
        assert.equal(cell.seed,23);
        assert.equal(cell.residentialLevel,residentialLevel);
        assert.ok(!(field in cell||'smartHomeDesign' in cell));
      }
    }
    assert.ok(!(field in normalizeCell({id:'future_home',[field]:ids[0]})));
  });
}
