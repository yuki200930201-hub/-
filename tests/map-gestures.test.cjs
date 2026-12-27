'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const game=fs.readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));

// Exercise the game's event listeners without requiring WebGL or real timers.
function map(overrides={}){
  const events=()=>({
    addEventListener(type,callback){this[type]=callback;},
    send(type,changes={}){this[type]({pointerType:'touch',pointerId:1,isPrimary:true,button:0,clientX:90,clientY:60,...changes});}
  });
  const canvas=events(),document=events(),window=events(),taps=[];
  document.getElementById=()=>events();
  const state={selected:'bulldozer'};
  const context={canvas,document,window,state,placementPreview:null,previewGesture:null,
    mapPointerDown:null,cameraPanActive:false,edgeMouse:null,trackEdgeMouse(){},
    homeMarkers:{tap:()=>false},cancelPreviewGesture(){},handleMapTap:(x,y)=>taps.push([x,y]),...overrides};
  vm.runInNewContext(game.match(/^const MAP_DRAG_THRESHOLD=.*$/m)[0]+
    section('let roadLongPressTimer=',"window.addEventListener('resize'"),context);
  return {canvas,document,window,taps,context};
}

function buildingMap(){
  const state={selected:null,grid:[{id:'house'},{id:'occupied',anchor:0},{id:'road'},null]};
  const roof={visible:true,userData:{cellIndex:0,buildingId:'house'}};
  let timer=null;
  const starts=[],positions=[];
  const m=map({
    state,restrictedStarterStep:null,facilityMove:null,BUILDINGS:[{id:'house'}],
    setTimeout(fn,ms){assert.equal(ms,380);timer=fn;return fn;},
    clearTimeout(id){if(timer===id)timer=null;},
    meshes:[roof],setMapRay:()=>true,raycaster:{intersectObjects:()=>[]},
    getMapIndexAt:()=>1,closeLeisureDetails(){},setLearningMenuOpen(){},updateToolStatus(){},
    attemptMove(anchor){
      starts.push(anchor);
      m.context.placementIndex=anchor;
      m.context.placementPreview={};
      m.context.facilityMove={source:anchor};
    },
    projectToMap:(x,y)=>({x,z:y}),tiles:[{x:10,z:20}],stopCameraMomentum(){},syncCameraGestureMode(){},
    mapIndexForWorld:p=>p.x-10,updatePlacementPreview:i=>positions.push(i),
    cancelPreviewGesture(){m.context.previewGesture=null;}
  });
  m.document.querySelector=()=>null;
  vm.runInNewContext(section('function resolveAnchor(','function clearBuilding(')+
    section('function beginPreviewGesture(','let roadLongPressTimer='),m.context);
  return {...m,state,starts,positions,wait(){const fn=timer;timer=null;fn?.();}};
}

test('the storage center opens the existing inventory from all 12 cells and the visible roof only during normal play',()=>{
  const grid=Array(24).fill(null),events=[];
  const cells=[0,1,2,3,6,7,8,9,12,13,14,15];
  grid[0]={id:'storage_center'};
  for(const i of cells.slice(1))grid[i]={id:'occupied',anchor:0};
  grid[4]={id:'bank'};
  const storage={visible:true,userData:{buildingId:'storage_center',cellIndex:0}};
  let front=storage;
  const ctx={
    state:{grid,selected:null},meshes:[storage],placementPreview:null,restrictedStarterStep:null,
    inspectedLeisureAnchor:null,starterGuideSteps:[{tool:'road'}],landCellOpen:()=>true,
    projectToMap:x=>({x}),mapIndexForWorld:p=>p.x,
    raycaster:{intersectObject:()=>[{}],intersectObjects:()=>[{object:front}]},
    openMaterialInventory:()=>events.push('inventory'),openTownTax:()=>events.push('tax'),
    place:i=>events.push(['tool',i]),previewHit:()=>false,facilityMove:null,
    updatePlacementPreview:i=>events.push(['preview',i])
  };
  const tap=vm.runInNewContext(section('function resolveAnchor(','function clearBuilding(')+
    section('function buildingHit(','function heldBuildingAt(')+
    section('function handleMapTap(','function previewHit(')+'handleMapTap',ctx);
  for(const i of cells)tap(i,0);
  tap(4,0); // The roof extends over the tile behind the building.
  assert.deepEqual(events.splice(0),Array(13).fill('inventory'));
  front={userData:{cellIndex:4}};
  tap(4,0);
  ctx.restrictedStarterStep=0;
  tap(1,0);
  ctx.restrictedStarterStep=null;
  ctx.state.selected='bulldozer';
  tap(6,0);
  ctx.state.selected='move';
  tap(7,0);
  ctx.placementPreview={};
  tap(8,0);
  assert.deepEqual(events,['tax',['tool',6],['tool',7],['preview',8]]);
});

