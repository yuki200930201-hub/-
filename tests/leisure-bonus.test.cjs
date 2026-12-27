'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const read=name=>readFileSync(join(__dirname,'..',name),'utf8');
const game=read('game.js');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
const {L,tax}=vm.runInNewContext(read('leisure.js')+'\n'+read('town-tax.js')+'\n({L:TownLeisure,tax:TOWN_TAX})');
const cols=96,at=(x,y)=>y*cols+x;
const house=(x,y,demand=10)=>({anchor:at(x,y),row:y+.5,col:x+.5,demand});

test('every facility has its own radius and points in the correct category',()=>{
  const expected={
    park:[['park',10,1],['flower_bed',6,.5],['playground',10,1.5],['fountain',14,2],
      ['forest_park',18,2.5],['japanese_garden',20,3],['botanical',24,3.5],['central_park',30,4]],
    entertainment:[['cafe',8,1],['library',12,1.5],['arcade',14,2],['soccer',16,2.5],['cinema',18,3],
      ['bowling',20,3.5],['pool',22,4],['stadium',26,4.5],['aquarium',26,5],['zoo',30,5],
      ['funfair',34,5.5],['theme_park',40,6]]
  };
  assert.equal(L.byId.size,20);
  for(const [key,values] of Object.entries(expected)){
    assert.deepEqual(Array.from(L.sites.filter(site=>site.coverageType===key),s=>[s.id,s.coverage,s.bonus]),values);
    for(const [id,radius,points] of values){
      const site=L.byId.get(id),grid=[];
      grid[at(11,11)]={id};
      const center={anchor:0,demand:10,row:11+(site.rows-1)/2,col:11+(site.cols-1)/2};
      const edge={...center,col:center.col+radius};
      assert.equal(L.summarize([edge],grid,cols)[key],points,id);
      assert.equal(L.summarize([{...edge,row:edge.row+.5}],grid,cols).total,0,id);
    }
  }
});

test('a saved theme park reaches a house 40 cells away and clips its overlay at the map edge',()=>{
  const grid=[],anchor=at(0,0);
  grid[anchor]={id:'theme_park'};
  const bonus=L.summarize([house(43,3),house(43,6)],grid,cols);
  assert.equal(bonus.covered,1);
  assert.equal(bonus.entertainment,3);
  assert.equal(tax.cap(1000,100,bonus.total),34.51);
  const ranks=vm.runInNewContext(section('function forEachCoverageCell(','function calculateDemandSupply(')+
    "calculateCoverage('entertainment')",
    {MAP_COLS:cols,MAP_ROWS:cols,TOTAL:cols*cols,state:{grid},BUILDINGS:L.sites});
  // The 8×8 footprint has its center at (3.5, 3.5). Check for missed cells and row wrap.
  for(let y=0;y<cols;y++)for(let x=0;x<cols;x++){
    const inside=(x-3.5)**2+(y-3.5)**2<=40**2;
    assert.equal(ranks[at(x,y)],inside?3:0);
  }
});

test('maximum within each category, additive across categories, demand weighting, placement and removal',()=>{
  const homes=[house(30,30),house(80,80,30),house(30,33,0)];
  const grid=[];
  grid[at(25,30)]={id:'park'};
  grid[at(33,30)]={id:'japanese_garden'};
  grid[at(27,25)]={id:'soccer'};
  grid[at(30,36)]={id:'aquarium'};
  grid[at(33,31)]={id:'occupied',anchor:at(33,30)};
  const sum=()=>L.summarize(homes,grid,cols);
  const s=sum();
  assert.equal(s.byHome.size,2);
  assert.equal(s.covered,1);
  assert.equal(s.park,.75);
  assert.equal(s.entertainment,1.25);
  assert.equal(s.total,2);
  assert.equal(tax.cap(1000,100,s.total),34.34);
  const preview=id=>L.coverageView(s.byHome,L.byId.get(id),cols,{anchor:at(29,32),preview:true});
  assert.equal(preview('park').applied.size,0);
  assert.equal(preview('central_park').applied.size,1);
  grid[at(33,30)]=null;
  grid[at(84,80)]={id:'japanese_garden'};
  assert.equal(sum().total,3.75);
  grid[at(30,36)]=null;
  assert.equal(sum().entertainment,.625);
  assert.equal(L.summarize([],grid,cols).total,0);
});

