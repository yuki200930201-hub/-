(function(root){
'use strict';
const labels={
  post:['出品内容の確認','出品する','出品したよ。売上は「自分の出品」で受け取れるよ。'],
  buy:['購入内容の確認','購入する','購入して所持品に追加したよ。'],
  cancel:['取り下げの確認','取り下げる','出品を取り下げて品物を返したよ。'],
  collect:['売上の確認','受け取る','売上を受け取ったよ。']
};
const format=n=>n.toLocaleString('ja-JP');
function setupFriendTrade({market,town,cloud,active,developer}){
  const $=id=>document.getElementById(id);
  const dialog=$('friendTradeDialog'),launcher=$('openFriendMarket'),modes=dialog.querySelectorAll('[data-market-mode]');
  const panels={browse:$('marketBrowse'),post:$('marketPost'),mine:$('marketMine')};
  const form=panels.post,item=$('marketItem'),quantity=$('marketQuantity'),total=$('marketTotal');
  const own=$('marketOwnLots'),feed=$('marketFeed'),seller=$('marketSeller');
  const make=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  };
  let api=null,tab='browse',token=0,loading=false,committing=false,review=null;
  let peersLoaded=false,entry='browse';
  let friends=new Map(),mine=[],offers=[],queue=[],ownCursor=null;
  const valid=n=>n===token&&dialog.open&&active();
  const balance=()=>$('marketBalance').textContent='🪙 '+format(town().coin)+' コイン';
  const notice=(text='',error=false)=>{
    $('marketNotice').textContent=text;
    $('marketNotice').dataset.error=String(error);
  };
  function reset(){
    token++;api=null;loading=false;committing=false;review=null;friends.clear();peersLoaded=false;
    mine=[];offers=[];queue=[];ownCursor=null;
    feed.replaceChildren();own.replaceChildren();seller.replaceChildren();item.replaceChildren();
    $('marketCheckDetails').replaceChildren();
    for(const p of Object.values(panels))p.hidden=true;
    for(const id of ['marketHeader','marketBlocked','marketCheck'])$(id).hidden=true;
    $('marketClose').disabled=false;
    dialog.removeAttribute('aria-busy');
    quantity.value='1';total.value='';notice();
  }
  function blocked(message,account=false,retry=false){
    $('marketHeader').hidden=$('marketCheck').hidden=true;
    for(const p of Object.values(panels))p.hidden=true;
    notice(message,true);$('marketBlocked').hidden=false;
    $('marketAccount').hidden=!account;$('marketRetry').hidden=!retry;
  }
  function show(){
    dialog.scrollTop=0;
    $('marketHeader').hidden=!!review;
    $('marketCheck').hidden=!review;
    $('marketBlocked').hidden=true;
    for(const [key,panel] of Object.entries(panels))panel.hidden=!!review||tab!==key;
    for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.marketMode===tab));
    balance();
  }
  function lock(value){
    loading=value;
    dialog.setAttribute('aria-busy',String(value));
    for(const panel of [$('marketHeader'),...Object.values(panels),$('marketCheck')])panel.inert=value;
    $('marketClose').disabled=committing;
  }
  function problem(error,duringTrade=false){
    const code=error?.code;
    if(code==='trade-login'||code==='trade-invalid')return blocked(error.message,code==='trade-login',code!=='trade-login');
    if(code==='save-conflict')return blocked('別の端末で街が更新されたよ。アカウントで同期を確認してね。',true);
    if(code==='permission-denied'){
      if(duringTrade)return blocked('取引できなかったよ。売り切れ、取り下げ、フレンドの状態を確認してね。',false,true);
      if(developer())return blocked('フレンド貿易に接続できないよ。開発者用のFirestoreルールが公開済みか確認してね。',false,true);
      return blocked('フレンド貿易に接続できないよ。ログイン状態や貿易用の公開設定を確認してね。',true,true);
    }
    if(code==='trade-changed')return blocked(error.message,false,true);
    blocked(duringTrade?'取引結果を確認できなかったよ。再試行で一覧と残高を確認してね。':
      '出品を読み込めなかったよ。接続を確認してね。',false,true);
  }
  function product(lot,caption,sold=false){
    const info=market.items[lot.item];
    const wrap=make('div','market-product'),body=make('div');
    const icon=make('span','market-icon',info.emoji);
    icon.setAttribute('aria-hidden','true');
    const sub=make('small',null,caption);
    sub.dataset.sold=String(sold);
    body.append(make('strong',null,info.name+' ×'+lot.quantity),sub);
    wrap.append(icon,body);
    return wrap;
  }
  function draw(lots,container,isOwn){
    container.replaceChildren();
    const sorted=lots.slice().sort((a,b)=>Number(b.status==='sold')-Number(a.status==='sold')||
      b.createdAt.toMillis()-a.createdAt.toMillis());
    for(const lot of sorted){
      const sold=lot.status==='sold',kind=isOwn?(sold?'collect':'cancel'):'buy';
      const card=make('article','market-card'),action=make('div','market-purchase');
      const caption=isOwn?(sold?'売却済み・未受取':'出品中'):friends.get(lot.seller);
      const button=make('button','action'+(kind==='cancel'?' secondary':''),labels[kind][1]);
      button.type='button';card.dataset.sold=String(sold);
      if(!isOwn&&lot.total>town().coin){button.disabled=true;button.textContent='コイン不足';}
      button.setAttribute('aria-label',market.items[lot.item].name+' ×'+lot.quantity+'、合計'+lot.total+'コイン、'+button.textContent);
      button.addEventListener('click',()=>confirmOrder({...lot,kind}));
      action.append(make('span','market-total','合計 🪙 '+format(lot.total)),button);
      card.append(product(lot,caption,sold),action);container.append(card);
    }
    if(!lots.length){
      const empty=isOwn?'まだ出品はありません。\n「出品する」から品物を預けよう。':
        !friends.size?'フレンドがまだいないよ。\n「フレンド管理」から申請してね。':
        queue.length?'「さらに表示」でほかの出品を確認してね。':'購入できる出品はまだありません。';
      container.append(make('div','market-empty',empty));
    }
    if(isOwn){
      const sales=mine.filter(lot=>lot.status==='sold').length;
      $('marketSaleCount').hidden=!sales;
      $('marketSaleCount').textContent=String(sales)+(ownCursor&&sales===mine.length?'+':'');
      $('marketOwnMore').hidden=!ownCursor;
    }else $('marketMore').hidden=!queue.length;
  }
  function draft(){
    return {kind:'post',seller:api.uid,item:item.value,quantity:quantity.valueAsNumber,total:total.valueAsNumber};
  }
  function quote(){
    const line=$('marketQuote'),submit=$('marketReviewPost');
    submit.disabled=true;line.dataset.error='false';
    const good=market.items[item.value];
    if(!good){line.textContent='出品できる品物を手に入れてね。';return;}
    const owned=market.stock(town(),good);
    quantity.max=String(Math.min(owned,market.maxQuantity));
    try{
      if(!total.value&&quantity.validity.valid){
        line.textContent='所持 '+format(owned)+'個　／　出品できる数 '+quantity.max+'個まで';return;
      }
      const result=market.quote(town(),draft(),api.uid);
      line.textContent='所持 '+format(owned)+' → '+format(result.nextCount)+'個\n売上 '+format(total.valueAsNumber)+' コイン（手数料なし）';
      submit.disabled=false;
    }catch(e){line.dataset.error='true';line.textContent=e.message;}
  }
  function fillForm(){
    const selected=item.value;
    item.replaceChildren();
    const groups=new Map();
    for(const good of market.goods){
      const count=market.stock(town(),good);
      if(!count||good.level>town().level)continue;
      if(!groups.has(good.group)){
        const group=make('optgroup');group.label=good.group;
        item.append(group);groups.set(good.group,group);
      }
      const option=make('option',null,good.emoji+' '+good.name+' ×'+format(count));
      option.value=good.id;
      groups.get(good.group).append(option);
      if(selected===good.id)option.selected=true;
    }
    item.disabled=quantity.disabled=total.disabled=!item.value;quote();
  }
  async function readMine(n,append=false){
    const result=await api.page(api.uid,append?ownCursor:null);
    if(!valid(n))return;
    ownCursor=result.cursor;
    mine=append?mine.concat(result.lots):result.lots;
    draw(mine,own,true);
  }
  async function readFeed(n,append=false){
    if(!append){
      offers=[];
      queue=(seller.value?[seller.value]:[...friends.keys()]).map(uid=>({uid}));
    }
    // Limit fan-out on large friend lists. Every page remains reachable.
    const batch=queue.splice(0,8);
    const result=await Promise.allSettled(batch.map(({uid,cursor})=>api.page(uid,cursor)));
    if(!valid(n))return;
    let failed=false;
    result.forEach((r,index)=>{
      if(r.status==='rejected'){failed=true;return;}
      const {lots,cursor}=r.value;
      offers.push(...lots.filter(lot=>market.items[lot.item].level<=town().level));
      if(cursor)queue.push({uid:batch[index].uid,cursor});
    });
    draw(offers,feed,false);
    if(failed)notice('一部の出品を取得できなかったよ。一覧を更新してね。',true);
  }
  async function refresh(mode,part='all',message=''){
    if(loading||review||!api)return;
    const n=++token;
    lock(true);notice('出品を確認中…');
    try{
      if(part==='all'||(mode==='browse'&&!peersLoaded)){
        const [peers]=await Promise.all([api.friends(),readMine(n)]);
        if(!valid(n))return;
        peersLoaded=true;
        friends=new Map(peers.map(({uid,name})=>[uid,name]));
        const selected=seller.value,all=make('option',null,'全フレンド（'+friends.size+'人）');
        all.value='';seller.replaceChildren(all);
        for(const [uid,name] of friends){
          const option=make('option',null,name);option.value=uid;seller.append(option);
        }
        if(friends.has(selected))seller.value=selected;
      }
      if(!valid(n))return;
      notice(message||'出品を確認中…');
      if(mode==='browse')await readFeed(n,part==='more');
      if(mode==='mine'&&part!=='all')await readMine(n,part==='more');
      if(!valid(n))return;
      if(mode==='post')fillForm();
      if($('marketNotice').dataset.error!=='true')notice(message);
      tab=mode;show();
    }catch(e){
      if(!valid(n))return;
      if(message)blocked(message+' 一覧を更新できなかったので、再試行してね。',false,true);
      else problem(e);
    }
    finally{if(valid(n))lock(false);}
  }
  function confirmOrder(order){
    if(loading||review||!active())return;
    let change;
    try{change=market.quote(town(),order,api.uid);}
    catch(e){notice(e.message,true);return;}
    review=order;notice();
    const {kind}=order;
    const details=$('marketCheckDetails');
    $('marketCheckTitle').textContent=labels[kind][0];
    $('marketConfirm').textContent=labels[kind][1];
    details.replaceChildren(product(order,kind==='buy'?friends.get(order.seller):'自分の出品'));
    function line(label,text){
      const row=make('div','market-line');
      row.append(make('span',null,label),make('strong',null,text));details.append(row);
    }
    line(kind==='collect'?'受取総額':'合計','🪙 '+format(order.total)+' コイン');
    if(kind!=='collect')line('所持数',format(change.owned)+' → '+format(change.nextCount)+'個');
    if(change.nextCoin!==change.coin)line('コイン残高',format(change.coin)+' → '+format(change.nextCoin));
    const hint={post:'承認済みのフレンド全員に公開し、売れるまで品物を預かるよ。',
      buy:'表示の個数をまとめて購入するよ。',cancel:'品物をすべて手元に戻すよ。',collect:'手数料なしで全額を受け取れるよ。'};
    details.append(make('p','market-help',hint[kind]));
    show();$('marketBack').focus({preventScroll:true});
  }
  function back(){
    if(committing)return;
    review=null;notice();show();
  }
  async function commit(){
    if(!review||loading||committing||!active())return;
    const n=++token,order=review;
    committing=true;lock(true);notice('取引を保存中…');
    try{
      await api.commit(order);
    }catch(e){
      if(valid(n)){committing=false;lock(false);review=null;problem(e,true);}
      return;
    }
    if(!valid(n))return;
    committing=false;lock(false);review=null;
    const message=labels[order.kind][2];
    if(order.kind==='post'){quantity.value='1';total.value='';}
    await refresh(order.kind==='buy'?'browse':'mine','list',message);
  }
  function open(mode='browse'){
    if(!active()||committing)return;
    reset();entry=mode;
    if(!dialog.open)dialog.showModal();
    $('marketDeveloperNote').hidden=!developer();
    if(!cloud)return blocked('アカウントに接続できないよ。もう一度読み込んでね。',false,true);
    try{api=cloud.marketSession();}
    catch(e){problem(e);return;}
    void refresh(mode,mode==='mine'?'list':'all');
  }
  function leave(callback){
    if(committing)return;
    dialog.close();$('tradeDialog').close();callback();
  }
  launcher.hidden=false;
  launcher.addEventListener('click',()=>open());
  $('marketRetry').onclick=()=>open(entry);
  $('marketClose').onclick=()=>dialog.close();
  $('marketAccount').onclick=()=>leave(()=>cloud.openAccount());
  $('marketFriends').onclick=()=>leave(()=>$('openFriends').click());
  dialog.oncancel=e=>{if(committing||review){e.preventDefault();back();}};
  dialog.addEventListener('close',()=>{if(!dialog.open)reset();});
  $('tradeDialog').addEventListener('close',()=>{if(!$('tradeDialog').open&&dialog.open)dialog.close();});
  for(const b of modes)b.onclick=()=>void refresh(b.dataset.marketMode,'list');
  $('marketRefresh').onclick=()=>void refresh(tab);
  $('marketMore').onclick=()=>void refresh('browse','more');
  $('marketOwnMore').onclick=()=>void refresh('mine','more');
  seller.onchange=()=>void refresh('browse','list');
  item.onchange=()=>{quantity.value='1';total.value='';quote();};
  quantity.oninput=total.oninput=quote;
  form.onsubmit=e=>{e.preventDefault();confirmOrder(draft());};
  $('marketBack').onclick=back;
  $('marketConfirm').onclick=()=>void commit();
  return {openMine:()=>open('mine')};
}
root.setupFriendTrade=setupFriendTrade;
})(globalThis);
