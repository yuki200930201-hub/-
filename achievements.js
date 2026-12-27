'use strict';
// Each condition reads a permanent town record. No second save, claim or wallet.
const TownAchievements=(()=>{
  const categories={study:'英語学習',town:'街づくり',combo:'総合'};
  const labels={
    solved:'クイズ正解数',streak:'最高連続正解',days:'正解した日数',review:'復習に成功した語数',
    mastered:'定着Lv.5の単語',reading:'長文正解（3級）',reading2:'長文正解（準2級）',
    reading4:'長文正解（2級）',reading5:'長文正解（準1級）',reading6:'長文正解（1級）',
    homes:'完成した住宅',roads:'道路のマス数',population:'人口',homeTypes:'住宅の種類',
    future:'完成した未来型住宅',topHomes:'Lv.5の住宅',plots:'拡張した区画',services:'インフラのカテゴリ',
    happy:'満足度100%時の人口',parks:'公園の種類',venues:'娯楽施設の種類',
    stores:'加工店舗の種類',craft:'店舗での生産回数',trade:'貿易での交換回数',
    both:'公園と娯楽が届く住宅',tax:'銀行で受け取った税収',topFacilities:'Lv.5のインフラ',level:'街のレベル'
  };
  const badges=[];
  function add(category,icon,name,targets){
    const goals=Object.entries(targets).map(([key,target])=>({key,target,label:labels[key]}));
    badges.push({category,icon,name,goals});
  }
  add('study','✏️','はじまりの一問',{solved:1});
  add('study','🎯','集中の達人',{streak:15});
  add('study','📆','学びの習慣',{days:14,solved:70});
  add('study','🔍','苦手を味方に',{review:30,mastered:10});
  add('study','📖','読書の楽しみ',{reading:3,reading2:3});
  add('study','🪶','長文の読み手',{reading4:5,reading5:5,reading6:5});
  add('study','📚','歩く単語帳',{mastered:250,review:150});
  add('study','🎓','英語の達人',{days:100,solved:5000,streak:30});

  add('town','🏡','わが家のある街',{homes:1,roads:1});
  add('town','🛣️','街道の設計士',{roads:75,plots:2});
  add('town','🚰','暮らしの支え手',{services:7,happy:50});
  add('town','🌳','緑の街づくり',{parks:5,both:8});
  add('town','🎡','休日の楽園',{parks:8,venues:12});
  add('town','🏭','ものづくりの都',{stores:6,craft:120});
  add('town','🌇','多彩な街並み',{homeTypes:5,topHomes:10});
  add('town','🏙️','未来の大都市',{population:2000,future:10,topFacilities:5});

  add('combo','🌱','新米市長',{solved:10,population:5});
  add('combo','🧭','学びの開拓者',{days:5,plots:1});
  add('combo','🛠️','努力の積み重ね',{review:20,craft:30});
  add('combo','🌼','笑顔の案内人',{streak:12,happy:100});
  add('combo','⛵','世界とつながる港',{reading4:3,trade:25});
  add('combo','🏦','知恵の財産',{mastered:100,tax:1000});
  add('combo','🌐','国際都市の市長',{reading6:10,future:5,level:40});
  add('combo','👑','名誉市長',{mastered:500,population:3000,happy:1000});

  function earned(best){
    return badges.filter(b=>b.goals.every(g=>(best[g.key]||0)>=g.target));
  }

  function createDialog(){
    const dialog=document.getElementById('achievementDialog');
    const list=document.getElementById('achievementList');
    const tabs=document.querySelectorAll('#achievementTabs button');
    const status=document.getElementById('achievementStatus');
    const number=n=>n.toLocaleString('ja-JP');
    let category='all',best,unlocked,fresh;
    function append(parent,tag,cls,text){
      const el=document.createElement(tag);
      el.className=cls;
      el.textContent=text;
      parent.append(el);
      return el;
    }
    function card(b){
      const done=unlocked.has(b);
      const item=document.createElement('article');
      item.className='badge-card '+b.category+(done?' earned':'');
      const heading=append(item,'div','badge-heading','');
      append(heading,'span','badge-medal',b.icon).setAttribute('aria-hidden','true');
      const title=append(heading,'div','badge-title','');
      const label=append(title,'small','',categories[b.category]+(done?'　✓ 獲得済み':'　未獲得'));
      if(fresh.has(b))append(label,'span','badge-new','新着');
      append(title,'h3','',b.name);
      for(const g of b.goals){
        const value=Math.min(g.target,best[g.key]||0);
        const line=append(item,'div','badge-goal','');
        append(line,'span','',g.label);
        append(line,'b','',(value===g.target?'✓ ':'')+number(value)+' / '+number(g.target));
        const bar=append(item,'progress','','');
        bar.max=g.target;
        bar.value=value;
        bar.setAttribute('aria-label',g.label);
      }
      return item;
    }
    function render(){
      for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.category===category));
      const pool=badges.filter(b=>category==='all'||b.category===category);
      const done=pool.filter(b=>unlocked.has(b)).sort((a,b)=>Number(fresh.has(b))-Number(fresh.has(a)));
      const remaining=pool.filter(b=>!unlocked.has(b));
      const visible=status.value==='earned'?done:status.value==='locked'?remaining:[...done,...remaining];
      document.getElementById('achievementSummary').textContent=(categories[category]||'全実績')+'　'+done.length+' / '+pool.length+' 獲得';
      list.replaceChildren(...visible.map(card));
      if(!visible.length)append(list,'p','badge-empty',remaining.length?'まだ獲得した実績はありません。':'このカテゴリの実績をすべて獲得しました！');
      list.scrollTop=0;
    }
    for(const tab of tabs)tab.addEventListener('click',()=>{category=tab.dataset.category;render();});
    status.addEventListener('change',render);
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
    });
    return function open(records,unseen=[]){
      if(dialog.open)return false;
      fresh=new Set(unseen);
      best=records;
      unlocked=new Set(earned(best));
      category='all';
      status.value='all';
      document.getElementById('achievementCount').textContent=unlocked.size+' / '+badges.length;
      const meter=document.getElementById('achievementMeter');
      meter.max=badges.length;meter.value=unlocked.size;
      document.getElementById('achievementPercent').textContent=Math.floor(100*unlocked.size/badges.length)+'%';
      render();
      dialog.showModal();
      return true;
    };
  }
  return {badges,earned,createDialog};
})();
