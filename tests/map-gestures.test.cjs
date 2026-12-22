'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const game=fs.readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));

// Exercise the game's event listeners without requiring WebGL or real timers.
function map(){
  const events=()=>({
    addEventListener(type,callback){this[type]=callback;},
    send(type,changes={}){this[type]({pointerType:'touch',pointerId:1,isPrimary:true,button:0,clientX:90,clientY:60,...changes});}
  });
  const canvas=events(),document=events(),window=events(),taps=[];
  document.getElementById=()=>events();
  const state={selected:'bulldozer'};
  const context={canvas,document,window,state,placementPreview:null,previewGesture:null,
    mapPointerDown:null,cameraPanActive:false,edgeMouse:null,trackEdgeMouse(){},
    cancelPreviewGesture(){},handleMapTap:(x,y)=>taps.push([x,y])};
  vm.runInNewContext(game.match(/^const MAP_DRAG_THRESHOLD=.*$/m)[0]+
    section('let roadLongPressTimer=',"window.addEventListener('resize'"),context);
  return {canvas,document,window,taps};
}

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
