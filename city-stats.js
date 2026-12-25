'use strict';
const CityStats=(()=>{
  const limit=60;
  const metrics={
    population:['人口','人','#167397','人口が変わるたびに記録'],
    happiness:['住民満足度','%','#138365','施設ボーナスを除いた満足度が変わるたびに記録'],
    receipts:['税収',' コイン','#aa6310','銀行で受け取った金額を受取ごとに記録']
  };
  function clean(raw){
    const history={};
    for(const key of Object.keys(metrics)){
      const entries=Array.isArray(raw?.[key])?raw[key]:[];
      history[key]=entries.slice(-limit).filter(pair=>Array.isArray(pair)&&pair.length===2&&
        Number.isSafeInteger(pair[0])&&pair[0]>=0&&pair[0]<=8640000000000000&&
        Number.isSafeInteger(pair[1])&&pair[1]>=(key==='receipts'?1:0)&&
        (key!=='happiness'||pair[1]<=100));
    }
    return history;
  }
  function record(history,population,score,now){
    for(const [key,value] of [['population',population],['happiness',score]]){
      const list=history[key];
      if(list.at(-1)?.[1]===value)continue;
      list.push([now,value]);
      if(list.length>limit)list.shift();
    }
  }
  // Use a new array so a rejected bank transaction can restore its entire history.
  function receipt(history,amount,now){
    return {...history,receipts:[...history.receipts,[now,amount]].slice(-limit)};
  }
  const number=n=>n.toLocaleString('ja-JP');
  const date=t=>new Date(t).toLocaleString('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  function chart(key,values,selected){
    const bars=key==='receipts',max=key==='happiness'?100:Math.max(1,...values);
    const step=308/(bars?values.length:Math.max(1,values.length-1));
    const x=i=>6+(values.length===1?154:(i+(bars ? .5 : 0))*step);
    const y=v=>126-118*v/max;
    const points=values.map((v,i)=>x(i)+','+y(v)).join(' ');
    const grid=[8,67,126].map(y=>'<path d="M0 '+y+'h320" stroke="#dbe5ed"/>').join('');
    const area=bars||values.length<2?'':'<polygon points="'+x(0)+',126 '+points+' '+x(values.length-1)+',126" opacity=".11"/>'+
      '<polyline points="'+points+'" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" fill="none"/>';
    const marks=values.map((v,i)=>{
      const w=Math.min(30,step*.72);
      if(bars)return '<rect x="'+(x(i)-w/2)+'" y="'+y(v)+'" width="'+w+'" height="'+(126-y(v))+'" rx="2" opacity="'+(selected===i?1:.45)+'"/>';
      return '<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(i===selected?4.5:values.length>30?1.4:2.3)+'" stroke="white" stroke-width="'+(i===selected?1.5:0)+'"/>';
    }).join('');
    return '<div class="city-axis"><span>'+number(max)+'</span><span>0</span></div>'+
      '<svg aria-hidden="true" viewBox="0 0 320 134" fill="currentColor">'+grid+area+
      '<path stroke="currentColor" stroke-dasharray="3 3" opacity=".6" d="M'+x(selected)+' 6V126"/>'+marks+'</svg>';
  }
  function supplyRows(supply){
    return supply.rows.map(row=>{
      const active=row.unlocked&&supply.totalDemand>0;
      const percent=active?row.rate*100:0;
      const label=!row.unlocked?'Lv.'+row.unlockLevel+'で解放':!active?'需要なし':
        number(row.servedDemand)+' / '+number(supply.totalDemand)+'　'+number(Math.min(row.rate<1?99.9:100,Math.round(percent*10)/10))+'%';
      return '<div class="city-service"><span>'+row.emoji+' '+row.name+'</span><b>'+label+
        '</b><div><i style="width:'+percent+'%"></i></div></div>';
    }).join('');
  }
  function bind(){
    const get=id=>document.getElementById(id);
    const dialog=get('cityStats'),panel=get('cityPanel'),tabs=document.querySelectorAll('#cityTabs button');
    const range=get('cityRange'),cursor=get('cityCursor');
    let key,history,supply,entries;
    function draw(){
      const i=Number(cursor.value),[time,value]=entries[i];
      get('cityChart').innerHTML=chart(key,entries.map(p=>p[1]),i);
      const text=date(time)+'　'+number(value)+metrics[key][1];
      get('cityPoint').textContent=text;
      cursor.setAttribute('aria-valuetext',text);
    }
    function show(next){
      key=next;
      for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.metric===key));
      panel.scrollTop=0;
      const infra=key==='infra';
      range.hidden=infra;
      get('cityServices').hidden=!infra;
      get('cityHistory').hidden=infra;
      if(infra){
        get('cityBars').innerHTML=supplyRows(supply);
        return;
      }
      const [name,unit,color,note]=metrics[key];
      entries=history[key].slice(-Number(range.value));
      panel.style.color=color;
      get('cityPlot').hidden=!entries.length;
      get('cityNote').textContent=entries.length?note+'（最新'+entries.length+'件）':'銀行で税収を受け取ると、ここに履歴が表示されます。';
      const latest=entries.at(-1)?.[1]??0;
      const sum=entries.reduce((total,p)=>total+p[1],0);
      get('cityValue').textContent=key==='receipts'?'表示分の受取合計　'+number(sum)+unit:'現在の'+name+'　'+number(latest)+unit;
      if(!entries.length)return;
      cursor.max=entries.length-1;cursor.value=entries.length-1;
      cursor.disabled=entries.length===1;
      get('cityHint').textContent=entries.length===1?'次の記録から推移を比較できます。':'左から記録順。スライダーで日時と数値を確認できます。';
      draw();
    }
    for(const tab of tabs)tab.addEventListener('click',()=>show(tab.dataset.metric));
    range.addEventListener('change',()=>show(key));
    cursor.addEventListener('input',draw);
    return (records,current)=>{
      history=records;supply=current;range.value='30';
      show('population');dialog.showModal();
    };
  }
  return {clean,record,receipt,chart,supplyRows,bind};
})();