test('holding a footprint starts a move and the same finger can drag without an extra tap',()=>{
  const m=buildingMap();
  m.canvas.send('pointerdown');
  assert.equal(m.state.selected,null);
  m.wait();
  assert.equal(m.state.selected,'move');
  assert.deepEqual(m.starts,[0]);
  assert.ok(m.context.facilityMove.fromHold);
  assert.ok(m.context.previewGesture.grabbed);
  m.document.send('pointermove',{clientX:115});
  m.document.send('pointerup',{clientX:125});
  assert.deepEqual(m.positions,[0,25,35]);
  assert.deepEqual(m.taps,[]);
});

test('a held roof wins over the ground behind it and release does not move the preview',()=>{
  const m=buildingMap();
  m.context.getMapIndexAt=()=>2;
  m.context.raycaster.intersectObjects=([root])=>[{object:{userData:{},parent:root}}];
  m.canvas.send('pointerdown');
  m.wait();
  m.document.send('pointerup');
  m.canvas.send('click');
  assert.deepEqual(m.starts,[0]);
  assert.deepEqual(m.positions,[]);
  assert.deepEqual(m.taps,[]);
});

test('a home arrow consumes just its own tap, never a drag, pinch or long press',()=>{
  const m=buildingMap(),hits=[];
  m.context.homeMarkers.tap=(x,y)=>{hits.push([x,y]);return true;};
  m.canvas.send('pointerdown');m.document.send('pointerup');m.canvas.send('click');
  m.canvas.send('pointerdown');m.document.send('pointerup',{clientX:150});
  m.canvas.send('pointerdown');m.canvas.send('pointerdown',{pointerId:2,isPrimary:false});
  m.document.send('pointerup');
  m.canvas.send('pointerdown');m.wait();m.document.send('pointerup');
  assert.deepEqual(hits,[[90,60]]);
  assert.deepEqual(m.taps,[]);
  assert.deepEqual(m.starts,[0]);
});

test('short tap stays a tap and camera gestures, interruptions and active tools suppress held moves',()=>{
  const tap=buildingMap();
  tap.canvas.send('pointerdown');tap.document.send('pointerup');tap.wait();
  assert.deepEqual(tap.taps,[[90,60]]);
  assert.deepEqual(tap.starts,[]);
  for(const interrupt of [
    m=>m.document.send('pointermove',{clientX:104}),
    m=>m.canvas.send('pointerdown',{isPrimary:false,pointerId:2}),
    m=>m.canvas.send('wheel'),m=>m.document.send('pointercancel'),m=>m.window.send('blur'),
    m=>{m.context.restrictedStarterStep=0;},m=>{m.state.selected='bulldozer';}
  ]){
    const m=buildingMap();
    m.canvas.send('pointerdown');interrupt(m);m.wait();
    assert.deepEqual(m.starts,[]);
  }
  for(const setup of [
    m=>{m.context.cameraPanActive=true;},m=>{m.context.restrictedStarterStep=1;},
    m=>{m.state.selected='bulldozer';},m=>{m.context.getMapIndexAt=()=>2;},
    m=>{m.context.getMapIndexAt=()=>3;}
  ]){
    const m=buildingMap();
    setup(m);m.canvas.send('pointerdown');m.wait();
    assert.deepEqual(m.starts,[]);
  }
});

