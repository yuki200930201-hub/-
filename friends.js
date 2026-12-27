(function(root){
'use strict';
const FORMAT=/^[0-9A-F]{20}$/;
const formatCode=code=>code.match(/.{1,5}/g).join('-');
const COLORS=['#b3c997','#63717b','#e2854c','#e7ba47','#3d8ba7','#7668a4','#66a66a'];
const msg={
  'permission-denied':'アクセスできなかったよ。ログイン状態とフレンドの承認を確認してね。',
  'unavailable':'接続できないよ。通信が戻ってから試してね。'
};
function createTownFriendAPI(fire,db,uid,alive){
  const ref=(col,id)=>fire.doc(db,col,id);
  const myProfile=ref('friendProfiles',uid);
  const townRef=id=>ref('visitableTowns',id);
  const edge=(from,to)=>from+'~'+to;
  const enforce=()=>{if(!alive())throw Error('アカウントが切り替わったよ。');};
  const get=async r=>{
    enforce();
    const s=await fire.getDocFromServer(r);
    enforce();
    return s.exists()?s.data():null;
  };
  let registering;
  async function ensureProfile(name){
    const existing=await get(myProfile);
    if(existing)return existing;
    for(let attempt=0;attempt<4;attempt++){
      const code=Array.from(crypto.getRandomValues(new Uint8Array(10)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
      const codeRef=ref('friendCodes',code);
      const profile=await fire.runTransaction(db,async transaction=>{
        enforce();
        const own=await transaction.get(myProfile);
        if(own.exists())return own.data();
        const reserved=await transaction.get(codeRef);
        enforce();
        if(reserved.exists())return null;
        const profile={code,name:name??'プレイヤー '+code.slice(-5)};
        transaction.set(myProfile,profile);
        transaction.set(codeRef,{uid,name:profile.name});
        return profile;
      });
      enforce();
      if(profile)return profile;
    }
    throw Error('コードを作れなかったよ。もう一度試してね。');
  }
  return {
    uid, profile:()=>get(myProfile), town:peer=>get(townRef(peer)),
    register(name){
      registering??=ensureProfile(name).finally(()=>{registering=null;});
      return registering;
    },
    async rename(name){
      const profile=await get(myProfile);
      if(!profile)throw Error('フレンドコードを読み込んでから試してね。');
      if(profile.name===name)return;
      const batch=fire.writeBatch(db);
      batch.update(myProfile,{name});
      batch.update(ref('friendCodes',profile.code),{name});
      await batch.commit();
      enforce();
    },
    async rows({all=false}={}){
      enforce();
      const read=async field=>{
        const result=[];
        let cursor;
        do{
          const filters=[fire.where(field,'==',uid),fire.limit(100)];
          if(cursor)filters.push(fire.startAfter(cursor));
          const page=await fire.getDocsFromServer(fire.query(fire.collection(db,'friendships'),...filters));
          enforce();
          result.push(...page.docs.map(x=>({id:x.id,...x.data()})));
          cursor=all&&page.size===100?page.docs.at(-1):null;
        }while(cursor);
        return result;
      };
      const lists=await Promise.all([read('from'),read('to')]);
      enforce();
      return lists.flat();
    },
    async request(code){
      enforce();
      if(!FORMAT.test(code))throw Error('フレンドコードを確認してね。');
      const [mine,other]=await Promise.all([get(myProfile),get(ref('friendCodes',code))]);
      if(!other)throw Error('そのコードは見つからなかったよ。');
      if(other.uid===uid)throw Error('自分には申請できないよ。');
      if(!mine)throw Error('先に自分のコードを作ってね。');
      try{
        await fire.setDoc(ref('friendships',edge(uid,other.uid)),{from:uid,to:other.uid,fromName:mine.name,toName:other.name,toCode:code,status:'pending'});
      }catch(e){
        if(e?.code==='permission-denied'&&alive()){
          const rs=await this.rows();
          if(rs.some(row=>row.from===other.uid||row.to===other.uid))throw Error('すでにフレンドか、申請済みだよ。');
        }
        throw e;
      }
      enforce();
    },
    async accept(id){enforce();await fire.updateDoc(ref('friendships',id),{status:'accepted'});enforce();},
    async remove(id){enforce();await fire.deleteDoc(ref('friendships',id));enforce();},
    async publish(city){enforce();await fire.setDoc(townRef(uid),{...city,updatedAt:fire.serverTimestamp()});enforce();},
    async hide(){enforce();await fire.deleteDoc(townRef(uid));enforce();}
  };
}
function setupTownFriends(session,townLayout,env=root,viewer={}){
  const $=id=>env.document.getElementById(id),dialog=$('friendsDialog');
  if(!dialog||!$('openFriends'))return;
  const notice=text=>{$('friendNotice').textContent=text;};
  let token=0,current=null,busy=false,visited=null;
  let tour=null,opening=null,listScroll=0,opener=null;
  const clean=()=>{
    stopTour();
    opener=null;
    token++; current=null;busy=false;visited=null;
    $('friendVisit').hidden=true;$('friendPanel').hidden=true;
    $('retryFriendCode').hidden=true;
    $('friendManagement').hidden=true;$('friendList').replaceChildren();
    $('friendAlias').value='';$('friendCodeInput').value='';$('myFriendCode').textContent='';
    $('tourName').textContent=$('friendVisitTitle').textContent='';$('friendMap').width=1;
  };
  const valid=t=>t===token&&dialog.open&&current&&current.uid===session()?.uid;
  const run=async (operation)=>{
    if(busy||!current)return;
    const t=token,f=current;
    busy=true;
    try{await operation(f,t);}
    catch(e){if(valid(t)){
      $('retryFriendCode').hidden=!!$('myFriendCode').textContent;
      notice(msg[e?.code]||(e?.code?'操作できなかったよ。少し待ってから試してね。':e.message||'操作できなかったよ。'));
      $('friendNotice').scrollIntoView({block:'nearest'});
    }}
    finally{if(valid(t))busy=false;}
  };
  function makeButton(text,operation){
    const b=env.document.createElement('button');
    b.type='button';b.className='action secondary';b.textContent=text;
    b.addEventListener('click',()=>void run(operation));return b;
  }
  const renderRows=(f,rows)=>{
    const sections=[
      ['受け取った申請',r=>r.status==='pending'&&r.to===f.uid],
      ['送った申請',r=>r.status==='pending'&&r.from===f.uid],
      ['フレンド',r=>r.status==='accepted']
    ];
    const list=$('friendList');list.replaceChildren();
    for(const [label,include] of sections){
      const title=env.document.createElement('h3');title.textContent=label;list.append(title);
      const items=rows.filter(include);
      if(!items.length){const empty=env.document.createElement('p');empty.className='sub';empty.textContent='まだいないよ';list.append(empty);}
      for(const r of items){
        const incoming=r.to===f.uid,peer=incoming?r.from:r.to,name=incoming?r.fromName:r.toName;
        const row=env.document.createElement('div');row.className='friend-row';
        const alias=env.document.createElement('strong');alias.textContent=name;row.append(alias);
        if(r.status==='pending'&&incoming)row.append(makeButton('承認',async(api,t)=>{await api.accept(r.id);await refresh(api,t,'フレンドに追加したよ。');}));
        if(r.status==='accepted'){
          const visit=makeButton('3Dで街を見る',(api,t)=>loadVisit(api,t,peer,name,visit));
          visit.classList.add('friend-view');
          row.append(visit);
        }
        const removeLabel=r.status==='accepted'?'フレンド解除':incoming?'拒否':'申請を取り消す';
        row.append(makeButton(removeLabel,async(api,t)=>{
          if(r.status==='accepted'&&!env.confirm('このフレンドとのつながりを解除する？'))return;
          await api.remove(r.id);await refresh(api,t,'一覧を更新したよ。');
        }));list.append(row);
      }
    }
  };
  async function refresh(f,t,status=''){
    $('retryFriendCode').hidden=true;
    const profile=await f.register();
    if(!valid(t))return;
    $('myFriendCode').textContent=formatCode(profile.code);
    $('friendAlias').value=profile.name;
    $('friendPanel').hidden=false;$('friendManagement').hidden=false;
    const [rows,own]=await Promise.all([f.rows(),f.town(f.uid)]);
    if(!valid(t))return;
    $('unpublishVisitTown').hidden=!own;
    $('previewVisitTown').hidden=!own;
    $('publishVisitTown').textContent=own?'見学用の街を更新':'今の街をフレンドに見せる';
    renderRows(f,rows);notice(status||'コードを知っている相手にフレンド申請できるよ。');
  }
  function draw(reset=false){
    const map=$('friendMap');
    if(!visited)return;
    const {cols,rows,colors,bounds}=visited, zoom=Number($('friendZoom').value);
    const box=map.parentElement;
    // Keep the settlement in view when the enlarged map starts scrolling.
    const x=!reset&&map.clientWidth>box.clientWidth?(box.scrollLeft+box.clientWidth/2)*cols/map.clientWidth:
      bounds?(bounds.left+bounds.right)/2:cols/2;
    const y=!reset&&map.clientHeight>box.clientHeight?(box.scrollTop+box.clientHeight/2)*rows/map.clientHeight:
      bounds?(bounds.top+bounds.bottom)/2:rows/2;
    map.style.width=(cols*zoom)+'px';
    if(reset){
      paintMap(map,cols,rows,colors);
    }
    box.scrollLeft=x*zoom-box.clientWidth/2;
    box.scrollTop=y*zoom-box.clientHeight/2;
  }
  function paintMap(map,cols,rows,colors){
    const scale=2;
    map.width=cols*scale;map.height=rows*scale;
    const ctx=map.getContext('2d');
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      ctx.fillStyle=COLORS[colors[r*cols+c]]||COLORS[0];
      ctx.fillRect(c*scale,r*scale,scale,scale);
    }
  }
  async function loadVisit(api,t,peer,name,button){
    const own=peer===api.uid;
    const original=button.textContent;
    button.textContent='読み込み中…';
    try{
      const data=await api.town(peer);
      if(!valid(t))return;
      if(!data){
        notice(own?'公開中の街はありません。一覧を更新してね。':'このフレンドはまだ街を公開していないよ。');
        $('friendNotice').scrollIntoView({block:'nearest'});return;
      }
      if(!viewer.decode)throw Error('見学機能を読み込めなかったよ。ページを再読み込みしてね。');
      visited=viewer.decode(data);
      listScroll=dialog.scrollTop;opener=button;
      $('friendPanel').hidden=true;
      $('friendZoom').value='1';
      const title=own?'自分の公開中の街':name.endsWith('の街')?name:name+'の街';
      $('tourName').textContent=$('friendVisitTitle').textContent=title;
      $('tourKind').textContent=visited.legacy?'簡易3D見学中':'3D見学中';
      const note=!visited.bounds?'この街にはまだ道路や建物がありません。':visited.legacy?
        (own?'以前の地図を簡易表示中。「見学用の街を更新」で外観も公開できます。':
        '以前の地図を簡易表示中。フレンドが地図を更新すると実際の外観が見られます。'):'';
      $('tourNote').textContent=note;$('tourNote').hidden=!note;
      enterTour();
    }finally{button.textContent=original;}
  }
  function stopTour(){
    if(opening!==null){env.cancelAnimationFrame(opening);opening=null;}
    const previous=tour;tour=null;
    env.document.body.classList.remove('touring');
    dialog.classList.remove('is-touring');
    dialog.setAttribute('aria-labelledby','friendsTitle');
    $('townTour').hidden=true;
    previous?.close();
  }
  function showMap(message){
    stopTour();
    if(!visited||!dialog.open)return;
    $('friendVisit').hidden=false;
    draw(true);dialog.scrollTop=0;
    notice(message||'見学中。自分や相手の街は変更されないよ。');
    $('enterVisit3D').focus({preventScroll:true});
  }
  function mode(pan){
    tour?.pan(pan);
    $('tourPan').setAttribute('aria-pressed',String(pan));
    $('tourRotate').setAttribute('aria-pressed',String(!pan));
    $('tourHelp').textContent='ドラッグで'+(pan?'移動':'回転')+'・'+
      (env.matchMedia('(pointer:coarse)').matches?'ピンチ':'ホイール')+'でズーム';
  }
  function enterTour(){
    if(tour||opening!==null||!visited||!valid(token))return;
    const t=token,surface=$('tourSurface');
    $('friendVisit').hidden=true;$('townTour').hidden=false;
    $('tourLoading').hidden=false;
    env.document.body.classList.add('touring');
    dialog.classList.add('is-touring');
    dialog.setAttribute('aria-labelledby','tourName');
    dialog.scrollTop=0;
    const fallback=()=>showMap('3Dを表示できなかったので、地図を表示しています。');
    opening=env.requestAnimationFrame(()=>{
      opening=null;
      if(!valid(t)||!visited){stopTour();return;}
      try{
        tour=viewer.start(visited,surface,fallback);
        mode(true);$('tourLoading').hidden=true;
        surface.focus({preventScroll:true});
      }catch(e){fallback();}
    });
  }
  function leaveVisit(){
    stopTour();visited=null;$('friendMap').width=1;
    $('friendVisit').hidden=true;$('friendPanel').hidden=false;
    $('tourName').textContent=$('friendVisitTitle').textContent='';
    notice('フレンド一覧に戻ったよ。');
    dialog.scrollTop=listScroll;opener?.focus({preventScroll:true});opener=null;
  }
  $('openFriends').addEventListener('click',()=>{
    clean();
    current=session();
    if(!dialog.open)dialog.showModal();
    if(!current){notice('フレンド機能を使うには、アカウントにログインして自分の街を開いてね。');return;}
    notice('読み込み中…');void run(refresh);
  });
  dialog.addEventListener('close',()=>{if(!dialog.open)clean();});
  dialog.addEventListener('cancel',e=>{
    if(visited){e.preventDefault();leaveVisit();}
  });
  $('friendNameForm').addEventListener('submit',e=>{
    e.preventDefault();void run(async(f,t)=>{
      const name=$('friendAlias').value.trim();
      if(!name||name.length>24||name.includes('@'))throw Error('メールアドレスではなく、24文字以内の表示名を入力してね。');
      await f.rename(name);await refresh(f,t,'表示名を変更したよ。');
    });
  });
  $('friendRequestForm').addEventListener('submit',e=>{
    e.preventDefault();void run(async(f,t)=>{
      const code=$('friendCodeInput').value.replace(/[-\s]/g,'').toUpperCase();
      await f.request(code);
      if(valid(t))$('friendCodeInput').value='';
      await refresh(f,t,'フレンド申請を送ったよ。');
    });
  });
  $('copyFriendCode').addEventListener('click',async()=>{
    const code=$('myFriendCode').textContent,t=token;
    if(!code)return;
    try{await env.navigator.clipboard.writeText(code);if(valid(t))notice('コードをコピーしたよ。');}
    catch{if(valid(t))notice('表示されているコードを長押ししてコピーしてね。');}
  });
  $('refreshFriends').onclick=()=>void run(refresh);
  $('retryFriendCode').onclick=()=>void run(refresh);
  $('publishVisitTown').onclick=()=>void run(async(f,t)=>{
    if(!env.confirm('道路の種類と、建物の配置・外観を3D見学用にコピーして、承認済みのフレンドだけに見せる？ 所持品や学習記録は共有されないよ。'))return;
    await f.publish(townLayout());await refresh(f,t,'フレンドが街を見学できるようになったよ。');
  });
  $('unpublishVisitTown').onclick=()=>void run(async(f,t)=>{await f.hide();await refresh(f,t,'街を非公開にしたよ。');});
  $('previewVisitTown').onclick=()=>void run((api,t)=>loadVisit(api,t,api.uid,'',$('previewVisitTown')));
  $('leaveVisit').onclick=$('tourBack').onclick=leaveVisit;
  $('tourExit').onclick=()=>{leaveVisit();dialog.close();viewer.exit?.();};
  $('tourMap').onclick=()=>showMap();
  $('enterVisit3D').onclick=enterTour;
  $('tourIn').onclick=()=>tour?.zoom(.75);
  $('tourOut').onclick=()=>tour?.zoom(1/.75);
  $('tourFit').onclick=()=>tour?.fit();
  $('tourPan').onclick=()=>mode(true);
  $('tourRotate').onclick=()=>mode(false);
  $('friendZoom').oninput=()=>draw();
}
root.createTownFriendAPI=createTownFriendAPI;
root.setupTownFriends=setupTownFriends;
})(typeof window==='undefined'?globalThis:window);
