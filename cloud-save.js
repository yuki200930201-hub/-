(function(){
'use strict';
// Firebase Web app configuration (public client identifiers; never service-account credentials).
const config={
apiKey:'AIzaSyBVM7ysQRpC08BK_keFm9VsBEd_pwFmEOE',
authDomain:'english-town-3d.firebaseapp.com',
projectId:'english-town-3d',
storageBucket:'english-town-3d.firebasestorage.app',
messagingSenderId:'598342217123',
appId:'1:598342217123:web:078e863d021c8d9f51fe16'
};
const SDK='https://www.gstatic.com/firebasejs/13.5.0/';
const CACHE='english-town-3d-cloud-cache-v1:';
const SAVE_DELAY=15000;
// Client-side sandbox only. The digest avoids publishing the owner's email in plain text.
// Real multiplayer privileges must be enforced by a trusted server using UID/custom claims.
const DEVELOPER_EMAIL_SHA256='83f1194283e5f21915228fc3f9d84046452c00e8b60b965349d18bfd7d220a02';
async function verifiedDeveloperEmail(user,cryptoApi){
if(!user||user.emailVerified!==true||typeof user.email!=='string'||!cryptoApi?.subtle)return false;
try{
const input=new TextEncoder().encode(user.email.trim().toLowerCase());
const digest=new Uint8Array(await cryptoApi.subtle.digest('SHA-256',input));
return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')===DEVELOPER_EMAIL_SHA256;
}catch(e){return false;}
}
const LIMIT=950000;
const MAX_RAW=12000000;
function conflictError(){return Object.assign(new Error('Cloud save changed on another device.'),{code:'save-conflict'});}
async function pack(raw){
const input=new TextEncoder().encode(raw);
if(input.length>MAX_RAW)throw Object.assign(new Error('Save too large'),{code:'save-too-large'});
let bytes=input,encoding='json';
if(typeof CompressionStream==='function'&&typeof DecompressionStream==='function'){
const compressed=new Uint8Array(await new Response(new Blob([input]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
if(compressed.length<input.length){bytes=compressed;encoding='gzip';}
}
if(bytes.length>LIMIT)throw Object.assign(new Error('Save too large'),{code:'save-too-large'});
return {bytes,encoding};
}
async function unpack(bytes,encoding){
if(bytes.length>LIMIT)throw Error('Invalid cloud save size');
if(encoding==='gzip'){
if(typeof DecompressionStream!=='function')throw Error('This browser cannot decompress the cloud save.');
bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}else if(encoding!=='json')throw Error('Unknown cloud save format');
if(bytes.length>MAX_RAW)throw Error('Invalid cloud save size');
return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
async function connectFirebase(market){
const [app,auth,fire]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-auth.js'),import(SDK+'firebase-firestore.js')]);
const instance=app.initializeApp(config),a=auth.getAuth(instance),db=fire.getFirestore(instance);
a.languageCode='ja';
// Use Firebase's own persistent session storage, not a stored email/password.
// setPersistence also migrates the current SDK session when storage is switched.
let persistent=false;
for(const mode of [auth.browserLocalPersistence,auth.indexedDBLocalPersistence]){
if(!mode)continue;
try{await auth.setPersistence(a,mode);persistent=true;break;}catch(e){/* SDK default still works if storage is restricted. */}
}
const friendAPI=uid=>createTownFriendAPI(fire,db,uid,()=>a.currentUser?.uid===uid&&a.currentUser.emailVerified===true);
const listings=market?.connect(fire,db);
const ref=uid=>fire.doc(db,'saves',uid);
function versionOf(snap){
if(!snap.exists())return null;
const v=snap.data().version;
if(typeof v!=='string'||!v)throw Error('Unknown cloud save version');
return v;
}
return {
friendAPI,persistent,listings,
watch:(callback,error)=>auth.onAuthStateChanged(a,callback,error),
login:()=>auth.signInWithPopup(a,new auth.GoogleAuthProvider()),
emailLogin:(email,password)=>auth.signInWithEmailAndPassword(a,email,password),
emailRegister:(email,password)=>auth.createUserWithEmailAndPassword(a,email,password),
resetPassword:email=>auth.sendPasswordResetEmail(a,email),
sendVerification:uid=>{
if(a.currentUser?.uid!==uid)throw Error('Account changed');
return auth.sendEmailVerification(a.currentUser);
},
async refreshUser(uid){
const current=a.currentUser;
if(current?.uid!==uid)throw Error('Account changed');
await auth.reload(current);await current.getIdToken(true);
if(a.currentUser?.uid!==uid)throw Error('Account changed');
return current;
},
logout:()=>auth.signOut(a),
async read(uid){
const snap=await fire.getDocFromServer(ref(uid)),version=versionOf(snap);
if(version===null)return null;
const data=snap.data();
if(data.schema!==1||!data.payload||typeof data.payload.toUint8Array!=='function')throw Error('Unsupported cloud save');
const raw=await unpack(data.payload.toUint8Array(),data.encoding);
return {version,raw,marketRevision:data.marketRevision??null,marketReady:!!data.market&&!!market?.matches(JSON.parse(raw),data.market)};
},
async write(uid,base,raw,order=null,prepareMarket=false){
const {bytes,encoding}=await pack(raw);
const version=crypto.randomUUID(),payload=fire.Bytes.fromUint8Array(bytes);
const trade=order?listings.prepare(uid,order):null;
await fire.runTransaction(db,async transaction=>{
if(a.currentUser?.uid!==uid)throw Error('Account changed');
const snapshot=await transaction.get(ref(uid));
if(versionOf(snapshot)!==base)throw conflictError();
const previous=snapshot.exists()?snapshot.data():null;
const data={schema:1,version,encoding,payload,updatedAt:fire.serverTimestamp()};
// Keep the original private save format for players who have never traded.
if(market&&(previous?.market||prepareMarket||trade)){
  data.market=market.balances(JSON.parse(raw));
  data.marketRevision=previous?.marketRevision??null;
}
if(trade){
  if(a.currentUser?.emailVerified!==true||!previous?.market)throw conflictError();
  await trade.stage(transaction);
  data.marketAction=trade.action;
  data.marketRevision=version;
}
if(a.currentUser?.uid!==uid)throw Error('Account changed');
transaction.set(ref(uid),data);
});
return version;
}
};
}
function createTownCloud(bridge,connect=connectFirebase,env=window){
const el=id=>env.document.getElementById(id);
let api=null,user=null,session=null,known=false,remote=null,busy=true,epoch=0,timer=null,initializing=false;
let message='ログイン状態を確認中…',cacheWarning=false,emailMode='login',emailWorking=false;
let authPending=true;
let developerUid=null;
let friendClient=null;
function verifiedFriends(){
if(user?.emailVerified!==true||!api?.friendAPI)return null;
return friendClient??=api.friendAPI(user.uid);
}
async function prepareFriendCode(){
try{await verifiedFriends()?.register();}
catch{ /* Retry when the player opens Friends or reconnects. */ }
}
function developerResourcesEnabled(){
return !!session&&!!user&&user.emailVerified===true&&developerUid===user.uid&&session.uid===user.uid;
}
function needsVerification(u){return !!u&&!u.emailVerified&&(u.providerData||[]).some(p=>p.providerId==='password')&&!(u.providerData||[]).some(p=>p.providerId==='google.com');}
function clearEmailPasswords(){el('emailPassword').value='';el('emailPasswordConfirm').value='';}
const dialog=()=>el('accountDialog');
function status(text){message=text;render();}
// A map indicator can observe the owner's sales without opening a trading
// session. All balance changes still go through marketSession().commit().
let salesWatch=null;
function syncSales(){
  const eligible=session&&!session.conflict&&user?.uid===session.uid&&user.emailVerified&&
    api?.listings?.watchSales&&bridge.salesEnabled?.();
  const owner=eligible?session:null;
  if((salesWatch?.owner??null)===owner)return;
  const previous=salesWatch;
  salesWatch=null;
  previous?.stop?.();
  bridge.showSales(false);
  if(!owner)return;
  const watch=salesWatch={owner};
  const fail=()=>{
    if(salesWatch!==watch)return;
    salesWatch=null;
    bridge.showSales(false);
  };
  try{
    watch.stop=api.listings.watchSales(owner.uid,ready=>{
      if(salesWatch===watch&&owner===session)bridge.showSales(ready);
    },fail);
  }catch{fail();}
}
function render(){
syncSales();
if(!session||!user?.emailVerified)env.document.getElementById('friendsDialog')?.close();
el('accountName').textContent=user?(user.displayName||user.email||'アカウント')+(session?'（アカウントの街）':'（ゲストの街を表示中）'):authPending?'ログイン確認中…':'ゲスト';
el('cloudStatus').textContent=message+(cacheWarning?'\n端末への保存にも失敗したよ。ページを閉じる前にクラウド保存を確認してね。':'');
const verify=needsVerification(user);
el('developerModeNote').hidden=!developerResourcesEnabled();
el('accountMenuStatus').textContent=authPending?'ログイン確認中…':session?(session.conflict?'同期の競合':session.dirty?'クラウド未同期':'クラウド保存済み'):verify?'メール確認待ち':user?'ログイン済み・未接続':'ゲスト・端末保存';
const choose=!!user&&!verify&&known&&!remote&&!session;
const rules={googleSignIn:!user,cloudRetry:!api||!!user&&!verify&&!session&&!choose,cloudImportGuest:choose,cloudNewTown:choose,cloudSaveNow:!!session&&!session.conflict,cloudLoadRemote:!!session,cloudKeepLocal:!!session&&session.conflict,googleSignOut:!!user,emailVerifyResend:verify,emailVerifyRefresh:verify};
for(const [id,visible] of Object.entries(rules)){el(id).hidden=!visible;el(id).disabled=busy||emailWorking||(id==='googleSignIn'&&!api)||(id==='cloudImportGuest'&&!bridge.snapshot());}
const registration=emailMode==='register';
el('emailAuthForm').hidden=!!user;
el('emailAuthTitle').textContent=registration?'メールアドレスで新規登録':'メールアドレスでログイン';
el('emailPassword').autocomplete=registration?'new-password':'current-password';
el('emailConfirmRow').hidden=!registration;
el('emailPasswordConfirm').required=registration;
el('emailPasswordConfirm').disabled=!registration||busy||emailWorking||!api;
el('emailSubmit').textContent=registration?'新規登録する':'メールでログイン';
el('emailModeSwitch').textContent=registration?'アカウントをお持ちの方：ログイン':'初めての方：新規登録';
el('emailReset').hidden=registration;
for(const id of ['emailAddress','emailPassword','emailSubmit','emailModeSwitch','emailReset'])el(id).disabled=busy||emailWorking||!api;
el('emailVerifyNote').hidden=!verify;
if(session?.writing){for(const id of ['cloudSaveNow','cloudLoadRemote','cloudKeepLocal','googleSignOut'])el(id).disabled=true;}
bridge.guestAvailability?.(!authPending&&!user&&!session&&!busy&&!emailWorking);
}
function showDialog(){if(!dialog().open)dialog().showModal();}
function openAccount(){render();showDialog();}
function stopTimer(){if(timer!==null){env.clearTimeout(timer);timer=null;}}
function cacheKey(uid){return CACHE+uid;}
function readCache(uid){
try{const value=JSON.parse(env.localStorage.getItem(cacheKey(uid))||'null');
return value&&typeof value.raw==='string'&&(value.base===null||typeof value.base==='string')&&typeof value.dirty==='boolean'?value:null;
}catch(e){return null;}
}
function persist(s){
try{env.localStorage.setItem(cacheKey(s.uid),JSON.stringify({raw:s.raw,base:s.base,dirty:s.dirty,marketRevision:s.marketRevision}));cacheWarning=false;return true;}
catch(e){cacheWarning=true;return false;}
}
function activate(uid,raw,base,dirty,conflict=false,metadata=null){
const canonical=bridge.apply(raw);
session={uid,raw:canonical,base,dirty,conflict,writing:null,marketRevision:metadata?.marketRevision??null,marketReady:!!metadata?.marketReady&&developerUid!==uid};
persist(session);
bridge.refreshResources?.();
status(conflict?'別の端末のセーブと競合しているよ。どちらの街を使うか選んでね。':dirty?'この端末に保存済み。クラウドへの保存待ち。':'クラウドの街を読み込んだよ。');
if(dirty&&!conflict)schedule();
}
function describeError(error){
const code=String(error?.code||'');
if(code==='auth/operation-not-allowed')return 'Firebaseでメール / パスワードのログイン方法を有効にしてね。';
if(['auth/invalid-credential','auth/invalid-login-credentials','auth/wrong-password','auth/user-not-found'].includes(code))return 'メールアドレスまたはパスワードが正しくないよ。';
if(code==='auth/invalid-email')return 'メールアドレスの形式を確認してね。';
if(code==='auth/email-already-in-use'||code==='auth/account-exists-with-different-credential')return '新規登録できなかったよ。すでにアカウントがある場合は以前のログイン方法を使ってね。';
if(code==='auth/weak-password'||code==='auth/password-does-not-meet-requirements')return 'パスワードがFirebaseの強度条件を満たしていないよ。';
if(code==='auth/too-many-requests')return '試行回数が多すぎるよ。時間をおいて再試行してね。';
if(code==='auth/user-disabled')return 'このアカウントは利用できないよ。';
if(code.includes('popup-blocked'))return 'ログイン画面がブロックされたよ。ブラウザでポップアップを許可して再試行してね。';
if(code.includes('popup-closed')||code.includes('cancelled-popup'))return 'ログインがキャンセルされたよ。';
if(code.includes('unauthorized-domain'))return 'Firebaseの承認済みドメインを確認してね。';
if(code.includes('permission-denied'))return 'Firestoreのアクセスが拒否されたよ。公開したセキュリティルールを確認してね。';
if(code==='save-too-large')return '街のデータがクラウド保存の容量上限を超えたよ。端末のセーブを残しているよ。';
if(code.includes('network')||code.includes('unavailable'))return 'ネットワークに接続できないよ。通信を確認して再試行してね。';
return '接続または保存に失敗したよ。再試行してね。'+(code?'（'+code+'）':'');
}
async function readAccount(u,token){
busy=true;known=false;remote=null;status('クラウドのセーブを確認中…');
void prepareFriendCode();
try{
const isDeveloper=await verifiedDeveloperEmail(u,env.crypto);
if(token!==epoch||user?.uid!==u.uid)return;
developerUid=isDeveloper?u.uid:null;
const data=await api.read(u.uid);
if(token!==epoch||user?.uid!==u.uid)return;
remote=data;known=true;
const local=readCache(u.uid);
if(local?.dirty){
activate(u.uid,local.raw,local.base,true,local.base!==(data?.version??null),local);
if(session.conflict)showDialog();
}else if(data){
activate(u.uid,data.raw,data.version,false,false,data);
}else{
status('このアカウントにはまだ街がないよ。今のゲストの街をコピーするか、新しい街を始めよう。');
showDialog();
}
}catch(e){
if(token!==epoch||user?.uid!==u.uid)return;
const local=readCache(u.uid);
if(local&&!session){
try{activate(u.uid,local.raw,local.base,local.dirty,false,local);status('クラウドを確認できないため、この端末のアカウント用セーブを読み込んだよ。'+describeError(e));}catch(_){status('アカウントのセーブを読み込めないよ。ゲストの街を維持しているよ。'+describeError(e));}
}else status(describeError(e)+' ゲストの街はそのまま残しているよ。');
showDialog();
}finally{if(token===epoch){busy=false;render();}}
}
async function authChanged(next){
const token=++epoch;stopTimer();developerUid=null;authPending=false;friendClient=null;
if(session){persist(session);session=null;bridge.guest();}
user=next;known=false;remote=null;cacheWarning=false;emailMode='login';clearEmailPasswords();
if(!next){el('emailAddress').value='';busy=false;status(api?.persistent===false?'ゲストでプレイ中。このブラウザではログイン状態を保持できない場合があるよ。':'ゲストでプレイ中。街はこの端末に保存されるよ。');return;}
if(needsVerification(next)){
busy=false;status('メールアドレスの確認が必要だよ。確認メールのリンクを開いてから「メール確認を再チェック」を押してね。');showDialog();return;
}
await readAccount(next,token);
}
async function start(){
if(initializing||api)return;
initializing=true;busy=true;authPending=true;status('ログイン状態を確認中…');
try{
api=await connect(bridge.market);
api.watch(next=>{authChanged(next).catch(e=>{busy=false;status(describeError(e));});},e=>{authPending=false;busy=false;status(describeError(e));});
}catch(e){api=null;authPending=false;busy=false;status('Firebaseに接続できなかったよ。ゲストでも遊べるよ。再試行してね。');}
finally{initializing=false;render();}
}
async function login(){
if(!api||busy||emailWorking||user)return;
busy=true;status('Googleログイン画面を開いているよ…');
try{await api.login();}
catch(e){busy=false;status(describeError(e));}
}
function setEmailMode(){
if(user||busy||emailWorking||!api)return;
emailMode=emailMode==='register'?'login':'register';
clearEmailPasswords();render();
}
async function submitEmail(event){
event?.preventDefault();
if(!api||busy||emailWorking||user)return;
const email=el('emailAddress').value.trim(),password=el('emailPassword').value,registration=emailMode==='register';
if(!email||!el('emailAddress').checkValidity()||!password){status('メールアドレスとパスワードを入力してね。');return;}
if(registration&&password.length<6){status('パスワードは6文字以上にしてね。');return;}
if(registration&&password!==el('emailPasswordConfirm').value){status('確認用パスワードが一致していないよ。');return;}
emailWorking=true;clearEmailPasswords();status(registration?'アカウントを登録中…':'メールアドレスでログイン中…');
try{
if(registration){
const result=await api.emailRegister(email,password);
try{
await api.sendVerification(result.user.uid);
if(user?.uid===result.user.uid&&needsVerification(user))status('確認メールを送信したよ。メール内のリンクを開いてから「メール確認を再チェック」を押してね。');
}catch(e){
if(user?.uid===result.user.uid&&needsVerification(user))status('登録はできたけど、確認メールを送信できなかったよ。「確認メールを再送信」を押してね。'+describeError(e));
}
}else await api.emailLogin(email,password);
}catch(e){status(describeError(e));}
finally{emailWorking=false;render();}
}
async function resetEmailPassword(){
if(!api||busy||emailWorking||user)return;
const email=el('emailAddress').value.trim();
if(!email||!el('emailAddress').checkValidity()){status('再設定するメールアドレスを入力してね。');return;}
emailWorking=true;clearEmailPasswords();status('再設定メールをリクエスト中…');
const notice='登録済みのメールアドレスなら、パスワード再設定メールが届くよ。迷惑メールフォルダも確認してね。';
try{await api.resetPassword(email);status(notice);}
catch(e){status(e?.code==='auth/user-not-found'?notice:describeError(e));}
finally{emailWorking=false;render();}
}
async function resendVerification(){
if(!api||busy||emailWorking||!needsVerification(user))return;
const uid=user.uid;emailWorking=true;status('確認メールを送信中…');
try{await api.sendVerification(uid);if(user?.uid===uid)status('確認メールを再送信したよ。メール内のリンクを開いてね。');}
catch(e){if(user?.uid===uid)status(describeError(e));}
finally{emailWorking=false;render();}
}
async function refreshVerification(){
if(!api||busy||emailWorking||!needsVerification(user))return;
const uid=user.uid;emailWorking=true;status('メールの確認状態をチェック中…');
try{
const verified=await api.refreshUser(uid);
if(user?.uid!==uid)return;
user=verified;
if(needsVerification(verified)){status('まだメール確認が完了していないよ。メール内のリンクを開いてね。');return;}
await readAccount(verified,epoch);
}catch(e){if(user?.uid===uid)status(describeError(e));}
finally{emailWorking=false;render();}
}
function begin(useGuest){
if(!user||needsVerification(user)||!known||remote||session||busy||emailWorking)return;
const raw=useGuest?bridge.snapshot():bridge.blank();
if(!raw){status('ゲストのセーブを読み込めないため、引き継ぎできないよ。');return;}
try{activate(user.uid,raw,null,true);stopTimer();void flush();}
catch(e){status('街を読み込めなかったよ。ゲストのセーブは変更していないよ。');}
}
function schedule(){
if(timer!==null||!session?.dirty||session.conflict||session.writing)return;
timer=env.setTimeout(()=>{timer=null;void flush();},SAVE_DELAY);
}
function capture(raw,show=false,requireLocal=false){
const s=session;
if(!s)return false;
// A one-time reward must be durable before it becomes the session's next upload.
if(s.raw!==raw){
if(requireLocal&&(s.conflict||!persist({...s,raw,dirty:true})))throw Error('Reward save unavailable');
s.raw=raw;s.dirty=true;
if(!requireLocal)persist(s);
}
if(s.conflict){status('別の端末と競合中。アカウント画面で保存方法を選んでね。');return true;}
if(s.dirty){status('クラウド未同期。端末に保存しているよ。');if(show){stopTimer();void flush();}else schedule();}
return true;
}
async function flush(){
const s=session;
if(!s||!s.dirty||s.conflict)return !s?.dirty;
if(s.writing)return s.writing;
stopTimer();
const raw=s.raw,base=s.base;
const work=(async()=>{
try{
const version=await api.write(s.uid,base,raw);
if(session!==s)return false;
s.base=version;s.dirty=s.raw!==raw;persist(s);
status(s.dirty?'新しい変更を保存待ち。':'クラウド保存済み。');
return !s.dirty;
}catch(e){
if(session!==s)return false;
if(e?.code==='save-conflict'){s.conflict=true;status('別の端末で街が更新されたよ。上書きせず、この端末の変更を残しているよ。');}
else status(describeError(e)+' クラウド未同期。');
persist(s);return false;
}
})();
s.writing=work;render();
const result=await work;
s.writing=null;
if(session===s){render();if(result===false&&!s.conflict&&s.raw!==raw)schedule();}
return result;
}
// Market operations use the same optimistic save version as ordinary play.
// The modal stays locked until the server has committed both writes.
function marketSession(){
  const s=session,f=verifiedFriends();
  const fail=(message,code)=>{throw TownFriendTrade.tradeError(message,code);};
  function check(){
    if(!s||session!==s||user?.uid!==s.uid||!user.emailVerified||!f)
      fail('メール確認済みのアカウントでログインして、自分の街を開いてね。','trade-login');
    if(s.conflict)fail('別の端末と同期が競合しているよ。アカウントで保存状態を確認してね。','save-conflict');
    if(!api.listings||!bridge.canTrade())fail('自分の街の貿易センターから開いてね。');
  }
  check();
  return {
    uid:s.uid,
    async friends(){
      check();
      const rows=await f.rows({all:true});
      check();
      return rows.filter(row=>row.status==='accepted').map(row=>row.from===s.uid?
        {uid:row.to,name:row.toName}:{uid:row.from,name:row.fromName});
    },
    async page(seller,cursor){
      check();
      const result=await api.listings.page(s.uid,seller,cursor);
      check();
      return result;
    },
    async commit(order){
      check();
      if(busy||emailWorking)fail('通信中だよ。少し待ってから試してね。');
      const raw=bridge.snapshot();
      if(!raw)fail('セーブを確認できないよ。');
      const town=JSON.parse(raw),change=bridge.market.quote(town,order,s.uid);
      bridge.market.apply(town,change);
      const after=JSON.stringify(town);
      busy=true;
      try{
        capture(raw);
        if(s.writing)await s.writing;
        check();
        if(s.dirty)await flush();
        check();
        if(s.dirty||s.raw!==raw)fail('クラウドへの保存を確認できないよ。同期してからもう一度試してね。');
        if(!s.marketReady){
          const base=await api.write(s.uid,s.base,raw,null,true);
          if(session!==s)throw conflictError();
          s.base=base;s.marketReady=true;persist(s);
          check();
        }
        if(s.raw!==raw)throw conflictError();
        const version=await api.write(s.uid,s.base,after,order);
        if(session!==s)throw conflictError();
        if(s.raw!==raw||bridge.snapshot()!==raw)throw conflictError();
        s.raw=after;s.base=version;s.marketRevision=version;s.dirty=false;
        persist(s);
        bridge.applyTrade(change);
        status('フレンド貿易をクラウドに保存したよ。');
        return change;
      }catch(e){
        if(session===s&&e.code==='save-conflict'){
          s.conflict=true;
          status('クラウドの街が更新されたよ。アカウントで保存状態を確認してね。');
        }
        throw e;
      }finally{
        if(session===s){busy=false;render();}
      }
    }
  };
}
async function readRemote(){
const s=session,u=user,token=epoch;
if(!s||!u||busy||s.writing)return;
if(s.dirty&&!env.confirm('この端末の未同期の変更を破棄して、クラウドの街を読み込みますか？'))return;
stopTimer();busy=true;status('クラウドの街を確認中…');
try{
const data=await api.read(u.uid);
if(epoch!==token||session!==s)return;
if(!data){s.conflict=true;status('クラウドに街が見つからないよ。この端末の街を優先して保存できるよ。');return;}
activate(u.uid,data.raw,data.version,false,false,data);
}catch(e){if(epoch===token)status(describeError(e)+' この端末の街は維持しているよ。');}
finally{if(epoch===token){busy=false;render();}}
}
async function keepLocal(){
const s=session,u=user,token=epoch;
if(!s||!u||!s.conflict||busy||s.writing)return;
if(!env.confirm('クラウドにある街を、この端末の街で置き換えますか？ 別端末の進行状況は失われる場合があるよ。'))return;
busy=true;status('クラウドの状態を確認中…');
try{
const latest=await api.read(u.uid);
if(epoch!==token||session!==s)return;
if((latest?.marketRevision??null)!==s.marketRevision){
  status('別の端末でフレンド貿易の残高が変わったよ。品物やコインの重複を防ぐため、クラウドの街を読み込んでね。');return;
}
s.base=latest?.version??null;s.dirty=true;s.conflict=false;persist(s);
await flush();
}catch(e){if(epoch===token)status(describeError(e));}
finally{if(epoch===token){busy=false;render();}}
}
async function logout(){
if(!user||busy||emailWorking||session?.writing)return;
const s=session;
if(s?.dirty){
if(!s.conflict){await flush();if(session!==s)return;}
if(s.dirty){if(!persist(s)){status('端末にも保存できていないため、ログアウトできないよ。先にクラウドに保存してね。');return;}
if(!env.confirm('未同期の街はこの端末に残るよ。ログアウトしますか？'))return;}
}
busy=true;stopTimer();status('ログアウト中…');
try{await api.logout();}catch(e){busy=false;status(describeError(e));}
}
el('openAccount').addEventListener('click',openAccount);
el('googleSignIn').addEventListener('click',login);
el('emailAuthForm').addEventListener('submit',submitEmail);
el('emailModeSwitch').addEventListener('click',setEmailMode);
el('emailReset').addEventListener('click',resetEmailPassword);
el('emailVerifyResend').addEventListener('click',resendVerification);
el('emailVerifyRefresh').addEventListener('click',refreshVerification);
dialog().addEventListener('close',clearEmailPasswords);
el('cloudRetry').addEventListener('click',()=>{if(!api)void start();else if(user&&!session&&!needsVerification(user))void readAccount(user,epoch);});
el('cloudImportGuest').addEventListener('click',()=>begin(true));
el('cloudNewTown').addEventListener('click',()=>begin(false));
el('cloudSaveNow').addEventListener('click',()=>{stopTimer();void flush();});
el('cloudLoadRemote').addEventListener('click',readRemote);
el('cloudKeepLocal').addEventListener('click',keepLocal);
el('googleSignOut').addEventListener('click',logout);
env.addEventListener('online',()=>{syncSales();if(session?.dirty&&!session.conflict)void flush();void prepareFriendCode();});
env.addEventListener('pagehide',()=>{if(session?.dirty)persist(session);});
render();
return {start,capture,openAccount,marketSession,syncSales,friendSession:()=>session?verifiedFriends():null,active:()=>!!session,developerResourcesEnabled,login,logout,begin,flush,readRemote,keepLocal,authChanged,inspect:()=>({user,session,known,remote,busy,message})};
}
window.createTownCloud=createTownCloud;
})();