test('game uses actual residential levels and keeps the infrastructure score and the bonus separate',()=>{
  const state={grid:[],level:60};
  const api=vm.runInNewContext([
    read('production-data.js'),read('high-tech-data.js'),read('leisure.js'),read('town-tax.js'),
    'const INDUSTRY_BUILD_LIMIT=1,PRODUCTION_FACILITIES=new Set();',
    section('const INFRA_UNLOCK_LEVELS=','const FACTORY_MIN='),
    section('function residentialLevel(','function validInfraGuideIds('),
    section('function calculateDemandSupply(','function updateSatisfactionDisplay('),
    `function snapshot(){
       const water=calculateWaterSupply(),s=calculateResidentSatisfaction({water,power:calculatePowerSupply(),
         police:calculatePoliceSupply(),health:calculateHealthSupply(),fire:calculateFireSupply(),
         sewage:calculateSewageSupply(),garbage:calculateGarbageSupply()});
       return {s,bonus:TownLeisure.summarize(water.homes,state.grid,MAP_COLS)};
     }
     snapshot`
  ].join('\n'),{state,MAP_COLS:cols});
  state.grid[at(24,30)]={id:'central_park'};
  state.grid[at(32,28)]={id:'theme_park'};
  state.grid[at(30,30)]={id:'house',residentialLevel:0};
  assert.equal(api().bonus.total,0);
  assert.equal(api().s.score,100);
  state.grid[at(30,30)].residentialLevel=5;
  assert.equal(api().bonus.total,10);
  assert.equal(api().s.score,0);
  state.grid[at(72,76)]={id:'tower',residentialLevel:5};
  assert.equal(api().s.totalDemand,100);
  assert.equal(api().bonus.total,2);
  state.grid[at(72,76)]={id:'mega_tower',residentialLevel:5};
  assert.equal(api().bonus.total,200/420);
});

test('category, individual site and placement use the same radius for all 20 sites',()=>{
  for(const site of L.sites){
    const group=L.categories.find(c=>c.coverageType===site.coverageType);
    const anchor=at(30,30),grid=[];
    grid[anchor]={id:site.id};
    const edge={anchor:1,demand:10,row:30+(site.rows-1)/2,col:30+(site.cols-1)/2+site.coverage};
    const homes=[edge,{...edge,anchor:2,row:edge.row+.5},{...edge,anchor:3,demand:0}];
    const {byHome}=L.summarize(homes,grid,cols);
    const category=L.coverageView(byHome,group,cols);
    const installed=L.coverageView(byHome,site,cols,{anchor});
    assert.deepEqual([...category.applied],[1],site.id);
    assert.deepEqual([...installed.applied],[1],site.id);
    assert.equal(installed.inside,1);
    const before=L.summarize(homes,[],cols).byHome;
    const preview=i=>L.coverageView(before,site,cols,{anchor:i,preview:true});
    assert.deepEqual([...preview(anchor).applied],[1],site.id);
    assert.equal(preview(anchor-1).applied.size,0);
    assert.equal(before.get(1)[site.coverageType],0);
  }
});

test('only the selected category counts, equal best is highlighted but does not improve a home twice',()=>{
  const grid=[],near=house(34,31),far=house(55,31),empty=house(78,31);
  const park=at(30,30),strong=at(36,30),tie=at(34,26);
  grid[park]={id:'park'};
  grid[strong]={id:'playground'};
  grid[tie]={id:'playground'};
  grid[at(51,31)]={id:'park'};
  grid[at(75,31)]={id:'cafe'};
  const {byHome}=L.summarize([near,far,empty],grid,cols);
  const category=type=>L.coverageView(byHome,L.categories.find(c=>c.coverageType===type),cols);
  assert.deepEqual([...category('park').applied],[near.anchor,far.anchor]);
  assert.deepEqual([...category('entertainment').applied],[empty.anchor]);
  const inspect=(anchor,preview=false)=>L.coverageView(byHome,L.byId.get(grid[anchor].id),cols,{anchor,preview});
  assert.equal(inspect(park).inside,1);
  assert.equal(inspect(park).applied.size,0);
  assert.deepEqual([...inspect(park).other],[near.anchor,far.anchor]);
  for(const i of [strong,tie]){
    assert.deepEqual([...inspect(i).applied],[near.anchor]);
    assert.deepEqual([...inspect(i).other],[far.anchor]);
    assert.equal(inspect(i,true).applied.size,0);
  }
  assert.equal(L.coverageView(new Map(),L.byId.get('park'),cols,{anchor:0}).inside,0);
});