const TownRoads=vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../road-designs.js'),'utf8')+'\nTownRoads');
// Keep adjacent tiles outside the tap tolerance and fire the actual hold timer on demand.
function roadMap(){
  let timeout=null;
  const tile=24;
  const state={selected:'road',grid:Array(48).fill(null)};
  const controls={enabled:true},locked=new Set(),saves=[];
  const {canvas,document,window,context}=map({
    state,controls,TownRoads,MAP_COLS:8,TOTAL:48,CELL_SPACING:1,restrictedStarterStep:null,
    setTimeout(fn,ms){assert.equal(ms,300);timeout=fn;return fn;},
    clearTimeout(id){if(id===timeout)timeout=null;},
    getMapIndexAt:(x,y)=>Math.round(y/tile)*8+Math.round(x/tile),stopCameraMomentum(){},syncCameraGestureMode(){controls.enabled=true;},
    starterGuideAllowsTool:()=>true,landCellOpen:i=>i>=0&&i<48&&!locked.has(i),
    scene:{add(){},remove(){}},tiles:state.grid.map((_,i)=>({x:i%8,z:Math.floor(i/8)})),
    THREE:{Group:class{children=new Set();add(mesh){this.children.add(mesh);}remove(mesh){this.children.delete(mesh);}},
      BoxGeometry:class{dispose(){}},MeshBasicMaterial:class{dispose(){}},
      Mesh:class{position={set(){}}}},
    sync(){},update(){},save(){saves.push(state.grid.slice());},toast(){}
  });
  const elements={};
  document.getElementById=id=>elements[id]??={
    hidden:true,firstElementChild:{},classList:{add(){}},setAttribute(){},toggleAttribute(){}
  };
  const road=vm.runInNewContext(
    section('let roadPreviewGroup=','let policeCoverageVisible=')+
    game.match(/^function isRoad\(i\).*$/m)[0]+'\n'+
    section('function disposeRoadPreviewObjects(','function checkBuildingPlacement(')+
    '({get cells(){return roadPreviewCells.keys()},get meshes(){return roadPreviewGroup?.children.size||0},'+
    'choose:id=>roadDesign=TownRoads.byId.get(id),start:roadStartPin,goal:roadGoalPin,confirm:confirmRoadPlacement,cancel:disposeRoadPreviewObjects})',
    context);
  const at=i=>({clientX:i%8*tile,clientY:Math.floor(i/8)*tile});
  const down=i=>canvas.send('pointerdown',at(i));
  function wait(){const fire=timeout;timeout=null;fire?.();}
  return Object.assign(road,{state,controls,locked,saves,ui:elements,canvas,document,window,down,wait,at,
    hold(i){down(i);wait();},move:i=>document.send('pointermove',at(i)),up:i=>document.send('pointerup',at(i))});
}

test('a short tap or early camera drag never sets a road start, a stationary hold previews one tile',()=>{
  const r=roadMap();
  r.down(0);r.up(0);r.wait();
  r.down(0);r.document.send('pointermove',{clientX:15});r.wait();r.up(0);
  assert.equal(r.start.index,null);
  assert.equal(r.meshes,0);
  r.hold(0);
  assert.equal(r.controls.enabled,false);
  assert.equal(r.start.index,0);
  assert.equal(r.goal.index,0);
  assert.equal(r.start.el.firstElementChild.textContent,'スタート・ゴール');
  r.up(0);
  assert.equal(r.controls.enabled,true);
  assert.equal(r.state.grid[0],null);
  r.confirm();
  assert.equal(r.saves.length,1);
  assert.equal(r.saves[0][0].id,'road');
  assert.equal(r.start.index,null);
  assert.equal(r.goal.index,null);
  assert.ok(r.ui.confirmPlacement.disabled);
});

