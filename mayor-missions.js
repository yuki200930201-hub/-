'use strict';
// Stable topic + stage IDs belong to a town, independent of buildings and UI order.
const MayorMissions = (() => {
  const rewards = {
    study:{coins:[0,2,5,10,20,40], materials:[0,2,3,5,8,12]},
    town:{coins:[0,1,2,4,8,15], materials:[0,1,2,3,5,8]}
  };
  const normal = [1, 2, 3, 4, 5], advanced = [2, 3, 3, 4, 5], expert = [3, 4, 4, 5, 5];
  const landBonus = {survey_map:1, land_deed:1, development_permit:1};
  const themes = [];
  function add(category, key, title, icon, goal, unit, targets, ranks=normal, material='iron', bonus='') {
    const {coins,materials}=rewards[category];
    const stages = targets.map((target, i) => {
      const stars = ranks[i];
      const reward = {coin:coins[stars], [material]:materials[stars]};
      if (bonus==='land' && i===4) Object.assign(reward, landBonus);
      if (bonus==='medals' && i>=3) reward.park_coin = i===3 ? 3 : 5;
      return {id:key+'-'+(i+1), target, stars, reward};
    });
    themes.push({category,key,title,icon,goal,unit,stages});
  }
  const study = (...args) => add('study',...args);
  const town = (...args) => add('town',...args);
  study('solved','クイズの名人','🎯','クイズで合計{}問正解する','問',[1,25,100,1000,5000]);
  study('streak','連続正解チャレンジ','🔥','{}問連続で正解する','問',[3,5,10,20,30]);
  study('review','復習の達人','🔁','異なる{}語の復習に成功する','語',[1,10,50,200,500]);
  study('days','学習の積み重ね','📅','1問以上正解した日を{}日にする','日',[1,3,7,30,100]);
  study('mastered','完全定着マスター','🏆','定着Lv.5の単語を{}語にする','語',[1,10,50,200,500],expert);
  for (let tier=1;tier<=5;tier++) {
    study('understand'+tier,'単語の理解 · ★'+tier,'📘','★'+tier+'で定着Lv.2以上を{}語にする','語',
      [5,25,100,200,380],tier>=4 ? advanced : normal);
    study('learn'+tier,'単語の習得 · ★'+tier,'📚','★'+tier+'で定着Lv.4以上を{}語にする','語',
      [1,10,50,100,200],advanced);
  }
  // Keep earned goals even if the optional reading question pack failed to load.
  const readingGrades={reading:'3級',reading2:'準2級',reading4:'2級',reading5:'準1級',reading6:'1級'};
  for (const [key,label] of Object.entries(readingGrades)) {
    study(key,'長文読解 · '+label,'📖',label+'目安の長文で{}問正解する','問',
      [1,2,3,5,10],key==='reading5'||key==='reading6' ? expert : advanced,'electronic_parts','land');
  }
  town('level','市長の歩み','🏅','街をLv.{}にする','',[2,8,15,30,62],normal,'iron','land');
  town('population','にぎやかな街','👥','人口を{}人にする','人',[5,50,250,1000,3000]);
  town('roads','道をつなごう','🛣️','道路を{}マス敷く','マス',[5,20,50,100,250]);
  town('plots','新しい土地へ','🗺️','土地を{}区画拡張する','区画',[1,3,5,10,20],advanced,'iron','land');
  town('homes','住宅街をつくろう','🏠','完成した住宅を{}棟にする','棟',[1,5,15,30,60]);
  town('homeTypes','多彩な暮らし','🏘️','住宅を{}種類そろえる','種類',[1,2,3,4,5]);
  town('topHomes','憧れの住まい','🏡','Lv.5の住宅を{}棟にする','棟',[1,3,5,10,20],advanced);
  town('future','未来都市','🏙️','完成した未来型住宅を{}棟にする','棟',[1,3,5,10,20],expert,'electronic_parts','land');
  town('services','暮らしを支える力','💧','インフラを{}カテゴリに広げる','カテゴリ',[1,2,4,6,7],normal,'wood');
  town('facilities','街のライフライン','⚡','インフラ施設を{}種類そろえる','種類',[2,5,10,16,25],normal,'wood');
  town('topFacilities','頼れるインフラ','🏥','Lv.5のインフラを{}棟にする','棟',[1,3,5,10,20],advanced,'wood');
  town('happy','笑顔あふれる街','😊','人口{}人以上で満足度100%にする','人',[5,50,100,500,1000],normal,'wood');
  town('parks','緑のオアシス','🌳','公園を{}種類そろえる','種類',[1,2,4,6,8],normal,'iron','medals');
  town('venues','遊びの街','🎡','娯楽施設を{}種類そろえる','種類',[1,3,5,8,12],normal,'iron','medals');
  town('both','遊びと緑のある暮らし','🌷','公園と娯楽の両方を{}棟に届ける','棟',[1,5,10,20,40]);
  town('bonus','魅力あふれる街','✨','街の施設ボーナスを＋{}点にする','点',[1,3,5,7,10],normal,'iron','medals');
  town('stores','商店街のにぎわい','🏪','加工店舗を{}種類そろえる','種類',[1,3,5,7,9],normal,'wood');
  town('craft','ものづくりの街','🛠️','加工店舗で{}回生産する','回',[1,10,50,100,300],normal,'wood');
  town('trade','貿易の達人','📦','貿易センターで{}回交換する','回',[1,5,15,30,75],advanced,'wood','medals');
  town('tax','豊かな財政','🪙','銀行で税収を合計{}コイン受け取る','枚',[1,25,100,500,2000],advanced,'wood');

  const limits = Object.fromEntries(themes.map(t=>[t.key,t.stages.at(-1).target]));
  const total = themes.reduce((n,t)=>n+t.stages.length,0);
  function best(m,key,value) {
    if (Object.hasOwn(limits,key) && Number.isFinite(value) && value>(m.best[key]||0))
      m.best[key]=Math.min(value,limits[key]);
  }
  function clean(saved) {
    const unique=(list,test)=>Array.isArray(list) ? [...new Set(list.filter(test))] : [];
    const streak=Number.isSafeInteger(saved?.streak) && saved.streak>0 ? Math.min(saved.streak,limits.streak) : 0;
    const m={best:{},streak,
      days:unique(saved?.days,d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0,limits.days),
      reviewed:unique(saved?.reviewed,n=>Number.isInteger(n)&&n>=1&&n<=1900).slice(0,limits.review),
      claimed:[]};
    const claimed=new Set(Array.isArray(saved?.claimed)?saved.claimed:[]);
    for (const {key,stages} of themes) {
      const value=saved?.best?.[key];
      if (key==='bonus'||Number.isSafeInteger(value)) best(m,key,value);
      for (const stage of stages) if (claimed.has(stage.id)) {
        m.claimed.push(stage.id);
        best(m,key,stage.target);
      }
    }
    best(m,'streak',streak);
    best(m,'days',m.days.length);
    best(m,'review',m.reviewed.length);
    return m;
  }
  // A known corrected mistake and a spaced promotion are two ways to credit the same word.
  function measureWords(m,mastery,wordsPerTier,corrected=[]) {
    const reviewed=new Set(m.reviewed);
    const understood=[0,0,0,0,0], learned=[0,0,0,0,0];
    let mastered=0;
    for (const n of corrected) if (n && reviewed.size<limits.review) reviewed.add(n);
    for (const number in mastery) {
      const [level]=mastery[number],i=Math.floor((number-1)/wordsPerTier);
      if (level>=2) understood[i]++;
      if (level>=3 && reviewed.size<limits.review) reviewed.add(Number(number));
      if (level>=4) learned[i]++;
      if (level===5) mastered++;
    }
    m.reviewed=[...reviewed];
    best(m,'review',reviewed.size);
    best(m,'mastered',mastered);
    for (let i=0;i<5;i++) {
      best(m,'understand'+(i+1),understood[i]);
      best(m,'learn'+(i+1),learned[i]);
    }
  }
  function recordAnswer(m,correct,readingKey,now=new Date()) {
    if (!correct) {m.streak=0;return;}
    m.streak=Math.min(limits.streak,m.streak+1);
    best(m,'streak',m.streak);
    if (readingKey) best(m,readingKey,(m.best[readingKey]||0)+1);
    const day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    if (m.days.length<limits.days&&!m.days.includes(day)) m.days.push(day);
    best(m,'days',m.days.length);
  }
  // Keep transaction counters replaceable so a rejected save can restore the old snapshot.
  function increment(m,key,amount=1) {
    const next={...m,best:{...m.best}};
    best(next,key,(m.best[key]||0)+amount);
    return next;
  }
  function measureTown(state,types,satisfaction,leisure) {
    const m=state.missions;
    const homeTypes=new Set(),services=new Set(),facilities=new Set(),parks=new Set(),venues=new Set(),stores=new Set();
    let roads=0,homes=0,topHomes=0,future=0,topFacilities=0,both=0,office=null;
    state.grid.forEach((cell,i)=>{
      if (!cell || cell.id==='occupied') return;
      const id=cell.id;
      if (id==='town_office') {office=i;return;}
      if (id==='road') {roads++;return;}
      const kind=types.get(id);
      if (!kind) return;
      if (kind.home && cell.residentialLevel!==0) {
        homeTypes.add(id);homes++;
        if (cell.residentialLevel===5) topHomes++;
        if (kind.future) future++;
      }
      if (kind.service) {
        services.add(kind.service);facilities.add(id);
        if (cell.infrastructureLevel===5) topFacilities++;
      }
      if (kind.park) parks.add(id);
      if (kind.venue) venues.add(id);
      if (kind.store) stores.add(id);
    });
    for (const h of leisure.byHome.values()) if (h.park>0 && h.entertainment>0) both++;
    const values={solved:state.solved,level:state.highestTownLevel,population:state.population,
      plots:state.land.bought.length,roads,homes,homeTypes:homeTypes.size,topHomes,future,
      services:services.size,facilities:facilities.size,topFacilities,
      happy:homes && satisfaction.totalDemand>0 && satisfaction.score===100 ? state.population : 0,
      parks:parks.size,venues:venues.size,both,bonus:leisure.total,stores:stores.size};
    for (const [key,value] of Object.entries(values)) best(m,key,value);
    return office;
  }
  function summary(m) {
    const claimed=new Set(m.claimed),pending=[];
    let done=0;
    const rows=themes.map(theme=>{
      const value=m.best[theme.key]||0;
      const count=theme.stages.filter(s=>value>=s.target).length;
      const ready=theme.stages.slice(0,count).filter(s=>!claimed.has(s.id));
      done+=count;pending.push(...ready);
      return {theme,value,count,ready};
    });
    return {rows,done,pending,claimed,total};
  }
  // Only the catalogue determines quantities. Never read reward amounts from HTML or a save.
  function collect(state,id,save) {
    const stages=summary(state.missions).pending.filter(s=>id==='all'||id===s.id);
    if (!stages.length) return {error:'受け取れる報酬がないよ。'};
    const gain={};
    for (const {reward} of stages) for (const [k,n] of Object.entries(reward)) gain[k]=(gain[k]||0)+n;
    const {coin,materials,exchange,missions}=state;
    const next={coin,materials:{...materials},exchange:{...exchange,land:{...exchange.land}},
      missions:{...missions,claimed:missions.claimed.concat(stages.map(s=>s.id))}};
    for (const [key,n] of Object.entries(gain)) {
      const wallet=key==='coin' ? next : key==='park_coin' ? next.exchange :
        Object.hasOwn(landBonus,key) ? next.exchange.land : next.materials;
      const k=key==='park_coin'?'park':key;
      if (!Number.isSafeInteger(wallet[k]+n)) return {error:'これ以上は持てないよ。'};
      wallet[k]+=n;
    }
    Object.assign(state,next);
    let saved=false;
    try {saved=save();}
    finally {if (!saved) Object.assign(state,{coin,materials,exchange,missions});}
    if (!saved) return {error:'保存できなかったので、報酬は未受取のままだよ。'};
    return {gain,count:stages.length};
  }
  return {themes,total,clean,recordAnswer,measureWords,measureTown,increment,summary,collect};
})();
