'use strict';
// Run under the Firestore emulator with the Firebase JS SDK and @firebase/rules-unit-testing.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fire=require('firebase/firestore');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
require('../friends.js');

(async()=>{
const env=await initializeTestEnvironment({projectId:'demo-et3d-friends',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
try{
 const db=id=>env.authenticatedContext(id,{email_verified:true}).firestore();
 const alice=db('alice'),bob=db('bob'),charlie=db('charlie');
 const unverified=env.authenticatedContext('nope',{email_verified:false}).firestore();
 const guest=env.unauthenticatedContext().firestore();
 const a=createTownFriendAPI(fire,alice,'alice',()=>true);
 const b=createTownFriendAPI(fire,bob,'bob',()=>true);
 const c=createTownFriendAPI(fire,charlie,'charlie',()=>true);
 const ref=(d,col,id)=>fire.doc(d,col,id);
 await assertSucceeds(a.register('Alice'));
 await assertSucceeds(b.register('Bob'));
 await assertSucceeds(c.register('Charlie'));
 const A=await a.profile(),B=await b.profile();
 await assertFails(fire.getDocFromServer(ref(guest,'friendCodes',A.code)));
 await assertFails(fire.getDocFromServer(ref(unverified,'friendCodes',A.code)));
 await assertFails(fire.getDocsFromServer(fire.collection(bob,'friendCodes')));
 await assertFails(fire.getDocFromServer(ref(bob,'friendProfiles','alice')));
 const city={cols:288,rows:144,layout:'0'.repeat(41472)};
 await assertSucceeds(a.publish(city));
 await assertFails(c.town('alice'));
 await assertFails(b.town('alice'));
 await assertFails(fire.getDocFromServer(ref(guest,'visitableTowns','alice')));
 await assertFails(fire.setDoc(ref(charlie,'visitableTowns','alice'),{...city,updatedAt:fire.serverTimestamp()}));
 await assertFails(a.publish({...city,coins:20}));
 await assertSucceeds(a.request(B.code));
 await assert.rejects(()=>b.request(A.code),/申請済み/);
 assert.equal((await a.rows())[0].status,'pending');
 assert.equal((await b.rows())[0].status,'pending');
 assert.equal((await c.rows()).length,0);
 await assertFails(fire.getDocsFromServer(fire.query(fire.collection(charlie,'friendships'),fire.limit(100))));
 await assertFails(c.accept('alice~bob'));
 await assertFails(a.accept('alice~bob'));
 await assertFails(b.town('alice'));
 await assertSucceeds(b.accept('alice~bob'));
 assert.equal((await b.town('alice')).layout,city.layout);
 await assertFails(c.town('alice'));
 await assertSucceeds(fire.setDoc(ref(alice,'saves','alice'),{private:'example'}));
 await assertFails(fire.getDocFromServer(ref(bob,'saves','alice')));
 await assertSucceeds(a.hide());
 assert.equal(await b.town('alice'),null);
 await assertSucceeds(a.publish(city));
 await assertSucceeds(b.remove('alice~bob'));
 await assertFails(b.town('alice'));
 console.log('Friend code privacy, requests, recipient-only approval, authorized visits, unpublish/revoke, and isolated saves validated.');
}finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
