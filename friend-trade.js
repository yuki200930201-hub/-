// One listing is one lot. Private stock and coin balances stay on the owner's save.
(function(root){
'use strict';
const amount=n=>Number.isSafeInteger(n)&&n>=0;
const lotId=id=>typeof id==='string'&&/^[A-Za-z0-9]{20}$/.test(id);
function tradeError(message,code='trade-invalid'){
  return Object.assign(new Error(message),{code});
}
function create({materials,land,unlock,center,maxQuantity,levelOf=town=>town.highestTownLevel}){
  const items=Object.create(null);
  for(const [id,item] of Object.entries(materials)){
    if(item.legacy)continue;
    const group=item.facility==='factory'?'基本素材':item.facility==='high_tech_factory'?'専用建材':
      item.facility==='housing_tokens'?'住宅強化':'加工品';
    items[id]={id,name:item.name,emoji:item.emoji,level:unlock(id),group};
  }
  for(const [id,name] of Object.entries(land)){
    items[id]={id,name,emoji:'🗺️',level:unlock(id),group:'土地拡張',land:true};
  }
  const goods=Object.values(items);
  function stock(town,item){
    return (item.land?town.exchange?.land?.[item.id]:town.materials?.[item.id])??0;
  }
  // Firestore rules cannot inspect the gzip blob. Include the same balances
  // as typed fields on the private save and check both copies on load.
  function balances(town){
    return {
      level:levelOf(town),
      center:town.grid.some(cell=>cell?.id===center.id),
      coin:town.coin,
      stock:Object.fromEntries(goods.map(item=>[item.id,stock(town,item)]))
    };
  }
  function matches(town,ledger){
    if(!ledger)return false;
    const value=balances(town);
    return ledger.level===value.level&&ledger.center===value.center&&ledger.coin===value.coin&&
      goods.every(({id})=>ledger.stock?.[id]===value.stock[id]);
  }
  function validLot(lot){
    return lot&&typeof lot.item==='string'&&!!items[lot.item]&&
      Number.isSafeInteger(lot.quantity)&&lot.quantity>=1&&lot.quantity<=maxQuantity&&
      amount(lot.total)&&lot.total>0;
  }
  function quote(town,order,uid){
    const {kind,item:id,quantity,total,seller}=order;
    const item=items[id],own=uid===seller;
    if(!uid||!seller||!['post','buy','collect','cancel'].includes(kind)||own===(kind==='buy'))
      throw tradeError('取引する相手を確認してね。');
    const level=levelOf(town);
    if(!amount(level)||level<center.unlockLevel||
      !town.grid.some(cell=>cell?.id===center.id))throw tradeError('貿易センターが必要だよ。');
    if(!item||item.level>level)throw tradeError('まだ解放されていない品物だよ。');
    if(!validLot(order))throw tradeError('個数は1〜'+maxQuantity+'個、希望総額は1コイン以上の整数で入力してね。');
    const owned=stock(town,item),coin=town.coin;
    const nextCount=owned+(kind==='post'?-quantity:kind==='collect'?0:quantity);
    const nextCoin=coin+(kind==='buy'?-total:kind==='collect'?total:0);
    if(nextCount<0)throw tradeError('所持数が足りないよ。');
    if(nextCoin<0)throw tradeError('コインが足りないよ。');
    if(!amount(owned)||!amount(coin)||!amount(nextCount)||!amount(nextCoin)||
      (kind==='post'&&!amount(coin+total)))throw tradeError('受け取り後の所持数が上限を超えるよ。');
    return {item,owned,coin,nextCount,nextCoin};
  }
  function apply(town,change){
    const {item,nextCoin,nextCount}=change;
    if(item.land)town.exchange.land[item.id]=nextCount;
    else town.materials[item.id]=nextCount;
    town.coin=nextCoin;
    // The portable snapshot retains the old wood alias for earlier clients.
    if(item.id==='wood'&&Object.hasOwn(town,'wood'))town.wood=nextCount;
  }
  function connect(fire,db){
    const collection=uid=>fire.collection(db,'friendMarkets',uid,'listings');
    // Only the seller's own outstanding sales. A successful collection deletes
    // the listing, so the next result keeps the marker up until the last sale.
    function watchSales(uid,notify,fail){
      const q=fire.query(collection(uid),fire.where('status','==','sold'),fire.limit(1));
      return fire.onSnapshot(q,{includeMetadataChanges:true},snapshot=>{
        if(snapshot.metadata.hasPendingWrites)return;
        const doc=snapshot.docs[0];
        notify(!snapshot.metadata.fromCache&&!!doc&&lotId(doc.id)&&validLot(doc.data()));
      },fail);
    }
    async function page(uid,seller,cursor){
      const filters=[];
      if(uid!==seller)filters.push(fire.where('status','==','open'));
      else filters.push(fire.orderBy('status','desc')); // Show unclaimed sales before open lots.
      if(cursor)filters.push(fire.startAfter(cursor));
      const size=24;
      const result=await fire.getDocsFromServer(fire.query(collection(seller),...filters,fire.limit(size)));
      const lots=[];
      for(const doc of result.docs){
        const data=doc.data();
        if(!lotId(doc.id)||!validLot(data)||!['open','sold'].includes(data.status))continue;
        lots.push({id:doc.id,seller,item:data.item,quantity:data.quantity,total:data.total,status:data.status,
          createdAt:data.createdAt});
      }
      return {lots,cursor:result.size===size?result.docs.at(-1):null};
    }
    function prepare(uid,order){
      const {kind,seller}=order;
      if(kind!=='post'&&!lotId(order.id))throw tradeError('出品を選び直してね。');
      const ref=kind==='post'?fire.doc(collection(uid)):fire.doc(collection(seller),order.id);
      const action={kind,seller,id:ref.id};
      // This runs inside the same retryable transaction as the private save.
      // Do not change the game or show a success message from this callback.
      async function stage(tx){
        const snap=await tx.get(ref);
        if(kind==='post'){
          if(snap.exists())throw tradeError('同じ出品があるよ。一覧を更新してね。');
          const {item,quantity,total}=order;
          tx.set(ref,{item,quantity,total,status:'open',createdAt:fire.serverTimestamp()});
          return;
        }
        const data=snap.data();
        if(!data||data.status!==(kind==='collect'?'sold':'open')||
          data.item!==order.item||data.quantity!==order.quantity||data.total!==order.total||
          !data.createdAt?.isEqual(order.createdAt)){
          throw tradeError('出品内容が変わったよ。一覧を更新してね。','trade-changed');
        }
        if(kind==='buy')tx.update(ref,{status:'sold'});
        else if(kind==='collect'||kind==='cancel')tx.delete(ref);
        else throw tradeError('操作を選び直してね。');
      }
      return {action,stage};
    }
    return {page,prepare,watchSales};
  }
  return {items,goods,maxQuantity,stock,balances,matches,quote,apply,connect};
}
root.TownFriendTrade={create,tradeError};
})(globalThis);
