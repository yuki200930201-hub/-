'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('cloud-save.js','utf8').replaceAll('import(SDK+', 'mockImport(SDK+');
const remembered=new Map();
const towns={alice:{schema:1,version:'alice-v1',encoding:'json',payload:{toUint8Array:()=>new TextEncoder().encode('{"town":"Alice"}')}}};
const alice={uid:'alice',email:'player@example.test',emailVerified:true,providerData:[{providerId:'password'}]};
const aliceUnverified={...alice,emailVerified:false};
const sleep=()=>new Promise(resolve=>setImmediate(resolve));

function browser({unsupported=[],friendError=false}={}){
  const elements=new Map(),applied=[],writes=[],reads=[],attempts=[],friendSignIns=[],guestAvailability=[];
  const a={currentUser:remembered.get('auth')??null};
  let notify=null,persist=false,handlers={},storageFull=false;
  const auth={
    getAuth:()=>a,browserLocalPersistence:'local',indexedDBLocalPersistence:'idb',
    async setPersistence(_,mode){attempts.push(mode);if(unsupported.includes(mode))throw Error('disabled');persist=true;},
    onAuthStateChanged(_,fn){notify=fn;queueMicrotask(()=>fn(a.currentUser));return ()=>{};},
    async signInWithEmailAndPassword(_,email,password){assert.equal(email,alice.email);assert.equal(password,'mock-password');a.currentUser=alice;if(persist)remembered.set('auth',alice);notify(alice);},
    async signOut(){remembered.delete('auth');a.currentUser=null;notify(null);}
  };
  const fire={
    getFirestore:()=>({}),doc:(_,col,id)=>({col,id}),
    async getDocFromServer({col,id}){reads.push([col,id]);const v=towns[id];return {exists:()=>!!v,data:()=>v};}
  };
  const element=id=>{
    if(!elements.has(id)){const obj={value:'',addEventListener(ev,fn){handlers[id+'.'+ev]=fn;},
      checkValidity:()=>true,showModal(){obj.open=true;},close(){obj.open=false;}};elements.set(id,obj);}
    return elements.get(id);
  };
  const window={
    document:{getElementById:element},
    crypto:{subtle:{async digest(algorithm,input){return createHash(algorithm).update(input).digest();}}},
    localStorage:{getItem:k=>remembered.get(k)??null,setItem(k,v){if(storageFull)throw Error('Storage full');writes.push([k,v]);remembered.set(k,v);}},
    addEventListener(){},setTimeout,clearTimeout
  };
  const createTownFriendAPI=(_fire,_db,uid,alive)=>({async register(){
    assert.equal(alive(),true);
    friendSignIns.push(uid);
    if(friendError)throw Error('friend service unavailable');
  }});
  vm.runInNewContext(source,{window,TextDecoder,TextEncoder,createTownFriendAPI,mockImport:async url=>url.endsWith('firebase-app.js')?{initializeApp:()=>({})}:url.endsWith('firebase-auth.js')?auth:fire});
  const c=window.createTownCloud({snapshot:()=>'{"town":"guest"}',apply:raw=>{applied.push(JSON.parse(raw).town);return raw;},guest:()=>applied.push('guest'),guestAvailability:allowed=>guestAvailability.push(allowed)});
  return {c,element,handlers,applied,writes,reads,attempts,friendSignIns,guestAvailability,setFull:v=>storageFull=v};
}
async function settle(){for(let i=0;i<8;i++)await sleep();}
(async()=>{
  const first=browser();
  assert.equal(first.guestAvailability.at(-1),false);
  assert.match(first.element('accountMenuStatus').textContent,/ログイン確認中/);
  await first.c.start();await settle();
  assert.deepEqual(first.attempts,['local']);
  assert.match(first.element('accountMenuStatus').textContent,/ゲスト/);
  assert.equal(first.guestAvailability.at(-1),true);
  first.element('emailAddress').value=alice.email;
  first.element('emailPassword').value='mock-password';
  await first.handlers['emailAuthForm.submit']({preventDefault(){}});await settle();
  assert.deepEqual(first.applied,['Alice']);
  assert.equal(first.guestAvailability.at(-1),false);
  assert.deepEqual(first.friendSignIns,['alice']);
  assert.equal(first.element('emailPassword').value,'');
  assert(!first.writes.some(([,v])=>v.includes('mock-password')));
  const active=first.c.inspect().session;
  const originalRaw=active.raw;
  const reward=JSON.stringify({town:'Alice',coin:4,missions:{claimed:['solved-1']}});
  first.setFull(true);
  assert.throws(()=>first.c.capture(reward,false,true),/Reward save unavailable/);
  assert.equal(active.raw,originalRaw);
  assert.equal(active.dirty,false);
  first.setFull(false);
  active.conflict=true;
  assert.throws(()=>first.c.capture(reward,false,true),/Reward save unavailable/);
  assert.equal(active.raw,originalRaw);
  active.conflict=false;
  console.log('Account reward blocked on failed cache or cloud conflict without changing the queued town.');
  const restarted=browser({friendError:true});
  await restarted.c.start();await settle();
  assert.deepEqual(restarted.applied,['Alice']);
  assert.deepEqual(restarted.reads,[['saves','alice']]);
  assert.deepEqual(restarted.friendSignIns,['alice']);
  assert.equal(restarted.c.active(),true);
  await restarted.c.logout();await settle();
  assert.equal(restarted.c.active(),false);
  assert.deepEqual(restarted.applied,['Alice','guest']);
  assert.equal(restarted.guestAvailability.at(-1),true);
  const loggedOut=browser();
  await loggedOut.c.start();await settle();
  assert.deepEqual(loggedOut.reads,[]);
  assert.equal(loggedOut.c.active(),false);
  remembered.set('auth',aliceUnverified);
  const unverified=browser();
  await unverified.c.start();await settle();
  assert.deepEqual(unverified.reads,[]);
  assert.deepEqual(unverified.friendSignIns,[]);
  assert.match(unverified.element('accountMenuStatus').textContent,/メール確認待ち/);
  assert.equal(unverified.guestAvailability.at(-1),false);
  rememberClear();
  const fallback=browser({unsupported:['local']});await fallback.c.start();await settle();
  assert.deepEqual(fallback.attempts,['local','idb']);
  const restricted=browser({unsupported:['local','idb']});await restricted.c.start();await settle();
  assert.match(restricted.element('cloudStatus').textContent,/保持できない場合/);
  console.log('Mocked Firebase: initial sign-in, restart with same town, logout persistence, unverified account and storage fallback validated.');
})().catch(e=>{console.error(e);process.exitCode=1});
function rememberClear(){remembered.delete('auth');}