test('drag, release and a second hold keep the first endpoint and follow the last tile without saving early',()=>{
  const r=roadMap();
  r.hold(9);r.move(11);
  assert.equal(r.goal.index,11);
  assert.equal(r.start.el.firstElementChild.textContent,'スタート');
  r.up(12);
  assert.equal(r.goal.index,12);
  r.down(21);r.up(21);r.wait();
  assert.equal(r.goal.index,12);
  r.hold(28);r.up(28);
  assert.equal(r.start.index,9);
  assert.equal(r.goal.index,28);
  assert.deepEqual([...r.cells],[9,10,11,12,20,28]);
  assert.deepEqual(r.saves,[]);
  assert.ok(r.state.grid.every(cell=>cell===null));
  r.confirm();r.confirm();
  assert.equal(r.saves.length,1);
  assert.deepEqual(r.saves[0].flatMap((v,i)=>v?[i]:[]),[9,10,11,12,20,28]);
  r.hold(30);r.up(30);
  assert.equal(r.start.index,30);
  r.cancel();
  assert.ok(r.start.el.hidden&&r.goal.el.hidden);
  assert.equal(r.meshes,0);
  assert.equal(r.state.grid[30],null);
});

test('locked plots and buildings cannot anchor roads, and extension resumes at the visible goal',()=>{
  const r=roadMap();
  r.locked.add(8);r.state.grid[11]={id:'house'};r.state.grid[12]={id:'occupied'};
  r.hold(8);r.up(8);
  assert.equal(r.start.index,null);
  assert.ok(r.ui.confirmPlacement.disabled);
  r.hold(9);r.move(12);r.up(12);
  assert.equal(r.start.index,9);
  assert.equal(r.goal.index,10);
  assert.match(r.ui.placementStatus.textContent,/建物/);
  r.hold(26);r.up(26);
  assert.deepEqual([...r.cells],[9,10,18,26]);
  assert.equal(r.goal.index,26);
  r.locked.add(18);
  r.confirm();
  assert.equal(r.state.grid[18],null);
  assert.equal(r.state.grid[11].id,'house');
  assert.equal(r.state.grid[12].id,'occupied');
  assert.equal(r.state.grid[8],null);
});

test('an existing road can be either endpoint and does not increase the new tile count',()=>{
  const r=roadMap();
  const old=r.state.grid[16]=r.state.grid[20]={id:'road'};
  r.hold(16);r.up(16);
  assert.ok(r.ui.confirmPlacement.disabled);
  r.hold(20);r.move(18);r.up(20);
  assert.equal(r.start.index,16);
  assert.equal(r.goal.index,20);
  assert.deepEqual([...r.cells],[17,18,19]);
  assert.match(r.ui.placementStatus.textContent,/3マス/);
  r.confirm();
  assert.equal(r.state.grid[16],old);
  assert.equal(r.state.grid[20],old);
});

test('one continuous stroke can rewind a bend and skipped tiles without another hold',()=>{
  const r=roadMap();
  r.hold(9);r.move(12);r.move(36);
  assert.equal(r.meshes,7);
  r.move(20);
  assert.deepEqual([...r.cells],[9,10,11,12,20]);
  assert.equal(r.controls.enabled,false);
  r.move(10);r.up(18); // keep the shortened preview despite drift
  assert.equal(r.start.index,9);
  assert.equal(r.goal.index,10);
  assert.equal(r.controls.enabled,true);
  assert.equal(r.meshes,2);
  assert.equal(r.saves.length,0);
  r.confirm();
  assert.deepEqual(r.saves[0].flatMap((v,i)=>v?[i]:[]),[9,10]);
});

test('an uninterrupted stroke can readjust along the shortened route, without cutting across a corner',()=>{
  const r=roadMap();
  r.hold(8);r.move(11);r.move(35);r.move(9);
  assert.deepEqual([...r.cells],[8,9]);
  r.move(17); // off the route
  assert.deepEqual([...r.cells],[8,9]);
  r.move(27);
  assert.deepEqual([...r.cells],[8,9,10,11,19,27]);
  r.up(8);
  assert.deepEqual([...r.cells],[8]);
  assert.equal(r.start.index,r.goal.index);
  assert.equal(r.saves.length,0);
});

