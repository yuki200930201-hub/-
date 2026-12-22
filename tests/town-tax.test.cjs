const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const tax=vm.runInNewContext(fs.readFileSync(require.resolve('../town-tax.js'),'utf8')+'\nTOWN_TAX');
const now=1_800_000_000_000,p=tax.periodMs;
const fresh=()=>tax.reconcile(null,now,true,tax.cap(100,80));
assert.equal(tax.cap(100,80),8);
assert.equal(tax.cap(0,100),0);
assert.equal(tax.cap(19,99),1);
assert.equal(tax.quote(fresh(),now+p*5).amount,0);
assert.equal(tax.quote(fresh(),now+p*6).amount,1);
assert.equal(tax.quote(fresh(),now+p*47).amount,7);
assert.equal(tax.quote(fresh(),now+p*48).amount,8);
assert.equal(tax.quote(fresh(),now+p*480).amount,8);
const c=tax.collect(fresh(),now+p*480);
assert.equal(c.amount,8);
assert.equal(tax.collect(c.state,now+p*480).amount,0);
assert.equal(tax.collect(c.state,now+p*486).amount,1);
const early=tax.collect(fresh(),now+p*7);
assert.equal(early.amount,1);
assert.equal(tax.quote(early.state,now+p*12).amount,1);
const reloaded=tax.clean(JSON.parse(JSON.stringify(early.state)));
assert.equal(tax.quote(reloaded,now+p*48).amount,7);
const changed=tax.reconcile(fresh(),now+p*24,true,2);
assert.equal(tax.quote(changed,now+p*50).amount,4);
const demolished=tax.reconcile(fresh(),now+p*24,false,0);
assert.equal(tax.quote(demolished,now+p*144).amount,4);
const rebuilt=tax.reconcile(demolished,now+p*144,true,8);
assert.equal(tax.quote(rebuilt,now+p*150).amount,5);
assert.equal(tax.quote(fresh(),now-10).amount,0);
assert.equal(tax.quote(tax.reconcile(null,now+p*144,true,8),now+p*144).amount,0);
console.log('Tax: rate, 10-minute fractions, 48-tick cap, offline, collection and reloading, changes and demolition.');

const {test}=require('node:test');
test('apply leisure after flooring the infrastructure base, cap the uplift at 5%',()=>{
  assert.equal(tax.cap(100,80,10),8.4);
  assert.equal(tax.cap(19,99,10),1.05);
  assert.equal(tax.cap(10000,100,5),1025);
  assert.equal(tax.cap(10000,100,10),1050);
  assert.equal(tax.cap(10000,100,100),1050);
  assert.equal(tax.cap(10000,100,-1),1000);
  assert.equal(tax.cap(10000,0,10),0);
  assert.equal(tax.cap(100,100,.5),10.025);
});
test('a fractional cap pays the full amount across collection and reloads',()=>{
  const start=tax.reconcile(null,now,true,tax.cap(100,100,10));
  assert.equal(tax.quote(start,now+p*48).remainder,.5);
  assert.equal(tax.quote(start,now+p*100).atCap,true);
  const first=tax.collect(start,now+p*100);
  assert.equal(first.amount,10);
  const loaded=tax.clean(JSON.parse(JSON.stringify(first.state)));
  assert.equal(tax.collect(loaded,now+p*100).amount,0);
  const second=tax.collect(loaded,now+p*148);
  assert.equal(second.amount,11);
  assert.equal(tax.quote(second.state,now+p*148).remainder,0);
});
test('old saves earn at the old rate first, lower caps and demolition never confiscate past income',()=>{
  const old={at:now,cap:100,units:0};
  const updated=tax.reconcile(old,now+p*24,true,105);
  assert.equal(tax.quote(updated,now+p*24).amount,50);
  const lowered=tax.reconcile(updated,now+p*48,true,80);
  assert.equal(tax.quote(lowered,now+p*96).amount,102);
  const removed=tax.reconcile(lowered,now+p*96,false,80);
  assert.equal(tax.quote(removed,now+p*999).remainder,.5);
  const rebuilt=tax.reconcile(removed,now+p*999,true,105);
  assert.equal(tax.quote(rebuilt,now+p*999).amount,102);
});
test('frequent collection keeps tiny boosts without rounding each tick',()=>{
  let state=tax.reconcile(null,now,true,tax.cap(100,100,.5)),paid=0;
  for(let i=1;i<=48*40;i++){
    const result=tax.collect(state,now+p*i);
    paid+=result.amount;
    state=tax.clean(JSON.parse(JSON.stringify(result.state)));
  }
  assert.equal(paid,401);
});
