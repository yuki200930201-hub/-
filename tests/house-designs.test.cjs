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
const BUILDINGS=['house','tower'].map(id=>({id,cols:2,rows:2,pop:5}));
const RESIDENTIAL_LEVELS={house:Array(5).fill({}),tower:Array(5).fill({})};
const noop=()=>{};
function element(){
  return {
    style:{},dataset:{},children:[],open:false,
    addEventListener(k,f){this[k]=f},setAttribute(k,v){this[k]=v},
    append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},
    showModal(){this.open=true},close(){this.open=false}
  };
}
test('picker previews every level without placing anything, then passes only the chosen design',()=>{
  const nodes={housePicker:element(),houseChoices:element(),houseLevels:element()};
  const state={selected:null,level:1};
  const calls=[];
  const open=vm.runInNewContext(section('function openHousePicker(','function renderMenu(')+'openHousePicker',{
    TownHouses,BUILDINGS,RESIDENTIAL_LEVELS,state,placementHouseDesign:null,
    requiredConstructionLevel:()=>1,starterGuideAllowsTool:()=>true,
    document:{createElement:element,getElementById:id=>nodes[id]},
    selectBuildTool:(b,id)=>calls.push([b.id,id])
  });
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
      TownHouses,BUILDINGS,RESIDENTIAL_LEVELS,state,MAP_COLS:16,PRODUCTION_ITEMS:{iron:{}},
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