test('after release, the goal can be dragged back immediately, including on final pointerup',()=>{
  const r=roadMap();
  r.hold(9);r.move(12);r.up(36);
  assert.deepEqual([...r.cells],[9,10,11,12,20,28,36]);
  r.down(36);r.up(36);r.wait();
  assert.equal(r.meshes,7);
  r.down(36);r.move(20);
  assert.equal(r.meshes,5);
  assert.equal(r.goal.index,20);
  r.move(10);r.up(18); // drift just outside the old route
  assert.equal(r.start.index,9);
  assert.equal(r.goal.index,10);
  assert.deepEqual([...r.cells],[9,10]);
  assert.equal(r.meshes,2);
  assert.equal(r.saves.length,0);
  r.down(10);r.up(9);
  assert.equal(r.meshes,1);
  assert.equal(r.goal.index,9);
  r.hold(17);r.up(17);
  r.confirm();
  assert.deepEqual(r.saves[0].flatMap((v,i)=>v?[i]:[]),[9,17]);
});

test('dragging the goal immediately never extends, and a held goal can still extend',()=>{
  const r=roadMap();
  r.hold(8);r.up(10);
  r.down(10);r.move(11);r.wait();r.up(13);
  assert.deepEqual([...r.cells],[8,9,10]);
  assert.equal(r.controls.enabled,true);
  r.hold(10);r.up(13);
  assert.deepEqual([...r.cells],[8,9,10,11,12,13]);
  r.down(13);r.move(12);
  r.canvas.send('pointerdown',{pointerId:2,isPrimary:false});
  r.up(8);r.wait();
  assert.equal(r.goal.index,12);
  assert.equal(r.controls.enabled,true);
  assert.equal(r.saves.length,0);
});

test('rewinding a loop keeps the earlier visit to a shared tile and leaves built roads intact',()=>{
  const r=roadMap(),old=r.state.grid[8]={id:'road'};
  r.hold(8);r.move(11);r.move(19);r.move(18);r.move(10);r.up(2);
  assert.deepEqual([...r.cells],[9,10,11,19,18,2]);
  r.hold(2);r.move(10);r.up(18);
  assert.deepEqual([...r.cells],[9,10,11,19,18]);
  assert.equal(r.meshes,5);
  r.hold(18);r.up(8);
  assert.equal(r.start.index,8);
  assert.equal(r.goal.index,8);
  assert.equal(r.meshes,0);
  assert.equal(r.ui.confirmPlacement.disabled,true);
  r.confirm();
  assert.deepEqual(r.saves,[]);
  assert.equal(r.state.grid[8],old);
  r.hold(8);r.up(10);
  r.confirm();
  assert.equal(r.state.grid[8],old);
  assert.deepEqual(r.saves[0].flatMap((v,i)=>v?[i]:[]),[8,9,10]);
});

test('dragging the floating goal label works immediately, without adding the tile under it',()=>{
  const r=roadMap();
  r.hold(16);r.up(21);
  r.goal.el.hidden=false;
  const {clientX,clientY}=r.at(5);
  r.goal.el.firstElementChild.getBoundingClientRect=()=>({left:clientX-10,right:clientX+10,top:clientY-10,bottom:clientY+10});
  r.hold(5);r.up(5);
  assert.equal(r.goal.index,21);
  assert.equal(r.meshes,6);
  r.down(5);r.move(20);r.document.send('pointercancel');r.up(16);
  assert.equal(r.goal.index,20);
  assert.equal(r.meshes,5);
  assert.equal(r.controls.enabled,true);
  assert.equal(r.saves.length,0);
});

test('a pinch or interrupted drag freezes the existing road preview and returns control to the camera',()=>{
  for(const stop of [
    r=>r.canvas.send('pointerdown',{pointerId:2,isPrimary:false}),
    r=>r.document.send('pointercancel'),
    r=>r.window.send('blur')
  ]){
    const r=roadMap();
    r.hold(32);r.move(34);stop(r);r.up(37);
    assert.equal(r.controls.enabled,true);
    assert.equal(r.start.index,32);
    assert.equal(r.goal.index,34);
    assert.deepEqual([...r.cells],[32,33,34]);
    assert.equal(r.saves.length,0);
  }
});