test('single-site tile overlays exclude other facilities and clip at the map boundary',()=>{
  const grid=[];
  grid[0]={id:'flower_bed'};
  grid[at(40,40)]={id:'park'};
  grid[at(70,28)]={id:'soccer'};
  const overlay=vm.runInNewContext(section('function forEachCoverageCell(','function calculateDemandSupply(')+'calculateCoverage',
    {MAP_ROWS:cols,MAP_COLS:cols,TOTAL:cols*cols,BUILDINGS:L.sites,state:{grid}});
  const all=overlay('park'),one=overlay('park',0);
  assert.ok(all[at(40,40)]);
  assert.equal(all[at(70,28)],0);
  assert.equal(one[at(40,40)],0);
  assert.ok(one[at(6,0)]);
  assert.equal(one[at(6,1)],0);
  assert.equal(one[at(cols-1,0)],0);
});

test('moving each site predicts the actual new coverage without retaining the original radius',()=>{
  const source=at(9,10),anchor=at(65,60);
  for(const site of L.sites){
    const grid=[],homes=[house(7,10),house(63,60),house(87,5)];
    grid[source]={id:site.id};
    const current=L.summarize(homes,grid,cols);
    const remaining=L.summarize(current.byHome.values(),grid,cols,source);
    const view=L.coverageView(remaining.byHome,site,cols,{anchor});
    assert.deepEqual([...view.applied],[homes[1].anchor],site.id);
    assert.equal(view.other.size,0);
    assert.equal(current.byHome.get(homes[0].anchor)[site.coverageType],site.bonus);
    const moved=[];moved[anchor]=grid[source];
    const actual=L.coverageView(L.summarize(homes,moved,cols).byHome,site,cols,{anchor});
    assert.deepEqual(view,actual);
  }
});

test('relocation respects remaining weaker, tied and stronger sites of the same category',()=>{
  const source=at(15,15),anchor=at(60,60),site=L.byId.get('park');
  const homes=[house(18,15),house(63,60),house(52,60),house(12,19)];
  const grid=[];
  grid[source]={id:site.id};
  grid[at(20,15)]={id:'flower_bed'};
  grid[at(65,60)]={id:'playground'};
  grid[at(54,60)]={id:'park'};
  grid[at(12,21)]={id:'cafe'};
  const remaining=L.summarize(homes,grid,cols,source);
  const view=L.coverageView(remaining.byHome,site,cols,{anchor});
  assert.equal(remaining.byHome.get(homes[0].anchor).park,.5);
  assert.deepEqual([...view.applied],[homes[2].anchor]);
  assert.deepEqual([...view.other],[homes[0].anchor,homes[1].anchor]);
});

test('move validation permits partial overlap with self and requires open land, free space and roads',()=>{
  const state={grid:[]},source=at(32,32),site=L.byId.get('park');
  state.grid[source]={id:'park'};
  state.grid[source+1]={id:'occupied',anchor:source};
  const check=vm.runInNewContext(section('function resolveAnchor(','function clearBuilding(')+
    section('function checkMoveDestination(','function attemptMove(')+'checkMoveDestination',{
      state,MAP_COLS:cols,MAP_ROWS:cols,TOTAL:cols**2,
      landCellOpen:i=>i!==at(34,40),hasAdjacentRoad:i=>i!==at(50,50)
    });
  assert.equal(check(source,source+1,site).valid,true);
  state.grid[source+3]={id:'road'};
  for(const i of [source,source+1,at(32,40),at(50,50),at(95,95)]){
    assert.equal(check(source,i,site).valid,false);
  }
});
