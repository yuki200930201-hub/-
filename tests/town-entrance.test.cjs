'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const game=read('game.js');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
const cols=288,rows=144,total=cols*rows;
const {map,entrance,roads}=vm.runInNewContext(
  ['land-expansion.js','town-entrance.js','road-designs.js'].map(read).join('\n')+
  '\n({map:LAND_EXPANSION.create(288,144),entrance:TownEntrance,roads:TownRoads})');
const blank=()=>Array(total).fill(null);
function plan(land,grid,saved){
  const open=new Uint8Array(total);
  const ids=new Set([...map.baseIds(land),...land.bought,...land.existing]);
  for(const plot of map.plots)if(ids.has(plot.id))for(const i of plot.cells)open[i]=1;
  return entrance.plan(cols,map.startBounds(land),grid,open,saved);
}

test('new entrance ends exactly at the coast and never supplies a pre-built road',()=>{
  const grid=blank(),town=map.clean();
  const entry=plan(town,grid);
  assert.equal(entry.row,0);
  assert.ok(entry.anchor>=128&&entry.anchor<160);
  assert.equal(entry.reserved.size,0);
  assert.ok(grid.every(item=>item===null));
  for(const invalid of [-1,null,12,entry.anchor+cols,String(entry.anchor+1),total]){
    assert.equal(plan(town,grid,invalid).anchor,entry.anchor);
  }
});

test('older towns keep buildings and owned plots, then keep the chosen route after expansion',()=>{
  for(const [land,top] of [[map.clean({mode:'starter',starterSize:32},false),56],
      [map.clean({mode:'starter'},false),64],[map.clean(undefined,false),8]]){
    const grid=blank(),first=plan(land,grid);
    assert.equal(first.row,top);
    const preferred=first.anchor%cols,obstacle=first.anchor-cols;
    land.existing=[...new Set([map.plotAt(obstacle).id,map.plotAt(obstacle-1).id])];
    grid[obstacle]={id:'occupied',anchor:obstacle-1};
    grid[obstacle-1]={id:'house'};
    const before=JSON.stringify(grid),next=plan(land,grid,first.anchor);
    assert.notEqual(next.anchor,first.anchor);
    assert.equal(next.reserved.size,next.row);
    assert.ok(!next.reserved.has(obstacle));
    assert.ok(!map.plotAt(obstacle).cells.some(i=>next.reserved.has(i)));
    assert.equal(JSON.stringify(grid),before);
    const col=next.anchor%cols;
    for(let r=0;r<next.row;r++)assert.ok(next.reserved.has(r*cols+col));
    assert.ok(!next.reserved.has(next.anchor));
    grid[obstacle]=grid[obstacle-1]=null;
    land.bought.push(map.plotAt(next.anchor-cols).id);
    grid[next.anchor]=roads.cell('smart');
    const restored=plan(map.clean(land,false),grid,next.anchor);
    assert.equal(restored.anchor,next.anchor);
    assert.deepEqual([...restored.reserved],[...next.reserved]);
    assert.ok(!restored.reserved.has(preferred));
  }
});

test('the join changes only the rendered north connection, across every road style',()=>{
  const grid=blank(),entry=plan(map.clean(),grid),i=entry.anchor;
  const api=vm.runInNewContext(section('function displayRoadMask(','function makeRoad(')+
    section('function roadContacts(','function faceEntranceToRoad(')+'({displayRoadMask,hasAdjacentRoad})',
    {MAP_COLS:cols,MAP_ROWS:rows,state:{grid,entrance:entry},TownRoads:roads});
  assert.equal(api.hasAdjacentRoad(i,{cols:1,rows:1}),false);
  for(const design of roads.designs){
    grid[i]=roads.cell(design.id);
    for(const bits of [0,1,2,3,8,9,10,11]){
      for(const [bit,offset] of [[1,cols],[2,1],[8,-1]])grid[i+offset]=bits&bit?roads.cell('standard'):null;
      assert.equal(api.displayRoadMask(i,grid),bits|4);
      assert.equal(roads.mask(grid,i,cols),bits);
      assert.equal(api.displayRoadMask(i,grid.slice()),bits); // A friend's visit uses its own layout.
    }
    assert.equal(api.hasAdjacentRoad(i+cols,{cols:1,rows:1}),true);
  }
});

test('a single overlapping cell blocks both construction and relocation on an unlocked approach',()=>{
  const grid=blank(),entry=plan(map.clean({mode:'starter',starterSize:32},false),grid);
  const {build,move}=vm.runInNewContext(
    section('function checkBuildingPlacement(','function clearPlacementPreview(')+
    section('function checkMoveDestination(','function attemptMove(')+
    '({build:checkBuildingPlacement,move:checkMoveDestination})',{
      state:{grid,entrance:entry,level:20},MAP_COLS:cols,MAP_ROWS:rows,TOTAL:total,
      starterGuideAllowsTool:()=>true,requiredConstructionLevel:()=>1,RESIDENTIAL_LEVELS:{},
      landCellOpen:()=>true,hasAdjacentRoad:()=>true,isAtBuildingLimit:()=>false,
      canPay:()=>true,constructionCost:()=>({})
    });
  const b={id:'test',cols:2,rows:2};
  const target=entry.anchor-1-cols;
  for(const check of [build,(i,b)=>move(entry.anchor+10,i,b)]){
    assert.match(check(target,b).reason,/入口/);
    assert.ok(check(target-1,b).valid);
    assert.ok(check(target+cols,b).valid);
  }
});