test('pinch with the first finger stationary never triggers the demolition tool',()=>{
  const {canvas,document,taps}=map();
  canvas.send('pointerdown');
  const second={pointerId:2,isPrimary:false,clientX:140};
  canvas.send('pointerdown',second);
  document.send('pointermove',{...second,clientX:210});
  document.send('pointerup',second);
  document.send('pointerup');
  canvas.send('click');
  assert.deepEqual(taps,[]);
  canvas.send('pointerdown');
  document.send('pointerup');
  canvas.send('click');
  assert.deepEqual(taps,[[90,60]]);
});

test('drag returning to its starting point, cancellation and blur suppress the click fallback',()=>{
  const {canvas,document,window,taps}=map();
  for(const cancel of [
    ()=>document.send('pointermove',{clientX:160}),
    ()=>document.send('touchstart',{touches:[{},{}]}),
    ()=>document.send('pointercancel'),
    ()=>window.send('blur')
  ]){
    canvas.send('pointerdown');
    cancel();
    document.send('pointerup');
    canvas.send('click');
  }
  assert.deepEqual(taps,[]);
});

test('a click can complete a tap if Safari omits pointerup, once only',()=>{
  const {canvas,taps}=map();
  canvas.send('pointerdown');
  canvas.send('click');
  canvas.send('click');
  assert.deepEqual(taps,[[90,60]]);
});

test('the road tutorial points to an unlocked empty tile near a land boundary',()=>{
  const ctx={
    MAP_COLS:288,MAP_ROWS:144,MAP_OFFSET_X:0,MAP_OFFSET_Z:0,CELL_SPACING:1,
    controls:{target:{x:160,z:72}},state:{grid:[]},starterGuideMapCache:null,
    THREE:{MathUtils:{clamp:(v,min,max)=>Math.max(min,Math.min(v,max))}},
    landCellOpen:i=>i%288<160
  };
  const candidate=vm.runInNewContext(section('function starterGuideMapIndex(','function pointToStarterMap(')+
    "starterGuideMapIndex('road')",ctx);
  assert.equal(candidate,72*288+159);
});

test('road tutorial suggests a visible straight drag from the actual start and never crosses obstacles',()=>{
  const canvas={clientWidth:400,clientHeight:600},blocked=new Set(),grid=[];
  const target=vm.runInNewContext(section('function starterRoadTarget(','function pointToStarterRoad(')+'starterRoadTarget',{
    MAP_COLS:13,MAP_ROWS:13,innerWidth:400,innerHeight:600,renderer:{domElement:canvas},
    document:{elementFromPoint:()=>canvas},state:{grid},landCellOpen:i=>!blocked.has(i),
    projectRoadPin(pin){
      pin.x=200+(pin.index%13-6)*25;
      pin.y=300+(Math.floor(pin.index/13)-6)*25;
      return true;
    }
  });
  const start={index:84,x:200,y:300,below:false};
  blocked.add(85);
  grid[83]={id:'house'};
  assert.equal(target(start).y,425);
  blocked.add(84+13);
  assert.equal(target(start).y,175);
  blocked.add(84-13);
  assert.equal(target(start),null);
});

