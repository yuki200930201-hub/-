'use strict';
const TOWN_TAX=(()=>{
  const periodMs=10*60*1000,ticksPerCap=48;
  // Legacy units are 1/48 coin. Keep their meaning and do fractional tick
  // arithmetic as integers, with six decimal places for the 8-hour rate.
  const scale=1000000,coin=ticksPerCap*scale;
  const maxCap=Math.floor(Number.MAX_SAFE_INTEGER/coin)-1;
  const validTime=n=>Number.isSafeInteger(n)&&n>=0;
  const fixed=n=>Math.round(n*scale);
  const cleanNumber=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max?fixed(n)/scale:0;
  const bonusPercent=points=>Number.isFinite(points)?Math.min(10,Math.max(0,points))/2:0;
  function cap(population,satisfaction,points=0){
    if(!validTime(population)||!Number.isFinite(satisfaction))return 0;
    // Marginal rates in hundredths of a coin. Round down only after satisfaction.
    const cents=10*Math.min(population,100)
      +4*Math.min(Math.max(population-100,0),300)
      +2*Math.min(Math.max(population-400,0),1000)
      +Math.max(population-1400,0);
    const base=Math.floor(cents*Math.max(0,Math.min(100,satisfaction))/10000);
    return cleanNumber(base+base*bonusPercent(points)/100,maxCap);
  }
  function clean(raw){
    return {at:validTime(raw?.at)?raw.at:0,cap:cleanNumber(raw?.cap,maxCap),
      units:cleanNumber(raw?.units,maxCap*ticksPerCap),carry:cleanNumber(raw?.carry,ticksPerCap-1/scale)};
  }
  function project(raw,now){
    const s=clean(raw);
    if(!validTime(now)||!s.at||now<=s.at)return s;
    const elapsed=Math.floor((now-s.at)/periodMs);
    if(!elapsed)return s;
    const rate=fixed(s.cap),units=fixed(s.units);
    const room=Math.max(0,rate*ticksPerCap-units);
    const earned=Math.min(room,rate*Math.min(elapsed,ticksPerCap));
    return {...s,at:s.at+elapsed*periodMs,units:(units+earned)/scale};
  }
  function reconcile(raw,now,active,nextCap){
    // Close elapsed ticks using the previously saved rate before applying any change.
    const s=project(raw,now);
    if(!active)return {...s,at:0,cap:0};
    return {...s,at:s.at||now,cap:cleanNumber(nextCap,maxCap)};
  }
  function balance(s){return fixed(s.units)+fixed(s.carry)}
  function quote(raw,now){
    const s=project(raw,now),room=fixed(s.cap)*ticksPerCap-fixed(s.units);
    return {amount:Math.floor(balance(s)/coin),cap:s.cap,atCap:room<=0&&s.cap>0,
      remainder:balance(s)%coin/coin,
      nextMs:s.at&&s.cap>0&&room>0?Math.max(0,periodMs-(now-s.at)):null};
  }
  function collect(raw,now){
    const s=project(raw,now),total=balance(s),amount=Math.floor(total/coin);
    // The paid cycle's remainder must not consume room in the new cycle.
    // Otherwise a cap of 10.5 would pay just 10 every eight hours forever.
    return {amount,state:amount?{...s,units:0,carry:(total%coin)/scale}:s};
  }
  return Object.freeze({periodMs,ticksPerCap,bonusPercent,cap,clean,project,reconcile,quote,collect});
})();
