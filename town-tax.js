'use strict';
const TOWN_TAX=(()=>{
  const periodMs=10*60*1000,ticksPerCap=48;
  const maxCap=Math.floor(Number.MAX_SAFE_INTEGER/ticksPerCap);
  const valid=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  // Each coin is 48 units so even one coin over eight hours accrues exactly.
  function cap(population,satisfaction){
    if(!valid(population)||!Number.isFinite(satisfaction))return 0;
    return Math.floor(population*(Math.max(0,Math.min(100,satisfaction))/1000)+1e-10);
  }
  function clean(raw){
    return {at:valid(raw?.at)?raw.at:0,cap:valid(raw?.cap,maxCap)?raw.cap:0,
      units:valid(raw?.units)?raw.units:0};
  }
  function project(raw,now){
    const s=clean(raw);
    if(!valid(now)||!s.at||now<=s.at)return s;
    const elapsed=Math.floor((now-s.at)/periodMs);
    if(!elapsed)return s;
    const room=Math.max(0,s.cap*ticksPerCap-s.units);
    return {...s,at:s.at+elapsed*periodMs,units:s.units+Math.min(room,s.cap*Math.min(elapsed,ticksPerCap))};
  }
  function reconcile(raw,now,active,nextCap){
    const s=project(raw,now);
    if(!active)return {...s,at:0,cap:0};
    return {...s,at:s.at||now,cap:nextCap};
  }
  function quote(raw,now){
    const s=project(raw,now),room=s.cap*ticksPerCap-s.units;
    return {amount:Math.floor(s.units/ticksPerCap),cap:s.cap,atCap:room<=0&&s.cap>0,
      nextMs:s.at&&s.cap>0&&room>0?Math.max(0,periodMs-(now-s.at)):null};
  }
  function collect(raw,now){
    const s=project(raw,now),amount=Math.floor(s.units/ticksPerCap);
    return {amount,state:{...s,units:s.units-amount*ticksPerCap}};
  }
  return Object.freeze({periodMs,ticksPerCap,cap,clean,project,reconcile,quote,collect});
})();