test('the first road cue teaches dragging before highlighting confirmation, even after an early release',()=>{
  const path=[],cells=new Map(),description={},calls=[];
  const confirm={id:'confirmPlacement',disabled:false};
  const ctx={
    restrictedStarterStep:0,starterGuideSteps:[{tool:'road'}],state:{selected:'road'},
    roadPreviewPath:path,roadPreviewCells:cells,cameraPanActive:false,
    document:{querySelector:()=>null,getElementById:id=>{
      if(id==='starterGuideText')return description;
      if(id==='confirmPlacement')return confirm;
      return {classList:{contains:()=>id==='placementControls'&&cells.size>0}};
    }},
    pointToStarterMap:(target,label)=>calls.push(label),
    pointToStarterControl:control=>calls.push(control?.id),
    pointToStarterRoad:gesture=>calls.push(gesture?'trace':'resume')
  };
  const cue=vm.runInNewContext(section('function starterRoadInstruction(','function setStarterGuideOpen(')+'updateStarterGuideCue',ctx);
  cue(null);
  assert.equal(calls.pop(),'スタートを長押し');
  path.push(23);cells.set(23,true);
  cue({});
  assert.equal(calls.pop(),'trace');
  assert.match(description.textContent,/押したまま.*なぞ/);
  cue(null);
  assert.equal(calls.pop(),'resume');
  assert.match(description.textContent,/もう一度長押し/);
  assert.equal(confirm.disabled,false);
  path.push(24);cells.set(24,true);
  cue({});
  assert.equal(calls.pop(),undefined);
  assert.match(description.textContent,/離そう/);
  cue(null);
  assert.equal(calls.pop(),'confirmPlacement');
  assert.match(description.textContent,/✓/);
  ctx.restrictedStarterStep=null;
  cue({});
  assert.deepEqual(calls,[]);
});

test('ending the move tool cannot also tap the pan button that slides into its place',()=>{
  const state={selected:'move'};
  const button={closest:selector=>selector==='#cancelTool'?button:null,
    addEventListener(name,fn,options){
      if(name==='touchend')assert.equal(options.passive,false);
      this[name]=fn;
    }};
  const document={getElementById:id=>id==='cancelTool'?button:null,addEventListener(name,fn){this[name]=fn}};
  const events=section("document.addEventListener('pointerup',handleCancelToolInput", "document.getElementById('closeLeisureDetails')");
  const ctx={document,state,cancelSelectedTool:()=>{state.selected=null}};
  vm.runInNewContext(section('function handleCancelToolInput','function isBuildingPlacementActive')+events,ctx);
  const input={target:button,preventDefault(){this.prevented=true},stopPropagation(){}};
  document.pointerup({...input});
  assert.equal(state.selected,null);
  const release={...input,cancelable:true};
  button.touchend(release);
  assert.equal(release.prevented,true);
  state.selected='bulldozer';
  const unrelated={...input,cancelable:true};
  button.touchend(unrelated);
  assert.ok(!unrelated.prevented);
  document.click({...input,detail:0});
  assert.equal(state.selected,null);
});

test('the chosen road style applies only to new tiles and only on confirmation',()=>{
  for(const {id} of TownRoads.designs){
    const r=roadMap(),previous=r.state.grid[10]={id:'road',roadStyle:'sakura'};
    r.choose(id);
    r.hold(8);r.move(12);r.up(12);
    assert.equal(r.state.grid[8],null);
    r.confirm();
    assert.equal(r.saves.length,1);
    for(const i of [8,9,11,12]){
      assert.equal(r.saves[0][i].id,'road');
      assert.equal(r.saves[0][i].roadStyle??'standard',id);
    }
    assert.equal(r.state.grid[10],previous);
  }
});

