'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const game=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const counterSource=game.slice(game.indexOf('function createFpsCounter()'),game.indexOf('function init3D()'));

function setup(storage=new Map()){
  const events={},label={},counter={};
  const listen=(name,callback)=>{events[name]=callback};
  const toggle={addEventListener:listen,querySelector:()=>label,setAttribute(name,value){this[name]=value}};
  const document={hidden:false,addEventListener:listen,getElementById:id=>({toggleFps:toggle,fpsCounter:counter})[id]};
  const localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  const frame=vm.runInNewContext(counterSource+'createFpsCounter()',{document,localStorage,window:{addEventListener:listen}});
  return {counter,toggle,events,label,frame,document};
}

test('counts render intervals, uses actual elapsed time and supports high refresh rates',()=>{
  const {frame,events,counter,toggle,label}=setup();
  assert.equal(counter.hidden,true);
  events.click();
  assert.equal(toggle['aria-pressed'],'true');
  assert.equal(label.textContent,'オン');
  for(let i=0;i<60;i++)frame(i*1000/60);
  assert.equal(counter.textContent,'— FPS');
  frame(1000);
  assert.equal(counter.textContent,'60 FPS');
  for(let i=1;i<=120;i++)frame(1000+i*1000/120);
  assert.equal(counter.textContent,'120 FPS');
  for(let i=1;i<=29;i++)frame(2000+i*34);
  frame(3200);
  assert.equal(counter.textContent,'25 FPS');
  frame(5200);
  assert.equal(counter.textContent,'0.5 FPS');
});

test('resets on backgrounding, page restoration and toggles without counting idle time',()=>{
  const {frame,events,counter,document}=setup();
  events.click();frame(0);frame(500);
  document.hidden=true;events.visibilitychange();frame(1500);
  document.hidden=false;events.visibilitychange();frame(90000);
  assert.equal(counter.textContent,'— FPS');
  frame(91000);
  assert.equal(counter.textContent,'1.0 FPS');
  events.pageshow();frame(98000);
  assert.equal(counter.textContent,'— FPS');
  events.click();frame(99000);
  assert.equal(counter.hidden,true);
  events.click();frame(120000);
  assert.equal(counter.textContent,'— FPS');
});

test('persists only a display preference and works if storage is blocked',()=>{
  const storage=new Map([['town','existing']]);
  setup(storage).events.click();
  const restored=setup(storage);
  assert.equal(restored.counter.hidden,false);
  restored.events.click();
  assert.equal(setup(storage).counter.hidden,true);
  assert.deepEqual([...storage],[['town','existing'],['english-town-3d-show-fps','0']]);
  const blocked=()=>{throw Error('Storage disabled')};
  const session=setup({get:blocked,set:blocked});
  session.events.click();
  assert.equal(session.counter.hidden,false);
  session.events.click();
  assert.equal(session.counter.hidden,true);
});
