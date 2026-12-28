'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../town-lighting.js'),'utf8')+'\nTownLighting';
const lighting=vm.runInNewContext(source);
const key='english-town-3d-time-of-day';

test('local periods change at 05:00, 09:00, 16:00 and 19:00',()=>{
  for(const [boundary,before,after] of [[5,'night','morning'],[9,'morning','day'],
    [16,'day','evening'],[19,'evening','night']]){
    assert.equal(lighting.period(boundary-1/3600),before);
    assert.equal(lighting.period(boundary),after);
  }
  assert.equal(lighting.period(0),'night');
  assert.equal(lighting.period(23+59/60),'night');
});

test('sky, sun, sea and lamps change continuously, including across midnight',()=>{
  const values=t=>Object.values(lighting.atHour(t)).flat();
  let previous=values(0);
  for(let minute=1;minute<=1440;minute++){
    const next=values(minute/60);
    next.forEach((v,i)=>assert.ok(Number.isFinite(v)&&Math.abs(v-previous[i])<.75));
    previous=next;
  }
  assert.deepEqual(previous,values(0));
  const noon=lighting.atHour(12),night=lighting.atHour(22);
  assert.deepEqual([...noon.water],[1,1,1]);
  assert.equal(noon.ambient,1.05);
  assert.equal(noon.direct,.9);
  assert.equal(noon.lamps,0);
  assert.equal(night.lamps,1);
  assert.ok(night.ambient>.65&&night.ambient<noon.ambient);
  assert.ok(night.sky[2]>night.sky[0]);
  for(const hour of [5,6,7,8])assert.ok(lighting.atHour(hour).lamps>=lighting.atHour(hour+1).lamps);
  for(const hour of [16,17,18,19])assert.ok(lighting.atHour(hour).lamps<lighting.atHour(hour+1).lamps);
});

// A device clock, a monotonic animation clock, and browser storage are separate.
function browser({saved,blocked=false,reduced=false}={}){
  let wall=new Date(2026,11,28,12,35),elapsed=0;
  const listeners={},storage=new Map([[key,saved]]),status={},selected={};
  const listen=(type,handler)=>{listeners[type]=handler;};
  class FakeDate extends Date{
    constructor(){super(wall.getTime());}
    static now(){return wall.getTime();}
  }
  const api=vm.runInNewContext(source,{
    Date:FakeDate,performance:{now:()=>elapsed},THREE:{ShaderMaterial:class{}},
    window:{matchMedia:()=>({matches:reduced}),addEventListener:listen},
    document:{addEventListener:listen},
    localStorage:{
      getItem(k){if(blocked)throw Error('disabled');return storage.get(k);},
      setItem(k,v){if(blocked)throw Error('disabled');storage.set(k,v);}
    }
  });
  const panel={addEventListener:listen,querySelector(selector){
    if(selector==='#townTimeStatus')return status;
    return selected[selector]={};
  }};
  const color=()=>({value:{fromArray(a){this.rgb=a;}}});
  const uniforms={seaTint:color(),glint:color(),sunSide:{}};
  const controller=api.create({style:{setProperty(){}}},panel,{material:{uniforms}},{material:{color:{setRGB(){}}}});
  return {controller,storage,status,selected,uniforms,
    pick(value){listeners.change({target:{value}});controller.update(elapsed);},
    tick(ms){elapsed+=ms;controller.update(elapsed);},
    setClock(h,m){wall.setHours(h,m,0,0);controller.update(elapsed);},
    resume(){listeners.visibilitychange();listeners.pageshow();controller.update(elapsed);}
  };
}

test('automatic mode follows the device clock after suspend and after clock changes',()=>{
  const b=browser();
  assert.equal(b.status.textContent,'端末時刻 12:35 ・ 昼');
  assert.equal(b.controller.frame.lamps,0);
  b.setClock(4,59);
  b.resume();
  assert.equal(b.status.textContent,'端末時刻 04:59 ・ 夜');
  b.setClock(5,0);
  assert.equal(b.status.textContent,'端末時刻 05:00 ・ 朝');
  b.setClock(23,59);
  const midnight=b.controller.frame;
  b.setClock(0,0);
  assert.deepEqual(b.controller.frame,midnight);
  assert.equal(b.status.textContent,'端末時刻 00:00 ・ 夜');
});

test('fixed modes persist independently of saves and an interrupted fade resumes from the current colour',()=>{
  const b=browser();
  b.pick('night');
  assert.equal(b.controller.frame.lamps,0);
  b.tick(400);
  assert.equal(b.controller.frame.lamps,.5);
  const half=b.controller.frame;
  b.pick('morning');
  assert.deepEqual(b.controller.frame,half);
  for(const choice of ['morning','day','evening','night']){
    b.pick(choice);
    b.tick(900);
    const selected=b.controller.frame;
    b.setClock(17,25);
    b.resume();
    assert.deepEqual(b.controller.frame,selected);
    assert.deepEqual([...b.storage],[[key,choice]]);
    const reload=browser({saved:b.storage.get(key)});
    assert.equal(reload.selected['input[value="'+choice+'"]'].checked,true);
    assert.deepEqual([...reload.uniforms.seaTint.value.rgb],[...selected.water]);
  }
  b.setClock(11,0);b.pick('auto');b.tick(801);
  assert.equal(b.controller.frame.lamps,0);
  b.setClock(22,0);
  assert.equal(b.controller.frame.lamps,1);
});

test('unavailable or invalid preferences fall back to auto and reduced motion skips the fade',()=>{
  for(const saved of [null,'','morning!','toString','__proto__']){
    const b=browser({saved});
    assert.equal(b.selected['input[value="auto"]'].checked,true);
  }
  const b=browser({saved:'night',blocked:true,reduced:true});
  assert.equal(b.controller.frame.lamps,0);
  b.pick('night');
  assert.equal(b.controller.frame.lamps,1);
  b.pick('auto');
  assert.equal(b.controller.frame.lamps,0);
});
