'use strict';
// Run only against a Firestore emulator. Authentication is synthetic, all
// reads, writes, transaction retries and Rules are performed by the SDK.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const fire=require('firebase/firestore');
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
require('../friend-trade.js');
require('../friends.js');
const rules=fs.readFileSync('firestore.rules','utf8');
const cloudSource=fs.readFileSync('cloud-save.js','utf8').replaceAll('import(SDK+', 'mockImport(SDK+');
const market=TownFriendTrade.create({
  materials:{wood:{level:2},structure_unit:{level:53}},land:{survey_map:'測量図'},
  unlock:id=>({wood:2,survey_map:15,structure_unit:53})[id],center:{id:'trade_center',unlockLevel:8},maxQuantity:99
});
const initial=()=>({grid:[{id:'trade_center'}],highestTownLevel:53,coin:100,materials:{wood:20,structure_unit:2},exchange:{land:{survey_map:8}},wood:20});
function device(db,uid,source=cloudSource,model=market){
  let town;
  const user={uid,email:uid+'@example.test',emailVerified:true};
  const window={crypto,confirm:()=>true,localStorage:{getItem:()=>null,setItem(){}},addEventListener(){},
    setTimeout,clearTimeout,document:{getElementById:()=>({addEventListener(){},close(){},showModal(){}})}};
  const auth={getAuth:()=>({currentUser:user}),onAuthStateChanged(){}};
  const mockImport=async url=>url.endsWith('firebase-app.js')?{initializeApp(){}}:
    url.endsWith('firebase-auth.js')?auth:{...fire,getFirestore:()=>db};
  new Function('window','mockImport',source)(window,mockImport);
  const snapshot=()=>JSON.stringify(town);
  const cloud=window.createTownCloud({
    market:model,canTrade:()=>true,applyTrade:change=>model.apply(town,change),snapshot,
    apply:raw=>{town=JSON.parse(raw);return snapshot();},guest:()=>{town=null;}
  });
  return {uid,db,cloud,async start(){await cloud.start();await cloud.authChanged(user);},
    get town(){return town;},get trade(){return cloud.marketSession();},
    async save(){cloud.capture(snapshot());return cloud.flush();}};
}
test('only current friends can buy, and one lot has one winner and one payout',{timeout:60000},async t=>{
  const env=await initializeTestEnvironment({projectId:'demo-et3d-friends',firestore:{rules}});
  t.after(()=>env.cleanup());
  const prefix='trade-'+crypto.randomUUID().slice(0,8);
  const users=['seller','buyer','other','outsider'].map(tag=>{
    const uid=prefix+'-'+tag;
    return device(env.authenticatedContext(uid,{email_verified:true,email:uid+'@example.test'}).firestore(),uid);
  });
  const [a,b,c,d]=users;
  const saveRef=p=>fire.doc(p.db,'saves',p.uid);
  const listRef=db=>fire.collection(db,'friendMarkets',a.uid,'listings');
  const seed=initial();
  await Promise.all(users.map(async p=>{
    const payload=fire.Bytes.fromUint8Array(new TextEncoder().encode(JSON.stringify(seed)));
    await fire.setDoc(saveRef(p),{schema:1,version:'init',encoding:'json',payload});
    await p.start();
    await p.cloud.friendSession().register();
  }));
  const code=async p=>(await p.cloud.friendSession().profile()).code;
  await a.cloud.friendSession().request(await code(b));
  await c.cloud.friendSession().request(await code(a));
  const ab=a.uid+'~'+b.uid;
  await b.cloud.friendSession().accept(ab);
  await a.cloud.friendSession().accept(c.uid+'~'+a.uid);
  await d.cloud.friendSession().request(await code(a));
  const post={seller:a.uid,kind:'post',item:'wood',quantity:3,total:17};
  const rows=async p=>(await p.trade.page(a.uid)).lots;
  const get=async p=>(await fire.getDocFromServer(saveRef(p))).data();
  const oldDevice=device(a.db,a.uid);
  await oldDevice.start();
  await a.trade.commit(post);
  assert.equal(a.town.materials.wood,17);
  assert.equal((await get(a)).market.stock.wood,17);
  assert.equal((await a.trade.friends()).length,2);
  const listing=(await rows(a))[0];
  const lot=db=>fire.doc(listRef(db),listing.id);
  const buy={...listing,kind:'buy'};
  await assert.rejects(rows(d),{code:'permission-denied'});
  await assertFails(fire.getDocFromServer(fire.doc(b.db,'saves',a.uid)));
  await assertFails(fire.getDocFromServer(lot(env.unauthenticatedContext().firestore())));
  await assertFails(fire.getDocFromServer(lot(env.authenticatedContext(a.uid,{email_verified:false}).firestore())));
  await assertFails(fire.getDocsFromServer(fire.query(listRef(a.db),fire.limit(101))));
  assert.equal((await rows(b)).length,1);
  assert.equal((await rows(c)).length,1);
  await assert.rejects(a.trade.commit(buy));
  await assert.rejects(b.trade.commit({...buy,total:1}),{code:'trade-changed'});
  await assert.rejects(a.trade.commit({...listing,kind:'collect'}),{code:'trade-changed'});
  assert.equal(b.town.coin,100);
  // A stale account on another device cannot restore the escrowed items.
  oldDevice.town.coin++;
  assert.equal(await oldDevice.save(),false);
  await oldDevice.cloud.keepLocal();
  assert.equal(oldDevice.cloud.inspect().session.conflict,true);
  assert.equal((await get(a)).market.stock.wood,17);
  await oldDevice.cloud.readRemote();
  assert.equal(oldDevice.town.materials.wood,17);

  // A client cannot mutate a lot on its own or use one debit for two lots.
  const data=(await fire.getDocFromServer(lot(a.db))).data();
  await assertFails(fire.updateDoc(lot(a.db),{total:1}));
  await assertFails(fire.updateDoc(lot(b.db),{status:'sold'}));
  await assertFails(fire.deleteDoc(lot(a.db)));
  const old=await get(a);
  const changedPayload=fire.Bytes.fromUint8Array(new TextEncoder().encode(JSON.stringify(initial())));
  async function invalidPost(values,stock,twice=false){
    const batch=fire.writeBatch(a.db),ref=fire.doc(listRef(a.db));
    const next={...old,version:'test',marketRevision:'test',encoding:'json',payload:changedPayload,
      marketAction:{seller:a.uid,id:ref.id,kind:'post'},
      market:{...old.market,stock:{...old.market.stock,...stock}},updatedAt:fire.serverTimestamp()};
    batch.set(saveRef(a),next);
    const payload={...data,...values,createdAt:fire.serverTimestamp()};
    batch.set(ref,payload);
    if(twice)batch.set(fire.doc(listRef(a.db)),payload);
    await assertFails(batch.commit());
  }
  await invalidPost({},{wood:17});
  await invalidPost({},{wood:14},true);
  await invalidPost({quantity:18},{wood:-1});
  await invalidPost({total:0},{wood:14});
  await invalidPost({total:1.5},{wood:14});
  await invalidPost({item:'stone'},{stone:2});
  await invalidPost({private:'extra'},{wood:14});
  const buyer=await get(b);
  async function invalidPurchase(coin,count,actor=b,base=buyer){
    const batch=fire.writeBatch(actor.db);
    batch.set(saveRef(actor),{...base,version:'bad',marketRevision:'bad',encoding:'json',
      payload:fire.Bytes.fromUint8Array(new TextEncoder().encode(JSON.stringify({...initial(),coin}))),
      marketAction:{seller:a.uid,id:listing.id,kind:'buy'},updatedAt:fire.serverTimestamp(),
      market:{...base.market,coin,stock:{...base.market.stock,wood:count}}});
    batch.update(lot(actor.db),{status:'sold'});
    await assertFails(batch.commit());
  }
  await invalidPurchase(84,23);
  await invalidPurchase(83,24);
  await invalidPurchase(83,20,a,old);
  assert.equal((await get(b)).market.coin,100);

  const race=await Promise.allSettled([b.trade.commit(buy),c.trade.commit(buy)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  const winner=race[0].status==='fulfilled'?b:c,loser=winner===b?c:b;
  assert.deepEqual([winner.town.coin,winner.town.materials.wood,loser.town.coin,loser.town.materials.wood],[83,23,100,20]);
  assert.equal((await rows(winner)).length,0);
  await assertFails(fire.getDocFromServer(lot(loser.db)));
  const receipt=(await rows(a))[0];
  assert.equal(receipt.status,'sold');
  assert.equal(a.town.coin,100);
  await assert.rejects(a.trade.commit({...listing,kind:'cancel'}));
  await a.trade.commit({...receipt,kind:'collect'});
  await assert.rejects(a.trade.commit({...receipt,kind:'collect'}));
  assert.equal(a.town.coin,117);
  assert.equal((await rows(a)).length,0);
  assert.equal((await get(winner)).market.coin,83);
  const again=device(winner.db,winner.uid);
  await again.start();
  assert.deepEqual([again.town.coin,again.town.materials.wood,again.town.wood],[83,23,23]);

  // A removed friend loses access even to a listing they previously saw.
  await a.trade.commit({...post,item:'survey_map'});
  const land=(await rows(b))[0];
  await b.cloud.friendSession().remove(ab);
  await assert.rejects(b.trade.commit({...land,kind:'buy'}),{code:'permission-denied'});
  await assert.rejects(rows(b),{code:'permission-denied'});
  await a.trade.commit({...land,kind:'cancel'});
  assert.equal(a.town.exchange.land.survey_map,8);
  await assert.rejects(a.trade.commit({...land,kind:'cancel'}));
  assert.equal(a.town.exchange.land.survey_map,8);
  assert.equal((await rows(a)).length,0);

  // A simultaneous cancellation and purchase can resolve only once.
  const quantityBefore=a.town.materials.wood+c.town.materials.wood;
  const coinsBefore=a.town.coin+c.town.coin;
  await a.trade.commit(post);
  const last=(await rows(c))[0];
  const contest=await Promise.allSettled([a.trade.commit({...last,kind:'cancel'}),c.trade.commit({...last,kind:'buy'})]);
  assert.equal(contest.filter(result=>result.status==='fulfilled').length,1);
  if(contest[1].status==='fulfilled')await a.trade.commit({...last,kind:'collect'});
  assert.equal(a.town.materials.wood+c.town.materials.wood,quantityBefore);
  assert.equal(a.town.coin+c.town.coin,coinsBefore);
  assert.equal((await rows(a)).length,0);
  await a.cloud.authChanged(null);
  assert.throws(()=>a.trade,{code:'trade-login'});
});

test('verified developer trades real stock at runtime level without changing saved level',{timeout:30000},async t=>{
  const uid='dev'+crypto.randomUUID().slice(0,8),email=uid+'@example.test';
  const digest=require('node:crypto').createHash('sha256').update(email).digest('hex');
  const source=cloudSource.replace(/const DEVELOPER_EMAIL_SHA256='[a-f0-9]+'/,"const DEVELOPER_EMAIL_SHA256='"+digest+"'");
  const env=await initializeTestEnvironment({projectId:'demo-town-unlimited',firestore:{rules}});
  t.after(()=>env.cleanup());
  const db=env.authenticatedContext(uid,{email_verified:true,email}).firestore();
  const save=fire.doc(db,'saves',uid);
  const payload=fire.Bytes.fromUint8Array(new TextEncoder().encode(JSON.stringify({...initial(),highestTownLevel:1})));
  await fire.setDoc(save,{schema:1,version:'init',encoding:'json',payload});
  const model=TownFriendTrade.create({materials:{structure_unit:{}},land:{},unlock:()=>53,
    center:{id:'trade_center',unlockLevel:8},maxQuantity:99,
    levelOf:town=>dev.cloud.developerResourcesEnabled()?80:town.highestTownLevel});
  const dev=device(db,uid,source,model);
  await dev.start();
  assert.equal(dev.cloud.developerResourcesEnabled(),true);
  const order={seller:uid,kind:'post',item:'structure_unit',quantity:2,total:27};
  await dev.trade.commit(order);
  assert.equal(dev.town.materials.structure_unit,0);
  assert.equal(dev.town.highestTownLevel,1);
  assert.equal((await fire.getDocFromServer(save)).data().market.level,80);
  await assert.rejects(dev.trade.commit(order),/所持数/);
  const [lot]=(await dev.trade.page(uid)).lots;
  await dev.trade.commit({...lot,kind:'cancel'});
  assert.equal(dev.town.materials.structure_unit,2);
  assert.equal(dev.town.coin,100);
  const unverified=env.authenticatedContext(uid,{email_verified:false,email}).firestore();
  await assertFails(model.connect(fire,unverified).page(uid,uid));
});