test('all nine town office tiles and its visible roof open missions, but the residence and tools do not',()=>{
  const grid=Array(15).fill(null),events=[];
  const cells=[0,1,2,5,6,7,10,11,12];
  grid[0]={id:'town_office'};
  for(const i of cells.slice(1))grid[i]={id:'occupied',anchor:0};
  grid[3]={id:'mayor_residence'};
  const office={visible:true,userData:{cellIndex:0,buildingId:'town_office'}};
  const villa={visible:true,userData:{cellIndex:3,buildingId:'mayor_residence'}};
  let front=office;
  const ctx={
    state:{grid,selected:null,missions:{best:{}}},meshes:[office,null,null,villa],placementPreview:null,restrictedStarterStep:null,
    inspectedLeisureAnchor:null,starterGuideSteps:[{tool:'road'}],landCellOpen:()=>true,
    projectToMap:x=>({x}),mapIndexForWorld:p=>p.x,PRODUCTION_FACILITIES:new Set(),
    TownLeisure:{byId:new Map()},RESIDENTIAL_LEVELS:{},INFRA_UNLOCK_LEVELS:{},
    raycaster:{intersectObject:()=>[{}],intersectObjects:()=>[{object:front}]},
    openTownMissions:()=>events.push('missions'),openAchievements:()=>events.push('achievements'),
    closeLeisureDetails(){},setMenuOpen(){},mayorDialog:{dismissNotice(){}},
    place:i=>{if(ctx.state.selected)events.push([ctx.state.selected,i]);},
    previewHit:()=>false,facilityMove:null,updatePlacementPreview:i=>events.push(['preview',i])
  };
  const tap=vm.runInNewContext(section('function resolveAnchor(','function clearBuilding(')+
    section('function buildingHit(','function heldBuildingAt(')+
    section('function handleMapTap(','function previewHit(')+'handleMapTap',ctx);
  for(const i of cells)tap(i,0);
  tap(3,0);
  assert.deepEqual(events.splice(0),Array(10).fill('missions'));
  front=villa;tap(3,0);
  assert.deepEqual(events.splice(0),['achievements']);
  ctx.restrictedStarterStep=0;tap(1,0);
  ctx.restrictedStarterStep=null;
  ctx.state.selected='move';tap(6,0);
  ctx.state.selected='bulldozer';tap(7,0);
  ctx.placementPreview={};tap(5,0);
  assert.deepEqual(events,[['move',6],['bulldozer',7],['preview',5]]);
});

test('the mayor residence opens achievements from its 3x3 footprint and visible roof only outside tools and tutorial',()=>{
  const grid=Array(12).fill(null),events=[];
  grid[0]={id:'mayor_residence'};
  for(let i=1;i<9;i++)grid[i]={id:'occupied',anchor:0};
  const villa={visible:true,userData:{cellIndex:0,buildingId:'mayor_residence'}};
  const best={solved:1};
  const ctx={state:{grid,selected:null,missions:{best}},meshes:[villa],placementPreview:null,
    restrictedStarterStep:null,starterGuideSteps:[{}],inspectedLeisureAnchor:null,landCellOpen:()=>true,
    projectToMap:x=>({x}),mapIndexForWorld:p=>p.x,
    raycaster:{intersectObject:()=>[{}],intersectObjects:()=>[{object:villa}]},
    closeLeisureDetails(){},setMenuOpen(){},mayorDialog:{dismissNotice(){}},
    openAchievements:records=>events.push(records),place:()=>events.push('tool'),
    facilityMove:null,previewHit:()=>false,updatePlacementPreview:()=>events.push('preview')};
  const tap=vm.runInNewContext(section('function resolveAnchor(','function clearBuilding(')+
    section('function buildingHit(','function heldBuildingAt(')+
    section('function handleMapTap(','function previewHit(')+'handleMapTap',ctx);
  for(let i=0;i<=9;i++)tap(i,0);
  assert.deepEqual(events.splice(0),Array(10).fill(best));
  ctx.restrictedStarterStep=0;tap(0,0);ctx.restrictedStarterStep=null;
  ctx.state.selected='bulldozer';tap(6,0);
  ctx.state.selected='move';tap(7,0);
  ctx.placementPreview={};tap(8,0);
  assert.deepEqual(events,['tool','tool','preview']);
});

test('an unlocked entrance stays out of road previews and confirmation',()=>{
  const r=roadMap();
  r.state.entrance={anchor:25,reserved:new Set([1,9,17])};
  r.hold(9);r.up(9);
  assert.deepEqual([...r.cells],[]);
  assert.match(r.ui.placementStatus.textContent,/入口/);
  r.hold(33);r.move(17);r.up(17);
  assert.deepEqual([...r.cells],[33,25]);
  r.confirm();
  assert.equal(r.state.grid[17],null);
  assert.equal(r.state.grid[25].id,'road');
  assert.equal(r.state.grid[33].id,'road');
});
