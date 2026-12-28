(function(){
'use strict';
const MAP_COLS=288,MAP_ROWS=144,TOTAL=MAP_COLS*MAP_ROWS,CELL_SPACING=.55,CELL_SIZE=.53;
const OLD_MAP_SIZE=72,PREVIOUS_MAP_SIZE=144;
const MAP_EDGE_X=MAP_COLS*CELL_SPACING/2,MAP_EDGE_Z=MAP_ROWS*CELL_SPACING/2;
const MAP_OFFSET_X=MAP_EDGE_X-CELL_SPACING/2,MAP_OFFSET_Z=MAP_EDGE_Z-CELL_SPACING/2;
const SAVE_KEYS=['english-town-3d-save-v7','english-town-3d-save-v6','english-town-3d-save-v5','english-town-3d-save-v4','english-town-3d-save-v3','english-town-3d-save-v2'];
const [KEY]=SAVE_KEYS;
const landMap=LAND_EXPANSION.create(MAP_COLS,MAP_ROWS);
let landOverlay=null,landBoundary=null;
const DEFAULT_TOWN_NAME='English Town 3D';
const NEW_TOWN_STARTER_GUIDE='active';
const COMPLETED_STARTER_GUIDE='complete-with-infrastructure';
// The older layouts keep their previous placement within the central 72×72 area.
const PREVIOUS_LAYOUTS=new Map([
[PREVIOUS_MAP_SIZE**2,{size:PREVIOUS_MAP_SIZE,scale:1,offset:0}],
[OLD_MAP_SIZE*OLD_MAP_SIZE,{size:OLD_MAP_SIZE,scale:1,offset:0}],
[36*36,{size:36,scale:1,offset:18}],
[18*18,{size:18,scale:2,offset:0}],
[9*9,{size:9,scale:4,offset:0}],
[5*5,{size:5,scale:4,offset:8}]
]);
const FUTURE_UPGRADE_ITEM={future_home:'smart_core',eco_tower:'eco_module',mega_tower:'structure_unit'};
const HOUSING_TOKENS=Object.fromEntries(Object.entries(TRADE_EXCHANGE.housing).map(([id,name])=>[id,{name,emoji:'🔷',level:0,facility:'housing_tokens'}]));
const PRODUCTION_CATALOG={...PRODUCTION_ITEMS,...HIGH_TECH_ITEMS};
const HIGH_TECH_BY_HOUSING=Object.fromEntries(Object.entries(HIGH_TECH_ITEMS).map(([id,item])=>[item.housing,id]));
const MATERIALS={...PRODUCTION_CATALOG,...HOUSING_TOKENS,stone:{name:'石材（旧資材）',emoji:'🪨',level:Infinity,legacy:true}};
const RECIPES=PRODUCTION_RECIPES;
const STORE_BY_ID=new Map(PRODUCTION_STORES.map(store=>[store.id,store]));
const PRODUCTION_FACILITIES=new Set(['factory',HIGH_TECH_FACTORY.id,...STORE_BY_ID.keys()]);
const INDUSTRY_BUILD_LIMIT=1;
function initialMaterials(){return Object.fromEntries(Object.keys(MATERIALS).map(k=>[k,k==='iron'?4:0]));}
// 各行は [現在の街Lv.の下限, 次のLv.までに増やす人口]。高い順に判定する。
const TOWN_POPULATION_STEPS=[
  [45,160],[40,140],[35,120],[30,100],
  [25,80],[20,65],[15,55],[12,45],[8,35],[5,25],[2,15],[1,5]
];
function populationForNextLevel(level,curveStart=1){
  // 旧セーブで既に通過した区間だけは以前の必要人口を維持する。
  if(level<curveStart)return level===1?5:15+Math.floor((level-1)/5)*5;
  if(level>=50)return 200+Math.floor((level-50)/5)*25;
  return TOWN_POPULATION_STEPS.find(([from])=>level>=from)[1];
}
function townLevel(population,curveStart=1){
  let level=1,remaining=Number.isFinite(population)?Math.max(0,population):0;
  while(level<TOTAL){
    const required=populationForNextLevel(level,curveStart);
    if(remaining<required)break;
    remaining-=required;
    level++;
  }
  return level;
}
function validTownLevel(level){
  return Number.isSafeInteger(level)&&level>=1&&level<=TOTAL;
}
function reachedTownLevel(population,savedHighest,curveStart=1){
  const previous=validTownLevel(savedHighest)?savedHighest:1;
  return Math.max(previous,townLevel(population,curveStart));
}
function restoreTownLevel(saved){
  // Fix the transition once per town. Demolition still requires replacing the
  // lost population, and reloads never move the transition forward.
  const start=saved.populationCurveStart;
  if(start===undefined){
    state.populationCurveStart=reachedTownLevel(state.population,saved.highestTownLevel,TOTAL);
  }else{
    state.populationCurveStart=validTownLevel(start)&&validTownLevel(saved.highestTownLevel)&&start<=saved.highestTownLevel?start:1;
  }
  state.highestTownLevel=reachedTownLevel(state.population,saved.highestTownLevel,state.populationCurveStart);
  state.level=state.highestTownLevel;
}
function levelThreshold(level,curveStart=1){
  let population=0;
  for(let current=1;current<level;current++)population+=populationForNextLevel(current,curveStart);
  return population;
}
// インフラ施設の解放レベル。施設ごとの数値を変更すると建築・表示・満足度に反映される。
const INFRA_UNLOCK_LEVELS={
water_tower:2,water_tank:6,pumping_station:15,
small_sewer_pipe:8,sewer_pipe:13,large_sewage_plant:23,
garbage_site:14,incinerator:19,recycling_plant:29,
koban:12,police_station:17,police_hq:27,
small_fire_station:5,fire_station:10,central_fire_station:20,
clinic:16,hospital:21,university_hospital:31,
wind_plant:2,coal_plant:4,large_wind_plant:7,solar_plant:10,oil_plant:14,nuclear_plant:22,fusion_plant:35
};
// カテゴリ全体の解放下限。施設固有のLv.が高い場合はそちらを優先する。
const INFRA_CATEGORY_UNLOCK_LEVELS={
waterCapacity:2,powerCapacity:2,fireCapacity:5,sewageCapacity:8,
policeCapacity:12,garbageCapacity:14,healthCapacity:16
};
const INFRA_CATEGORY_CAPACITY={
'水道':'waterCapacity','発電':'powerCapacity','警察':'policeCapacity','下水':'sewageCapacity',
'医療':'healthCapacity','消防':'fireCapacity','ゴミ処理':'garbageCapacity'
};
const BUILDINGS=[
...TownLeisure.sites,
{id:'house',name:'家',emoji:'🏠',wood:2,coin:0,pop:5,serviceDemand:10,cols:2,rows:2},
{id:'tower',name:'ビル',emoji:'🏢',wood:5,coin:4,pop:25,serviceDemand:30,cols:2,rows:2},
{id:'future_home',name:'スマートハウス',emoji:'🌐',pop:100,serviceDemand:110,cols:3,rows:3},
{id:'eco_tower',name:'エコタワー',emoji:'🌿',pop:140,serviceDemand:100,cols:3,rows:3},
{id:'mega_tower',name:'メガタワー',emoji:'🏙️',pop:200,serviceDemand:200,cols:3,rows:3},
{id:'factory',name:'工場',emoji:'🏭',wood:0,coin:0,pop:0,cols:2,rows:2,maxCount:INDUSTRY_BUILD_LIMIT},
{...HIGH_TECH_FACTORY,wood:0,coin:0,pop:0,cols:3,rows:3,maxCount:INDUSTRY_BUILD_LIMIT},
...PRODUCTION_STORES.map(({id,name,emoji,unlockLevel})=>({id,name,emoji,unlockLevel,wood:0,coin:0,pop:0,cols:2,rows:2,maxCount:INDUSTRY_BUILD_LIMIT})),
{id:'police_hq',name:'警察本部',emoji:'🏢',wood:8,coin:15,upgradeBase:8,pop:0,cols:3,rows:3,coverage:24,coverageRank:3,coverageType:'police',policeCapacity:500},
{id:'police_station',name:'警察署',emoji:'🚔',wood:5,coin:7,upgradeBase:4,pop:0,cols:2,rows:2,coverage:16,coverageRank:2,coverageType:'police',policeCapacity:220},
{id:'koban',name:'交番',emoji:'🚨',wood:2,coin:3,upgradeBase:2,pop:0,cols:1,rows:1,coverage:8,coverageRank:1,coverageType:'police',policeCapacity:100},
{id:'clinic',name:'診療所',emoji:'🩺',wood:2,coin:3,upgradeBase:2,pop:0,cols:2,rows:2,coverage:8,coverageRank:1,coverageType:'health',healthCapacity:100},
{id:'hospital',name:'病院',emoji:'🏥',wood:5,coin:7,upgradeBase:5,pop:0,cols:3,rows:3,coverage:16,coverageRank:2,coverageType:'health',healthCapacity:220},
{id:'university_hospital',name:'大学病院',emoji:'🏨',wood:8,coin:15,upgradeBase:8,pop:0,cols:4,rows:4,coverage:24,coverageRank:3,coverageType:'health',healthCapacity:500},
{id:'water_tower',name:'貯水塔',emoji:'🗼',wood:4,coin:3,upgradeBase:3,pop:0,cols:2,rows:2,waterCapacity:100},
{id:'water_tank',name:'貯水槽',emoji:'🛢️',wood:6,coin:7,upgradeBase:5,pop:0,cols:3,rows:3,waterCapacity:220},
{id:'pumping_station',name:'ポンプ場',emoji:'🚰',wood:8,coin:15,upgradeBase:7,pop:0,cols:4,rows:4,waterCapacity:500},
{id:'garbage_site',name:'ゴミ集積所',emoji:'🗑️',wood:3,coin:3,upgradeBase:2,pop:0,cols:2,rows:2,garbageCapacity:100},
{id:'incinerator',name:'ゴミ焼却場',emoji:'♨️',wood:7,coin:7,upgradeBase:6,pop:0,cols:3,rows:3,garbageCapacity:220},
{id:'recycling_plant',name:'リサイクル工場',emoji:'♻️',wood:11,coin:15,upgradeBase:10,pop:0,cols:4,rows:4,garbageCapacity:500},
{id:'small_sewer_pipe',name:'小型下水パイプ',emoji:'🟤',wood:3,coin:3,upgradeBase:2,pop:0,cols:2,rows:2,sewageCapacity:100},
{id:'sewer_pipe',name:'下水パイプ',emoji:'🟫',wood:6,coin:7,upgradeBase:5,pop:0,cols:3,rows:3,sewageCapacity:220},
{id:'large_sewage_plant',name:'大型下水処理施設',emoji:'🏭',wood:10,coin:15,upgradeBase:9,pop:0,cols:4,rows:4,sewageCapacity:500},
{id:'small_fire_station',name:'小さな消防署',emoji:'🚒',wood:2,coin:3,upgradeBase:2,pop:0,cols:2,rows:2,coverage:8,coverageRank:1,coverageType:'fire',fireCapacity:100},
{id:'fire_station',name:'消防署',emoji:'🚒',wood:5,coin:7,upgradeBase:4,pop:0,cols:3,rows:3,coverage:16,coverageRank:2,coverageType:'fire',fireCapacity:220},
{id:'central_fire_station',name:'中央消防署',emoji:'🚒',wood:8,coin:15,upgradeBase:8,pop:0,cols:4,rows:4,coverage:24,coverageRank:3,coverageType:'fire',fireCapacity:500},
{id:'wind_plant',name:'風力発電所',emoji:'🌬️',wood:4,coin:4,upgradeBase:4,pop:0,cols:2,rows:2,powerCapacity:40},
{id:'coal_plant',name:'石炭発電所',emoji:'🏭',wood:6,coin:6,upgradeBase:6,pop:0,cols:3,rows:3,powerCapacity:70},
{id:'large_wind_plant',name:'大型風力発電所',emoji:'🌪️',wood:7,coin:8,upgradeBase:7,pop:0,cols:3,rows:3,powerCapacity:100},
{id:'solar_plant',name:'太陽光発電所',emoji:'☀️',wood:6,coin:10,upgradeBase:5,pop:0,cols:3,rows:3,powerCapacity:140},
{id:'oil_plant',name:'石油発電所',emoji:'🛢️',wood:8,coin:13,upgradeBase:8,pop:0,cols:3,rows:3,powerCapacity:200},
{id:'nuclear_plant',name:'原子力発電所',emoji:'⚛️',wood:12,coin:19,upgradeBase:12,pop:0,cols:4,rows:4,powerCapacity:320},
{id:'fusion_plant',name:'核融合発電所',emoji:'✨',wood:16,coin:26,upgradeBase:16,pop:0,cols:4,rows:4,powerCapacity:500},
{id:'town_office',name:'町役場',emoji:'🏛️',wood:0,coin:0,pop:0,cols:3,rows:3,maxCount:1,unlockLevel:2},
{id:'city_hall',name:'市役所',emoji:'🏢',wood:0,coin:0,pop:0,cols:3,rows:3,maxCount:1,unlockLevel:15},
{id:'mayor_residence',name:'市長の邸宅',emoji:'🏡',wood:0,coin:0,pop:0,cols:3,rows:3,maxCount:1,unlockLevel:10},
{id:'storage_center',name:'貯蔵センター',emoji:'🏬',wood:0,coin:0,pop:0,cols:4,rows:3,maxCount:1,unlockLevel:3},
{id:'bank',name:'銀行',emoji:'🏦',wood:0,coin:0,pop:0,cols:3,rows:3,maxCount:1,unlockLevel:5},
{id:'trade_center',name:'貿易センター',emoji:'📦',wood:0,coin:0,pop:0,cols:3,rows:3,maxCount:1,unlockLevel:8}
];
const ROAD={id:'road',name:'道路',emoji:'🛣️',wood:0,coin:0,pop:0};
const BUILDING_CATEGORIES=[
{name:'住宅',emoji:'🏠',ids:['house','tower','future_home','eco_tower','mega_tower']},
...TownLeisure.categories,
{name:'警察',emoji:'🚓',ids:['police_hq','police_station','koban']},
{name:'医療',emoji:'🏥',ids:['clinic','hospital','university_hospital']},
{name:'消防',emoji:'🚒',ids:['small_fire_station','fire_station','central_fire_station']},
{name:'水道',emoji:'💧',ids:['water_tower','water_tank','pumping_station']},
{name:'ゴミ処理',emoji:'🗑️',ids:['garbage_site','incinerator','recycling_plant']},
{name:'下水',emoji:'🚰',ids:['small_sewer_pipe','sewer_pipe','large_sewage_plant']},
{name:'発電',emoji:'⚡',ids:['wind_plant','coal_plant','large_wind_plant','solar_plant','oil_plant','nuclear_plant','fusion_plant']},
{name:'産業',emoji:'🏭',ids:[...PRODUCTION_FACILITIES]},
{name:'行政',emoji:'🏛️',ids:['town_office','city_hall','mayor_residence','storage_center','bank','trade_center']},
{name:'道路',emoji:'🛣️',ids:['road']},
{name:'ツール',emoji:'🧰',ids:['bulldozer','move']}
];
const RESIDENTIAL_LEVELS={
future_home:[
{playerLevel:30,materialCount:12},
{playerLevel:33,materialCount:18,pop:130,serviceDemand:140},
{playerLevel:36,materialCount:25,pop:160,serviceDemand:170},
{playerLevel:39,materialCount:32,pop:200,serviceDemand:210},
{playerLevel:42,materialCount:40,pop:240,serviceDemand:250}
],
eco_tower:[
{playerLevel:40,materialCount:16},
{playerLevel:43,materialCount:24,pop:180,serviceDemand:125},
{playerLevel:46,materialCount:32,pop:220,serviceDemand:150},
{playerLevel:49,materialCount:40,pop:260,serviceDemand:175},
{playerLevel:52,materialCount:50,pop:300,serviceDemand:200}
],
mega_tower:[
{playerLevel:50,materialCount:20},
{playerLevel:53,materialCount:30,pop:250,serviceDemand:250},
{playerLevel:56,materialCount:40,pop:300,serviceDemand:300},
{playerLevel:59,materialCount:50,pop:350,serviceDemand:350},
{playerLevel:62,materialCount:65,pop:400,serviceDemand:400}
],
house:[
{playerLevel:1,materialCount:2},
{playerLevel:2,materialCount:3,pop:8,serviceDemand:12},
{playerLevel:4,materialCount:5,pop:12,serviceDemand:15},
{playerLevel:7,materialCount:7,pop:16,serviceDemand:18},
{playerLevel:10,materialCount:10,pop:20,serviceDemand:20}
],
tower:[
{playerLevel:3,materialCount:5},
{playerLevel:5,materialCount:8,pop:35,serviceDemand:40},
{playerLevel:8,materialCount:12,pop:45,serviceDemand:50},
{playerLevel:11,materialCount:16,pop:60,serviceDemand:65},
{playerLevel:15,materialCount:22,pop:80,serviceDemand:80}
]
};
const DEDICATED_MATERIAL_COUNTS=[0,2,4,6,10,15];
const UPGRADE_SERVICES=[
{level:2,label:'水道',capacityKey:'waterCapacity'},
{level:2,label:'電気',capacityKey:'powerCapacity'},
{level:3,label:'下水',capacityKey:'sewageCapacity'},
{level:3,label:'ゴミ処理',capacityKey:'garbageCapacity'},
{level:4,label:'警察',capacityKey:'policeCapacity',coverageType:'police'},
{level:4,label:'消防',capacityKey:'fireCapacity',coverageType:'fire'},
{level:5,label:'医療',capacityKey:'healthCapacity',coverageType:'health'}
];
const FACTORY_MIN={iron:1,wood:1,plastic:1,seed:1,ore:2,chemicals:2,textile:2,seasoning:2,glass:3,fertilizer:3,electronic_parts:3};
const FACTORY_CHOICES=[0,3,4,4,5,6];
const FACTORY_COINS=[0,1,1,2,2,3];
// Materials scale with steps above the minimum. Coins use the absolute tier.
const FACTORY_YIELD=[1,2,3,5,7];
const FACTORY_PREF='english-town-factory-tier';
let factoryTier=1;
try{
const savedTier=Number(localStorage.getItem(FACTORY_PREF));
if(Number.isInteger(savedTier)&&savedTier>=1&&savedTier<=5)factoryTier=savedTier;
}catch{}
function factoryYield(k,tier){return FACTORY_YIELD[tier-FACTORY_MIN[k]];}
function setFactoryTier(tier){
factoryTier=tier;
try{localStorage.setItem(FACTORY_PREF,String(tier));}catch{}
}
function renderFactoryTiers(k){
const root=document.getElementById('factoryTiers');
root.replaceChildren();
root.hidden=!FACTORY_MIN[k];
if(root.hidden)return;
for(let tier=1;tier<=5;tier++){
const btn=document.createElement('button');
btn.type='button';
btn.disabled=tier<FACTORY_MIN[k];
btn.setAttribute('aria-pressed',String(tier===factoryTier));
btn.textContent='★'+tier;
const count=document.createElement('small');
count.textContent=btn.disabled?'対象外':'＋'+factoryYield(k,tier)+'個';
btn.append(count);
if(!btn.disabled){
  const coins=document.createElement('small');
  coins.textContent='🪙＋'+FACTORY_COINS[tier];
  btn.append(coins);
}
btn.addEventListener('click',()=>{
if(state.activeMaterial!==k||activeProductionFacility()!=='factory'||tier<FACTORY_MIN[k]||tier===factoryTier)return;
setFactoryTier(tier);
nextQuiz();
root.children[tier-1]?.focus({preventScroll:true});
});
root.append(btn);
}
}
// Index + 1 is the reference number in the supplied vocabulary list.
const FACTORY_WORDS=[
["create","創り出す"],
["increase","増加する"],
["improve","向上させる"],
["mean","意味する"],
["own","所有している"],
["include","含む"],
["consider","見なす"],
["allow","許す"],
["suggest","提案する"],
["produce","生産する"],
["decide","決める"],
["offer","提供する"],
["require","要求する"],
["share","共有する"],
["store","保存する"],
["tend","傾向がある"],
["concern","心配させる"],
["describe","について述べる"],
["involve","関与させる"],
["reduce","減らす"],
["design","設計する"],
["force","～に強いる"],
["limit","制限する"],
["bear","～に耐える"],
["affect","～に影響を及ぼす"],
["deal","対処する（with）"],
["avoid","避ける"],
["relate","関連づける"],
["realize","実現する"],
["encourage","奨励する"],
["compare","比較する"],
["measure","測る"],
["exist","存在する"],
["mark","～に印をつける"],
["challenge","～に異議を唱える"],
["depend","頼る"],
["object","反対する"],
["demand","要求する"],
["found","設立する"],
["complete","完成させる"],
["idea","考え"],
["accord","一致"],
["company","会社"],
["interest","興味"],
["research","研究"],
["cause","原因"],
["reason","理由"],
["effect","影響"],
["influence","影響"],
["situation","状況"],
["environment","環境"],
["skill","技能"],
["matter","事柄"],
["view","見解"],
["value","価値"],
["species","生物の種"],
["thought","考え"],
["knowledge","知識"],
["memory","記憶"],
["practice","実践"],
["benefit","利益"],
["theory","学説"],
["issue","問題"],
["experiment","実験"],
["article","記事"],
["focus","焦点"],
["subject","話題"],
["project","計画"],
["quality","品質"],
["role","役割"],
["term","用語"],
["statement","声明"],
["material","材料"],
["evidence","証拠"],
["source","源・出所"],
["community","社会"],
["technology","科学技術"],
["culture","文化"],
["appropriate","適切な"],
["likely","ありそうな"],
["possible","可能な"],
["individual","個々の"],
["public","公の"],
["common","共通の"],
["certain","確信して"],
["similar","似ている"],
["recent","最近の"],
["major","主要な"],
["patient","忍耐強い"],
["particular","特定の"],
["physical","身体の"],
["various","さまざまな"],
["available","手に入る"],
["native","出生地の"],
["political","政治の"],
["due","予定された"],
["blank","空白の"],
["ancient","古代の"],
["correct","正しい"],
["despite","～にもかかわらず"],
["notice","～に気づく"],
["refer","言及する"],
["approach","～に近づく"],
["wonder","かなと思う"],
["imagine","想像する"],
["recognize","識別できる"],
["solve","解く"],
["occur","起こる"],
["argue","議論する"],
["claim","主張する"],
["express","表す"],
["draw","引き出す"],
["waste","浪費する"],
["advance","進歩させる"],
["spread","広める"],
["prepare","準備する"],
["gain","獲得する"],
["achieve","達成する"],
["establish","確立する"],
["supply","供給する"],
["suppose","～と思う"],
["perform","行う"],
["prefer","のほうを好む"],
["determine","決定する"],
["treat","扱う"],
["prove","証明する"],
["apply","適用する"],
["mention","～に言及する"],
["communicate","情報交換をする"],
["contain","含む"],
["contact","～と連絡を取る"],
["regard","見なす"],
["respect","尊敬する"],
["search","捜す"],
["connect","つなぐ"],
["decline","減少する"],
["prevent","妨げる"],
["suffer","苦しむ"],
["survive","切り抜けて生き残る"],
["publish","出版する"],
["opportunity","機会"],
["task","仕事"],
["industry","産業"],
["medium","媒体"],
["economy","経済"],
["policy","政策"],
["account","説明"],
["trade","貿易"],
["model","模範"],
["figure","数字"],
["cell","細胞"],
["image","印象"],
["emotion","感情"],
["stress","ストレス"],
["decade","10年間"],
["range","範囲"],
["character","性格"],
["advantage","利点"],
["phrase","句"],
["damage","損害"],
["impact","影響"],
["method","方法"],
["resource","資源"],
["region","地域"],
["medicine","薬"],
["detail","詳細"],
["feature","特徴"],
["function","機能"],
["access","利用"],
["item","品目"],
["income","収入"],
["attitude","態度"],
["site","用地"],
["aspect","側面"],
["structure","構造"],
["habit","習慣"],
["link","関連"],
["instance","例"],
["positive","肯定的な"],
["negative","否定的な"],
["complex","複雑な"],
["current","現在の"],
["mental","精神の"],
["specific","特定の"],
["significant","重要な"],
["essential","必要不可欠な"],
["official","公用の"],
["financial","財政の"],
["academic","学問の"],
["aware","気づいて"],
["worth","～に値する"],
["potential","潜在的な"],
["active","積極的な"],
["digital","デジタル方式の"],
["mobile","可動式の"],
["novel","斬新な"],
["plastic","柔軟な"],
["chemical","化学の"],
["necessary","必要な"],
["eventually","結局"],
["identify","特定する"],
["represent","表す"],
["indicate","指し示す"],
["manage","なんとか成し遂げる"],
["attend","～に出席する"],
["maintain","維持する"],
["survey","調査する"],
["replace","～に取って代わる"],
["sort","分類する"],
["conduct","実施する"],
["associate","結び付けて考える"],
["attempt","試みる"],
["promote","促進する"],
["earn","稼ぐ"],
["unite","団結させる"],
["feed","～に食べ物を与える"],
["seek","追い求める"],
["observe","観察する"],
["reveal","明らかにする"],
["estimate","～と推定する"],
["reflect","反映する"],
["attract","引きつける"],
["decrease","減少する"],
["ignore","無視する"],
["match","合う"],
["define","定義する"],
["adapt","適応する"],
["contribute","貢献する"],
["exchange","交換する"],
["display","示す"],
["respond","反応する"],
["hide","隠す"],
["doubt","ではないと思う"],
["remove","取り除く"],
["wind","巻く"],
["assume","当然のことと思う"],
["relax","くつろぐ"],
["satisfy","満足させる"],
["desire","強く望む"],
["succeed","成功する"],
["concept","概念"],
["fashion","流行"],
["device","装置"],
["charge","料金"],
["contrast","対照"],
["colleague","同僚"],
["pain","苦痛"],
["bill","請求書"],
["content","内容"],
["section","部門"],
["audience","聴衆"],
["surface","表面"],
["crop","作物"],
["topic","話題"],
["technique","技術"],
["status","地位"],
["option","選択"],
["reward","報酬"],
["race","人種"],
["crime","罪"],
["conflict","争い"],
["struggle","闘い"],
["context","状況"],
["debate","討論"],
["fuel","燃料"],
["pollution","汚染"],
["trend","傾向"],
["balance","均衡"],
["traffic","交通"],
["strategy","戦略"],
["basis","基礎"],
["consequence","結果"],
["aim","目的"],
["ancestor","祖先"],
["gene","遺伝子"],
["track","足跡"],
["revolution","革命"],
["progress","進歩"],
["cognitive","認知の"],
["ideal","理想的な"],
["efficient","効率的な"],
["universal","普遍的な"],
["vast","莫大な"],
["extra","追加の"],
["entire","全体の"],
["familiar","精通している"],
["obvious","明らかな"],
["moral","道徳の"],
["ordinary","一般の"],
["equal","等しい"],
["previous","以前の"],
["FALSE","間違った"],
["rare","まれな"],
["legal","法律の"],
["independent","独立した"],
["extreme","極端な"],
["actual","実際の"],
["willing","いとわない"],
["urban","都市の"],
["whereas","～である一方で"],
["predict","予言する"],
["examine","調べる"],
["trust","信頼する"],
["stick","動けなくする"],
["emerge","現れる"],
["vary","さまざまである"],
["release","放出する"],
["divide","分ける"],
["enable","～できるようにする"],
["judge","判断する"],
["rely","頼る"],
["engage","従事させる"],
["shift","変える"],
["adopt","採用する"],
["acquire","得る"],
["expand","拡大する"],
["refuse","拒む"],
["strike","～の心を打つ"],
["repeat","繰り返す"],
["consume","消費する"],
["confuse","混同する"],
["select","選ぶ"],
["evolve","発展する"],
["convince","納得させる"],
["recall","思い出す"],
["destroy","破壊する"],
["preserve","保存する"],
["organize","準備する"],
["warn","～に警告する"],
["address","～に対処する"],
["operate","操作する"],
["participate","参加する"],
["surround","取り巻く"],
["flow","流れる"],
["bore","退屈させる"],
["complain","不平を言う"],
["host","主催する"],
["combine","結び付ける"],
["extend","伸ばす"],
["appreciate","正当に評価する"],
["target","目標"],
["element","要素"],
["principle","原則"],
["phenomenon","現象"],
["atmosphere","大気"],
["origin","起源"],
["personality","個性"],
["capacity","容量"],
["profit","利益"],
["circumstance","状況"],
["manner","作法"],
["threat","脅威"],
["resident","居住者"],
["wealth","富"],
["institution","機関"],
["authority","当局"],
["vote","投票"],
["sight","光景"],
["campaign","運動"],
["fund","基金"],
["web","ウェブ"],
["symbol","象徴"],
["analysis","分析"],
["version","版"],
["perspective","観点"],
["crisis","危機"],
["disaster","災害"],
["lecture","講義"],
["psychology","心理学"],
["gender","性別"],
["custom","慣習"],
["court","裁判所"],
["desert","砂漠"],
["soil","土地"],
["agriculture","農業"],
["fossil","化石"],
["document","文書"],
["vocabulary","語彙"],
["intelligent","聡明な"],
["conscious","意識して"],
["capable","能力がある"],
["accurate","正確な"],
["fundamental","基本的な"],
["artificial","人工の"],
["firm","確固たる"],
["overall","総合的な"],
["rural","田舎の"],
["military","軍の"],
["nuclear","核の"],
["biological","生物学の"],
["constant","絶え間ない"],
["severe","厳しい"],
["visual","視覚の"],
["enormous","莫大な"],
["convenient","便利な"],
["domestic","家庭の"],
["mass","大規模な"],
["typical","典型的な"],
["overseas","海外へ"],
["nevertheless","それにもかかわらず"],
["demonstrate","論証する"],
["behave","振る舞う"],
["educate","教育する"],
["purchase","購入する"],
["recommend","勧める"],
["admit","認める"],
["generate","生み出す"],
["explore","調査する"],
["amaze","びっくりさせる"],
["tear","引き裂く"],
["settle","解決する"],
["afford","～する余裕がある"],
["conclude","～と結論づける"],
["advertise","宣伝する"],
["encounter","～に遭遇する"],
["remind","～に思い出させる"],
["locate","位置する（受身形）"],
["aid","援助する"],
["bite","かむ"],
["deliver","配達する"],
["perceive","知覚する"],
["distinguish","区別する"],
["imply","暗に意味する"],
["handle","処理する"],
["praise","賞賛する"],
["appeal","訴える"],
["insist","強く主張する"],
["compete","競う"],
["rank","位置づける"],
["deny","否定する"],
["reject","拒否する"],
["intend","意図する"],
["expose","さらす"],
["favor","～に賛成する"],
["inspire","奮起させる"],
["propose","提案する"],
["spell","つづる"],
["breathe","呼吸する"],
["repair","修理する"],
["consist","成る"],
["comment","意見"],
["instruction","指示"],
["religion","宗教"],
["neighborhood","地域"],
["laboratory","実験室"],
["presence","存在"],
["confidence","自信"],
["harm","害"],
["instrument","器具"],
["category","部類"],
["capital","資本"],
["outcome","結果"],
["notion","概念"],
["review","論評"],
["trait","特性"],
["diversity","多様性"],
["victim","犠牲"],
["occasion","場合"],
["facility","施設"],
["stock","在庫品"],
["conference","会議"],
["humanity","人類"],
["dialect","方言"],
["proportion","割合"],
["tip","助言"],
["lawyer","弁護士"],
["stuff","物"],
["comfort","快適さ"],
["philosophy","哲学"],
["mammal","哺乳動物"],
["quantity","量"],
["landscape","風景"],
["tribe","部族"],
["organ","器官"],
["trial","試み"],
["norm","規範"],
["code","規範"],
["substance","物質"],
["multiple","多様な"],
["numerous","非常に数の多い"],
["narrow","狭い"],
["widespread","広範囲にわたる"],
["sufficient","十分な"],
["proper","適切な"],
["linguistic","言語の"],
["annual","年1回の"],
["contemporary","現代の"],
["contrary","反対の"],
["strict","厳しい"],
["civil","市民の"],
["odd","奇妙な"],
["unknown","不明の"],
["superior","よりすぐれた"],
["sensitive","敏感な"],
["violent","激しい"],
["virtual","仮想の"],
["regardless","かまわない"],
["immediate","即座の"],
["crucial","重要な"],
["somewhat","いくぶん"],
["interpret","解釈する"],
["translate","翻訳する"],
["concentrate","集中する"],
["request","～に頼む"],
["criticize","批判する"],
["overcome","克服する"],
["obtain","得る"],
["inform","～に知らせる"],
["ensure","確実にする"],
["announce","発表する"],
["grant","にを与える"],
["freeze","凍る"],
["oppose","～に反対する"],
["differ","異なる"],
["hate","ひどく嫌う"],
["emphasize","強調する"],
["employ","雇う"],
["credit","帰する"],
["transform","変える"],
["construct","建設する"],
["arise","生じる"],
["beat","打ち負かす"],
["regret","後悔する"],
["alter","変える"],
["absorb","吸収する"],
["disappoint","失望させる"],
["cure","治す"],
["transport","輸送する"],
["rush","急いで行く"],
["hang","掛ける"],
["blame","責める"],
["ban","禁止する"],
["fascinate","魅了する"],
["recover","回復する"],
["celebrate","祝う"],
["manufacture","製造する"],
["interact","影響し合う"],
["arrange","～の段取りをつける"],
["adjust","調整する"],
["confirm","確認する"],
["insight","見識"],
["innovation","革新"],
["budget","予算"],
["fee","料金"],
["expense","経費"],
["debt","借金"],
["loan","貸付金"],
["duty","義務"],
["alarm","不安"],
["emergency","緊急"],
["democracy","民主主義"],
["minister","大臣"],
["fellow","仲間"],
["candidate","候補"],
["corporation","企業"],
["stereotype","固定観念"],
["route","道"],
["disorder","障害"],
["depression","憂うつ"],
["weapon","兵器"],
["immigration","移民"],
["barrier","障壁"],
["disadvantage","不利"],
["mood","気分"],
["motion","動き"],
["routine","決まり切った仕事"],
["discipline","規律"],
["myth","作り話"],
["hypothesis","仮説"],
["physician","医師"],
["client","顧客"],
["colony","植民地"],
["statistics","統計"],
["grain","穀物"],
["ingredient","材料"],
["treasure","宝物"],
["contract","契約"],
["welfare","福祉"],
["prime","主要な"],
["curious","好奇心の強い"],
["dramatic","劇的な"],
["distinct","明らかに異なる"],
["anxious","心配して"],
["vital","必要不可欠な"],
["conventional","従来の"],
["abstract","抽象的な"],
["minor","重要でない"],
["extraordinary","並はずれた"],
["stable","安定した"],
["flexible","融通の利く"],
["brief","簡潔な"],
["aggressive","攻撃的な"],
["visible","見える"],
["unexpected","思いがけない"],
["ethnic","民族の"],
["alien","異質の"],
["initial","初めの"],
["exact","正確な"],
["precise","正確な"],
["latter","後者の"],
["commit","専念する（oneself to）"],
["stimulate","刺激する"],
["enhance","高める"],
["pursue","追求する"],
["react","反応する"],
["disagree","不賛成である"],
["stare","じっと見る"],
["abandon","捨てる"],
["quit","やめる"],
["capture","とらえる"],
["transfer","移す"],
["bother","悩ます"],
["persuade","説得する"],
["rent","賃借りする"],
["breed","繁殖させる"],
["invest","投資する"],
["reserve","予約する"],
["trace","たどる"],
["illustrate","説明する"],
["advise","～に忠告する"],
["convey","伝える"],
["attach","付ける"],
["stretch","伸ばす"],
["puzzle","当惑させる"],
["disturb","かき乱す"],
["crash","衝突する"],
["cope","うまく処理する"],
["permit","許可する"],
["impress","感動させる"],
["suspect","ではないかと思う"],
["upset","動揺させる"],
["frighten","怖がらせる"],
["import","輸入する"],
["export","輸出する"],
["investigate","調査する"],
["monitor","監視する"],
["calculate","計算する"],
["eliminate","取り除く"],
["ease","軽減する"],
["launch","開始する"],
["sequence","連続"],
["therapy","療法"],
["symptom","症状"],
["incident","出来事"],
["witness","目撃者"],
["sum","額"],
["burden","負担"],
["tone","口調"],
["honor","光栄"],
["award","賞"],
["priority","優先"],
["logic","論理"],
["minimum","最小限度"],
["exception","例外"],
["clue","手がかり"],
["bond","絆"],
["virus","ウイルス"],
["surgery","手術"],
["insurance","保険"],
["frame","枠"],
["shelter","避難"],
["territory","領土"],
["boundary","境界"],
["habitat","生息地"],
["district","地区"],
["conservation","保護"],
["harvest","収穫"],
["predator","捕食動物"],
["trap","わな"],
["trick","こつ"],
["fault","責任"],
["discount","割引"],
["bias","偏見"],
["cooperation","協力"],
["patent","特許"],
["dialogue","対話"],
["component","構成要素"],
["reputation","評判"],
["verbal","言葉の"],
["internal","内部の"],
["solid","しっかりした"],
["remote","遠く離れた"],
["principal","主要な"],
["sophisticated","高性能の"],
["equivalent","等しい"],
["rational","理性的な"],
["relevant","関係がある"],
["absolute","絶対的な"],
["frequent","頻繁な"],
["permanent","永続的な"],
["intense","強烈な"],
["meaningful","意味のある"],
["evil","邪悪な"],
["extinct","絶滅した"],
["random","無作為の"],
["raw","生の"],
["rude","無礼な"],
["mere","単なる"],
["tropical","熱帯の"],
["forth","前へ"],
["possess","所有している"],
["dominate","支配する"],
["guarantee","保証する"],
["melt","溶ける"],
["embarrass","～に恥ずかしい思いをさせる"],
["discourage","にやる気をなくさせる"],
["detect","感知する"],
["devote","ささげる"],
["urge","～に促す"],
["lend","貸す"],
["restrict","制限する"],
["isolate","孤立させる"],
["accompany","～に同行する"],
["exhaust","疲れ果てさせる"],
["annoy","悩ます"],
["endanger","危険にさらす"],
["acknowledge","認める"],
["admire","～に敬服する"],
["evaluate","評価する"],
["declare","宣言する"],
["secure","確保する"],
["specialize","専門とする"],
["attribute","帰する"],
["pretend","ふりをする"],
["bury","埋める"],
["reverse","逆転させる"],
["resist","～に抵抗する"],
["scare","おびえさせる"],
["imitate","まねる"],
["assist","援助する"],
["resemble","～に似ている"],
["retire","引退する"],
["neglect","おろそかにする"],
["collapse","崩壊する"],
["reform","改革する"],
["protest","抗議する"],
["owe","～に借りがある"],
["sustain","持続させる"],
["assign","割り当てる"],
["accomplish","成し遂げる"],
["wisdom","知恵"],
["literacy","読み書きの能力"],
["heritage","遺産"],
["mission","使命"],
["license","免許"],
["elite","エリート"],
["layer","層"],
["motor","モーター"],
["protein","たんぱく質"],
["profession","職業"],
["editor","編集者"],
["agent","仲介者"],
["globe","地球"],
["haven","避難所"],
["row","列"],
["sacrifice","犠牲"],
["means","手段"],
["session","集まり"],
["league","連盟"],
["contest","コンテスト"],
["guard","警備員"],
["opponent","相手"],
["glance","ちらっと見ること"],
["divorce","離婚"],
["tissue","組織"],
["liquid","液体"],
["inequality","不平等"],
["prejudice","偏見"],
["justice","公正"],
["guideline","指針"],
["platform","プラットフォーム"],
["sector","部門"],
["channel","チャンネル"],
["glacier","氷河"],
["primate","霊長目の動物"],
["usage","用法"],
["fortune","財産"],
["correlation","相互関係"],
["artistic","芸術的な"],
["literary","文学の"],
["classic","第一級の"],
["liberal","自由主義の"],
["concrete","具体的な"],
["slight","わずかな"],
["federal","連邦の"],
["primitive","原始的な"],
["unfamiliar","不慣れな"],
["subtle","微妙な"],
["plain","明らかな"],
["marine","海の"],
["apparent","明白な"],
["reluctant","気が進まない"],
["temporary","一時的な"],
["guilty","罪悪感のある"],
["royal","王の"],
["pure","純粋な"],
["incredible","信じられない"],
["eager","熱望して"],
["adequate","十分な"],
["via","～経由で"],
["assess","評価する"],
["approve","賛成する"],
["remark","～と述べる"],
["pose","引き起こす"],
["yield","もたらす"],
["exhibit","示す"],
["distribute","分配する"],
["command","命じる"],
["occupy","占める"],
["pop","ひょいと動く"],
["pile","積み重ねる"],
["greet","～に挨拶する"],
["apologize","謝る"],
["frustrate","いら立たせる"],
["relieve","和らげる"],
["derive","由来する"],
["deserve","～に値する"],
["peer","じっと見る"],
["defeat","負かす"],
["convert","変える"],
["wed","～と結婚する"],
["delight","喜ばせる"],
["boost","押し上げる"],
["endure","～に耐える"],
["correspond","一致する"],
["impose","課す"],
["rescue","救う"],
["resolve","解決する"],
["register","記録する"],
["interrupt","中断させる"],
["rid","から取り除く"],
["prohibit","禁止する"],
["compose","構成する"],
["misunderstand","誤解する"],
["punish","罰する"],
["ruin","だめにする"],
["defend","防御する"],
["embrace","受け入れる"],
["modify","修正する"],
["qualify","～に資格を与える"],
["passion","情熱"],
["enthusiasm","熱情"],
["phase","段階"],
["mode","方式"],
["span","期間"],
["gravity","重力"],
["orbit","軌道"],
["asteroid","小惑星"],
["core","核心"],
["soul","精神"],
["nerve","神経"],
["infection","感染"],
["mall","モール"],
["grocery","食料雑貨"],
["humor","ユーモア"],
["instinct","本能"],
["faith","信頼"],
["courage","勇気"],
["incentive","動機"],
["prospect","見込み"],
["obstacle","障害"],
["architecture","建築"],
["stem","茎"],
["illusion","錯覚"],
["discrimination","差別"],
["shame","恥"],
["drought","干ばつ"],
["flavor","風味"],
["portion","部分"],
["recipe","調理法"],
["luxury","ぜいたく"],
["chip","小片"],
["ritual","儀式"],
["sake","目的・利益"],
["prefecture","県"],
["council","議会"],
["administration","管理"],
["curriculum","教育課程"],
["precious","貴重な"],
["generous","寛大な"],
["casual","何気ない"],
["optimistic","楽観的な"],
["rough","粗い"],
["unpleasant","不愉快な"],
["Arctic","北極の"],
["ultimate","究極の"],
["deaf","耳が聞こえない"],
["genuine","本物の"],
["manual","体を使う"],
["mechanical","機械の"],
["instant","即時の"],
["spare","余分の"],
["immune","免疫を持つ"],
["harsh","厳しい"],
["collective","集団の"],
["inevitable","避けられない"],
["profound","重大な"],
["steady","着実な"],
["mature","成熟した"],
["likewise","同様に"],
["chase","追跡する"],
["sue","告訴する"],
["gaze","じっと見る"],
["slip","滑る"],
["load","～に積む"],
["overwhelm","圧倒する"],
["wander","歩き回る"],
["float","漂う"],
["pour","注ぐ"],
["substitute","代わりに使う"],
["pronounce","発音する"],
["shrink","縮む"],
["restore","回復させる"],
["trigger","引き起こす"],
["grab","つかむ"],
["retain","保持する"],
["reproduce","複製する"],
["bob","上下に動く"],
["entertain","楽しませる"],
["interfere","干渉する"],
["cultivate","養う"],
["underlie","～の根底にある"],
["anticipate","予期する"],
["justify","正当化する"],
["regulate","規制する"],
["scan","走査する"],
["classify","分類する"],
["submit","提出する"],
["pause","中止する"],
["lean","傾く"],
["bump","ぶつかる"],
["fold","折り畳む"],
["hesitate","躊躇する"],
["pump","ポンプで送り込む"],
["mount","据えつける"],
["exceed","超える"],
["undergo","経験する"],
["confront","～に立ち向かう"],
["consult","相談する"],
["fulfill","実現させる"],
["privilege","特権"],
["formation","形成"],
["dimension","側面"],
["neuron","ニューロン"],
["sensation","感覚"],
["chart","図"],
["geography","地理"],
["panel","一団"],
["semester","学期"],
["workforce","労働人口"],
["mill","製造工場"],
["abuse","乱用"],
["vice","悪"],
["fate","運命"],
["tragedy","悲劇"],
["scenario","筋書き"],
["allergy","アレルギー"],
["wound","傷"],
["antibiotic","抗生物質"],
["vaccine","ワクチン"],
["metaphor","隠喩"],
["folk","人々"],
["fare","料金"],
["transition","移り変わり"],
["maximum","最大限"],
["galaxy","星雲"],
["mineral","鉱物"],
["skeleton","骨格"],
["counterpart","相当する物"],
["stroke","脳卒中"],
["pedestrian","歩行者"],
["trail","小道"],
["ecology","生態学"],
["sibling","きょうだい"],
["ratio","比率"],
["mixture","混合"],
["charm","魅力"],
["ambition","願望"],
["prominent","卓越した"],
["radical","急進的な"],
["prompt","即座の"],
["informal","形式ばらない"],
["mutual","相互の"],
["neutral","中立の"],
["alert","警戒して"],
["magnetic","磁気の"],
["polar","極地の"],
["fluent","流ちょうな"],
["external","外部の"],
["passive","受動的な"],
["awful","ひどい"],
["unrelated","無関係の"],
["cruel","残酷な"],
["fake","偽の"],
["vulnerable","弱い"],
["urgent","緊急の"],
["spiritual","精神の"],
["modest","謙虚な"],
["keen","熱心な"],
["nonetheless","それにもかかわらず"],
["negotiate","交渉する"],
["grasp","把握する"],
["donate","寄付する"],
["arrest","逮捕する"],
["crack","ひびが入る"],
["tap","軽くたたく"],
["split","分割する"],
["forecast","予想する"],
["exclude","除外する"],
["overlook","見落とす"],
["burst","破裂する"],
["heal","治す"],
["forbid","禁じる"],
["install","インストールする"],
["diminish","減らす"],
["cite","引き合いに出す"],
["quote","引用する"],
["dispute","～に異議を唱える"],
["highlight","目立たせる"],
["distract","そらす"],
["cheat","だます"],
["foster","はぐくむ"],
["obey","～に従う"],
["bend","曲げる"],
["deprive","から奪う"],
["govern","統治する"],
["log","記録する"],
["transmit","伝える"],
["bully","いじめる"],
["leap","跳ぶ"],
["astonish","驚かす"],
["thrill","ぞくぞくさせる"],
["nod","うなずく"],
["bow","おじぎする"],
["blend","混ぜる"],
["complicate","複雑にする"],
["pitch","投げる"],
["persist","続く"],
["dedicate","ささげる"],
["equip","～に備えつける"],
["premise","前提"],
["input","入力"],
["merit","利点"],
["sympathy","同情"],
["compliment","賛辞"],
["infrastructure","インフラ"],
["ray","光線"],
["distress","苦悩"],
["joint","関節"],
["expedition","遠征"],
["adolescent","青年"],
["shade","陰"],
["jury","陪審"],
["ethic","倫理"],
["penalty","罰"],
["faculty","能力"],
["scheme","計画"],
["nutrition","栄養"],
["particle","粒子"],
["molecule","分子"],
["nationality","国籍"],
["poll","世論調査"],
["clinic","診療所"],
["dementia","認知症"],
["fatigue","疲労"],
["dilemma","ジレンマ"],
["queue","列"],
["curve","カーブ"],
["narrative","物語"],
["fingerprint","指紋"],
["file","ファイル"],
["wilderness","荒野"],
["pesticide","殺虫剤"],
["panic","パニック"],
["fabric","織物"],
["fantasy","空想"],
["fancy","好み"],
["virtue","美徳"],
["grateful","感謝している"],
["valid","妥当な"],
["elaborate","入念な"],
["moderate","適度な"],
["dynamic","活動的な"],
["brave","勇敢な"],
["brilliant","すばらしい"],
["tremendous","途方もない"],
["oral","口頭の"],
["innocent","無罪の"],
["subsequent","その後の"],
["shallow","浅い"],
["indifferent","無関心な"],
["inferior","より劣った"],
["awkward","気まずい"],
["obese","肥満した"],
["pregnant","妊娠した"],
["intimate","親密な"],
["medieval","中世の"],
["sacred","神聖な"],
["simultaneously","同時に"],
["versus","～対～"],
["proceed","進む"],
["orient","慣らす"],
["surf","見て回る"],
["filter","ろ過する"],
["bind","縛る"],
["resort","訴える"],
["reinforce","強化する"],
["accumulate","蓄積する"],
["bet","～と確信する"],
["advocate","主張する"],
["constitute","構成する"],
["undertake","引き受ける"],
["grip","握る"],
["dismiss","退ける"],
["fade","薄れる"],
["conceal","隠す"],
["chew","かむ"],
["swallow","飲み込む"],
["seal","密閉する"],
["migrate","移住する"],
["exaggerate","誇張する"],
["accuse","非難する"],
["vanish","消える"],
["polish","磨く"],
["wipe","拭く"],
["sweep","掃く"],
["mislead","誤解させる"],
["spoil","台無しにする"],
["compound","悪化させる"],
["explode","爆発する"],
["disgust","むかつかせる"],
["commute","通勤する"],
["decorate","装飾する"],
["postpone","延期する"],
["cease","やめる"],
["compromise","妥協する"],
["elect","選出する"],
["extract","取り出す"],
["inherit","受け継ぐ"],
["rear","育てる"],
["empathy","感情移入"],
["cue","合図"],
["enterprise","企業"],
["output","生産"],
["congress","議会"],
["millennium","千年間"],
["mankind","人類"],
["Muslim","イスラム教徒"],
["estate","財産"],
["landmine","地雷"],
["caution","用心"],
["controversy","論争"],
["consensus","総意"],
["retail","小売り"],
["fiber","繊維"],
["scent","香り"],
["beverage","飲み物"],
["supplement","栄養補助剤"],
["diabetes","糖尿病"],
["province","州"],
["reef","礁"],
["microbe","微生物"],
["excess","過剰"],
["gallery","美術館"],
["fame","名声"],
["deadline","締め切り"],
["undergraduate","学部学生"],
["slavery","奴隷制度"],
["prey","獲物"],
["mess","散らかった状態"],
["recession","不況"],
["retreat","後退"],
["grave","墓"],
["column","コラム"],
["scenery","景色"],
["plot","物語の筋"],
["sculpture","彫刻"],
["tablet","タブレット"],
["dense","密集した"],
["exotic","外来の"],
["acid","酸性の"],
["bitter","苦い"],
["sensible","賢明な"],
["noble","高貴な"],
["vague","漠然とした"],
["parallel","平行の"],
["tense","張り詰めた"],
["vertical","垂直の"],
["indigenous","原産の"],
["aboriginal","アボリジニの"],
["seasonal","季節の"],
["abundant","豊富な"],
["hybrid","ハイブリッドの"],
["irrelevant","無関係の"],
["ridiculous","ばかげた"],
["fairy","妖精の"],
["sensory","感覚の"],
["chronic","慢性の"],
["voluntary","自発的な"],
["inclined","傾向がある"],
["infer","推論する"],
["esteem","尊敬する"],
["tackle","～に取り組む"],
["venture","危険を冒して進む"],
["accelerate","加速させる"],
["accustom","慣れさせる"],
["amuse","おもしろがらせる"],
["flourish","繁栄する"],
["thrive","繁栄する"],
["nurture","はぐくむ"],
["click","クリックする"],
["spin","回転する"],
["clip","切り抜く"],
["drag","引きずる"],
["cast","投じる"],
["scatter","まき散らす"],
["tempt","気にさせる"],
["withdraw","引き出す"],
["yawn","あくびをする"],
["blink","まばたきする"],
["dye","染める"],
["spill","こぼす"],
["irritate","いらいらさせる"],
["insult","侮辱する"],
["enforce","施行する"],
["rob","から奪う"],
["drain","流出させる"],
["suspend","停職にする"],
["drift","漂う"],
["forgive","許す"],
["revise","修正する"],
["recruit","募る"],
["twist","ねじる"],
["crush","押しつぶす"],
["pin","ピンで留める"],
["uncover","暴く"],
["exploit","活用する"],
["implement","実行する"],
["integrate","統合する"],
["incorporate","取り入れる"],
["profile","人物の紹介"],
["appetite","食欲"],
["impulse","衝動"],
["script","台本"],
["anniversary","記念日"],
["pension","年金"],
["temper","気質"],
["cortex","皮質"],
["syndrome","症候群"],
["chamber","部屋"],
["utility","公共事業"],
["cattle","牛"],
["herd","群れ"],
["fluid","流動体"],
["pity","残念なこと"],
["priest","聖職者"],
["acquaintance","知人"],
["offspring","子孫"],
["famine","飢饉"],
["deforestation","森林伐採"],
["jail","刑務所"],
["commodity","商品"],
["format","書式"],
["recipient","受け取る人"],
["drill","訓練"],
["inability","無能"],
["republic","共和国"],
["combat","戦闘"],
["debris","残骸"],
["bug","病原菌"],
["fraction","わずか"],
["index","指標"],
["intuition","直観"],
["motive","動機"],
["consent","同意"],
["hierarchy","階層制"],
["monument","記念碑"],
["asset","資産"],
["decent","まずまずの"],
["competent","有能な"],
["straightforward","単純な"],
["cosmetic","化粧の"],
["delicate","繊細な"],
["interior","室内の"],
["transparent","透明な"],
["aesthetic","美的な"],
["deliberate","故意の"],
["demographic","人口統計学の"],
["prehistoric","有史以前の"],
["innate","生まれながらの"],
["mild","穏やかな"],
["toxic","有毒な"],
["ashamed","恥じて"],
["humble","謙虚な"],
["peculiar","特有の"],
["steep","急な"],
["trivial","ささいな"],
["magnificent","壮大な"],
["wireless","無線の"],
["ongoing","継続している"],
["assure","～に確約する"],
["precede","～に先行する"],
["revive","復活させる"],
["compel","～に強いる"],
["blossom","花が咲く"],
["terrify","怖がらせる"],
["violate","～に違反する"],
["suppress","抑える"],
["deceive","だます"],
["manipulate","操る"],
["starve","飢える"],
["flee","逃げる"],
["whisper","ささやく"],
["yell","叫ぶ"],
["deposit","置く"],
["confine","限定する"],
["swing","揺らす"],
["prolong","長引かせる"],
["depict","描く"],
["outline","～の要点を述べる"],
["shed","捨て去る"],
["emit","出す"],
["renew","更新する"],
["utilize","利用する"],
["assert","主張する"],
["strain","～に負担をかける"],
["strive","努力する"],
["dare","あえて～する"],
["boast","誇る"],
["startle","びっくりさせる"],
["offend","～の気分を害する"],
["compute","計算する"],
["assemble","集める"],
["worsen","悪化させる"],
["flip","裏返す"],
["rub","こする"],
["descend","降りる"],
["compensate","補償する"],
["comprise","から成る"],
["prevail","普及している"],
["quest","探究"],
["dignity","尊厳"],
["criterion","基準"],
["paradox","逆説"],
["parliament","議会"],
["legislation","法律"],
["agenda","協議事項"],
["mainstream","主流"],
["troop","軍隊"],
["epidemic","流行"],
["outbreak","発生"],
["chaos","混沌"],
["nightmare","悪夢"],
["horror","恐怖"],
["cluster","集団"],
["pollen","花粉"],
["hive","ミツバチの巣"],
["irrigation","灌漑"],
["dose","服用量"],
["suicide","自殺"],
["feast","祝宴"],
["cuisine","料理"],
["rumor","うわさ"],
["proverb","ことわざ"],
["signature","署名"],
["formula","方法"],
["tuition","授業料"],
["intake","摂取量"],
["spectrum","スペクトル"],
["kidney","腎臓"],
["gear","用具"],
["aisle","通路"],
["grief","深い悲しみ"],
["destiny","運命"],
["skull","頭骨"],
["tomb","墓"],
["monk","修道士"],
["worship","崇拝"],
["outstanding","際立った"],
["unprecedented","前例のない"],
["infinite","無限の"],
["worthwhile","価値がある"],
["indispensable","不可欠な"],
["compulsory","義務的な"],
["probable","十分にありそうな"],
["ambiguous","あいまいな"],
["obscure","知られていない"],
["skeptical","懐疑的な"],
["fragile","壊れやすい"],
["static","静的な"],
["gradual","徐々の"],
["vocal","声の"],
["vivid","鮮やかな"],
["imperial","帝国の"],
["hostile","敵意のある"],
["superficial","表面的な"],
["scarce","乏しい"],
["gross","総計の"],
["inherent","生来の"],
["notable","注目に値する"],
["update","最新のものにする"],
["refresh","さわやかにする"],
["bloom","花が咲く"],
["conquer","征服する"],
["induce","引き起こす"],
["attain","獲得する"],
["spray","吹きかける"],
["retrieve","検索する"],
["portray","描く"],
["scratch","引っかく"],
["designate","指定する"],
["contradict","～と矛盾する"],
["sigh","ため息をつく"],
["disrupt","混乱させる"],
["depart","出発する"],
["navigate","誘導する"],
["beg","～に切に頼む"],
["inhabit","～に住んでいる"],
["diagnose","診断する"],
["comprehend","理解する"],
["oblige","～に義務づける"],
["cram","～に詰め込む"],
["flock","群がる"],
["underestimate","過小評価する"],
["clarify","明確にする"],
["spark","引き起こす"],
["seize","つかむ"],
["soar","急上昇する"],
["glow","光り輝く"],
["disguise","変装させる"],
["distort","歪める"],
["undermine","徐々にむしばむ"],
["abolish","廃止する"],
["strip","取り去る"],
["dispose","処分する（of）"],
["dump","投棄する"],
["weave","織る"],
["refine","洗練する"],
["enrich","豊かにする"],
["coordinate","調整する"],
["headline","見出し"],
["internship","実務研修"],
["outlet","直売店"],
["remedy","治療"],
["pill","錠剤"],
["reception","反応"],
["transaction","取引"],
["mutation","突然変異"],
["dairy","乳製品"],
["compassion","同情"],
["posture","姿勢"],
["curse","悪態"],
["funeral","葬式"],
["census","国勢調査"],
["encyclopedia","百科事典"],
["cereal","穀物"],
["fragment","断片"],
["patch","部分"],
["rubbish","ごみ"],
["maze","迷路"],
["outlook","見解"],
["breakthrough","大発見"],
["triumph","勝利"],
["ally","同盟国"],
["spectator","観客"],
["sphere","領域"],
["county","郡"],
["behalf","利益"],
["interval","間隔"],
["circulation","循環"],
["blade","刃"],
["theft","窃盗"],
["vacuum","真空"],
["collision","衝突"],
["bargain","買い得品"],
["landmark","目印"],
["revenue","歳入"],
["treaty","条約"],
["supreme","最高の"],
["thorough","徹底的な"],
["naked","裸の"],
["sincere","心からの"],
["tame","飼いならされた"],
["insufficient","不十分な"],
["dim","薄暗い"],
["acute","激しい"],
["disabled","障害のある"],
["metropolitan","大都市の"],
["monetary","金銭的な"],
["alternate","代わりの"],
["partial","部分的な"],
["divine","神の"],
["drastic","徹底的な"],
["fierce","猛烈な"],
["sole","唯一の"],
["spontaneous","自然発生的な"],
["spatial","空間の"],
["neat","きちんとした"],
["tidy","きちんとした"],
["loyal","忠実な"],
["bless","～に恩恵を与える"],
["regain","取り戻す"],
["conform","順応する"],
["enroll","登録する"],
["entitle","～に権利を与える"],
["halt","止める"],
["provoke","引き起こす"],
["invade","侵略する"],
["squeeze","押し入る"],
["crawl","はう"],
["digest","消化する"],
["utter","発する"],
["refrain","控える"],
["populate","～に住む"],
["accommodate","収容する"],
["steer","操縦する"],
["drown","溺死する"],
["dip","浸す"],
["soak","浸す"],
["stir","かき回す"],
["transplant","移植する"],
["reassure","安心させる"],
["resume","再開する"],
["speculate","推測する"],
["surpass","上回る"],
["appoint","任命する"],
["intrigue","～に興味を持たせる"],
["decay","腐敗する"],
["contaminate","汚染する"],
["swell","膨張する"],
["delete","削除する"],
["tolerate","許容する"],
["envy","うらやむ"],
["pray","祈る"],
["confess","告白する"],
["resign","辞任する"],
["dissolve","溶かす"],
["unfold","開く"],
["awaken","目覚めさせる"],
["conceive","思いつく"],
["entrepreneur","起業家"],
["stake","利害関係"],
["surplus","余剰"],
["inflation","インフレ"],
["sweatshop","搾取工場"],
["clash","衝突"],
["sociology","社会学"],
["ideology","イデオロギー"],
["margin","余白"],
["realm","領域"],
["domain","分野"],
["algorithm","アルゴリズム"],
["prairie","大草原"],
["frontier","最先端"],
["bullet","銃弾"],
["shield","盾"],
["despair","絶望"],
["radiation","放射能"],
["placebo","偽薬"],
["nursery","託児所"],
["spouse","配偶者"],
["makeup","化粧"],
["mummy","ミイラ"],
["flesh","肉"],
["limb","手足"],
["odor","におい"],
["laundry","洗濯"],
["tide","潮"],
["questionnaire","アンケート"],
["nonsense","ばかげた物"],
["revenge","復讐"],
["intellect","知性"],
["hospitality","親切なもてなし"],
["librarian","司書"],
["manuscript","原稿"],
["obsession","取りつかれること"],
["hygiene","衛生"],
["paradigm","理論的枠組み"],
["legitimate","合法的な"],
["authentic","本物の"],
["empirical","経験的な"],
["immense","膨大な"],
["absurd","ばかげた"],
["weird","異様な"],
["accidental","偶然の"],
["uneasy","不安な"],
["jealous","嫉妬深い"],
["feminine","女らしい"],
["swift","素早い"],
["hollow","空洞の"],
["crude","大まかな"],
["sore","痛い"],
["pessimistic","悲観的な"],
["vain","無駄な"],
["susceptible","影響を受けやすい"],
["edible","食用の"],
["sheer","純然たる"],
["explicit","明白な"],
["prone","なりやすい"],
["affluent","裕福な"],
["collaborate","共同して働く"],
["exert","及ぼす"],
["excel","秀でている"],
["prosper","栄える"],
["surge","殺到する"],
["intervene","介入する"],
["insert","挿入する"],
["overtake","追い抜く"],
["snap","パチンと鳴らす"],
["carve","彫る"],
["addict","中毒にする"],
["condemn","非難する"],
["convict","～に有罪を宣告する"],
["dictate","指図する"],
["prescribe","処方する"],
["inhibit","抑制する"],
["stray","はぐれる"],
["roam","歩き回る"],
["enclose","同封する"],
["execute","実行する"],
["coincide","同時に起こる"],
["lag","遅れる"],
["cling","しがみつく"],
["erase","消す"],
["grind","ひく"],
["knit","編む"],
["inquire","尋ねる"],
["betray","うっかり表す"],
["leak","漏れる"],
["smash","粉砕する"],
["bounce","跳ねる"],
["sprawl","不規則に広がる"],
["converse","会話をする"],
["recite","暗唱する"],
["disregard","無視する"],
["frown","眉をひそめる"],
["evoke","呼び起こす"],
["pledge","誓う"],
["aspire","熱望する"],
["contemplate","熟考する"],
["grace","優美"],
["enlightenment","啓蒙"],
["commerce","商業"],
["draft","下書き"],
["barrel","バレル"],
["timber","木材"],
["garment","衣服"],
["thread","糸"],
["cabinet","内閣"],
["bureau","局"],
["autonomy","自律"],
["toll","損害"],
["discourse","話し合い"],
["superstition","迷信"],
["glimpse","ちらりと見えること"],
["arithmetic","計算"],
["glossary","用語小辞典"],
["archive","記録文書"],
["legacy","遺産"],
["anthropology","人類学"],
["rage","激怒"],
["sorrow","悲しみ"],
["psychiatrist","精神科医"],
["ward","行政区"],
["stall","露店"],
["flame","炎"],
["moisture","水分"],
["irony","皮肉"],
["warrior","戦士"],
["astronomy","天文学"],
["probe","宇宙探査機"],
["altitude","高度"],
["tumor","腫瘍"],
["defect","欠陥"],
["sanitation","公衆衛生"],
["longevity","長寿"],
["scope","範囲"],
["sentiment","感情"],
["plausible","もっともらしい"],
["vigorous","精力的な"],
["masculine","男らしい"],
["rigid","厳しい"],
["adverse","不都合な"],
["coherent","一貫した"],
["literal","文字どおりの"],
["arbitrary","恣意的な"],
["anonymous","匿名の"],
["antique","骨董の"],
["eternal","永遠の"],
["intermediate","中級の"],
["subordinate","下位の"],
["gloomy","陰気な"],
["thermal","熱の"],
["faint","かすかな"],
["naive","お人よしの"],
["apt","傾向がある"],
["arrogant","横柄な"],
["extrovert","外向的な"],
["conspicuous","目立つ"],
["intact","損なわれていない"],
["embody","具現する"],
["illuminate","照らす"],
["console","慰める"],
["verify","～の正しさを証明する"],
["disclose","公表する"],
["stack","積む"],
["rotate","回転する"],
["constrain","～に強いる"],
["hinder","妨げる"],
["withstand","～に耐える"],
["tweet","ツイートする"],
["sneeze","くしゃみをする"],
["erupt","噴火する"],
["blur","ぼかす"],
["overlap","重なる"],
["embed","埋め込まれる"],
["displace","～に取って代わる"],
["render","する"],
["plunge","突っ込む"],
["surrender","放棄する"],
["plug","プラグを差し込む（in）"],
["suck","吸う"],
["mock","ばかにする"],
["tease","からかう"],
["soothe","なだめる"],
["stain","汚す"],
["shun","避ける"],
["stumble","よろけながら歩く"],
["flush","紅潮させる"],
["impair","損なう"],
["presume","～と思う"],
["contend","～と主張する"],
["roar","うなる"],
["haunt","につきまとう"],
["divert","そらす"],
["await","待つ"],
["fetch","持ってくる"],
["unify","統合する"],
["inspect","点検する"],
["entail","伴う"],
["tactics","作戦"],
["feat","偉業"],
["prestige","名声"],
["analogy","類推"],
["conscience","良心"],
["textile","織物"],
["deficit","赤字"],
["plague","疫病"],
["hazard","危険"],
["metabolism","代謝"],
["paralysis","麻痺"],
["grid","供給網"],
["carriage","馬車"],
["friction","不和"],
["rebel","反逆者"],
["regime","政権"],
["monopoly","独占"],
["staple","必需食品"],
["merchandise","商品"],
["vendor","物売り"],
["supervisor","監督者"],
["predecessor","前任者"],
["personnel","職員"],
["vessel","船舶"],
["liver","肝臓"],
["duration","継続"],
["certificate","証明書"],
["geometry","幾何学"],
["symmetry","対称"],
["biography","伝記"],
["masterpiece","傑作"],
["rhyme","押韻詩"],
["premium","保険料"],
["breakdown","崩壊"],
["courtesy","礼儀正しさ"],
["protocol","議定書"],
["specimen","標本"],
["thesis","論文"],
["eligible","適格の"],
["intrinsic","固有の"],
["diligent","勤勉な"],
["vocational","職業の"],
["bankrupt","破産宣告を受けた"],
["stern","厳しい"],
["stubborn","頑固な"],
["maternal","母の"],
["fertile","肥沃な"],
["ripe","熟した"],
["stiff","硬直した"],
["obsolete","廃れた"],
["vacant","空いている"],
["acoustic","音響の"],
["preliminary","予備の"],
["approximate","おおよその"],
["implicit","暗黙の"],
["punctual","時間を守る"],
["compatible","矛盾しない"],
["ample","十分すぎるほどの"],
["pervasive","隅々に広がった"],
["ubiquitous","至る所にある"],
["deduce","推測する"],
["simulate","模擬実験する"],
["merge","合併する"],
["penetrate","浸透する"],
["cater","料理をまかなう"],
["assault","～に暴行する"],
["torture","拷問にかける"],
["bleed","出血する"],
["erect","建てる"],
["cherish","大切にする"],
["arouse","引き起こす"],
["doom","運命にある"],
["mourn","悼む"],
["dread","ひどく恐れる"],
["nourish","～に栄養を与える"],
["inject","～に注射する"],
["swear","ののしる"],
["bid","～の値をつける"],
["corrupt","堕落させる"],
["preoccupy","～の心を奪う"],
["browse","拾い読みする"],
["compile","編集する"],
["allocate","割り当てる"],
["offset","相殺する"],
["restrain","制止する"],
["comply","従う"],
["expire","期限が切れる"],
["embark","乗り出す"],
["flap","パタパタ動く"],
["furnish","～に備えつける"],
["forge","偽造する"],
["thrust","押しつける"],
["dispatch","派遣する"],
["resent","～に憤慨する"],
["reconcile","一致させる"],
["allege","主張する"],
["oppress","抑圧する"],
["expel","追放する"],
["ascend","上がる"],
["commence","始まる"],
["advent","出現"],
["reign","治世"],
["diplomacy","外交"],
["embassy","大使館"],
["exile","亡命"],
["refuge","避難"],
["plight","窮状"],
["solitude","ひとりでいること"],
["fallacy","誤った考え"],
["latitude","緯度"],
["eclipse","日食・月食"],
["basin","流域"],
["erosion","浸食"],
["archaeology","考古学"],
["errand","使い"],
["mercy","慈悲"],
["rhetoric","修辞"],
["verse","韻文"],
["congestion","混雑"],
["sewage","下水"],
["complement","補完物"],
["subsidy","補助金"],
["mortgage","住宅ローン"],
["attorney","弁護士"],
["outfit","衣装一式"],
["bulk","大半"],
["reunion","再会"],
["synthesis","合成"],
["mold","鋳型"],
["thirst","渇き"],
["greed","強欲"],
["bribe","賄賂"],
["contempt","軽蔑"],
["texture","感触"],
["orphan","孤児"],
["harassment","嫌がらせ"],
["hay","干し草"],
["doctrine","教義"],
["holistic","全体論の"],
["liable","しがちな"],
["earnest","まじめな"],
["intelligible","理解できる"],
["abrupt","突然の"],
["reckless","無謀な"],
["furious","激怒した"],
["eloquent","雄弁な"],
["juvenile","青少年の"],
["notorious","悪名高い"],
["timid","臆病な"],
["humid","湿気のある"],
["contagious","感染の"],
["cynical","冷笑的な"],
["dumb","ばかげた"],
["monotonous","単調な"],
["perpetual","永続的な"],
["dizzy","目まいがする"],
["weary","疲れ果てた"],
["numb","麻痺した"],
["mortal","致命的な"],
["zealous","熱心な"]
];
const WORDS_PER_TIER=380;
const factoryDecks=new Map();
const READING_LEVELS=globalThis.READING_LEVELS??[{label:'3級',reward:1,key:'reading'}];
const readingDecks=new Map(READING_LEVELS.map((level,index)=>[
  level.key,index===0?READING_PACK.create(globalThis.AI_READING_BANK,HIGH_TECH_QUIZ):READING_PACK.create(globalThis.GRADED_READING_BANK?.[index-1],[])
]));
let readingTier=0;
const readingAI=globalThis.TownReadingAI?.create(READING_LEVELS,readingDecks,READING_PACK);
let readingRequest=null;
function cancelReadingRequest(){
  readingRequest?.abort();
  readingRequest=null;
}
function renderReadingTiers(k,isReading){
  const root=document.getElementById('readingTiers');
  root.replaceChildren();root.hidden=!isReading;
  if(!isReading)return;
  READING_LEVELS.forEach((level,index)=>{
    const button=document.createElement('button');
    button.type='button';button.dataset.readingTier=String(index);
    button.textContent=level.label;
    button.disabled=!readingAI&&readingDecks.get(level.key).all.length<4;
    button.setAttribute('aria-pressed',String(index===readingTier));
    const amount=document.createElement('small');amount.textContent='＋'+level.reward+'個';
    button.append(amount);
    button.addEventListener('click',()=>{
      if(button.disabled||state.activeMaterial!==k||activeProductionFacility()!==HIGH_TECH_FACTORY.id)return;
      readingTier=index;nextQuiz();
      root.children[index]?.focus({preventScroll:true});
    });
    root.append(button);
  });
}
const REVIEW_GAP=3;
// Stable English prompts survive changes in answer order and page reloads.
function restoreReviews(saved){
const queues={};
for(const key of ['1','2','3','4','5',...readingDecks.keys()]){
const rows=saved?.[key];
if(!Array.isArray(rows))continue;
const bank=readingDecks.get(key)?.all??FACTORY_WORDS.slice((key-1)*WORDS_PER_TIER,key*WORDS_PER_TIER);
const valid=new Set(bank.map(q=>q[0]));
const queue=[];
for(const row of rows){
if(!Number.isInteger(row?.left)||row.left<0||row.left>REVIEW_GAP)continue;
const live=readingDecks.has(key)&&READING_PACK.isLive(key,row.reading)&&row.prompt===row.reading[0];
if((!live&&!valid.has(row.prompt))||queue.some(q=>q.prompt===row.prompt))continue;
queue.push(live?{prompt:row.prompt,left:row.left,reading:row.reading}:{prompt:row.prompt,left:row.left});
if(queue.length===REVIEW_GAP+1)break;
}
queues[key]=queue;
}
return queues;
}
const wordNumbers=new Map(FACTORY_WORDS.map(([word],i)=>[word,i+1]));
function restoreWordMistakes(saved,reviews){
const entries=new Map();
if(Array.isArray(saved))for(const pair of saved){
if(!Array.isArray(pair))continue;
const [word,count]=pair;
if(wordNumbers.has(word)&&Number.isSafeInteger(count)&&count>0)entries.set(word,count);
}
// Prior saves kept only pending questions, without their historical counts.
for(let tier=1;tier<=5;tier++)for(const {prompt} of reviews[tier]||[]){
if(!entries.has(prompt))entries.set(prompt,1);
}
return [...entries];
}
const STUDY_LABELS=['未学習','学習中','理解し始めた','ある程度覚えた','習得済み','完全定着'];
const STUDY_COLORS=['#98a7b5','#dc5252','#e98934','#dbb21b','#20a56a','#3684dc'];
const STUDY_WAIT_DAYS=[0,0,1,3,7];
function wordLevel(number){return state.mastery[number]?.[0]??0;}
function restoreMastery(saved,mistakes,reviews){
const result={},now=Date.now();
if(saved&&typeof saved==='object'){
for(let n=1;n<=FACTORY_WORDS.length;n++){
const entry=saved[n];
if(!Array.isArray(entry))continue;
const [level,since]=entry;
if(Number.isInteger(level)&&level>=1&&level<=5)
result[n]=[level,Number.isSafeInteger(since)&&since>0?Math.min(since,now):now];
}
}
// Old saves identify pending and corrected mistakes, but have no answer dates.
const pending=new Set(Object.values(reviews).flat().map(item=>item.prompt));
for(const [word] of mistakes)result[wordNumbers.get(word)]??=[pending.has(word)?1:2,now];
return result;
}
function promotionReady(level,since,now){
return level>=2&&level<5&&now-since>=STUDY_WAIT_DAYS[level]*86400000;
}
function updateMastery(number,correct,now=Date.now()){
const [level,since]=state.mastery[number]??[0,now];
if(!correct)state.mastery[number]=[Math.max(1,level-1),now];
else if(level<2)state.mastery[number]=[2,now];
else if(promotionReady(level,since,now))state.mastery[number]=[level+1,now];
}
function recordQuizAnswer(key,prompt,correct,reading){
if(!readingDecks.has(key))updateMastery(wordNumbers.get(prompt),correct);
if(!correct&&!readingDecks.has(key)){
const list=state.wordMistakes;
const index=list.findIndex(([word])=>word===prompt);
const count=index<0?0:list.splice(index,1)[0][1];
list.unshift([prompt,count+1]);
}
const queue=state.reviews[key]??=[];
const index=queue.findIndex(entry=>entry.prompt===prompt);
if(index!==-1)queue.splice(index,1);
for(const entry of queue)entry.left=Math.max(0,entry.left-1);
if(!correct){
  const review={prompt,left:REVIEW_GAP};
  if(readingDecks.has(key)&&READING_PACK.isLive(key,reading))review.reading=reading;
  queue.push(review);
}
}
function nextFactoryWord(tier,pending=[],due=null){
const now=Date.now(),start=(tier-1)*WORDS_PER_TIER;
let deck=factoryDecks.get(tier);
if(!deck){
deck={seen:new Map(),last:null,turn:0};
factoryDecks.set(tier,deck);
}
function draw(index){
deck.seen.set(index,now);
deck.last=index;
return factoryWordQuestion(tier,index);
}
// A scheduled mistake always takes precedence and does not consume a regular turn.
if(due)return draw(wordNumbers.get(due.prompt)-1);
const blocked=new Set(pending.map(entry=>wordNumbers.get(entry.prompt)-1));
const priority=deck.turn!==2;
deck.turn=(deck.turn+1)%3;
function candidates(){
const all=[],ready=[],weak=[];
for(let i=start;i<start+WORDS_PER_TIER;i++){
if(blocked.has(i))continue;
const [level,since]=state.mastery[i+1]??[0,0];
const last=deck.seen.get(i);
const eligible=promotionReady(level,since,now);
// A new review window can open mid-round, even for an already seen word.
if(last!==undefined&&(!priority||!eligible||promotionReady(level,since,last)||i===deck.last))continue;
all.push(i);
if(eligible)ready.push(i);
else if(level===1||level===2)weak.push(i);
}
if(all.length>1){
const previous=all.indexOf(deck.last);
if(previous!==-1)all.splice(previous,1);
}
if(!priority)return all;
const pool=ready.length?ready:weak;
const preferred=pool.filter(i=>i!==deck.last);
if(!preferred.length)return all;
const lowest=Math.min(...preferred.map(i=>wordLevel(i+1)));
return preferred.filter(i=>wordLevel(i+1)===lowest);
}
let pool=candidates();
if(!pool.length){
deck.seen.clear();
pool=candidates();
}
return draw(pool[Math.floor(Math.random()*pool.length)]);
}
function factoryWordQuestion(tier,index){
const start=(tier-1)*WORDS_PER_TIER;
const [word,meaning]=FACTORY_WORDS[index];
// Prefer similar grammatical endings; avoid duplicate or overlapping glosses.
const category=t=>/[うくぐすつぬぶむるず]$/.test(t)?1:/[いなのた]$/.test(t)?2:0;
const options=[meaning];
const pool=FACTORY_WORDS.slice(start,start+WORDS_PER_TIER).map(pair=>pair[1]);
for(const match of [true,false]){
const choices=match?pool.filter(t=>category(t)===category(meaning)):pool;
while(options.length<FACTORY_CHOICES[tier]&&choices.length){
const t=choices.splice(Math.floor(Math.random()*choices.length),1)[0];
if(options.some(o=>o.includes(t)||t.includes(o)||[...o].some(c=>/[一-龥]/.test(c)&&t.includes(c))))continue;
options.push(t);
}
}
const quiz=[word,meaning,options];
quiz.number=index+1;
quiz.tier=tier;
return quiz;
}
let state={studyHistory:StudyHistory.clean(),missions:MayorMissions.clean(),mastery:{},tax:TOWN_TAX.clean(),history:CityStats.clean(),wordMistakes:[],reviews:{},townName:'',starterGuide:NEW_TOWN_STARTER_GUIDE,starterGuideRestrictions:true,materials:initialMaterials(),exchange:TRADE_EXCHANGE.clean(),land:landMap.clean(),coin:3,population:0,solved:0,grid:Array(TOTAL).fill(null),highestTownLevel:1,populationCurveStart:1,level:1,selected:null,moveSource:null,current:null,answered:false,activeFactory:null,activeMaterial:null,infraGuideSeen:[],infraGuidePending:[],pendingUnlockLevels:[],infraGuideFocus:[]};
const studyTimer=StudyHistory.bindClock();
// wood/coin の旧定義は旧建物の返金互換に使い、新しい費用はこの関数で管理。
function legacyCost(b){return Object.fromEntries(Object.entries({wood:b.wood||0,coin:b.upgradeBase??b.coin??0}).filter(([,n])=>n>0))}
function constructionCost(b){
if(b.leisureCost)return {...b.leisureCost};
if(RESIDENTIAL_LEVELS[b.id])return {};
if(PRODUCTION_FACILITIES.has(b.id))return {};
if(['policeCapacity','healthCapacity','fireCapacity','waterCapacity','powerCapacity','garbageCapacity','sewageCapacity'].some(k=>b[k]))return {coin:b.coin};
return legacyCost(b);
}
// Save only ordinary materials. Dedicated items are derived from the target level.
function rollHousingMaterials(item,b,target,next){
const units=next.materialCount;
if(b.id==='house'&&target===1&&state.level===1)return {iron:units};
const rand=seededRandom((item.seed>>>0)^Math.imul(target,0x9e3779b1));
const draw=pool=>pool.splice(Math.floor(rand()*pool.length),1)[0];
function available(k){
const product=PRODUCTION_ITEMS[k];
if(!product||!resourceUnlocked(k))return false;
if(product.facility==='factory')return true;
return STORE_BY_ID.get(product.facility)?.unlockLevel<=state.level&&
  !!RECIPES[k]&&Object.keys(RECIPES[k].cost).every(available);
}
const pool=Object.keys(PRODUCTION_ITEMS).filter(available);
const basic=pool.filter(k=>PRODUCTION_ITEMS[k].facility==='factory');
const goods=pool.filter(k=>PRODUCTION_ITEMS[k].facility!=='factory');
const cost={};
let remaining=units;
// One crafted item at most, since it can itself consume several ingredients.
if(goods.length&&rand()<.5){
cost[draw(goods)]=1;
remaining--;
}
// The crafted item counts towards the ordinary material variety limit.
const limit=units<=6?2:units<=15?3:units<=30?4:units<=50?5:6;
const kinds=Math.min(basic.length,remaining,limit-Object.keys(cost).length);
for(let i=kinds;i>0;i--){
const quantity=i===1?remaining:1+Math.floor(rand()*(remaining-i+1));
cost[draw(basic)]=quantity;
remaining-=quantity;
}
return cost;
}
// Unopened homes use the same seeded draw as the details panel. Never save a
// roll just to show a marker, and discard previews when the town unlocks items.
const housingPreviews=new WeakMap();
function previewHousingCost(item,b,target){
  const next=RESIDENTIAL_LEVELS[b.id][target-1];
  if(!next||state.level<next.playerLevel)return null;
  if(item.nextUpgradeCost)return residentialUpgradeCost(item,b,target);
  const cached=housingPreviews.get(item);
  if(cached?.target===target&&cached.level===state.level)return cached.cost;
  const ordinary=rollHousingMaterials(item,b,target,next);
  const cost=housingCostWithExtras(ordinary,b,target);
  housingPreviews.set(item,{level:state.level,target,cost});
  return cost;
}
function residentialUpgradeCost(item,b,target,remember=false){
const next=RESIDENTIAL_LEVELS[b.id][target-1];
if(!item.nextUpgradeCost){
if(!remember||state.level<next.playerLevel)return null;
item.nextUpgradeCost=rollHousingMaterials(item,b,target,next);
if(HIGH_TECH_BY_HOUSING[b.id])item.upgradeCostVersion=2;
save(false);
}
// Pre-update quotes did not store a version and cost one dedicated unit per level.
return housingCostWithExtras(item.nextUpgradeCost,b,target,item.upgradeCostVersion===2);
}
function housingCostWithExtras(ordinary,b,target,current=true){
const highTech=HIGH_TECH_BY_HOUSING[b.id];
if(!highTech)return ordinary;
const token=target===1?'smart_core':FUTURE_UPGRADE_ITEM[b.id];
return {...ordinary,[token]:1,[highTech]:current?DEDICATED_MATERIAL_COUNTS[target]:target};
}
function developerResourcesEnabled(){return townCloud?.developerResourcesEnabled?.()===true;}
// Guest opt-in is local to this page; never store the flag or synthetic balances.
let guestUnlimited=false,guestModeAvailable=false;
function guestInfiniteResourcesEnabled(){return guestModeAvailable&&guestUnlimited;}
function infiniteResourcesEnabled(){return developerResourcesEnabled()||guestInfiniteResourcesEnabled();}
function infiniteResourcesModeLabel(){return guestInfiniteResourcesEnabled()?'ゲスト無限モード':'開発者モード';}
function renderGuestResources(){
const row=document.getElementById('guestResourcesSettings');
const toggle=document.getElementById('toggleGuestResources');
row.hidden=!guestModeAvailable;
toggle.setAttribute('aria-pressed',String(guestUnlimited));
toggle.textContent=guestUnlimited?'∞ ゲスト無限モード：オン':'∞ ゲスト無限モード：オフ';
}
function updateGuestAvailability(available){
const wasActive=guestInfiniteResourcesEnabled();
guestModeAvailable=available===true;
if(!guestModeAvailable)guestUnlimited=false;
renderGuestResources();
if(wasActive&&!guestUnlimited)update();
}
const DEVELOPER_TOWN_LEVEL=80;
// Only the existing verified developer town is overridden at runtime.
function refreshTownLevel(){
state.highestTownLevel=reachedTownLevel(state.population,state.highestTownLevel,state.populationCurveStart);
state.level=developerResourcesEnabled()?DEVELOPER_TOWN_LEVEL:state.highestTownLevel;
return state.level;
}
function resourceCount(k){if(k==='park_coin')return acquisitionCount(k);return infiniteResourcesEnabled()&&resourceUnlocked(k)?Infinity:k==='coin'?state.coin:state.materials[k]||0}
function resourceAmount(n){return n===Infinity?'∞':String(n);}
function resourceLabel(k){return resourceAmount(resourceCount(k));}
function materialUnlockLevel(k){
const item=Object.hasOwn(HIGH_TECH_ITEMS,k)?HIGH_TECH_ITEMS[k]:null;
return item?Math.max(HIGH_TECH_FACTORY.unlockLevel,RESIDENTIAL_LEVELS[item.housing][0].playerLevel):MATERIALS[k]?.level??Infinity;
}
// Existing stores may still fill orders rolled before the unlock schedule changed.
function existingStoreAccess(id){
  return (id==='furniture_store'&&state.level===10)||(id==='apparel_store'&&state.level>=19&&state.level<21);
}
function resourceUnlocked(k){
if((k==='chair'||k==='hat')&&existingStoreAccess(MATERIALS[k].facility)&&state.grid?.some(cell=>cell?.id===MATERIALS[k].facility))return true;
if(k==='park_coin')return state.level>=exchangeLevel('park');return k==='coin'||Object.hasOwn(MATERIALS,k)&&!MATERIALS[k].legacy&&state.level>=materialUnlockLevel(k);}
function canPay(cost){return Object.entries(cost).every(([k,n])=>resourceUnlocked(k)&&resourceCount(k)>=n)}
// Sandbox resources never change the actual finite inventory saved on disk or in Firestore.
function changeResource(k,n){if(infiniteResourcesEnabled())return;if(k==='park_coin')state.exchange.park+=n;else if(k==='coin')state.coin+=n;else state.materials[k]+=n}
function pay(cost){if(!canPay(cost))return false;Object.entries(cost).forEach(([k,n])=>changeResource(k,-n));return true}
function costLabel(cost){return Object.entries(cost).filter(([,n])=>n>0).map(([k,n])=>(k==='coin'?'🪙 コイン':k==='park_coin'?'🍀 '+TRADE_EXCHANGE.parkName:MATERIALS[k].emoji+' '+MATERIALS[k].name)+' '+n).join(' ／ ')||'無料'}
function cleanCost(value,fallback){if(!value||typeof value!=='object'||Array.isArray(value))return {...fallback};return Object.fromEntries(Object.entries(value).filter(([k,n])=>(k==='coin'||k==='park_coin'||Object.prototype.hasOwnProperty.call(MATERIALS,k))&&Number.isSafeInteger(n)&&n>0))}
function refundCost(item,b){return Object.fromEntries(Object.entries(cleanCost(item.constructionCost,legacyCost(b))).map(([k,n])=>[k,Math.floor(n/2)]).filter(([,n])=>n>0))}
function credit(cost){Object.entries(cost).forEach(([k,n])=>changeResource(k,n))}
// This only opens a screen. Production, purchases and exchanges still require
// the existing controls, checks and confirmations.
function acquisitionSource(k){
  if(k==='coin')return {facility:'factory',label:'コイン',mode:'quiz',product:'iron',level:1,unit:'枚'};
  if(Object.hasOwn(TRADE_EXCHANGE.land,k))return {
    facility:'trade_center',label:TRADE_EXCHANGE.land[k],mode:'land',product:k,level:exchangeLevel('land'),unit:'個'
  };
  if(k==='park_coin')return {
    facility:'trade_center',label:TRADE_EXCHANGE.parkName,mode:'park',product:k,level:exchangeLevel('park'),unit:'枚'
  };
  const item=Object.hasOwn(MATERIALS,k)?MATERIALS[k]:null;
  if(!item||item.legacy)return null;
  const level=materialUnlockLevel(k);
  if(Object.hasOwn(TRADE_EXCHANGE.housing,k)){
    const housing=Object.keys(FUTURE_UPGRADE_ITEM).find(id=>FUTURE_UPGRADE_ITEM[id]===k);
    const firstTradeLevel=RESIDENTIAL_LEVELS[housing]?.[housing==='future_home'?0:1]?.playerLevel??exchangeLevel('housing');
    return {facility:'trade_center',label:item.name,mode:'housing',product:k,level:Math.max(level,firstTradeLevel),unit:'個'};
  }
  if(!PRODUCTION_FACILITIES.has(item.facility))return null;
  return {facility:item.facility,label:item.name,mode:quizBasedFactory(item.facility)?'quiz':'craft',product:k,level,unit:'個'};
}
function acquisitionCount(k){
  const landItem=Object.hasOwn(TRADE_EXCHANGE.land,k);
  if(!landItem&&k!=='park_coin')return resourceCount(k);
  if(infiniteResourcesEnabled()&&state.level>=exchangeLevel(landItem?'land':'park'))return Infinity;
  return landItem?state.exchange.land[k]??0:state.exchange.park;
}
function renderAcquisitionShortages(root,cost){
  if(!root)return false;
  root.replaceChildren();
  for(const [k,n] of Object.entries(cost||{})){
    const source=acquisitionSource(k);
    if(!source||n<=0)continue;
    const building=BUILDINGS.find(b=>b.id===source.facility);
    if(!building)continue;
    const level=Math.max(source.level,requiredConstructionLevel(building));
    const missing=Math.max(0,n-acquisitionCount(k));
    if(!missing&&state.level>=level)continue;
    const button=document.createElement('button');
    button.type='button';button.className='acquisition-link';button.dataset.missingItem=k;
    const label=document.createElement('strong');
    label.textContent=source.label+(missing?' あと'+missing+source.unit:'');
    const where=document.createElement('small');
    where.textContent=state.level<level?'街Lv.'+level+'で解放 ›':building.name+'へ ›';
    button.append(label,where);
    button.addEventListener('click',()=>openAcquisitionSource(k));
    root.append(button);
  }
  root.hidden=!root.childElementCount;
  return !root.hidden;
}
function withAcquisitionShortages(card,cost){
  const actions=document.createElement('div');
  actions.className='acquisition-shortages';
  if(!renderAcquisitionShortages(actions,cost))return card;
  const wrap=document.createElement('div');wrap.className='acquisition-card';wrap.append(card,actions);return wrap;
}
function openAcquisitionSource(k){
  const source=acquisitionSource(k);
  if(!source)return;
  const building=BUILDINGS.find(b=>b.id===source.facility);
  if(!building)return;
  const level=Math.max(source.level,requiredConstructionLevel(building));
  const anchor=state.grid.findIndex(cell=>cell?.id===source.facility);
  const category=BUILDING_CATEGORIES.find(group=>group.ids.includes(source.facility));
  const isTrade=source.facility==='trade_center';
  if(restrictedStarterStep!==null&&!(source.facility==='factory'&&anchor>=0&&starterGuideAllowsMaterial(source.product))){
    toast('まずチュートリアルの手順を進めてね。');return;
  }
  if(isTrade&&!saveWritable&&anchor>=0){toast('セーブを読み込めないため、取引できないよ。');return;}
  closeActionConfirm();
  setFactoryQuizOpen(false);
  if(tradeDialog.open)tradeDialog.close();
  if(landDialog.open)landDialog.close();
  if(state.selected)cancelSelectedTool();
  if(anchor<0||state.level<requiredConstructionLevel(building)){
    if(!category)return;
    renderMenu.activeCategory=category.name;renderMenu();setMenuOpen(true);
    const root=document.getElementById('buildings');
    const hint=document.createElement('p');hint.className='acquisition-notice';
    hint.textContent=state.level<level?source.label+'は街Lv.'+level+'で入手できるよ。入手先：'+building.name:
      source.label+'の入手先：'+building.name+'を建てよう。';
    const heading=root.querySelector('.category-detail-top');
    if(heading)heading.after(hint);else root.prepend(hint);
    const card=root.querySelector('[data-build-id="'+source.facility+'"]');
    card?.classList.add('acquisition-target');
    if(card&&!card.disabled){card.focus({preventScroll:true});card.scrollIntoView({block:'nearest'});}
    else{hint.tabIndex=-1;hint.focus({preventScroll:true});hint.scrollIntoView({block:'nearest'});}
    return;
  }
  if(isTrade){
    openTradeCenter(anchor);
    if(!tradeDialog.open)return;
    tradeMode='exchange';exchangeType.value=source.mode;
    renderTradeMode(source.product);
    tradeNotice.textContent=state.level<level?source.label+'は街Lv.'+level+'で解放されるよ。':source.label+'の交換先だよ。内容を確認してね。';
    (exchangeItem.disabled?exchangeType:exchangeItem).focus({preventScroll:true});
    return;
  }
  startFactoryQuiz(anchor);
  if(activeProductionFacility()!==source.facility)return;
  const unlocked=state.level>=level;
  document.getElementById('productionStatus').textContent=!unlocked?source.label+'は街Lv.'+level+'で解放されるよ。':
    k==='coin'?'工場の英単語クイズで正解すると難易度に応じてコインを1〜3枚もらえるよ。':source.label+'の入手先だよ。';
  if(unlocked&&source.mode==='quiz'){chooseMaterial(source.product);return;}
  const product=document.querySelector('#productionChoices [data-product="'+source.product+'"]');
  if(product){
    product.classList.add('acquisition-target');
    const target=product.closest('.acquisition-card')||product;
    target.scrollIntoView({block:'nearest'});
    if(!product.disabled)product.focus({preventScroll:true});
    else target.querySelector('.acquisition-link')?.focus({preventScroll:true});
  }
}
const TRADE_MAX_QUANTITY=99;
const TRADE_CENTER=BUILDINGS.find(b=>b.id==='trade_center');
const tradeDialog=document.getElementById('tradeDialog');
const tradeForm=document.getElementById('tradeForm');
const tradeItem=document.getElementById('tradeItem');
const tradeQuantity=document.getElementById('tradeQuantity');
const tradeBuy=document.getElementById('tradeBuy');
const tradeSell=document.getElementById('tradeSell');
const tradeNotice=document.getElementById('tradeNotice');
let tradeAnchor=null,tradeMode='buy';

// 仮の固定価格。基本素材は解放段階別。加工品は材料の売値と生産数で評価する。
function basicTradePrice(item,mode){
const tier=item.level>=19?2:item.level>=11?1:0;
return (mode==='buy'?4:1)+tier;
}
const tradeSellPrices=new Map();
function tradeUnitPrice(k,mode){
if(!Object.hasOwn(PRODUCTION_ITEMS,k))return null;
const item=PRODUCTION_ITEMS[k];
if(item.facility==='factory')return basicTradePrice(item,mode);
if(mode!=='sell')return null;
if(!tradeSellPrices.has(k)){
const recipe=RECIPES[k];
const inputs=Object.entries(recipe.cost).reduce((sum,[id,n])=>sum+tradeUnitPrice(id,'sell')*n,0);
tradeSellPrices.set(k,Math.floor(inputs/recipe.amount)+1);
}
return tradeSellPrices.get(k);
}
function activeTradeCenter(){
return tradeDialog?.open&&Number.isInteger(tradeAnchor)&&state.grid[tradeAnchor]?.id===TRADE_CENTER.id&&state.level>=requiredConstructionLevel(TRADE_CENTER);
}
function tradeQuote(k,mode,quantity){
if(!activeTradeCenter()||!saveWritable)return {error:'この街では取引できないよ。'};
if(tradeMode==='exchange'||mode!=='buy'&&mode!=='sell')return {error:'購入か売却を選んでね。'};
const unit=tradeUnitPrice(k,mode);
if(unit===null||!resourceUnlocked(k))return {error:'取引する品物を選んでね。'};
if(!Number.isSafeInteger(quantity)||quantity<1||quantity>TRADE_MAX_QUANTITY)return {error:'個数は1〜'+TRADE_MAX_QUANTITY+'個で入力してね。'};
const total=quantity*unit;
const cost=mode==='buy'?{coin:total}:{[k]:quantity};
const gain=mode==='buy'?{[k]:quantity}:{coin:total};
if(!canPay(cost))return {total,error:mode==='buy'?'コインが足りないよ。':'持っている個数を超えているよ。'};
if(!infiniteResourcesEnabled()&&Object.entries(gain).some(([id,n])=>!Number.isSafeInteger(resourceCount(id)+n)))return {total,error:'これ以上は持てないよ。'};
return {total,cost,gain};
}
function renderTradeQuote(){
const quantity=tradeQuantity.valueAsNumber,k=tradeItem.value;
const quote=tradeQuote(k,tradeMode,quantity),buying=tradeMode==='buy';
document.getElementById('tradeBalance').textContent='🪙 コイン '+resourceLabel('coin');
document.getElementById('tradeOwned').textContent=k?'所持：'+resourceLabel(k)+' 個':'';
document.getElementById('tradeTotal').textContent=quote.total===undefined?'':(buying?'支払い：':'受け取り：')+quote.total+' コイン';
document.getElementById('tradeHint').textContent=k?(quote.error||''):(buying?'購入できる基本素材がないよ。':tradeItem.disabled?'売れる品物を持っていないよ。':'次に売る品物を選んでね。');
tradeQuantity.disabled=!k;
const insufficient=k&&Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=TRADE_MAX_QUANTITY&&Number.isFinite(quote.total)&&quote.error;
renderAcquisitionShortages(document.getElementById('tradeShortages'),insufficient?(buying?{coin:quote.total}:{[k]:quantity}):null);
const submit=document.getElementById('tradeSubmit');submit.disabled=!!quote.error;
submit.textContent=buying?'購入する':'売却する';
return quote;
}
function renderTradeItems(preferred){
const buying=tradeMode==='buy';
tradeBuy.setAttribute('aria-pressed',String(buying));tradeSell.setAttribute('aria-pressed',String(!buying));
const items=Object.entries(PRODUCTION_ITEMS).filter(([k,item])=>resourceUnlocked(k)&&(buying?item.facility==='factory':resourceCount(k)>0));
tradeItem.replaceChildren();
for(const [k,item] of items){
const option=document.createElement('option');option.value=k;
option.textContent=item.emoji+' '+item.name+'（'+tradeUnitPrice(k,tradeMode)+'コイン／個）';
tradeItem.append(option);
}
if(!items.length){
const option=document.createElement('option');option.textContent=buying?'購入できる品物なし':'売却できる品物なし';option.value='';tradeItem.append(option);
}else if(items.some(([k])=>k===preferred))tradeItem.value=preferred;
else if(preferred){
const option=document.createElement('option');option.textContent='次に売る品物を選択';option.value='';option.disabled=true;
tradeItem.prepend(option);tradeItem.value='';
}
tradeItem.disabled=!items.length;
renderTradeQuote();
}
function openTradeCenter(anchor){
if(!tradeDialog||tradeDialog.open||state.grid[anchor]?.id!==TRADE_CENTER.id)return;
const level=requiredConstructionLevel(TRADE_CENTER);
if(state.level<level){toast(TRADE_CENTER.name+'は街 Lv.'+level+' で利用できるよ');return;}
if(!saveWritable){toast('セーブを読み込めないため、取引できないよ');return;}
setMenuOpen(false);tradeAnchor=anchor;tradeMode='buy';tradeQuantity.value='1';tradeNotice.textContent='';
tradeDialog.showModal();tradeDialog.scrollTop=0;renderTradeMode();
}
const exchangeForm=document.getElementById('exchangeForm');
const exchangeType=document.getElementById('exchangeType');
const exchangeItem=document.getElementById('exchangeItem');
const exchangeQuote=document.getElementById('exchangeQuote');
const exchangeStock=document.getElementById('exchangeStock');
const exchangeSubmit=document.getElementById('exchangeSubmit');
const tradeExchange=document.getElementById('tradeExchange');
const exchangeLevel=type=>type==='land'?TRADE_EXCHANGE.landLevel:type==='housing'?RESIDENTIAL_LEVELS.future_home[0].playerLevel:requiredConstructionLevel(TRADE_CENTER);
function exchangeTypes(){return ['land','housing','park'];}
function housingExchangeChoices(level){
return Object.entries(FUTURE_UPGRADE_ITEM)
.filter(([id])=>level>=RESIDENTIAL_LEVELS[id][id==='future_home'?0:1].playerLevel)
.map(([,item])=>[item,TRADE_EXCHANGE.housing[item]]);
}
function ensureExchangeOrder(type){
const key=type+'Order';
if(!state.exchange[key]&&activeTradeCenter()&&saveWritable&&state.level>=exchangeLevel(type)){
state.exchange[key]=TRADE_EXCHANGE.draw(state.level);
if(state.exchange[key]&&!save(false))state.exchange[key]=null;
}
}
function exchangePrice(type,k){
if(!activeTradeCenter()||!saveWritable||tradeMode!=='exchange'||!exchangeTypes().includes(type))return null;
if(state.level<exchangeLevel(type))return null;
if(type==='park'){
const amount=TRADE_EXCHANGE.parkValue(k);
if(amount===null||!resourceUnlocked(k))return null;
return {cost:{[k]:1},amount};
}
if(type==='land'&&!Object.hasOwn(TRADE_EXCHANGE.land,k))return null;
if(type==='housing'&&!housingExchangeChoices(state.level).some(([id])=>id===k))return null;
const order=state.exchange[type+'Order'];
const cost=type==='housing'?TRADE_EXCHANGE.housingCost(order):TRADE_EXCHANGE.cost(order);
return cost?{cost,amount:1}:null;
}
function renderExchangeQuote(){
const type=exchangeType.value,k=exchangeItem.value;
const height=exchangeLevel(type),locked=state.level<height;
const quote=exchangePrice(type,k);
const wallet=type==='land'?Object.entries(TRADE_EXCHANGE.land).map(([id,name])=>name+' '+resourceAmount(acquisitionCount(id))+'個').join(' ／ '):
type==='housing'?Object.entries(TRADE_EXCHANGE.housing).map(([id,name])=>name+' '+resourceLabel(id)+'個').join(' ／ '):
'所持：'+TRADE_EXCHANGE.parkName+' '+resourceAmount(acquisitionCount('park_coin'))+'枚';
exchangeStock.textContent=wallet;
const reward=type==='land'?TRADE_EXCHANGE.land[k]+' ×1':type==='housing'?TRADE_EXCHANGE.housing[k]+' ×1':TRADE_EXCHANGE.parkName+' ×'+quote?.amount+'枚';
const labels=quote?Object.entries(quote.cost).map(([id,n])=>MATERIALS[id].name+' ×'+n+'（所持 '+resourceLabel(id)+'）').join('、'):'';
const affordable=!!quote&&canPay(quote.cost);
exchangeQuote.textContent=locked?'街Lv.'+height+' で解放':
!quote?(type==='park'?'交換できる加工品を持っていないよ。':'交換の要求を読み込めなかったよ。'):
'渡す：'+labels+'\n受け取る：'+reward+(affordable?'':'\n必要な品物が足りないか、まだ解放されていないよ。');
renderAcquisitionShortages(document.getElementById('exchangeShortages'),quote?.cost);
const balance=type==='land'?state.exchange.land[k]:type==='housing'?resourceCount(k):state.exchange.park;
exchangeSubmit.disabled=!affordable||(!infiniteResourcesEnabled()&&!Number.isSafeInteger(balance+quote.amount));
return exchangeSubmit.disabled?null:quote;
}
function renderExchange(preferred){
const type=exchangeType.value,locked=state.level<exchangeLevel(type);
if(type!=='park')ensureExchangeOrder(type);
const choices=type==='land'?Object.entries(TRADE_EXCHANGE.land):
type==='park'?Object.entries(PRODUCTION_ITEMS).filter(([id])=>TRADE_EXCHANGE.isCrafted(id)&&resourceUnlocked(id)&&resourceCount(id)>0)
.map(([id,item])=>[id,item.name+'（'+TRADE_EXCHANGE.parkValue(id)+'枚）']):housingExchangeChoices(state.level);
document.getElementById('exchangeChoice').hidden=locked;
document.getElementById('exchangeItemLabel').textContent=type==='park'?'渡す加工品':'受け取るアイテム';
exchangeItem.replaceChildren();
for(const [value,label] of choices){
const option=document.createElement('option');option.value=value;option.textContent=label;exchangeItem.append(option);
}
if(choices.some(([id])=>id===preferred))exchangeItem.value=preferred;
else if(preferred&&type==='park'&&choices.length){
const option=document.createElement('option');option.value='';option.textContent='次の加工品を選択';
exchangeItem.prepend(option);exchangeItem.value='';
}
exchangeItem.disabled=locked||!choices.length;
renderExchangeQuote();
}
function submitExchange(e){
e.preventDefault();
const type=exchangeType.value,k=exchangeItem.value;
const quote=renderExchangeQuote();if(!quote)return;
const received=k;
const label=type==='land'?TRADE_EXCHANGE.land[received]:type==='housing'?TRADE_EXCHANGE.housing[received]:TRADE_EXCHANGE.parkName;
if(infiniteResourcesEnabled()){
tradeNotice.textContent='試しに交換：'+label+' ×'+quote.amount+'。'+infiniteResourcesModeLabel()+'のため所持数は変わらないよ。';return;
}
const beforeMaterials={...state.materials},beforeExchange=TRADE_EXCHANGE.clean(state.exchange);
if(!pay(quote.cost))return;
if(type==='park')state.exchange.park+=quote.amount;
else {
if(type==='land')state.exchange.land[received]++;
else changeResource(received,1);
state.exchange[type+'Order']=TRADE_EXCHANGE.draw(state.level);
}
const beforeMissions=state.missions;
state.missions=MayorMissions.increment(beforeMissions,'trade');
if(!save(false)){
state.materials=beforeMaterials;state.exchange=beforeExchange;state.missions=beforeMissions;
tradeNotice.textContent='保存できなかったため、交換を取り消したよ。';
renderExchangeQuote();return;
}
update();renderExchange(k);
tradeNotice.textContent=label+' ×'+quote.amount+' を受け取ったよ。';
}
function renderTradeMode(preferred){
const exchanging=tradeMode==='exchange';
tradeForm.hidden=exchanging;exchangeForm.hidden=!exchanging;
tradeExchange.setAttribute('aria-pressed',String(exchanging));
if(exchanging){
tradeBuy.setAttribute('aria-pressed','false');tradeSell.setAttribute('aria-pressed','false');
renderExchange(preferred);
}else renderTradeItems(preferred);
}
const openCityStats=CityStats.bind();
let currentSupply;
const taxDialog=document.getElementById('taxDialog');
const taxCollect=document.getElementById('taxCollect');
let taxTimer=null,taxAnchor=null;
// Rebuilt from the current town on each update, never persisted as a second source of truth.
let leisure=TownLeisure.summarize([],[],MAP_COLS),baseTax=0;
function bonusNumber(value,places=2){
  const rounded=Number(value.toFixed(places));
  return rounded===0&&value>0?String(Number(value.toPrecision(2))):String(rounded);
}
function taxBoostLabel(){
  return '税収 ＋'+bonusNumber(TOWN_TAX.bonusPercent(leisure.total),3)+'%';
}
const salesGift=document.getElementById('salesGift'),salesScreen={};
let salesAnchor=-1,salesReady=false,marketUI=null;
function salesEnabled(){
  return !!marketUI&&salesAnchor>=0&&saveWritable&&!guestInfiniteResourcesEnabled()&&
    state.level>=requiredConstructionLevel(TRADE_CENTER);
}
function showSales(ready){
  salesReady=ready;
  if(!ready)salesGift.hidden=true;
}
salesGift.addEventListener('click',()=>{
  if(!salesReady||salesGift.hidden||!salesEnabled()||activeVisit||state.selected||
     placementPreview||restrictedStarterStep!==null||tradeDialog.open)return;
  openTradeCenter(salesAnchor);
  if(activeTradeCenter())marketUI.openMine();
});
const bankGift=document.getElementById('bankGift');
const bankScreen={};
let bankAnchor=-1,bankReady=false,bankWake=null;
function canCollectTax(tax){
  return saveWritable&&!infiniteResourcesEnabled()&&tax.amount>0&&Number.isSafeInteger(state.coin+tax.amount);
}
function refreshBankGift(){
  clearTimeout(bankWake);
  bankWake=null;
  const tax=TOWN_TAX.quote(state.tax,Date.now());
  bankReady=bankAnchor>=0&&canCollectTax(tax);
  if(!bankReady)bankGift.hidden=true;
  if(taxDialog.open)renderTownTax(tax);
  // A quiet map may cross a tax tick without a town update. Never poll the grid per frame.
  if(bankAnchor>=0&&!tax.amount&&tax.nextMs!==null){
    bankWake=setTimeout(refreshBankGift,Math.max(1,tax.nextMs));
  }
}
function updateBankTax(satisfaction){
  bankAnchor=state.grid.findIndex(item=>item?.id==='bank');
  baseTax=TOWN_TAX.cap(state.population,satisfaction.score);
  state.tax=TOWN_TAX.reconcile(state.tax,Date.now(),bankAnchor>=0,TOWN_TAX.cap(state.population,satisfaction.score,leisure.total));
  refreshBankGift();
}
bankGift.addEventListener('click',()=>{
  if(bankGift.hidden||state.selected||placementPreview||restrictedStarterStep!==null)return;
  refreshBankGift();
  if(bankReady)openTownTax(bankAnchor);
});
function renderTownTax(tax=TOWN_TAX.quote(state.tax,Date.now())){
document.getElementById('taxAmount').textContent='受け取れる税収：'+tax.amount+' コイン';
document.getElementById('taxCap').textContent='8時間で '+tax.cap+' コイン';
document.getElementById('taxRate').textContent=taxBoostLabel();
document.getElementById('taxBreakdown').textContent='基本 '+baseTax+' ＋ 施設ボーナス '+bonusNumber(tax.cap-baseTax,6)+' コイン';
document.getElementById('taxRemainder').textContent=tax.remainder>0
  ?'受け取り時に端数の '+(tax.remainder>=.99995?'約1':bonusNumber(tax.remainder,4))+' コインを繰り越すよ。'
  :'1コイン未満の端数は次回に繰り越すよ。';
document.getElementById('taxStatus').textContent=!saveWritable?'セーブを読み込めないため受け取れないよ。':infiniteResourcesEnabled()?infiniteResourcesModeLabel()+'では税収を受け取れないよ。':tax.cap===0?'人口や満足度が上がると税収が発生するよ。':tax.atCap?'上限までたまったよ。':tax.nextMs===null?'税収は10分ごとにたまるよ。':'次の加算まで約 '+Math.max(1,Math.ceil(tax.nextMs/60000))+' 分';
taxCollect.disabled=!canCollectTax(tax);
}
function openTownTax(anchor){
if(state.grid[anchor]?.id!=='bank'||taxDialog.open)return;
setMenuOpen(false);taxAnchor=anchor;
renderTownTax();taxDialog.showModal();
clearInterval(taxTimer);taxTimer=setInterval(renderTownTax,15000);
}
taxDialog.addEventListener('close',()=>{
 if(!taxDialog.open){clearInterval(taxTimer);taxTimer=null;taxAnchor=null;}
});
taxCollect.addEventListener('click',()=>{
if(!taxDialog.open||state.grid[taxAnchor]?.id!=='bank'||!saveWritable||infiniteResourcesEnabled())return;
const result=TOWN_TAX.collect(state.tax,Date.now());
if(!result.amount||!Number.isSafeInteger(state.coin+result.amount))return;
const previousTax=state.tax,previousCoin=state.coin,previousMissions=state.missions;
const previousHistory=state.history;
state.history=CityStats.receipt(previousHistory,result.amount,Date.now());
state.tax=result.state;state.coin+=result.amount;
state.missions=MayorMissions.increment(previousMissions,'tax',result.amount);
if(!save(false)){state.history=previousHistory;state.tax=previousTax;state.coin=previousCoin;state.missions=previousMissions;return;}
update();
toast('税収 '+result.amount+' コインを受け取ったよ！');
});
function bindTradeCenter(){
if(!tradeDialog)return;
const setMode=mode=>{
if(tradeMode===mode)return;
tradeMode=mode;tradeQuantity.value='1';tradeNotice.textContent='';renderTradeMode();
};
tradeBuy.addEventListener('click',()=>setMode('buy'));tradeSell.addEventListener('click',()=>setMode('sell'));
tradeExchange.addEventListener('click',()=>setMode('exchange'));
exchangeType.addEventListener('change',()=>{tradeNotice.textContent='';renderExchange();});
exchangeItem.addEventListener('change',()=>{tradeNotice.textContent='';renderExchangeQuote();});
exchangeForm.addEventListener('submit',submitExchange);
tradeItem.addEventListener('change',()=>{tradeQuantity.value='1';tradeNotice.textContent='';renderTradeQuote();});
tradeQuantity.addEventListener('input',()=>{tradeNotice.textContent='';renderTradeQuote();});
tradeDialog.addEventListener('close',()=>{if(!tradeDialog.open)tradeAnchor=null;});
tradeForm.addEventListener('submit',e=>{
e.preventDefault();
const k=tradeItem.value,quantity=tradeQuantity.valueAsNumber;
const quote=renderTradeQuote();
if(quote.error)return;
const beforeCoin=state.coin,beforeItem=state.materials[k];
if(!pay(quote.cost))return;
credit(quote.gain);
if(!save(false)){
state.coin=beforeCoin;state.materials[k]=beforeItem;
tradeNotice.textContent='保存できなかったため、取引を取り消したよ。';
renderTradeQuote();return;
}
update();
tradeNotice.textContent=PRODUCTION_ITEMS[k].name+' ×'+quantity+' を'+(tradeMode==='buy'?'購入':'売却')+'したよ。'+(infiniteResourcesEnabled()?'（'+infiniteResourcesModeLabel()+'：通常の残高は変わらないよ）':'');
tradeQuantity.value='1';renderTradeItems(k);
});
}
const landDialog=document.getElementById('landDialog');
const landDirection=document.getElementById('landDirection');
const landButton=document.getElementById('openLandExpansion');
const landConfirm=document.getElementById('confirmLandExpansion');
const landStatus=document.getElementById('landStatus');
let openLandIds=new Set(),landMask=[];
let landTarget=null;
function rebuildLandMask(){
openLandIds=new Set([...landMap.baseIds(state.land),...state.land.bought,...state.land.existing]);
landMask=new Uint8Array(TOTAL);
for(const plot of landMap.plots)if(openLandIds.has(plot.id))for(const i of plot.cells)landMask[i]=1;
}
function landCellOpen(i){return Number.isInteger(i)&&i>=0&&i<TOTAL&&landMask[i]===1;}
const sceneryClearing=new Set();
function setTownEntrance(savedAnchor){
const bounds=landMap.startBounds(state.land);
state.entrance=TownEntrance.plan(MAP_COLS,bounds,state.grid,landMask,savedAnchor);
// Keep the tutorial and the road join clear of trees. These cells remain buildable.
sceneryClearing.clear();
function clearAround(row,col,radius){
  for(let r=Math.max(0,row-radius);r<=row+radius;r++){
    for(let c=col-radius;c<=col+radius;c++){
      if((r-row)**2+(c-col)**2<=radius**2)sceneryClearing.add(r*MAP_COLS+c);
    }
  }
}
if(state.land.startEdge==='north')clearAround((bounds.top+bounds.bottom)/2,MAP_COLS/2,11);
if(state.entrance)clearAround(state.entrance.row,state.entrance.anchor%MAP_COLS,2);
}
function carryExistingLand(){
const found=landMap.occupiedPlots(state.grid,item=>{
const def=BUILDINGS.find(b=>b.id===item.id);
return def?[def.cols,def.rows]:[1,1];
});
const alreadyOpen=new Set([...state.land.bought,...landMap.baseIds(state.land)]);
state.land.existing=[...new Set([...state.land.existing,...found])].filter(id=>!alreadyOpen.has(id));
rebuildLandMask();
}
function grantFirstLandReward(){
if(!saveWritable||guestInfiniteResourcesEnabled()||state.land.starterGranted||state.highestTownLevel<TRADE_EXCHANGE.landLevel)return;
state.land.starterGranted=true;
for(const k of Object.keys(TRADE_EXCHANGE.land)){
if(Number.isSafeInteger(state.exchange.land[k]+1))state.exchange.land[k]++;
}
}
const landColors=['#3785bc','#46ae76','#edcb4d','#ea8934','#d44d53'];
function landCandidates(dir){
return landMap.available(dir,openLandIds,state.land.mode)
.sort((a,b)=>landMap.nextCost(state.land,a)-landMap.nextCost(state.land,b));
}
function renderLandPrices(target){
const canvas=document.getElementById('landPrices'),ctx=canvas.getContext('2d');
const step=canvas.width*LAND_EXPANSION.SIZE/MAP_COLS;
ctx.fillStyle='#18354a';ctx.fillRect(0,0,canvas.width,canvas.height);
for(const p of landMap.plots){
ctx.fillStyle=landColors[openLandIds.has(p.id)?0:landMap.nextCost(state.land,p)];
ctx.fillRect(p.c*step,p.r*step,step-1,step-1);
}
const unit=canvas.width/MAP_COLS;
ctx.fillStyle='#172a40';
for(const i of state.entrance?.reserved??[]){
ctx.fillRect(i%MAP_COLS*unit,Math.floor(i/MAP_COLS)*unit,unit,unit);
}
if(target){
ctx.strokeStyle='#fff';ctx.lineWidth=3;
ctx.strokeRect(target.c*step+1.5,target.r*step+1.5,step-4,step-4);
}
}
function landQuote(){
const plot=landTarget??landCandidates(landDirection.value)[0];
const eligible=Boolean(plot)&&(!landTarget||Object.keys(LAND_EXPANSION.DIRECTIONS).some(dir=>
landMap.available(dir,openLandIds,state.land.mode).includes(plot)));
const cost=landMap.nextCost(state.land,plot);
const enough=cost!==null&&Object.keys(TRADE_EXCHANGE.land).every(id=>acquisitionCount(id)>=cost);
return {plot,cost,eligible,enough,locked:state.level<TRADE_EXCHANGE.landLevel,canSave:saveWritable};
}
function renderLandDialog(){
const {plot,cost,eligible,enough,locked,canSave}=landQuote();
for(const option of landDirection.options){
const count=landCandidates(option.value).length;
option.textContent=LAND_EXPANSION.DIRECTIONS[option.value]+'側（候補 '+count+' 区画）';
}
const owned=Object.entries(TRADE_EXCHANGE.land).map(([id,label])=>label+' '+resourceAmount(acquisitionCount(id))+' / '+cost).join(' ／ ');
renderLandPrices(plot);
document.getElementById('landCost').textContent=plot?'白枠の区画：各'+cost+'個（所持 / 必要）\n'+owned:'この方向は解放済みです。';
const size=state.land.starterSize;
const coast=state.land.startEdge==='north'?'北の海岸沿いの':'';
document.getElementById('landDetails').textContent=(state.land.mode==='starter'?`初期エリアは${coast}${size}×${size}マス。`:'以前から使えたエリアは維持するよ。')+' 解放した追加区画：'+state.land.bought.length+'。';
const reserved=plot?.cells.filter(i=>state.entrance?.reserved.has(i)).length;
if(reserved)document.getElementById('landDetails').textContent+=' この区画のうち'+reserved+'マスは街の入口用で、解放後も建築できないよ。';
const help=landTarget?'地図でタップした区画を解放するよ。':state.land.mode==='starter'?'選んだ方向で、今使える土地に隣り合う区画を1つ開くよ。':'選んだ方向の外周で、中央に近い未解放区画を1つ開くよ。';
landStatus.textContent=!canSave?'セーブを読み込めないため、拡張できないよ。':locked?'街Lv.'+TRADE_EXCHANGE.landLevel+'で解放するよ。':!plot?'この方向に解放できる区画はないよ。':!eligible?'今使える土地に隣り合う区画から解放してね。':!enough?'拡張アイテムが足りないよ。貿易センターで交換できるよ。':help;
renderAcquisitionShortages(document.getElementById('landShortages'),
  canSave&&!locked&&eligible&&plot?Object.fromEntries(Object.keys(TRADE_EXCHANGE.land).map(id=>[id,cost])):null);
landConfirm.disabled=!canSave||locked||!eligible||!enough;
landConfirm.textContent=landTarget?'この8×8マスを解放する':plot?LAND_EXPANSION.DIRECTIONS[landDirection.value]+'側の8×8マスを解放する':'区画を解放する';
}
function refreshLandOverlay(){
if(!scene||!landOverlay||!landBoundary)return;
const matrix=new THREE.Matrix4(),half=(LAND_EXPANSION.SIZE-1)*CELL_SPACING/2;
let n=0;
for(const plot of landMap.plots){
if(openLandIds.has(plot.id))continue;
const tile=tiles[plot.row*MAP_COLS+plot.col];
landOverlay.setColorAt(n,new THREE.Color(landDialog.open?landColors[landMap.nextCost(state.land,plot)]:0x435c6f));
landOverlay.setMatrixAt(n++,matrix.makeTranslation(tile.x+half,.067,tile.z+half));
}
if(landOverlay.instanceColor)landOverlay.instanceColor.needsUpdate=true;
landOverlay.count=n;landOverlay.instanceMatrix.needsUpdate=true;
n=0;
for(const {row,col,horizontal} of landMap.boundaryEdges(openLandIds)){
const x=col*CELL_SPACING-MAP_EDGE_X,z=row*CELL_SPACING-MAP_EDGE_Z;
for(let index=0;index<LAND_EXPANSION.SIZE;index++){
const offset=(index+.5)*CELL_SPACING;
landBoundary.setMatrixAt(n++,matrix.makeTranslation(x+(horizontal?offset:0),.074,z+(horizontal?0:offset)));
}
}
landBoundary.count=n;landBoundary.instanceMatrix.needsUpdate=true;
}
function createLandOverlay(){
const width=LAND_EXPANSION.SIZE*CELL_SPACING;
const geometry=new THREE.PlaneGeometry(width,width).rotateX(-Math.PI/2);
const material=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.61,depthWrite:false});
landOverlay=new THREE.InstancedMesh(geometry,material,landMap.plots.length);
landOverlay.frustumCulled=false;landOverlay.renderOrder=2;
landOverlay.name='locked-land';scene.add(landOverlay);
const dot=new THREE.CircleGeometry(CELL_SPACING*.18,12).rotateX(-Math.PI/2);
const dotMaterial=new THREE.MeshBasicMaterial({color:0xe9ecd5,transparent:true,opacity:.82,depthWrite:false});
// A shared edge is counted once, so the total fits within two edges per plot.
landBoundary=new THREE.InstancedMesh(dot,dotMaterial,landMap.plots.length*2*LAND_EXPANSION.SIZE);
landBoundary.frustumCulled=false;landBoundary.renderOrder=4;
landBoundary.name='land-unlock-boundary';scene.add(landBoundary);
refreshLandOverlay();
}
function focusLandPlot(plot){
const half=(LAND_EXPANSION.SIZE-1)*CELL_SPACING/2,origin=tiles[plot.row*MAP_COLS+plot.col];
const x=origin.x+half,z=origin.z+half;
const offset=camera.position.clone().sub(controls.target).setLength(15);
controls.target.set(x,0,z);camera.position.copy(controls.target).add(offset);controls.update();
}
function openLandDialog(plot=null){
if(landDialog.open||restrictedStarterStep!==null)return;
if(state.selected)cancelSelectedTool();
setMenuOpen(false);
landTarget=plot;
const fromMap=Boolean(plot);
if(!fromMap&&state.land.startEdge==='north'&&!landCandidates(landDirection.value).length){
  landDirection.value=['south','east','west','north'].find(dir=>landCandidates(dir).length)||'south';
}
landDirection.hidden=fromMap;
document.getElementById('landDirectionLabel').hidden=fromMap;
landDialog.showModal();renderLandDialog();refreshLandOverlay();
}
function bindLandExpansion(){
if(!landDialog)return;
const legend=document.getElementById('landLegend');
landColors.forEach((color,i)=>{
const label=document.createElement('span'),dot=document.createElement('span');
dot.style.color=color;dot.textContent='■ ';
label.append(dot,i?i+'個':'解放済');legend.append(label);
});
landButton.addEventListener('click',()=>openLandDialog());
landDialog.addEventListener('close',refreshLandOverlay);
landDirection.addEventListener('change',renderLandDialog);
document.getElementById('landForm').addEventListener('submit',event=>{
event.preventDefault();
if(!landDialog.open)return;
const {plot,cost,eligible,enough,locked,canSave}=landQuote();
if(!eligible||!enough||locked||!canSave){renderLandDialog();return;}
const area=landTarget?'選んだ場所':LAND_EXPANSION.DIRECTIONS[landDirection.value]+'側';
const previousWallet={...state.exchange.land};
if(!infiniteResourcesEnabled()){
for(const k of Object.keys(TRADE_EXCHANGE.land))state.exchange.land[k]-=cost;
}
state.land.bought.push(plot.id);
if(!save(false)){
state.land.bought.pop();state.exchange.land=previousWallet;renderLandDialog();
landStatus.textContent='保存できなかったので、区画もアイテムも変更していないよ。';return;
}
rebuildLandMask();refreshLandOverlay();refreshLandscape();
landDialog.close();if(scene)focusLandPlot(plot);update();
toast('🗺️ '+area+'に8×8マスの区画を解放したよ！');
});
}

function updateMaterialInventory(){
document.getElementById('materialSummary').textContent=state.level===1?'鉄 '+resourceLabel('iron')+' 木材 '+resourceLabel('wood'):'資材・商品'+(infiniteResourcesEnabled()?' ∞':'');
if(!materialsDialog.open)return;
const root=document.getElementById('materialInventory');root.replaceChildren();
const entries=Object.entries(MATERIALS).filter(([k])=>resourceUnlocked(k));
const groups=[['factory','基本素材'],[HIGH_TECH_FACTORY.id,'ハイテク工場'],...(state.level>=RESIDENTIAL_LEVELS.future_home[0].playerLevel?[['housing_tokens','未来型住宅の強化']]:[]),...PRODUCTION_STORES.map(store=>[store.id,store.name])];
for(const [facility,title] of groups){
const items=entries.filter(([,m])=>m.facility===facility);
if(!items.length)continue;
const section=document.createElement('section');section.className='material-inventory-group';
const heading=document.createElement('h3');heading.textContent=title;section.appendChild(heading);
for(const [k,m] of items){
const row=document.createElement('div');row.className='material-inventory-row';
const label=document.createElement('span');label.textContent=m.emoji+' '+m.name;
const amount=document.createElement('strong');amount.textContent=resourceLabel(k)+' 個';row.append(label,amount);section.appendChild(row);
}
root.appendChild(section);
}
if(infiniteResourcesEnabled()){
const section=document.createElement('section');section.className='material-inventory-group';
const heading=document.createElement('h3');heading.textContent='土地拡張・公園用アイテム';section.append(heading);
const special=[...Object.entries(TRADE_EXCHANGE.land),['park_coin',TRADE_EXCHANGE.parkName]];
for(const [id,name] of special){
if(acquisitionCount(id)!==Infinity)continue;
const row=document.createElement('div');row.className='material-inventory-row';
const label=document.createElement('span');label.textContent=name;
const amount=document.createElement('strong');amount.textContent=resourceAmount(acquisitionCount(id))+(id==='park_coin'?' 枚':' 個');
row.append(label,amount);section.append(row);
}
if(section.childElementCount>1)root.append(section);
}
}
function openMaterialInventory(){materialsDialog.showModal();updateMaterialInventory();}
let scene,camera,renderer,controls,raycaster,mouse,tiles=[],moveFootprint,meshes=Array(TOTAL).fill(null),down=null;
let townLighting;
const landscapeBatches=[];
let activeVisit=null;
let categoryFocus=null;
let entranceView=null;
let cameraPanActive=false;
const MAP_DRAG_THRESHOLD=10;
let previewGesture=null;
let pendingAction=null;
let placementPreview=null,placementGhost=null,placementFootprint=null,placementOutline=null,placementCoverage=null,placementIndex=null,placementBuildingId=null,placementSeed=null;
let placementDesign=null,placementPattern=null;
let roadPreviewGroup=null,roadPreviewGeometry=null,roadPreviewMaterial=null,roadPreviewLastIndex=null;
let roadDesign=TownRoads.designs[0];
// Keep traversal order (including crossings and existing roads) separate from the new tiles to build.
const roadPreviewPath=[],roadPreviewCells=new Map();
const roadStartPin={el:document.getElementById('roadStartPin'),get index(){return roadPreviewPath[0]??null;}};
const roadGoalPin={el:document.getElementById('roadGoalPin'),get index(){return roadPreviewPath[roadPreviewPath.length-1]??null;}};
let policeCoverageVisible=true,policeCoverageGroup=null;
let healthCoverageVisible=true,healthCoverageGroup=null;
let fireCoverageVisible=true,fireCoverageGroup=null;
let facilityMove=null,supplyPreview=null;
let leisureCoverageGroup=null,inspectedLeisureAnchor=null;
const leisureRangesHidden=new Set();
let waterIndicatorsGroup=null,powerIndicatorsGroup=null,garbageIndicatorsGroup=null,sewageIndicatorsGroup=null;
function toast(s){const el=document.getElementById('toast');el.textContent=s;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1900)}
function showActionConfirm(title,message,details,confirmLabel,onConfirm,icon='🏗️',cost=null){
pendingAction=onConfirm;
document.getElementById('confirmTitle').textContent=title;
document.getElementById('confirmMessage').textContent=message;
document.getElementById('confirmDetails').textContent=details;
renderAcquisitionShortages(document.getElementById('confirmShortages'),cost);
const button=document.getElementById('confirmAction');
button.textContent=confirmLabel;
button.hidden=!confirmLabel;
button.disabled=!onConfirm;
const panel=document.getElementById('actionConfirm');
panel.querySelector('.action-confirm-icon').textContent=icon;
panel.classList.add('open');
panel.setAttribute('aria-hidden','false');
}
function closeActionConfirm(){
const panel=document.getElementById('actionConfirm');
panel.classList.remove('open');
panel.setAttribute('aria-hidden','true');
pendingAction=null;
}
function runConfirmedAction(){
const action=pendingAction;
closeActionConfirm();
if(action)action();
}
function setSideMenuOpen(menu,toggle,open){
if(open)closeLeisureDetails();
menu.classList.toggle('open',open);
menu.setAttribute('aria-hidden',String(!open));
menu.inert=!open;
toggle.setAttribute('aria-expanded',String(open));
}
function setLearningMenuOpen(open){
const menu=document.getElementById('learningMenu'),toggle=document.getElementById('learningMenuToggle');
setSideMenuOpen(menu,toggle,open);
}
function setMenuOpen(open){
const menu=document.getElementById('gameMenu'),toggle=document.getElementById('menuToggle');
setLearningMenuOpen(false);
if(!open){
state.infraGuideFocus=[];
renderMenu.activeCategory=null;
renderMenu();
}
setSideMenuOpen(menu,toggle,open);
refreshPoliceCoverage();refreshHealthCoverage();refreshFireCoverage();
refreshResidentialServiceStatus();
}
let pendingProduction=null;
function setFactoryQuizOpen(open){
const panel=document.getElementById('factoryQuizPanel');panel.classList.toggle('open',open);panel.setAttribute('aria-hidden',String(!open));
if(!open){studyTimer.cancel();cancelReadingRequest();closeProductionConfirm();state.activeFactory=null;state.activeMaterial=null;state.current=null;state.answered=true;}
}
function activeProductionFacility(){
const id=Number.isInteger(state.activeFactory)?state.grid[state.activeFactory]?.id:null;
const store=STORE_BY_ID.get(id);
return id==='factory'||(id===HIGH_TECH_FACTORY.id&&state.level>=HIGH_TECH_FACTORY.unlockLevel)||(store&&(state.level>=store.unlockLevel||existingStoreAccess(id)))?id:null;
}
function quizBasedFactory(id){return id==='factory'||id===HIGH_TECH_FACTORY.id;}
function recipeLabel(k,n){
return MATERIALS[k].name+' '+resourceLabel(k)+'/'+n;
}
function renderProductionChoices(){
const facility=activeProductionFacility(),root=document.getElementById('productionChoices');root.replaceChildren();
Object.entries(PRODUCTION_CATALOG).filter(([,m])=>m.facility===facility).forEach(([k,m])=>{
const btn=document.createElement('button');btn.type='button';btn.className='build production-choice'+(k===state.activeMaterial?' selected':'');btn.dataset.product=k;
const recipe=RECIPES[k],unlocked=resourceUnlocked(k);
btn.disabled=!unlocked||Boolean(recipe&&!canPay(recipe.cost))||!starterGuideAllowsMaterial(k);
btn.classList.toggle('starter-guide-target',starterGuideSteps[restrictedStarterStep]?.material===k);
if(quizBasedFactory(facility))btn.setAttribute('aria-pressed',String(k===state.activeMaterial));
const icon=document.createElement('span');icon.className='emoji';icon.textContent=m.emoji;icon.setAttribute('aria-hidden','true');
const name=document.createElement('strong');name.textContent=m.name;
const count=document.createElement('small');count.textContent='所持 '+resourceLabel(k);
const detail=document.createElement('small');
detail.textContent=!unlocked?'🔒 街 Lv.'+materialUnlockLevel(k)+' で解放':recipe?(canPay(recipe.cost)?recipe.amount+' 個作る':'材料不足'):facility===HIGH_TECH_FACTORY.id?'長文穴埋めの正解で +1〜5':'難易度 ★'+FACTORY_MIN[k]+'〜5';
btn.append(icon,name,count);
if(recipe&&unlocked){
const ingredients=document.createElement('span');ingredients.className='production-ingredients';
for(const [ingredient,n] of Object.entries(recipe.cost)){
const line=document.createElement('small');line.textContent=recipeLabel(ingredient,n);
line.classList.toggle('ingredient-short',resourceCount(ingredient)<n||!resourceUnlocked(ingredient));ingredients.appendChild(line);
}
btn.appendChild(ingredients);
}
btn.appendChild(detail);btn.addEventListener('click',()=>quizBasedFactory(facility)?chooseMaterial(k):openProductionConfirm(k));root.appendChild(withAcquisitionShortages(btn,unlocked?recipe?.cost:null));
});
renderHighTechExchange(facility);
}
function renderHighTechExchange(facility){
const section=document.getElementById('highTechExchange'),root=document.getElementById('highTechExchangeChoices');
section.hidden=facility!==HIGH_TECH_FACTORY.id;
root.replaceChildren();
if(section.hidden)return;
document.getElementById('highTechExchangeHint').textContent=state.level<HIGH_TECH_EXCHANGE_LEVEL
?'街Lv.'+HIGH_TECH_EXCHANGE_LEVEL+'で解放':'必要な素材を渡して、選んだ建材を1個受け取れるよ。';
for(const [k,item] of Object.entries(HIGH_TECH_ITEMS)){
const recipe=highTechExchangeRecipe(k,state.level);
if(!recipe||!resourceUnlocked(k))continue;
const button=document.createElement('button');button.type='button';button.className='build production-choice';button.dataset.highTechProduct=k;
button.disabled=!canPay(recipe.cost)||!saveWritable;
const name=document.createElement('strong');name.textContent=item.name+' ×1';
const ingredients=document.createElement('span');ingredients.className='production-ingredients';
for(const [id,n] of Object.entries(recipe.cost)){
const line=document.createElement('small');line.textContent=recipeLabel(id,n);
line.classList.toggle('ingredient-short',resourceCount(id)<n||!resourceUnlocked(id));ingredients.append(line);
}
button.append(name,ingredients);button.addEventListener('click',()=>openProductionConfirm(k));root.append(withAcquisitionShortages(button,recipe.cost));
}
}
function productionRecipe(facility,k){
if(facility===HIGH_TECH_FACTORY.id)return saveWritable?highTechExchangeRecipe(k,state.level):null;
return Object.hasOwn(RECIPES,k)&&PRODUCTION_ITEMS[k]?.facility===facility?RECIPES[k]:null;
}
function chooseMaterial(k){
const facility=activeProductionFacility();
if(!quizBasedFactory(facility)||PRODUCTION_CATALOG[k]?.facility!==facility||!resourceUnlocked(k)||!starterGuideAllowsMaterial(k))return;
state.activeMaterial=k;const quiz=document.getElementById('factoryQuizContent');quiz.hidden=false;
if(facility==='factory'&&factoryTier<FACTORY_MIN[k])setFactoryTier(FACTORY_MIN[k]);
nextQuiz();renderProductionChoices();
if(facility!==HIGH_TECH_FACTORY.id)quiz.scrollIntoView({block:'start'});
}
function openProductionConfirm(k){
const dialog=document.getElementById('productionConfirm');
if(!dialog){toast('加工するにはページを読み直してね');return;}
const facility=activeProductionFacility(),recipe=productionRecipe(facility,k);
if(dialog.open||!facility||!recipe||!resourceUnlocked(k)||!canPay(recipe.cost))return;
pendingProduction={k,facility,anchor:state.activeFactory};
const m=MATERIALS[k],exchange=facility===HIGH_TECH_FACTORY.id;
document.getElementById('confirmProduction').textContent=exchange?'交換する':'作る';
document.getElementById('productionConfirmIcon').textContent=m.emoji;
document.getElementById('productionConfirmTitle').textContent=m.name+(exchange?'と交換する？':'を作る？');
document.getElementById('productionConfirmOutput').textContent='できるもの：'+m.name+' ×'+recipe.amount;
document.getElementById('productionConfirmCost').textContent='使うもの\n'+Object.entries(recipe.cost).map(([ingredient,n])=>MATERIALS[ingredient].name+' ×'+n+'（所持 '+resourceLabel(ingredient)+' → '+resourceAmount(resourceCount(ingredient)-n)+'）').join('\n');
dialog.showModal();
}
function closeProductionConfirm(){
pendingProduction=null;
const dialog=document.getElementById('productionConfirm');
if(dialog?.open)dialog.close();
}
function confirmProduction(){
const request=pendingProduction;
if(!request||!document.getElementById('productionConfirm').open)return;
closeProductionConfirm();
if(request.anchor!==state.activeFactory||request.facility!==activeProductionFacility())return;
if(!produceMaterial(request.k))return;
// The refreshed product buttons are newly rendered after completing a recipe.
const product=document.querySelector(request.facility===HIGH_TECH_FACTORY.id?'[data-high-tech-product="'+request.k+'"]':'#productionChoices [data-product="'+request.k+'"]');
(product&&!product.disabled?product:document.getElementById('closeFactoryQuiz')).focus({preventScroll:true});
}
function produceMaterial(k){
const facility=activeProductionFacility(),recipe=productionRecipe(facility,k);
if(!facility||!recipe||!resourceUnlocked(k))return false;
const exchange=facility===HIGH_TECH_FACTORY.id;
const previous=exchange?{...state.materials}:null;
if(exchange&&!infiniteResourcesEnabled()&&!Number.isSafeInteger(resourceCount(k)+recipe.amount))return false;
if(!pay(recipe.cost)){renderProductionChoices();return false;}
changeResource(k,recipe.amount);
if(exchange&&!save(false)){state.materials=previous;renderProductionChoices();return false;}
if(!exchange&&!infiniteResourcesEnabled())state.missions=MayorMissions.increment(state.missions,'craft');
document.getElementById('productionStatus').textContent=MATERIALS[k].name+' を '+recipe.amount+(exchange?' 個受け取ったよ！':' 個生産したよ！');
update();if(!exchange)save(false);renderProductionChoices();return true;
}
function startFactoryQuiz(anchor){
const id=Number.isInteger(anchor)?state.grid[anchor]?.id:null;
if(!PRODUCTION_FACILITIES.has(id))return;
const b=BUILDINGS.find(building=>building.id===id),level=requiredConstructionLevel(b);
if(state.level<level&&!existingStoreAccess(id)){toast(b.name+'は街 Lv.'+level+' で利用できるよ');return;}
studyTimer.cancel();
cancelReadingRequest();
state.selected=null;updateToolStatus();setMenuOpen(false);state.activeFactory=anchor;state.activeMaterial=null;state.current=null;
document.getElementById('factoryQuizTitle').textContent=b.emoji+' '+b.name;
document.getElementById('productionSubtitle').textContent=id===HIGH_TECH_FACTORY.id?'英語の長文穴埋めに正解して建材を作る':id==='factory'?'素材を選択して英語クイズに挑戦':'必要なものをそろえて商品を作る';
document.getElementById('productionStatus').textContent=quizBasedFactory(id)?'生産する素材を選んでね。':'必要数は「所持／必要」の順。材料が足りないときはボタンを押せないよ。';
document.getElementById('factoryQuizContent').hidden=true;renderProductionChoices();setFactoryQuizOpen(true);
document.querySelector('.factory-quiz-card').scrollTop=0;
document.getElementById('closeFactoryQuiz').focus({preventScroll:true});
}
function updateToolStatus(){
const el=document.getElementById('toolStatus');
const text=document.getElementById('toolStatusText');
const labels={road:roadDesign.name,park:'公園',house:'家',cafe:'カフェ',tower:'ビル',factory:'工場',...Object.fromEntries(PRODUCTION_STORES.map(({id,name})=>[id,name])),town_office:'町役場',city_hall:'市役所',mayor_residence:'市長の邸宅',storage_center:'貯蔵センター',bank:'銀行',trade_center:'貿易センター',water_tower:'貯水塔',water_tank:'貯水槽',pumping_station:'ポンプ場',garbage_site:'ゴミ集積所',incinerator:'ゴミ焼却場',recycling_plant:'リサイクル工場',small_fire_station:'小さな消防署',fire_station:'消防署',central_fire_station:'中央消防署',small_sewer_pipe:'小型下水パイプ',sewer_pipe:'下水パイプ',large_sewage_plant:'大型下水処理施設',solar_plant:'太陽光発電',wind_plant:'風力発電所',large_wind_plant:'大型風力発電所',oil_plant:'石油発電所',coal_plant:'石炭発電所',nuclear_plant:'原子力発電所',fusion_plant:'核融合発電所',bulldozer:'撤去',move:'移動'};
text.textContent=state.selected?'選択中：'+(labels[state.selected]||BUILDINGS.find(b=>b.id===state.selected)?.name||state.selected)+(state.selected==='road'?' ｜ スタートを長押し':' ｜ マップをタップしてね'):'';
el.classList.toggle('show',!!state.selected);
}
function cancelSelectedTool(){
clearPlacementPreview();
state.selected=null;
state.moveSource=null;
updateMoveHighlight();
renderMenu.activeCategory=null;
const guide=document.getElementById('guide');
if(guide)guide.textContent='使うツールを選んでね。';
updateToolStatus();
renderMenu();
toast('選択をキャンセルしたよ');
}
function residentialLevel(item){
const levels=RESIDENTIAL_LEVELS[item.id];
return levels&&(item.residentialLevel===0||Number.isInteger(item.residentialLevel)&&levels[item.residentialLevel-1])?item.residentialLevel:1;
}
function residentialStats(item,b){
const level=residentialLevel(item);
return level===0?{pop:0,serviceDemand:0}:level===1?b:RESIDENTIAL_LEVELS[b.id][level-1];
}
const MAX_INFRASTRUCTURE_LEVEL=5;
function infrastructureCapacityKey(building){
return building&&INFRA_UNLOCK_LEVELS[building.id]!==undefined
  ?Object.keys(INFRA_CATEGORY_UNLOCK_LEVELS).find(key=>building[key]>0):undefined;
}
function infrastructureLevel(item){
const value=item?.infrastructureLevel;
return Number.isInteger(value)&&value>=1&&value<=MAX_INFRASTRUCTURE_LEVEL?value:1;
}
function infrastructureCapacity(building,key,level){
// Round only the final capacity so Lv.5 always doubles the base.
return Math.round(building[key]*(level+3)/4);
}
const INFRA_UPGRADE_PERCENT=[0,0,20,25,30,35];
function infrastructureUpgradeCost(building,target){
return {coin:Math.max(1,Math.round(building.coin*INFRA_UPGRADE_PERCENT[target]/100))};
}
function requiredConstructionLevel(b){
const facilityLevel=INFRA_UNLOCK_LEVELS[b.id];
if(facilityLevel===undefined)return b.unlockLevel??RESIDENTIAL_LEVELS[b.id]?.[0].playerLevel??1;
const capacityKey=infrastructureCapacityKey(b);
return Math.max(facilityLevel,INFRA_CATEGORY_UNLOCK_LEVELS[capacityKey]??1);
}
// 最初に建てられる施設（カテゴリ下限を含む）の解放レベル。
function infrastructureUnlockLevel(capacityKey){
return Math.min(...BUILDINGS.filter(b=>b[capacityKey]>0).map(requiredConstructionLevel));
}
function infrastructureUnlocked(capacityKey){
return state.level>=infrastructureUnlockLevel(capacityKey);
}
// 解放案内は施設ID単位で記録し、同時解放はカテゴリ別にまとめる。
function validInfraGuideIds(value){
return Array.isArray(value)?[...new Set(value.filter(id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(INFRA_UNLOCK_LEVELS,id)))]:[];
}
function queueInfraUnlocks(previousLevel){
if(state.level<=previousLevel)return false;
const seen=new Set(state.infraGuideSeen),pending=new Set(state.infraGuidePending);
let added=false;
BUILDINGS.forEach(b=>{
if(!Object.prototype.hasOwnProperty.call(INFRA_UNLOCK_LEVELS,b.id))return;
const level=requiredConstructionLevel(b);
if(level>previousLevel&&level<=state.level&&!seen.has(b.id)&&!pending.has(b.id)){
state.infraGuidePending.push(b.id);pending.add(b.id);added=true;
}
});
return added;
}
function pendingInfraGuideGroups(){
const pending=new Set(state.infraGuidePending),seen=new Set(state.infraGuideSeen);
return Object.entries(INFRA_CATEGORY_CAPACITY).map(([category,capacityKey],order)=>{
const buildings=BUILDINGS.filter(b=>b[capacityKey]>0&&pending.has(b.id)&&!seen.has(b.id)&&state.level>=requiredConstructionLevel(b)).sort((a,b)=>requiredConstructionLevel(a)-requiredConstructionLevel(b));
return {category,buildings,order,level:buildings.length?requiredConstructionLevel(buildings[0]):Infinity};
}).filter(group=>group.buildings.length).sort((a,b)=>a.level-b.level||a.order-b.order);
}
function acknowledgeInfraCategory(category){
const group=pendingInfraGuideGroups().find(group=>group.category===category);
if(!group){state.infraGuideFocus=[];return false;}
const ids=group.buildings.map(b=>b.id),idSet=new Set(ids);
state.infraGuideFocus=ids;
state.infraGuideSeen=[...new Set([...state.infraGuideSeen,...ids])];
state.infraGuidePending=state.infraGuidePending.filter(id=>!idSet.has(id));
return true;
}
function openInfraGuideCategory(category){
if(restrictedStarterStep!==null)return false;
if(!pendingInfraGuideGroups().some(group=>group.category===category))return false;
const dialog=document.getElementById('infraUnlockDialog');
if(dialog.open)dialog.close();
clearPlacementPreview();state.selected=null;state.moveSource=null;updateMoveHighlight();updateToolStatus();
acknowledgeInfraCategory(category);
renderMenu.activeCategory=category;renderMenu();setMenuOpen(true);
const menu=document.getElementById('gameMenu');menu.scrollTop=0;
const heading=document.getElementById('buildings').querySelector('.category-detail-heading');
if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
save(false);return true;
}
function cleanPendingUnlockLevels(value){
return Array.isArray(value)?[...new Set(value.filter(level=>Number.isSafeInteger(level)&&level>=2&&getLevelUnlocks(level).length))].sort((a,b)=>a-b):[];
}
function queueLevelUnlocks(previousLevel){
if(state.level<=previousLevel)return false;
queueInfraUnlocks(previousLevel);
const levels=new Set(state.pendingUnlockLevels);
let any=false;
for(let level=previousLevel+1;level<=Math.min(state.level,highestUnlockLevel());level++){
if(!getLevelUnlocks(level).length)continue;
levels.add(level);any=true;
}
state.pendingUnlockLevels=[...levels].sort((a,b)=>a-b);
return any;
}
function pendingUnlockSummary(){
const summary=new Map();
for(const level of state.pendingUnlockLevels){
if(level<=state.level)summary.set(level,getLevelUnlocks(level));
}
// Upgrade old queued infrastructure notifications without advertising unrelated old items.
for(const {category,buildings} of pendingInfraGuideGroups()){
for(const b of buildings){
const level=requiredConstructionLevel(b);
if(state.pendingUnlockLevels.includes(level))continue;
if(!summary.has(level))summary.set(level,[{name:'建物・インフラ施設',items:[]}]);
summary.get(level)[0].items.push({id:b.id,emoji:b.emoji,name:b.name,detail:category});
}
}
return [...summary.entries()].filter(([,groups])=>groups.length).sort(([a],[b])=>a-b);
}
function showInfraUnlockGuide(){
const summary=pendingUnlockSummary();
const dialog=document.getElementById('infraUnlockDialog');
if(!summary.length||dialog.open||document.querySelector('.hud-dialog[open]')||document.getElementById('actionConfirm').classList.contains('open')||document.getElementById('factoryQuizPanel').classList.contains('open'))return false;
const total=summary.reduce((n,[,groups])=>n+groups.reduce((sum,group)=>sum+group.items.length,0),0);
const banner=document.getElementById('infraUnlockTitle');
banner.textContent='🎉 街 Lv.'+state.level+'！';
document.getElementById('infraUnlockMessage').textContent='新しく解放：'+total+'項目';
const root=document.getElementById('infraUnlockList');root.replaceChildren();
for(const [level,groups] of summary){
const section=document.createElement('section');section.className='level-unlock-section';
const heading=document.createElement('h3');heading.textContent='街 Lv.'+level;section.append(heading);
appendUnlockGroups(section,groups);root.append(section);
}
const links=document.getElementById('infraUnlockLinks');links.replaceChildren();
if(restrictedStarterStep===null){
for(const {category} of pendingInfraGuideGroups()){
const btn=document.createElement('button');btn.type='button';btn.className='action secondary';
btn.textContent=category+'を確認';btn.addEventListener('click',()=>openInfraGuideCategory(category));links.append(btn);
}
}
dialog.showModal();dialog.scrollTop=0;return true;
}
function finishUnlockSummary(){
state.pendingUnlockLevels=state.pendingUnlockLevels.filter(level=>level>state.level);
const ids=new Set(pendingInfraGuideGroups().flatMap(group=>group.buildings.map(b=>b.id)));
state.infraGuideSeen=[...new Set([...state.infraGuideSeen,...ids])];
state.infraGuidePending=state.infraGuidePending.filter(id=>!ids.has(id));
document.getElementById('infraUnlockDialog').close();renderMenu();save(false);
}
function renderInfraGuideLink(root){
if(restrictedStarterStep!==null||!pendingUnlockSummary().length)return;
const panel=document.createElement('div');panel.className='infra-guide-link';
const label=document.createElement('span');label.textContent='🎉 未確認の解放案内';
const btn=document.createElement('button');btn.type='button';btn.className='action';btn.textContent='解放一覧を見る ›';
btn.addEventListener('click',showInfraUnlockGuide);panel.append(label,btn);root.appendChild(panel);
}
function handleCancelToolInput(e){
const target=e.target;
const button=target&&target.closest?target.closest('#cancelTool'):null;
if(!button)return;
e.preventDefault();
e.stopPropagation();
cancelSelectedTool();
}
function isBuildingPlacementActive(){
return !!state.selected&&BUILDINGS.some(b=>b.id===state.selected);
}
function syncCameraGestureMode(){
if(!controls)return;
const pan=cameraPanActive||Boolean(placementPreview);
controls.mouseButtons.LEFT=pan?THREE.MOUSE.PAN:THREE.MOUSE.ROTATE;
controls.touches.ONE=pan?THREE.TOUCH.PAN:THREE.TOUCH.ROTATE;
controls.enabled=!previewGesture?.grabbed;
}
function cancelPreviewGesture(refresh=true){
const gesture=previewGesture;
previewGesture=null;
if(!gesture?.grabbed)return;
syncCameraGestureMode();
if(refresh&&gesture.moved&&placementPreview?.visible)updatePlacementPreview(placementIndex);
}
// Keep the two ends on the map even when the player rotates, pans or zooms between holds.
function projectRoadPin(pin,width,height){
  const tile=tiles[pin.index];
  pin.point??=new THREE.Vector3();
  const p=pin.point.set(tile.x,.16,tile.z).project(camera);
  if(Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1)return false;
  pin.x=Math.round((1+p.x)*width/2);
  pin.y=Math.round((1-p.y)*height/2);
  return true;
}
function drawRoadPin(pin,visible,below,stagger){
  const el=pin.el;
  if(!visible){if(!el.hidden)el.hidden=true;return;}
  if(!el.hidden&&pin.left===pin.x&&pin.top===pin.y&&pin.below===below&&pin.stagger===stagger)return;
  pin.left=pin.x;pin.top=pin.y;pin.below=below;pin.stagger=stagger;
  el.style.setProperty('--x',pin.x+'px');
  el.style.setProperty('--y',pin.y+'px');
  el.style.setProperty('--stem',stagger?'56px':'24px');
  el.toggleAttribute('data-below',below);
  el.hidden=false;
}
function positionRoadPins(){
  const a=roadStartPin,b=roadGoalPin;
  if(a.index===null)return;
  const {clientWidth:w,clientHeight:h}=renderer.domElement;
  const showStart=projectRoadPin(a,w,h);
  const showGoal=a.index!==b.index&&projectRoadPin(b,w,h);
  let top=document.getElementById('gameHud').getBoundingClientRect().bottom+54;
  if(!starterGuidePanel.hidden){
    const guide=starterGuidePanel.getBoundingClientRect();
    if((showStart&&a.x<guide.right+64)||(showGoal&&b.x<guide.right+33))top=Math.max(top,guide.bottom+54);
  }
  let startBelow=a.y<top,goalBelow=b.y<top,staggerStart=false,staggerGoal=false;
  // Separate labels on adjacent tiles. Keep the dots centered on their actual tiles.
  if(showStart&&showGoal&&Math.abs(a.x-b.x)<92&&Math.abs(a.y-b.y)<62){
    const startLower=a.y>=b.y;
    if(Math.min(a.y,b.y)<top){
      startBelow=goalBelow=true;
      staggerStart=startLower;staggerGoal=!startLower;
    }else if(Math.max(a.y,b.y)>document.getElementById('placementControls').getBoundingClientRect().top-54){
      startBelow=goalBelow=false;
      staggerStart=!startLower;staggerGoal=startLower;
    }else{
      startBelow=startLower;goalBelow=!startLower;
    }
  }
  drawRoadPin(a,showStart,startBelow,staggerStart);
  drawRoadPin(b,showGoal,goalBelow,staggerGoal);
}
function disposeRoadPreviewObjects(){
if(roadPreviewGroup&&scene)scene.remove(roadPreviewGroup);
if(roadPreviewGeometry)roadPreviewGeometry.dispose();
if(roadPreviewMaterial)roadPreviewMaterial.dispose();
roadPreviewGroup=null;roadPreviewGeometry=null;roadPreviewMaterial=null;
roadPreviewCells.clear();roadPreviewPath.length=0;roadPreviewLastIndex=null;
roadStartPin.el.hidden=roadGoalPin.el.hidden=true;
roadGoalPin.el.toggleAttribute('data-editing',false);
}
function updateRoadPreviewStatus(editing=false){
const count=roadPreviewCells.size;
const status=document.getElementById('placementStatus');
const confirm=document.getElementById('confirmPlacement');
const same=roadStartPin.index!==null&&roadStartPin.index===roadGoalPin.index;
const startLabel=roadStartPin.el.firstElementChild;
const text=same?'スタート・ゴール':'スタート';
if(startLabel.textContent!==text){
  startLabel.textContent=text;
  roadStartPin.el.toggleAttribute('data-both',same);
}
roadGoalPin.el.toggleAttribute('data-editing',editing);
const blocked=roadPreviewLastIndex!==null&&roadPreviewLastIndex!==roadGoalPin.index;
let message=roadPreviewPath.length<2?'ゴールはドラッグか長押しで指定。':'そのまま戻るか、ゴールをドラッグして短くできるよ。';
if(editing)message=roadPreviewPath.length>1?'道をなぞって戻ると、その分だけ取り消せるよ。':'スタートまで戻ったよ。';
if(blocked)message=state.entrance?.reserved.has(roadPreviewLastIndex)?'街の入口には敷けないよ。':landCellOpen(roadPreviewLastIndex)?'建物の上には敷けないよ。':'未解放の土地には敷けないよ。';
else if(!count)message=roadGoalPin.index!==null?'道路から空きマスまで延ばそう。':'スタートを長押ししよう。';
if(status){
  const firstHold=restrictedStarterStep!==null&&roadPreviewPath.length===1&&!blocked&&!editing;
  status.textContent=firstHold?'押したままなぞると、道路が延びるよ。':(count?count+'マスを✓で設置。':'')+message;
}
if(confirm)confirm.disabled=count===0;
}
function addRoadPreviewCell(index){
// Existing roads are valid connection points, but never count them as new roads.
if(!landCellOpen(index)||state.entrance?.reserved.has(index)||(state.grid[index]&&!isRoad(index))||index===roadGoalPin.index)return;
roadPreviewPath.push(index);
if(state.grid[index])return;
const planned=roadPreviewCells.get(index);
if(planned){planned.visits++;return;}
if(!roadPreviewGroup){
roadPreviewGroup=new THREE.Group();
roadPreviewGeometry=new THREE.BoxGeometry(CELL_SPACING,.14,CELL_SPACING);
roadPreviewMaterial=new THREE.MeshBasicMaterial({color:roadDesign.preview,transparent:true,opacity:.48,depthWrite:false});
scene.add(roadPreviewGroup);
}
const mesh=new THREE.Mesh(roadPreviewGeometry,roadPreviewMaterial);
const tile=tiles[index];
mesh.position.set(tile.x,.085,tile.z);
mesh.renderOrder=5;
roadPreviewGroup.add(mesh);
roadPreviewCells.set(index,{mesh,visits:1});
}
function shortenRoadPreviewTo(index,gesture){
// A fast drag can skip several tiles, even around a bend. Rewind the actual path.
if(!roadPreviewCells.has(index)&&!isRoad(index))return false;
const target=roadPreviewPath.lastIndexOf(index);
const last=roadPreviewPath.length-1;
if(target<0||target===last)return false;
if(!gesture.fromGoal&&!gesture.retracing){
  // Crossing an earlier street or closing a loop is not a reversal along the tail.
  const goal=roadPreviewPath[last];
  const distance=Math.abs(index%MAP_COLS-goal%MAP_COLS)+Math.abs(Math.floor(index/MAP_COLS)-Math.floor(goal/MAP_COLS));
  if(last-target>distance)return false;
}
gesture.retracing??=[];
while(roadPreviewPath.length>target+1){
  const removed=roadPreviewPath.pop();
  gesture.retracing.push(removed);
  const planned=roadPreviewCells.get(removed);
  if(!planned)continue;
  planned.visits--;
  if(planned.visits>0)continue;
  roadPreviewGroup.remove(planned.mesh);
  roadPreviewCells.delete(removed);
}
roadPreviewLastIndex=index;
updateRoadPreviewStatus(true);
return true;
}
function beginRoadPlacementPreview(index){
if(!scene)return;
addRoadPreviewCell(index);
roadPreviewLastIndex=index;
const panel=document.getElementById('placementControls');
panel.classList.add('open');panel.setAttribute('aria-hidden','false');
document.getElementById('placementTitle').textContent='🛣️ '+roadDesign.name+'を配置';
document.getElementById('cancelPlacement').setAttribute('aria-label','道路設置をキャンセル');
document.getElementById('confirmPlacement').setAttribute('aria-label','プレビュー中の道路を設置');
updateRoadPreviewStatus();
}
function extendRoadPlacementPreview(fromIndex,toIndex){
if(!Number.isInteger(toIndex)||toIndex<0||toIndex>=TOTAL)return;
if(!Number.isInteger(fromIndex)||fromIndex<0||fromIndex>=TOTAL)return beginRoadPlacementPreview(toIndex);
let row=Math.floor(fromIndex/MAP_COLS),col=fromIndex%MAP_COLS;
const targetRow=Math.floor(toIndex/MAP_COLS),targetCol=toIndex%MAP_COLS;
const rowDistance=targetRow-row,colDistance=targetCol-col;
const stepCol=Math.sign(colDistance),stepRow=Math.sign(rowDistance);
const addHorizontal=Math.abs(colDistance)>=Math.abs(rowDistance);
if(addHorizontal){
while(col!==targetCol){col+=stepCol;addRoadPreviewCell(row*MAP_COLS+col);}
while(row!==targetRow){row+=stepRow;addRoadPreviewCell(row*MAP_COLS+col);}
}else{
while(row!==targetRow){row+=stepRow;addRoadPreviewCell(row*MAP_COLS+col);}
while(col!==targetCol){col+=stepCol;addRoadPreviewCell(row*MAP_COLS+col);}
}
roadPreviewLastIndex=toIndex;
updateRoadPreviewStatus();
}
function confirmRoadPlacement(){
if(state.selected!=='road'||roadPreviewCells.size===0||!starterGuideAllowsTool('road'))return;
const cells=Array.from(roadPreviewCells.keys()).filter(index=>landCellOpen(index)&&!state.entrance?.reserved.has(index)&&!state.grid[index]);
if(!cells.length){toast('設置できる空きマスがないよ');disposeRoadPreviewObjects();updateRoadPreviewStatus();return;}
const guided=restrictedStarterStep!==null;
cells.forEach(index=>{state.grid[index]=TownRoads.cell(roadDesign.id);});
disposeRoadPreviewObjects();
sync();update();save(false);
if(guided){
cancelSelectedTool();
toast('🛣️ '+cells.length+'マスに道路を敷いたよ！');
return;
}
document.getElementById('placementControls').classList.add('open');
document.getElementById('placementControls').setAttribute('aria-hidden','false');
document.getElementById('placementTitle').textContent='🛣️ '+roadDesign.name+'を配置';
document.getElementById('placementStatus').textContent=cells.length+'マスに道路を設置したよ。次のスタートを長押ししよう。';
document.getElementById('confirmPlacement').disabled=true;
document.getElementById('confirmPlacement').setAttribute('aria-label','道路プレビューがありません');
toast('🛣️ '+cells.length+'マスに道路を敷いたよ！');
}
function checkBuildingPlacement(index,b){
if(!starterGuideAllowsTool(b.id))return {valid:false,reason:'チュートリアルで案内中の建物を選んでね'};
const requiredLevel=requiredConstructionLevel(b);
if(state.level<requiredLevel)return {valid:false,reason:'街 Lv.'+requiredLevel+' で解放されるよ'};
if(!Number.isInteger(index)||index<0||index>=TOTAL)return {valid:false,reason:'マップ上をドラッグして位置を決めてね'};
const row=Math.floor(index/MAP_COLS),col=index%MAP_COLS;
if(row+b.rows>MAP_ROWS||col+b.cols>MAP_COLS)return {valid:false,reason:'マップの端からはみ出しているよ'};
const footprint=[];
for(let dr=0;dr<b.rows;dr++)for(let dc=0;dc<b.cols;dc++)footprint.push((row+dr)*MAP_COLS+col+dc);
if(footprint.some(cell=>state.entrance?.reserved.has(cell)))return {valid:false,reason:'街の入口には建築できないよ'};
if(footprint.some(cell=>!landCellOpen(cell)))return {valid:false,reason:'先にこの区画を土地拡張で解放してね'};
if(footprint.some(cell=>state.grid[cell]))return {valid:false,reason:'他の建物や道路と重なっているよ'};
if(!hasAdjacentRoad(index,b))return {valid:false,reason:'建物の外周に道路をつなげてね'};
if(isAtBuildingLimit(b))return {valid:false,reason:b.name+'は最大'+getBuildingLimit(b)+'棟までだよ'};
if(!canPay(constructionCost(b)))return {valid:false,reason:'必要な資源が不足、または未解放：'+costLabel(constructionCost(b))};
return {valid:true,reason:RESIDENTIAL_LEVELS[b.id]?'✓を押して建設予定地を置こう（無料）':'ここに建築できるよ！ ✓を押して建てよう'};
}
function clearPlacementPreview(){
cancelPreviewGesture(false);
supplyPreview=null;
if(facilityMove){
  const mesh=meshes[facilityMove.source];
  if(mesh)mesh.visible=true;
  facilityMove=null;
}
disposeRoadPreviewObjects();
if(placementPreview&&scene){
scene.remove(placementPreview);
placementCoverage?.dispose();
placementPreview.traverse(obj=>{
if(obj.geometry&&!obj.userData.sharedHome)obj.geometry.dispose();
if(obj.material){
const materials=Array.isArray(obj.material)?obj.material:[obj.material];
materials.forEach(material=>material.dispose());
}
});
}
placementPreview=null;placementGhost=null;placementFootprint=null;placementOutline=null;placementCoverage=null;placementIndex=null;placementBuildingId=null;placementSeed=null;
placementDesign=null;placementPattern=null;
document.getElementById('changeHouseDesign').hidden=true;
syncCameraGestureMode();
const hint=document.getElementById('placementGestureHint');
if(hint)hint.hidden=true;
document.getElementById('placementRange').hidden=true;
const panel=document.getElementById('placementControls');
if(panel){panel.classList.remove('open');panel.setAttribute('aria-hidden','true');}
const shortages=document.getElementById('placementShortages');
if(shortages){delete shortages.dataset.key;renderAcquisitionShortages(shortages,null);}
const confirm=document.getElementById('confirmPlacement');
if(confirm)confirm.disabled=true;
}
function makePlacementCoverage(b){
const diameter=2*Math.ceil(b.coverage)+1;
const geometry=new THREE.PlaneGeometry(CELL_SIZE*.96,CELL_SIZE*.96).rotateX(-Math.PI/2);
const overlay=new THREE.InstancedMesh(geometry,coverageMaterials()[b.coverageRank].clone(),diameter**2);
overlay.frustumCulled=false;
overlay.renderOrder=3;
overlay.name='placement-coverage';
return overlay;
}
function updatePlacementCoverage(index,b){
if(!placementCoverage)return;
const row=Math.floor(index/MAP_COLS),col=index%MAP_COLS;
const center=placementPreview.position,matrix=new THREE.Matrix4();
placementCoverage.count=0;
forEachCoverageCell(index,b,(r,c)=>{
// Keep the placement validity color visible on the building's own footprint.
if(r>=row&&r<row+b.rows&&c>=col&&c<col+b.cols)return;
const tile=tiles[r*MAP_COLS+c];
placementCoverage.setMatrixAt(placementCoverage.count++,matrix.makeTranslation(tile.x-center.x,.004,tile.z-center.z));
});
placementCoverage.instanceMatrix.needsUpdate=true;
}
function updatePlacementPreview(index){
if(!placementPreview||!placementBuildingId)return;
const b=BUILDINGS.find(item=>item.id===placementBuildingId);
if(!b)return;
if(!Number.isInteger(index)||index<0||index>=TOTAL)return;
placementIndex=index;
const tile=tiles[index];
const worldX=tile.x+(b.cols-1)*CELL_SPACING/2;
const worldZ=tile.z+(b.rows-1)*CELL_SPACING/2;
placementPreview.position.set(worldX,.08,worldZ);
placementPreview.visible=true;
updatePlacementCoverage(index,b);
if(b.leisureCost)refreshLeisurePreview(index,b);
else if(supplyPreview)refreshSupplyPreview(index);
const result=facilityMove?checkMoveDestination(facilityMove.source,index,b):checkBuildingPlacement(index,b);
const tint=new THREE.Color(facilityMove?.source===index?0x087a24:result.valid?0x39c96a:0xff453a);
if(placementFootprint){
placementFootprint.material.color.copy(tint);
placementFootprint.material.opacity=result.valid?.24:.3;
}
if(placementOutline)placementOutline.material.color.copy(tint);
if(placementGhost){
if(isRoadFacingFacility(b)||placementDesign||facilityMove?.homeLevel>0)faceEntranceToRoad(placementGhost,index,b);
placementGhost.traverse(obj=>{
if(!obj.material)return;
const materials=Array.isArray(obj.material)?obj.material:[obj.material];
materials.forEach(material=>{
if(!material.color)return;
if(!material.userData.placementBaseColor)material.userData.placementBaseColor=material.color.clone();
material.color.copy(material.userData.placementBaseColor).lerp(tint,.2);
if(material.emissive){material.emissive.copy(tint);material.emissiveIntensity=.28;}
});
});
}
const statusText=document.getElementById('placementStatus');
const confirm=document.getElementById('confirmPlacement');
const dragging=Boolean(previewGesture?.grabbed&&previewGesture.moved);
if(statusText)statusText.textContent=dragging?'建物を移動中…':result.reason;
const shortages=document.getElementById('placementShortages');
if(shortages&&!facilityMove){
  const cost=constructionCost(b);
  if(!canPay(cost)){
    const key=JSON.stringify(Object.entries(cost).map(([id,n])=>[id,n,resourceCount(id),state.level]));
    if(shortages.dataset.key!==key){shortages.dataset.key=key;renderAcquisitionShortages(shortages,cost);}
  }else if(!shortages.hidden){delete shortages.dataset.key;renderAcquisitionShortages(shortages,null);}
}
if(confirm)confirm.disabled=!result.valid||dragging;
}
// Render the saved building the same way on the map and while moving it.
function makePlacedBuilding(item,anchor){
const pattern=homePattern(item);
return makeBuilding(item.id,item.seed||anchor+1,residentialLevel(item),homeDesignId(item),pattern);
}
function startBuildingPlacement(b,source=null,designId=null){
// Re-selecting a facade keeps the same material roll and placement cursor.
const reselect=placementDesign&&b?.id===placementBuildingId&&source===null;
const keepPattern=reselect&&placementDesign?.id===designId ? placementPattern : null;
const previousIndex=reselect?placementIndex:null,previousSeed=reselect?placementSeed:null;
clearPlacementPreview();
if(!b||!scene)return;
placementBuildingId=b.id;
const moving=source===null?null:state.grid[source];
const catalog=homeCatalog(b.id);
if(catalog&&!moving){
  placementDesign=catalog.byId.get(designId)??null;
  if(placementDesign&&catalog.drawPattern)placementPattern=keepPattern??catalog.drawPattern();
}
if(moving){
  // Capture the fixed part of the town once, then only project the moving site.
  facilityMove={source,site:b,homeLevel:RESIDENTIAL_LEVELS[b.id]?residentialLevel(moving):null};
  if(b.leisureCost){
    facilityMove.byHome=TownLeisure.summarize(leisure.byHome.values(),state.grid,MAP_COLS,source).byHome;
  }
  placementSeed=moving.seed||source+1;
  if(meshes[source])meshes[source].visible=false;
}else placementSeed=previousSeed??(Math.floor(Math.random()*2147483646)+1);
placementPreview=new THREE.Group();
// Only new homes preview the selected Lv.1 facade before placing a Lv.0 plot.
const previewLevel=RESIDENTIAL_LEVELS[b.id]&&!placementDesign?0:1;
placementGhost=moving?makePlacedBuilding(moving,source):makeBuilding(b.id,placementSeed,previewLevel,placementDesign?.id,placementPattern);
const homeModel=!!placementDesign||facilityMove?.homeLevel>0;
placementGhost.scale.set(1.3,(moving||isRoadFacingFacility(b)||placementDesign)?1:1.3,1.3);
placementGhost.traverse(obj=>{
if(!obj.material)return;
const materials=Array.isArray(obj.material)?obj.material:[obj.material];
materials.forEach(material=>{
// The conservatory glass must remain see-through over the tinted preview.
const glass=homeModel&&material.transparent&&material.opacity<.78;
material.transparent=true;
if(!glass){material.opacity=homeModel ? .78 : .64;material.depthWrite=homeModel;}
});
});
const width=b.cols*CELL_SPACING,depth=b.rows*CELL_SPACING;
placementFootprint=new THREE.Mesh(
new THREE.BoxGeometry(width,.025,depth),
new THREE.MeshBasicMaterial({color:0xff453a,transparent:true,opacity:.3,depthWrite:false})
);
placementFootprint.position.y=-.015;
placementOutline=new THREE.LineSegments(
new THREE.EdgesGeometry(new THREE.BoxGeometry(width,.045,depth)),
new THREE.LineBasicMaterial({color:0xff453a,transparent:true,opacity:.95})
);
placementOutline.position.y=.015;
placementPreview.add(placementFootprint,placementOutline,placementGhost);
if(b.coverage){
placementCoverage=makePlacementCoverage(b);
placementPreview.add(placementCoverage);
}
scene.add(placementPreview);
syncCameraGestureMode();
const hint=document.getElementById('placementGestureHint');
if(hint)hint.hidden=false;
const panel=document.getElementById('placementControls');
panel.classList.add('open');panel.setAttribute('aria-hidden','false');
const capacityKey=infrastructureCapacityKey(b);
const moveLevel=facilityMove?.homeLevel??(moving&&capacityKey?infrastructureLevel(moving):null);
const label=placementDesign?placementDesign.name+(placementPattern?' '+placementPattern:''):b.name;
const suffix=moveLevel===0?'の建設予定地':moveLevel?' Lv.'+moveLevel:'';
document.getElementById('placementTitle').textContent=b.emoji+' '+label+(moving?suffix+'を移動':'を配置');
document.getElementById('changeHouseDesign').hidden=!placementDesign;
const range=document.getElementById('placementRange');
if(capacityKey&&b.coverage){
  supplyPreview=createSupplyPreview(b,source);
}else if(capacityKey){
range.textContent='供給範囲：マップ全域 ／ 供給能力：'+infrastructureCapacity(b,capacityKey,moveLevel??1);
range.hidden=false;
}
document.getElementById('cancelPlacement').setAttribute('aria-label',facilityMove?'移動をキャンセル':'建築選択をキャンセル');
document.getElementById('confirmPlacement').setAttribute('aria-label',facilityMove?'この場所に移動する':'この場所に建築する');
document.getElementById('confirmPlacement').disabled=true;
const col=THREE.MathUtils.clamp(Math.round(((controls?.target.x??0)+MAP_OFFSET_X)/CELL_SPACING),0,MAP_COLS-b.cols);
const row=THREE.MathUtils.clamp(Math.round(((controls?.target.z??0)+MAP_OFFSET_Z)/CELL_SPACING),0,MAP_ROWS-b.rows);
updatePlacementPreview(source??previousIndex??(row*MAP_COLS+col));
}
function confirmBuildingPlacement(){
if(facilityMove){
  const {source}=facilityMove,destination=placementIndex;
  const item=state.grid[source],site=facilityMove.site;
  if(previewGesture?.grabbed||state.selected!=='move'||source!==state.moveSource||item?.id!==site.id||site.id!==placementBuildingId)return;
  const result=checkMoveDestination(source,destination,site);
  if(!result.valid){updatePlacementPreview(destination);toast(result.reason);return;}
  // A long press moves one building. The explicit move tool stays selected as before.
  if(facilityMove.fromHold)state.selected=null;
  clearPlacementPreview();
  moveBuildingTo(source,destination,item,site);
  return;
}
if(!isBuildingPlacementActive()||!placementBuildingId||previewGesture?.grabbed)return;
const b=BUILDINGS.find(item=>item.id===placementBuildingId);
if(!b||!Number.isInteger(placementIndex)){toast('建てたい場所をタップしてプレビューを出してね');return;}
const check=checkBuildingPlacement(placementIndex,b);
if(!check.valid){updatePlacementPreview(placementIndex);toast(check.reason);return;}
const anchor=placementIndex;
if(!buildBuildingAt(anchor,b,placementSeed,placementDesign?.id,placementPattern))return;
// End building selection only after successful construction.
clearPlacementPreview();
state.selected=null;
state.moveSource=null;
const residential=Boolean(RESIDENTIAL_LEVELS[b.id]);
const guide=document.getElementById('guide');
if(guide)guide.textContent=residential?'建設予定地をタップすると、必要な建材を確認できるよ。':'使うツールを選んでね。';
updateToolStatus();
renderMenu();
if(residential)showResidentialDetails(anchor);
}
function updateTownNameDisplay(){
const suffix=state.townName?'の街':'';
let name=state.townName||DEFAULT_TOWN_NAME;
if(suffix&&name.endsWith(suffix))name=name.slice(0,-suffix.length);
document.getElementById('townNameText').textContent=name;
document.getElementById('townNameSuffix').textContent=suffix;
document.getElementById('openTownName').title=name+suffix;
}
const starterGuideSteps=[
{title:'道路を敷こう',instructions:'「建築」→「道路」→「標準道路」を選ぼう。地面を長押しして、そのまま道をなぞったら、離して✓を押そう。',tool:'road'},
{title:'家の建設予定地を置こう',instructions:'「建築」→「住宅」→「家」で好きなデザインを選ぼう。道路の横をタップして、✓で予定地を置こう。',tool:'house',addRoad:true},
{title:'家を建てて街Lv.2へ',instructions:'建設予定地をタップし、詳細で「建設する」を押そう。家が完成すると、人口が増えて街Lv.2になるよ。',mapTarget:'building-site',addRoad:true},
{title:'工場を建てよう',instructions:'「建築」の「産業」から「工場」を選び、道路の横に置いて✓を押そう。',tool:'factory',addRoad:true},
{title:'英単語クイズでコインを集めよう',instructions:'工場で「鉄」を選ぼう。英単語クイズに正解して、貯水塔と風力発電所の建設費を集めよう。',mapTarget:'factory',material:'iron'},
{title:'貯水塔を設置しよう',instructions:'「建築」の「水道」から「貯水塔」を選び、道路の横に置いて✓を押そう。',tool:'water_tower',addRoad:true},
{title:'風力発電所を設置しよう',instructions:'「建築」の「発電」から「風力発電所」を選び、道路の横に置いて✓を押そう。',tool:'wind_plant',addRoad:true}
];
const starterGuideUtilities=BUILDINGS.filter(building=>building.id==='water_tower'||building.id==='wind_plant');
const starterGuidePanel=document.getElementById('starterGuide');
const starterGuideQuizHint=document.getElementById('starterGuideQuizHint');
const starterGuideShade=document.getElementById('starterGuideShade');
const starterGuideCue=document.getElementById('starterGuideCue');
const starterGuideCueLabel=document.getElementById('starterGuideCueLabel');
let starterGuideOpen=false;
let starterFinishPending=false;
let restrictedStarterStep=null;
let focusedStarterControl=null;
let starterGuideMapCache=null;
let starterGuideProjection;
let starterGuideLabelWidth=0;
function starterGuideAllowsTool(id){
const action=starterGuideSteps[restrictedStarterStep];
return !action||id===action.tool||(id==='road'&&action.addRoad===true);
}
function starterGuideAllowsMaterial(id){
return restrictedStarterStep===null||starterGuideSteps[restrictedStarterStep]?.material===id;
}
function updateStarterGuideRestrictions(step){
if(step===restrictedStarterStep)return;
const entering=restrictedStarterStep===null&&step!==null;
restrictedStarterStep=step;
const guided=step!==null;
document.body.classList.toggle('starter-guide-guided',guided);
document.getElementById('menuToggle').classList.toggle('starter-guide-target',Boolean(starterGuideSteps[step]?.tool));
document.getElementById('learningMenuToggle').disabled=guided;
if(guided)setLearningMenuOpen(false);
document.getElementById('openStarterGuide').textContent=guided?'チュートリアルはあとで':'チュートリアル';
document.querySelectorAll('#gameHud button').forEach(button=>{button.disabled=guided;});
if(guided&&!starterGuideSteps[step].material)document.getElementById('next').disabled=true;
if(!guided)pointToStarterControl(null);
if(entering&&state.selected&&!starterGuideAllowsTool(state.selected))cancelSelectedTool();
}
function starterGuideProgress(){
if(!state.grid.some(cell=>cell?.id==='road'))return {step:0};
if(!state.grid.some(cell=>RESIDENTIAL_LEVELS[cell?.id]))return {step:1};
if(!state.grid.some(cell=>RESIDENTIAL_LEVELS[cell?.id]&&residentialLevel(cell)>0))return {step:2};
if(!state.grid.some(cell=>cell?.id==='factory'))return {step:3};

const remaining=starterGuideUtilities.filter(building=>!state.grid.some(cell=>cell?.id===building.id));
const cost=remaining.reduce((total,building)=>total+(constructionCost(building).coin||0),0);
const coinsNeeded=Math.max(0,cost-resourceCount('coin'));
if(state.solved===0||coinsNeeded>0)return {step:4,coinsNeeded};
if(remaining.some(building=>building.id==='water_tower'))return {step:5};
if(remaining.length)return {step:6};
return {step:starterGuideSteps.length};
}
function updateStarterGuide(){
starterGuideMapCache=null;
starterGuidePanel.hidden=!starterGuideOpen;
if(!starterGuideOpen){
starterGuideQuizHint.hidden=true;
updateStarterGuideRestrictions(null);
return;
}
const {step,coinsNeeded}=state.starterGuide===COMPLETED_STARTER_GUIDE?{step:starterGuideSteps.length}:starterGuideProgress();
const done=step===starterGuideSteps.length;
if(done){
if(state.starterGuide!==COMPLETED_STARTER_GUIDE)starterFinishPending=true;
state.starterGuide=COMPLETED_STARTER_GUIDE;
state.starterGuideRestrictions=false;
}
updateStarterGuideRestrictions(state.starterGuideRestrictions?step:null);
const {title,instructions}=done?{title:'チュートリアル完了',instructions:'画面上部の「満足度」から、水道と電気の供給状況を確認できるよ。'}:starterGuideSteps[step];
const shortage=coinsNeeded>0?'設備の建設まであと '+coinsNeeded+' コイン。':'';
const text=shortage?instructions+' '+shortage:instructions;
let quizHint='';
if(step===4)quizHint=shortage||'英単語クイズに1問正解しよう。';
if(step>=5&&!done)quizHint='建設費が集まったよ。工場を閉じて、設備を設置しよう。';
starterGuideQuizHint.hidden=!quizHint;
if(starterGuideQuizHint.textContent!==quizHint)starterGuideQuizHint.textContent=quizHint;
const heading=document.getElementById('starterGuideTitle');
if(heading.textContent!==title){
document.getElementById('starterGuideProgress').textContent=done?'':'チュートリアル '+(step+1)+' / '+starterGuideSteps.length;
heading.textContent=title;
document.getElementById('closeStarterGuide').textContent=done?'閉じる':'あとで';
}
const description=document.getElementById('starterGuideText');
if(description.textContent!==text)description.textContent=text;
}
function showStarterFinish(){
if(!starterFinishPending||!starterGuideOpen||document.querySelector('dialog[open],#actionConfirm.open,#factoryQuizPanel.open,.side-menu.open'))return;
starterFinishPending=false;
openTownNameDialog(true);
}
function focusStarterControl(control){
if(focusedStarterControl===control)return;
focusedStarterControl?.classList.remove('starter-guide-focus');
focusedStarterControl=control;
focusedStarterControl?.classList.add('starter-guide-focus');
}
function hideStarterGuideMarkers(){
starterGuideCue.hidden=true;
starterGuideShade.hidden=true;
}
function shadeAroundStarterTarget({left,top,right,bottom},onMap=false){
starterGuideShade.hidden=false;
starterGuideShade.toggleAttribute('data-map',onMap);
starterGuideShade.style.left=Math.round(left-8)+'px';
starterGuideShade.style.top=Math.round(top-8)+'px';
starterGuideShade.style.width=Math.round(right-left+16)+'px';
starterGuideShade.style.height=Math.round(bottom-top+16)+'px';
}
function positionStarterGuideCue(x,y,label,below,onMap=false,trace=false){
const changed=starterGuideCueLabel.textContent!==label;
const measure=changed||starterGuideCue.hidden;
if(changed)starterGuideCueLabel.textContent=label;
starterGuideCue.hidden=false;
starterGuideCue.toggleAttribute('data-below',below);
starterGuideCue.toggleAttribute('data-map',onMap);
starterGuideCue.toggleAttribute('data-trace',trace);
if(measure)starterGuideLabelWidth=starterGuideCueLabel.offsetWidth;
const margin=starterGuideLabelWidth/2+8;
// Keep the map marker on its tile even when its label is near the edge.
const labelX=THREE.MathUtils.clamp(x,margin,innerWidth-margin);
starterGuideCue.style.left=Math.round(x)+'px';
starterGuideCue.style.top=Math.round(y)+'px';
starterGuideCueLabel.style.marginLeft=Math.round(labelX-x)+'px';
if(trace)starterGuideCueLabel.style.setProperty('--trace-tip',Math.round(x-labelX)+'px');
}
function pointToStarterControl(control,label='ここを押す',preferBelow=false){
if(!control||control.hidden||control.disabled){focusStarterControl(null);hideStarterGuideMarkers();return;}
focusStarterControl(control);
const rect=control.getBoundingClientRect();
const x=(rect.left+rect.right)/2;
if(!control.contains(document.elementFromPoint(x,(rect.top+rect.bottom)/2))){hideStarterGuideMarkers();return;}
if(control.id==='answers'){
const question=document.querySelector('#factoryQuizContent .quizword').getBoundingClientRect();
shadeAroundStarterTarget({left:Math.min(question.left,rect.left),top:question.top,right:Math.max(question.right,rect.right),bottom:rect.bottom});
starterGuideCue.hidden=true;
return;
}
shadeAroundStarterTarget(rect);
const below=rect.top<62||(preferBelow&&rect.bottom+49<innerHeight);
positionStarterGuideCue(x,below?rect.bottom:rect.top,label,below);
}
function starterGuideMapIndex(target,building){
const col=THREE.MathUtils.clamp(Math.round((controls.target.x+MAP_OFFSET_X)/CELL_SPACING),0,MAP_COLS-1);
const row=THREE.MathUtils.clamp(Math.round((controls.target.z+MAP_OFFSET_Z)/CELL_SPACING),0,MAP_ROWS-1);
const key=[target,building?.id,row,col].join(':');
if(starterGuideMapCache?.key===key)return starterGuideMapCache.index;
let index=-1,closest=Infinity;
if(target==='building-site'||target==='factory'){
state.grid.forEach((item,i)=>{
if(!item)return;
if(target==='factory'?item.id!=='factory':!RESIDENTIAL_LEVELS[item.id]||residentialLevel(item)!==0)return;
const distance=(i%MAP_COLS-col)**2+(Math.floor(i/MAP_COLS)-row)**2;
if(distance<closest){index=i;closest=distance;}
});
}else{
for(let radius=0;radius<=12&&index<0;radius++){
for(let r=Math.max(0,row-radius);r<=Math.min(MAP_ROWS-1,row+radius);r++){
for(let c=Math.max(0,col-radius);c<=Math.min(MAP_COLS-1,col+radius);c++){
const dx=c-col,dz=r-row;
if(Math.max(Math.abs(dx),Math.abs(dz))!==radius)continue;
const distance=dx**2+dz**2;
const candidate=r*MAP_COLS+c;
if(distance>=closest||state.grid[candidate]||!landCellOpen(candidate)||state.entrance?.reserved.has(candidate))continue;
if(building&&!checkBuildingPlacement(candidate,building).valid)continue;
index=candidate;closest=distance;
}
}
}
}
starterGuideMapCache={key,index};
return index;
}
function pointToStarterMap(target,label,building){
focusStarterControl(null);
const tile=tiles[starterGuideMapIndex(target,building)];
if(!tile){hideStarterGuideMarkers();return;}
const canvas=renderer.domElement,rect=canvas.getBoundingClientRect();
starterGuideProjection??=new THREE.Vector3();
const point=starterGuideProjection.set(tile.x,.06,tile.z).project(camera);
if(point.z<-1||point.z>1){hideStarterGuideMarkers();return;}
const x=rect.left+(point.x+1)*rect.width/2;
const y=rect.top+(1-point.y)*rect.height/2;
if(document.elementFromPoint(x,y)!==canvas){hideStarterGuideMarkers();return;}
shadeAroundStarterTarget({left:x-20,top:y-20,right:x+20,bottom:y+20},true);
positionStarterGuideCue(x,y,label,y<80,true);
}
// Suggest a straight stretch of open land from the player's actual starting tile.
// The suggestion never adds preview cells or constrains the direction of the drag.
function starterRoadTarget(start){
const col=start.index%MAP_COLS,row=Math.floor(start.index/MAP_COLS);
const canvas=renderer.domElement;
let best=null,score=Infinity;
for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
  const pin={};
  for(let n=1;n<=6;n++){
    const c=col+dx*n,r=row+dz*n;
    if(c<0||c>=MAP_COLS||r<0||r>=MAP_ROWS)break;
    pin.index=r*MAP_COLS+c;
    if(!landCellOpen(pin.index)||state.entrance?.reserved.has(pin.index)||state.grid[pin.index])break;
    if(!projectRoadPin(pin,canvas.clientWidth,canvas.clientHeight))break;
    const {x,y}=pin;
    if(x<28||x>innerWidth-28||y<28||y>innerHeight-28||document.elementFromPoint(x,y)!==canvas)break;
    const length=Math.hypot(x-start.x,y-start.y);
    if(length<56)continue;
    const below=y>=start.y;
    // Prefer the side opposite the start flag so the arrow stays visible.
    const error=Math.abs(length-125)+(below===start.below?120:0);
    if(error>=score||document.elementFromPoint(x,y+(below?48:-48))!==canvas)continue;
    score=error;
    best={x,y,below,length,angle:Math.atan2(y-start.y,x-start.x)};
  }
}
return best;
}
function pointToStarterRoad(gesture){
focusStarterControl(null);
starterGuideShade.hidden=true;
const start=roadStartPin;
if(start.el.hidden||document.elementFromPoint(start.x,start.y)!==renderer.domElement)return hideStarterGuideMarkers();
if(!gesture){
  // Releasing on the first tile still allows a single-tile placement.
  return positionStarterGuideCue(start.x,start.y,'ここを長押ししてなぞろう',!start.below,true);
}
// The camera is stationary for this hold. Reuse the target until the pointer is released.
if(gesture.traceTarget===undefined)gesture.traceTarget=starterRoadTarget(start);
const target=gesture.traceTarget;
if(!target)return positionStarterGuideCue(start.x,start.y,'押したままなぞろう',!start.below,true);
starterGuideCue.style.setProperty('--trace-length',target.length+'px');
starterGuideCue.style.setProperty('--trace-angle',target.angle+'rad');
positionStarterGuideCue(target.x,target.y,'押したままここまでなぞろう',target.below,true,true);
}
function starterRoadInstruction(gesture){
if(!roadPreviewPath.length)return '光っている場所を長押ししよう。スタートが出ても、まだ離さないでね。';
if(gesture?.retracing)return '道を短くしているよ。好きなところで離そう。';
if(roadPreviewPath.length===1){
  if(gesture)return '押したまま、地面をなぞろう。';
  return 'スタートをもう一度長押しして、そのままなぞろう。'+(roadPreviewCells.size?'1マスだけなら✓で設置できるよ。':'');
}
if(!roadPreviewCells.size)return '道路から空きマスまでなぞろう。';
return gesture?'道が延びたよ！ 好きな長さまでなぞったら離そう。':'長さが決まったら、✓を押して道路を敷こう。';
}
function updateStarterGuideCue(drawingRoad){
if(restrictedStarterStep===null)return;
if(document.querySelector('dialog[open]'))return pointToStarterControl(null);
const step=starterGuideSteps[restrictedStarterStep];
const byId=id=>document.getElementById(id);
if(step.tool==='road'||step.addRoad){
  const text=state.selected==='road'?starterRoadInstruction(drawingRoad):step.instructions;
  const description=byId('starterGuideText');
  if(description.textContent!==text)description.textContent=text;
}
if(byId('actionConfirm').classList.contains('open'))return pointToStarterControl(byId('confirmAction'),'ここで建設',true);
if(byId('factoryQuizPanel').classList.contains('open')){
if(!step.material)return pointToStarterControl(byId('closeFactoryQuiz'),'建設費が集まったよ');
if(!state.activeMaterial)return pointToStarterControl(document.querySelector('#productionChoices .starter-guide-target'),'鉄を選ぶ');
if(!byId('next').disabled)return pointToStarterControl(byId('next'),'次の問題へ',true);
return pointToStarterControl(byId('answers'),'');
}
if(byId('gameMenu').classList.contains('open')){
const button=document.querySelector('#buildings .starter-guide-target');
return button?pointToStarterControl(button):pointToStarterControl(byId('closeMenu'),'地図に戻る');
}
if(state.selected==='road'&&!cameraPanActive&&roadPreviewPath.length===1&&!drawingRoad?.retracing){
  return pointToStarterRoad(drawingRoad);
}
if(drawingRoad)return pointToStarterControl(null);
if(byId('placementControls').classList.contains('open')&&!byId('confirmPlacement').disabled)return pointToStarterControl(byId('confirmPlacement'),'ここで設置');
if(cameraPanActive&&!placementPreview&&(state.selected==='road'||step.mapTarget))return pointToStarterControl(byId('cameraPanToggle'),'視点移動を解除');
if(state.selected==='road')return pointToStarterMap('road','スタートを長押し');
if(placementPreview?.visible){
if(previewGesture?.grabbed)return pointToStarterControl(null);
const building=BUILDINGS.find(item=>item.id===placementBuildingId);
return pointToStarterMap('placement','道路の横をタップ',building);
}
if(step.mapTarget)return pointToStarterMap(step.mapTarget,step.mapTarget==='factory'?'工場をタップ':'建設予定地をタップ');
pointToStarterControl(byId('menuToggle'),'建築を押す');
}
function setStarterGuideOpen(open){
if(open)mayorDialog.dismissNotice();
starterGuideOpen=open;
if(state.starterGuide!==COMPLETED_STARTER_GUIDE)state.starterGuide=open?'active':'paused';
update();
save(false);
}
// Only completed actions and restored towns reach this path. Preview meshes never vote.
const showAchievementDialog=TownAchievements.createDialog();
const residenceGift=document.getElementById('residenceGift'),residenceScreen={};
let residenceAnchor=-1;
residenceGift.addEventListener('click',()=>{
  if(residenceGift.hidden||activeVisit||state.selected||placementPreview||restrictedStarterStep!==null||
     state.grid[residenceAnchor]?.id!=='mayor_residence')return;
  openAchievements(state.missions.best);
});
let achievements=null;
let newAchievements=[];
function openAchievements(records){
  closeLeisureDetails();setMenuOpen(false);mayorDialog.dismissNotice();
  if(!showAchievementDialog(records,newAchievements)||!newAchievements.length)return;
  state.seenAchievements=achievements.map(b=>b.name);
  newAchievements=[];
  residenceGift.hidden=true;
  save(false);
}
function updateAchievements(){
  const next=TownAchievements.earned(state.missions.best);
  // Initial load and switching towns establish the baseline without replaying old notices.
  if(achievements&&next.length>achievements.length&&!starterGuideOpen&&!starterFinishPending)
    mayorDialog.notifyAchievements(next.filter(b=>!achievements.includes(b)));
  // Old saves have no read history. Baseline them only after town records are rebuilt.
  if(state.seenAchievements==null)state.seenAchievements=next.map(b=>b.name);
  newAchievements=next.filter(b=>!state.seenAchievements.includes(b.name));
  achievements=next;
}
const missionTypes=new Map(BUILDINGS.map(b=>[b.id,{
  home:!!RESIDENTIAL_LEVELS[b.id],future:!!FUTURE_UPGRADE_ITEM[b.id],
  service:infrastructureCapacityKey(b),store:STORE_BY_ID.has(b.id),
  park:b.coverageType==='park',venue:b.coverageType==='entertainment'
}]));
const mayorGift=document.getElementById('mayorGift');
const officeScreen={};
let officeAnchor=null,missionCount=null,missionReady=false,giftPoint=null;
const mayorDialog=createMayorDialog({
  getProgress:()=>state.missions,claim:claimMission,blocked:missionBlockReason,
  materialName:k=>MATERIALS[k].name
});
function missionBlockReason(){
  if(!saveWritable)return 'セーブを読み込めないため受け取れないよ。';
  if(infiniteResourcesEnabled())return infiniteResourcesModeLabel()+'では報酬を受け取れないよ。';
  if(townCloud?.inspect().session?.conflict)return 'アカウント画面で同期の競合を解消してね。';
  return '';
}
function claimMission(id){
  const error=missionBlockReason();
  if(error)return {error};
  if(!mayorDialog.isOpen()||state.grid[officeAnchor]?.id!=='town_office')return {error:'町役場を開き直してね。'};
  const result=MayorMissions.collect(state,id,()=>save(false,true));
  if(result.gain)update();
  return result;
}
function openTownMissions(){
  if(state.selected||placementPreview||restrictedStarterStep!==null||mayorDialog.isOpen()||
     state.grid[officeAnchor]?.id!=='town_office')return;
  closeLeisureDetails();setMenuOpen(false);mayorDialog.open();
}
mayorGift.addEventListener('click',openTownMissions);
function updateMissions(satisfaction){
  officeAnchor=MayorMissions.measureTown(state,missionTypes,satisfaction,leisure);
  const {done,pending}=MayorMissions.summary(state.missions);
  if(missionCount!==null && done>missionCount && !starterGuideOpen && !starterFinishPending)
    mayorDialog.notify(done-missionCount,officeAnchor!==null);
  missionCount=done;missionReady=pending.length>0;
  if(!missionReady||officeAnchor===null)mayorGift.hidden=true;
}
function positionCivicMarker(button,index,ready,screen){
  const anchor=meshes[index]?.giftAnchor;
  if(!ready||!anchor||state.selected||placementPreview||restrictedStarterStep!==null){
    if(!button.hidden)button.hidden=true;
    return;
  }
  giftPoint??=new THREE.Vector3();
  // The render pass has already updated the ridge's world matrix.
  giftPoint.setFromMatrixPosition(anchor.matrixWorld);
  giftPoint.project(camera);
  const x=Math.round((1+giftPoint.x)*innerWidth/2),y=Math.round((1-giftPoint.y)*innerHeight/2);
  if(giftPoint.z < -1||giftPoint.z>1||x<0||x>innerWidth||y<0||y>innerHeight){
    if(!button.hidden)button.hidden=true;
    return;
  }
  if(screen.x!==x||screen.y!==y){
    screen.x=x;screen.y=y;
    button.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-75%)';
  }
  if(button.hidden)button.hidden=false;
}
function positionMayorGift(){
  positionCivicMarker(mayorGift,officeAnchor,missionReady,officeScreen);
}
function update(){
refreshTownLevel();
grantFirstLandReward();
updateStarterGuide();
updateTownNameDisplay();
updateMaterialInventory();document.getElementById('coin').textContent=resourceLabel('coin');document.getElementById('population').textContent=state.population;document.getElementById('solved').textContent=state.solved;updateLevelProgressDisplay();
const police=calculatePoliceSupply();const summary=document.getElementById('policeCoverageSummary');if(summary)summary.textContent='警察：供給済み需要 '+police.servedDemand+' / '+police.totalDemand+'（供給能力 '+police.capacity+'）';
const toggle=document.getElementById('coverageToggle');if(toggle)toggle.textContent='🛡️ 効果範囲表示：'+(policeCoverageVisible?'ON':'OFF');
const health=calculateHealthSupply();const healthSummary=document.getElementById('healthCoverageSummary');if(healthSummary)healthSummary.textContent='医療：供給済み需要 '+health.servedDemand+' / '+health.totalDemand+'（供給能力 '+health.capacity+'）';
const healthToggle=document.getElementById('healthCoverageToggle');if(healthToggle)healthToggle.textContent='🩺 医療範囲表示：'+(healthCoverageVisible?'ON':'OFF');
const fire=calculateFireSupply();const fireSummary=document.getElementById('fireCoverageSummary');if(fireSummary)fireSummary.textContent='消防：対応済み需要 '+fire.servedDemand+' / '+fire.totalDemand+'（消防能力 '+fire.capacity+'）';
const fireToggle=document.getElementById('fireCoverageToggle');if(fireToggle)fireToggle.textContent='🚒 消防範囲表示：'+(fireCoverageVisible?'ON':'OFF');
const water=calculateWaterSupply();const waterSummary=document.getElementById('waterSupplySummary');if(waterSummary)waterSummary.textContent='水道：供給済み需要 '+water.servedDemand+' / '+water.totalDemand+'（供給能力 '+water.capacity+'）';
const power=calculatePowerSupply();const powerSummary=document.getElementById('powerSupplySummary');if(powerSummary)powerSummary.textContent='電力：供給済み需要 '+power.servedDemand+' / '+power.totalDemand+'（供給能力 '+power.capacity+'）';
const garbage=calculateGarbageSupply();const garbageSummary=document.getElementById('garbageSupplySummary');if(garbageSummary)garbageSummary.textContent='ゴミ処理：処理済み需要 '+garbage.servedDemand+' / '+garbage.totalDemand+'（処理能力 '+garbage.capacity+'）';
const sewage=calculateSewageSupply();const sewageSummary=document.getElementById('sewageSupplySummary');if(sewageSummary)sewageSummary.textContent='下水：処理済み需要 '+sewage.servedDemand+' / '+sewage.totalDemand+'（処理能力 '+sewage.capacity+'）';
const satisfaction=calculateResidentSatisfaction({water,power,police,sewage,health,fire,garbage});
leisure=TownLeisure.summarize(water.homes,state.grid,MAP_COLS);
homeMarkers.refresh({waterCapacity:water,powerCapacity:power,policeCapacity:police,sewageCapacity:sewage,
  healthCapacity:health,fireCapacity:fire,garbageCapacity:garbage});
updateMissions(satisfaction);
updateAchievements();
residenceAnchor=newAchievements.length?state.grid.findIndex(item=>item?.id==='mayor_residence'):-1;
if(residenceAnchor<0)residenceGift.hidden=true;
currentSupply=satisfaction;
CityStats.record(state.history,state.population,satisfaction.score,Date.now());
updateSatisfactionDisplay(satisfaction);
updateBankTax(satisfaction);
salesAnchor=state.grid.findIndex(item=>item?.id===TRADE_CENTER.id);
townCloud?.syncSales?.();
renderMenu();updateToolStatus();
}
let saveWritable=true;
let townCloud=null;
function townSnapshot(){return JSON.stringify({studyHistory:state.studyHistory,missions:state.missions,seenAchievements:state.seenAchievements,mastery:state.mastery,tax:state.tax,history:state.history,wordMistakes:state.wordMistakes,reviews:state.reviews,townName:state.townName,starterGuide:state.starterGuide,starterGuideRestrictions:state.starterGuideRestrictions,materials:state.materials,exchange:state.exchange,land:state.land,entranceAnchor:state.entrance?.anchor,wood:state.materials.wood,coin:state.coin,population:state.population,solved:state.solved,grid:state.grid,level:state.highestTownLevel,highestTownLevel:state.highestTownLevel,populationCurveStart:state.populationCurveStart,infraGuideSeen:state.infraGuideSeen,infraGuidePending:state.infraGuidePending,pendingUnlockLevels:state.pendingUnlockLevels});}
function blankTownSnapshot(){return JSON.stringify({studyHistory:StudyHistory.clean(),missions:MayorMissions.clean(),seenAchievements:[],tax:TOWN_TAX.clean(),history:CityStats.clean(),townName:'',starterGuide:NEW_TOWN_STARTER_GUIDE,starterGuideRestrictions:true,materials:initialMaterials(),exchange:TRADE_EXCHANGE.clean(),land:landMap.clean(),coin:3,population:0,solved:0,grid:Array(TOTAL).fill(null),level:1,highestTownLevel:1,populationCurveStart:1,infraGuideSeen:[],infraGuidePending:[],pendingUnlockLevels:[]});}
function save(show,requireLocal=false){
if(!saveWritable){if(show)toast('読み込めないセーブは上書きしません');return false;}
try{
const raw=townSnapshot();
if(townCloud?.capture(raw,show,requireLocal)){if(show)toast('端末に保存したよ。クラウドの状態はメニューで確認してね');return true;}
localStorage.setItem(KEY,raw);if(show)toast('💾 セーブしたよ！');
return true;
}catch(e){toast('保存できませんでした');return false;}
}
function normalizeCell(item){
if(!item)return null;
const id=typeof item==='string'?item:item.id;
if(id==='occupied')return {id:'occupied',anchor:Number(item.anchor)};
if(id==='road')return TownRoads.cell(item.roadStyle);
const legacyPowerIds={'wind_farm':'wind_plant','gas_plant':'oil_plant'};
const normalizedId=legacyPowerIds[id]||id;
if(!BUILDINGS.some(b=>b.id===normalizedId))return null;
const seed=item&&typeof item==='object'&&Number.isFinite(item.seed)?item.seed:Math.floor(Math.random()*2147483646)+1;
const cell={id:normalizedId,seed};
if(normalizedId==='eco_tower'&&TownEcoTowers.byId.has(item.ecoTowerDesign)){
  cell.ecoTowerDesign=item.ecoTowerDesign;
}
if(normalizedId==='mega_tower'&&TownMegaTowers.byId.has(item.megaTowerDesign)){
  cell.megaTowerDesign=item.megaTowerDesign;
}
if(normalizedId==='future_home'&&TownSmartHomes.byId.has(item.smartHomeDesign)){
  cell.smartHomeDesign=item.smartHomeDesign;
  // The previously selectable smart homes are exactly pattern A.
  cell.smartHomePattern=TownSmartHomes.patterns.includes(item.smartHomePattern)?item.smartHomePattern:'A';
}
if(normalizedId==='tower'&&TownTowers.byId.has(item.towerDesign)){
  cell.towerDesign=item.towerDesign;
  if(TownTowers.patterns.includes(item.towerPattern))cell.towerPattern=item.towerPattern;
}
if(normalizedId==='house'&&TownHouses.byId.has(item.houseDesign)){
  cell.houseDesign=item.houseDesign;
  if(TownHouses.patterns.includes(item.housePattern))cell.housePattern=item.housePattern;
}
const spec=BUILDINGS.find(b=>b.id===normalizedId);cell.constructionCost=cleanCost(item.constructionCost,legacyCost(spec));
if(infrastructureCapacityKey(spec)&&infrastructureLevel(item)>1)cell.infrastructureLevel=infrastructureLevel(item);
if(RESIDENTIAL_LEVELS[normalizedId]){
cell.residentialLevel=residentialLevel({...item,id:normalizedId});
if(cell.residentialLevel===0)cell.constructionCost={};
const cost=cleanCost(item.nextUpgradeCost,{});
if(Object.keys(cost).length&&Object.keys(cost).every(k=>Object.hasOwn(PRODUCTION_ITEMS,k))){
  cell.nextUpgradeCost=cost;
  if(item.upgradeCostVersion===2)cell.upgradeCostVersion=2;
}
}
return cell;
}
function putMigratedCell(source,row,col,roadScale){
const item=normalizeCell(source);
if(!item||item.id==='occupied'||row>=MAP_ROWS||col>=MAP_COLS)return;
const anchor=row*MAP_COLS+col;
if(item.id==='road'){
for(let dr=0;dr<roadScale&&row+dr<MAP_ROWS;dr++)for(let dc=0;dc<roadScale&&col+dc<MAP_COLS;dc++)state.grid[(row+dr)*MAP_COLS+col+dc]={...item};
return;
}
state.grid[anchor]=item;
const b=BUILDINGS.find(x=>x.id===item.id);
for(let dr=0;dr<b.rows&&row+dr<MAP_ROWS;dr++)for(let dc=0;dc<b.cols&&col+dc<MAP_COLS;dc++){
if(dr===0&&dc===0)continue;
state.grid[(row+dr)*MAP_COLS+col+dc]={id:'occupied',anchor};
}
}
function rebuildOccupancy(){
const saved=state.grid.slice();state.grid=Array(TOTAL).fill(null);
saved.forEach((item,i)=>{
if(!item||item.id==='occupied')return;
if(item.id==='road'){state.grid[i]=item;return;}
const b=BUILDINGS.find(x=>x.id===item.id);if(!b)return;
const row=Math.floor(i/MAP_COLS),col=i%MAP_COLS;if(row+b.rows>MAP_ROWS||col+b.cols>MAP_COLS)return;
const cells=[];for(let dr=0;dr<b.rows;dr++)for(let dc=0;dc<b.cols;dc++)cells.push((row+dr)*MAP_COLS+col+dc);
if(cells.some(index=>state.grid[index]))return;
state.grid[i]=item;cells.slice(1).forEach(index=>{state.grid[index]={id:'occupied',anchor:i};});
});
}
// A saved request may predate a later unlock. Keep the requested quantity
// and the other ingredients, including the second distinct trade product.
function repairLockedProducts(){
  const available=Object.keys(RECIPES).filter(k=>resourceUnlocked(k)&&STORE_BY_ID.get(PRODUCTION_ITEMS[k].facility).unlockLevel<=state.level);
  if(!available.length)return;
  function replacement(k,used){
    if(!Object.hasOwn(RECIPES,k)||resourceUnlocked(k))return null;
    return available.find(id=>!used.includes(id)&&PRODUCTION_ITEMS[id].facility===PRODUCTION_ITEMS[k].facility)
      ??available.find(id=>!used.includes(id));
  }
  for(const order of [state.exchange.landOrder,state.exchange.housingOrder]){
    if(!order)continue;
    for(const key of ['craftedA','craftedB']){
      const id=replacement(order[key],Object.values(order));
      if(id)order[key]=id;
    }
  }
  for(const cell of state.grid){
    const cost=cell?.nextUpgradeCost;
    if(!cost)continue;
    for(const k of Object.keys(cost)){
      const id=replacement(k,Object.keys(cost));
      if(id){cost[id]=cost[k];delete cost[k];}
    }
  }
}
function applyTownSave(d){
if(!d||!Array.isArray(d.grid))throw Error('invalid-save');
const layout=PREVIOUS_LAYOUTS.get(d.grid.length);
if(d.grid.length!==TOTAL&&!layout)throw Error('unsupported-map-size');
state.reviews=restoreReviews(d.reviews);
state.wordMistakes=restoreWordMistakes(d.wordMistakes,state.reviews);
state.mastery=restoreMastery(d.mastery,state.wordMistakes,state.reviews);
state.studyHistory=StudyHistory.clean(d.studyHistory);
state.missions=MayorMissions.clean(d.missions);
state.seenAchievements=Array.isArray(d.seenAchievements)
  ?TownAchievements.badges.map(b=>b.name).filter(name=>d.seenAchievements.includes(name)):null;
const waiting=new Set(Object.values(state.reviews).flat().map(q=>q.prompt));
const corrected=state.wordMistakes.filter(([word])=>!waiting.has(word)).map(([word])=>wordNumbers.get(word));
MayorMissions.measureWords(state.missions,state.mastery,WORDS_PER_TIER,corrected);
state.tax=TOWN_TAX.clean(d.tax);
state.history=CityStats.clean(d.history);
state.exchange=TRADE_EXCHANGE.clean(d.exchange);
state.land=landMap.clean(d.land,false);
state.townName=typeof d.townName==='string'?d.townName.trim():'';
// The previous completion covered the quiz. The remaining steps can be opened from the menu.
state.starterGuide=['active','paused',COMPLETED_STARTER_GUIDE].includes(d.starterGuide)?d.starterGuide:'paused';
state.materials=Object.fromEntries(Object.keys(MATERIALS).map(k=>[k,Math.max(0,Math.floor(Number(d.materials?.[k]??(k==='wood'?d.wood:0))||0))]));state.coin=Math.max(0,Number(d.coin)||0);
state.population=Math.max(0,Number(d.population)||0);state.solved=Math.max(0,Number(d.solved)||0);
restoreTownLevel(d);
state.starterGuideRestrictions=typeof d.starterGuideRestrictions==='boolean'?d.starterGuideRestrictions:d.starterGuide==='active'&&state.level<=2;
// 旧セーブは現在解放済みの施設を案内済みとして扱い、大量の通知を避ける。
state.infraGuideSeen=Array.isArray(d.infraGuideSeen)?validInfraGuideIds(d.infraGuideSeen):BUILDINGS.filter(b=>Object.prototype.hasOwnProperty.call(INFRA_UNLOCK_LEVELS,b.id)&&requiredConstructionLevel(b)<=state.level).map(b=>b.id);
const guideSeen=new Set(state.infraGuideSeen);
state.infraGuidePending=validInfraGuideIds(d.infraGuidePending).filter(id=>!guideSeen.has(id));state.pendingUnlockLevels=cleanPendingUnlockLevels(d.pendingUnlockLevels);state.infraGuideFocus=[];
if(d.grid.length===TOTAL){
state.grid=d.grid.map(normalizeCell);rebuildOccupancy();
}else{
state.grid=Array(TOTAL).fill(null);
const {size,scale,offset}=layout;
const sourceArea=size===PREVIOUS_MAP_SIZE?PREVIOUS_MAP_SIZE:OLD_MAP_SIZE;
const rowShift=(MAP_ROWS-sourceArea)/2+offset,colShift=(MAP_COLS-sourceArea)/2+offset;
d.grid.forEach((item,i)=>{
if(item&&item.id!=='occupied')putMigratedCell(item,Math.floor(i/size)*scale+rowShift,(i%size)*scale+colShift,scale);
});
if(scale===1)rebuildOccupancy();
}
repairLockedProducts();
carryExistingLand();
setTownEntrance(d.entranceAnchor);
}
function load(){
try{
let raw=null;
for(const key of SAVE_KEYS){raw=localStorage.getItem(key);if(raw!==null)break;}
if(raw!==null)applyTownSave(JSON.parse(raw));
else setTownEntrance();
}catch(e){saveWritable=false;}
}
// アカウントの街とゲストの街を切り替える。既存のセーブ移行処理を共有する。
function refreshSwitchedTown(){
roadDesign=TownRoads.designs[0];
achievements=null;missionCount=null;mayorDialog.dismissNotice();mayorGift.hidden=true;
factoryDecks.clear();
closeLeisureDetails();
clearPlacementPreview();closeActionConfirm();setFactoryQuizOpen(false);
starterFinishPending=false;
starterGuideOpen=state.starterGuide==='active';
state.selected=null;state.moveSource=null;state.infraGuideFocus=[];
for(const dialog of document.querySelectorAll('.hud-dialog[open]')){if(dialog.id!=='accountDialog')dialog.close();}
if(scene){focusStartingArea();roadsDirty=true;refreshLandOverlay();meshes.forEach(m=>{if(m){m.disposeLeisure?.();scene.remove(m)}});meshes=Array(TOTAL).fill(null);sync();}
setMenuOpen(false);update();
}
function applyCloudTown(raw){
let d=JSON.parse(raw);
// The December trade check recorded a ledger with a single facility, no city.
if(d?.testRun==='ET1228'&&d.population===undefined&&Array.isArray(d.grid)&&d.grid.length===1&&
   d.grid[0]?.id==='trade_center'&&d.highestTownLevel===8&&Number.isSafeInteger(d.materials?.wood)&&d.materials.wood>=0){
  const city=JSON.parse(blankTownSnapshot());
  const anchor=11*MAP_COLS+MAP_COLS/2-1;
  city.grid[anchor]={id:'trade_center',seed:1};
  city.grid[anchor+3*MAP_COLS+1]={id:'road'};
  d={...city,starterGuide:'paused',starterGuideRestrictions:false,townName:d.townName,level:8,highestTownLevel:8,
    materials:{wood:d.materials.wood},coin:d.coin};
}
if(!d||!Number.isSafeInteger(d.population)||d.population<0||d.population>TOTAL*1000||!Number.isFinite(d.coin)||d.coin<0||!d.materials||typeof d.materials!=='object')throw Error('invalid-cloud-save');
const previous={...state},previousWritable=saveWritable;
try{applyTownSave(d);saveWritable=true;}catch(e){state=previous;saveWritable=previousWritable;throw e;}
refreshSwitchedTown();
return townSnapshot();
}
function restoreGuestTown(){
applyTownSave(JSON.parse(blankTownSnapshot()));saveWritable=true;load();refreshSwitchedTown();
}
function getBuildingLimit(b){return Number.isFinite(b.maxCount)?b.maxCount:Infinity}
function buildingCount(id){return state.grid.filter(x=>x&&x.id===id).length}
function isAtBuildingLimit(b){return buildingCount(b.id)>=getBuildingLimit(b)}
function leisureEffect(b){
  return '半径'+b.coverage+'マス・＋'+b.bonus+'点';
}
function coverageLegend(applied,other,missing='未適用'){
  const key=document.createElement('span');
  key.className='leisure-legend';
  for(const [color,label] of [['lime',applied],['blue',other],['red',missing]]){
    if(!label)continue;
    const item=document.createElement('span');
    item.className='leisure-key-'+color;
    item.textContent=label;
    key.appendChild(item);
  }
  return key;
}
function homeStatusLegend(applied,missing){
  const key=coverageLegend(applied+'（緑）',null,missing+'（赤）');
  key.prepend('住宅');
  return key;
}
function leisureMenuInfo(group){
  const note=document.createElement('div'),summary=document.createElement('strong');
  const toggle=document.createElement('button');
  note.className='leisure-menu-note';
  summary.id='leisureCoverageSummary';
  toggle.type='button';
  toggle.className='leisure-range-toggle';
  function updateToggle(){
    const visible=!leisureRangesHidden.has(group.coverageType);
    toggle.setAttribute('aria-pressed',String(visible));
    toggle.textContent='効果範囲 '+(visible?'ON':'OFF');
  }
  updateToggle();
  toggle.addEventListener('click',()=>{
    const key=group.coverageType;
    if(leisureRangesHidden.has(key))leisureRangesHidden.delete(key);
    else leisureRangesHidden.add(key);
    updateToggle();
    refreshResidentialServiceStatus();
  });
  note.append(toggle,summary,homeStatusLegend('適用中','未適用'),'住宅ごとに'+group.name+'の最高点を適用。公園と娯楽は合計されるよ。');
  return note;
}
function buildingRangeLabel(b){
  if(b.leisureCost)return '<small class="leisure-effect">'+leisureEffect(b)+'</small>';
  if(!b.coverage)return '';
  const icon=b.coverageType==='health'?'🩺':b.coverageType==='fire'?'🚒':'🛡️';
  return '<small>'+icon+' 半径 '+b.coverage+'</small>';
}
function selectBuildTool(b,designId=null){
  if(state.level<requiredConstructionLevel(b)||!starterGuideAllowsTool(b.id))return;
  if(b.id==='road'){
    roadDesign=TownRoads.byId.get(designId)||TownRoads.designs[0];
    // Switching styles should not erase a route that is still being edited.
    if(state.selected==='road'&&roadPreviewPath.length){
      roadPreviewMaterial?.color.setHex(roadDesign.preview);
      document.getElementById('placementTitle').textContent='🛣️ '+roadDesign.name+'を配置';
      updateToolStatus();
      setMenuOpen(false);
      return;
    }
  }
  state.selected=state.selected===b.id&&!designId?null:b.id;
  state.moveSource=null;
  updateMoveHighlight();
  if(state.selected&&b.id!=='road')startBuildingPlacement(b,null,designId);
  else clearPlacementPreview();
  document.getElementById('guide').textContent=state.selected?(b.id==='road'?'道路ツール：ドラッグやピンチで視点操作。スタートを長押ししてゴールまでドラッグし、✓で設置してね。':'マスをタップするか、建物のプレビューをドラッグして場所を選んでね。最後に✓で建築。'):'使うツールを選んでね。';
  updateToolStatus();
  setMenuOpen(false);
}
function homeCatalog(type){
  if(type==='house')return TownHouses;
  if(type==='tower')return TownTowers;
  if(type==='future_home')return TownSmartHomes;
  if(type==='eco_tower')return TownEcoTowers;
  if(type==='mega_tower')return TownMegaTowers;
  return null;
}
function homeDesignId(item){
  if(item.id==='eco_tower')return item.ecoTowerDesign;
  if(item.id==='mega_tower')return item.megaTowerDesign;
  if(item.id==='future_home')return item.smartHomeDesign;
  if(item.id==='tower')return item.towerDesign;
  if(item.id==='house')return item.houseDesign;
}
function homePattern(item){
  if(item.id==='future_home')return item.smartHomePattern;
  if(item.id==='tower')return item.towerPattern;
  if(item.id==='house')return item.housePattern;
}
function openHousePicker(type='house'){
  const catalog=homeCatalog(type);
  if(!catalog)return;
  const b=BUILDINGS.find(spec=>spec.id===type);
  const tower=type==='tower',direct=!catalog.drawPattern;
  const pictureClass={tower:'tower-picture',future_home:'smart-home-picture',eco_tower:'eco-tower-picture',mega_tower:'mega-tower-picture'}[type];
  const dialog=document.getElementById('housePicker');
  if(dialog.open||!starterGuideAllowsTool(b.id)||state.level<requiredConstructionLevel(b))return;
  document.getElementById('housePickerTitle').textContent=b.name+'の種類を選ぼう';
  document.getElementById('housePickerHint').textContent=direct
    ?'レベルを切り替えて成長を見比べよう。建てたい種類をタップすると、地図でLv.1の姿を確認できるよ。'
    :'種類を選ぶと、5パターンからランダムに1つ決まるよ。配置前に地図で見てみよう！';
  document.getElementById('housePickerNote').textContent=direct
    ?'敷地は3×3マス。どの種類も費用・人口・需要は同じ。Lv.0の予定地からLv.5まで選んだ種類を引き継ぐよ。'
    :type==='future_home'
    ?'見本はパターンA。敷地は3×3マスで、費用・人口・需要は共通。予定地からLv.5まで同じパターンで成長するよ。'
    :tower
    ?'画像は成長の一例。Lv.0の予定地からLv.5まで同じ外観パターンが続くよ。どのビルも2×2マスで費用・人口・需要は同じ。'
    :'敷地は2×2マス。どの家も費用・人口・需要は同じで、決まったパターンをLv.5まで引き継ぐよ。';
  const choices=document.getElementById('houseChoices'),levels=document.getElementById('houseLevels');
  // Pre-rendered atlases use five columns, with one or two rows per level.
  const rowsPerLevel=Math.ceil(catalog.designs.length/5);
  const rowCount=rowsPerLevel*RESIDENTIAL_LEVELS[type].length;
  const samples=catalog.designs.map((design,index)=>{
    const card=document.createElement('button');
    card.type='button';
    card.className='house-choice';
    card.dataset.design=design.id;
    card.setAttribute('aria-pressed',String(placementDesign===design));
    const number=document.createElement('span'),picture=document.createElement('span'),name=document.createElement('strong');
    number.className='house-number';
    number.textContent=String(index+1).padStart(2,'0');
    picture.className=pictureClass?'house-picture '+pictureClass:'house-picture';
    picture.setAttribute('aria-hidden','true');
    name.textContent=design.name;
    card.append(number,picture,name);
    card.addEventListener('click',()=>{
      if(!dialog.open)return;
      dialog.close();
      selectBuildTool(b,design.id);
    });
    return {card,picture};
  });
  choices.replaceChildren(...samples.map(sample=>sample.card));
  function previewStage(stage){
    for(const [i,button] of buttons.entries())button.setAttribute('aria-pressed',String(i===stage));
    samples.forEach(({picture},index)=>{
      const row=stage*rowsPerLevel+Math.floor(index/5);
      picture.style.backgroundPosition=(index%5*25)+'% '+(row*100/(rowCount-1))+'%';
    });
  }
  const buttons=RESIDENTIAL_LEVELS[type].map((_,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.textContent='Lv.'+(index+1);
    button.addEventListener('click',()=>previewStage(index));
    return button;
  });
  levels.replaceChildren(...buttons);
  previewStage(0);
  dialog.showModal();
  dialog.scrollTop=0;
}
function renderMenu(){
const root=document.getElementById('buildings');root.className='building-menu-content';root.innerHTML='';
const target=starterGuideSteps[restrictedStarterStep]?.tool;
const groups=restrictedStarterStep===null?BUILDING_CATEGORIES:BUILDING_CATEGORIES.map(group=>({...group,ids:group.ids.filter(starterGuideAllowsTool)})).filter(group=>group.ids.length);
const active=groups.find(group=>group.name===renderMenu.activeCategory);
root.dataset.category=active?.name||'';
const satisfactionSection=document.getElementById('residentSatisfactionSection');
if(satisfactionSection)satisfactionSection.hidden=Boolean(active);
renderInfraGuideLink(root);
const categoryCount=group=>group.ids.includes('road')?TownRoads.designs.length:group.ids.length;
function makeRoadButton(design,index){
  const btn=document.createElement('button');
  const selected=state.selected==='road'&&roadDesign===design;
  btn.type='button';
  btn.className='build road-tool'+(selected?' selected':'');
  btn.dataset.buildId='road';
  btn.dataset.roadStyle=design.id;
  btn.classList.toggle('starter-guide-target',target==='road'&&index===0);
  btn.setAttribute('aria-pressed',String(selected));
  const picture=document.createElement('span');
  picture.className='road-picture';
  picture.setAttribute('aria-hidden','true');
  picture.style.backgroundPosition=(index*100/(TownRoads.designs.length-1))+'% 50%';
  const title=document.createElement('strong'),cost=document.createElement('small');
  title.textContent=design.name;
  cost.textContent='無料・1×1マス';
  btn.append(picture,title,cost);
  btn.addEventListener('click',()=>selectBuildTool(ROAD,design.id));
  return btn;
}
function makeBuildButton(b){
const placedCount=buildingCount(b.id),limit=getBuildingLimit(b);
const atLimit=placedCount>=limit;
const limitLabel=placedCount>limit?'既存 '+placedCount+'棟（建築上限 '+limit+'棟）':'設置 '+placedCount+'/'+limit;
const requiredLevel=requiredConstructionLevel(b);
const locked=state.level<requiredLevel;
const affordable=canPay(constructionCost(b))&&!atLimit;
const btn=document.createElement('button');
btn.className='build'+(state.selected===b.id?' selected':'');
btn.dataset.buildId=b.id;
btn.classList.toggle('starter-guide-target',b.id===target);
btn.disabled=locked||(!affordable&&state.selected!==b.id)||(atLimit&&state.selected!==b.id);
const detail=b.leisureCost&&!b.pop?'':b.serviceDemand?'<small>建設予定地 Lv.0</small><small>完成時：需要 '+b.serviceDemand+' ／ 人口 +'+b.pop+'人</small>':(b.policeCapacity?'<small>警察供給 '+b.policeCapacity+'</small>':(b.healthCapacity?'<small>医療供給 '+b.healthCapacity+'</small>':(b.waterCapacity?'<small>水道供給 '+b.waterCapacity+'</small>':(b.garbageCapacity?'<small>ゴミ処理 '+b.garbageCapacity+'</small>':(b.sewageCapacity?'<small>下水処理 '+b.sewageCapacity+'</small>':(b.fireCapacity?'<small>消防能力 '+b.fireCapacity+'</small>':(b.powerCapacity?'<small>電力供給 '+b.powerCapacity+'</small>':'<small>'+(Number.isFinite(limit)?limitLabel:'人口 +'+b.pop)+'</small>')))))));
btn.innerHTML='<span class="emoji">'+b.emoji+'</span><strong>'+b.name+'</strong>'+('<small>'+costLabel(constructionCost(b))+'</small>')+buildingRangeLabel(b)+detail+'<small>敷地 '+b.cols+'×'+b.rows+'</small>';
if(locked){
const requirement=document.createElement('small');
requirement.className='unlock-requirement';
requirement.textContent='🔒 街 Lv.'+requiredLevel+' で解放';
btn.appendChild(requirement);
}else if(state.infraGuideFocus.includes(b.id)){
btn.classList.add('new-infra-building');
const badge=document.createElement('small');badge.className='new-infra-label';badge.textContent='✨ 新しく解放！';btn.appendChild(badge);
}
if(b.id==='city_hall'){
  const label=document.createElement('small');
  label.textContent='街の統計グラフ';
  btn.appendChild(label);
}
if(b.id==='mayor_residence'){
  const label=document.createElement('small');
  label.textContent='実績 '+(achievements?.length??0)+' / '+TownAchievements.badges.length;
  btn.appendChild(label);
}
if(b.id==='town_office'){
  const label=document.createElement('small');
  label.textContent='ミッション '+(missionCount??0)+' / '+MayorMissions.total;
  btn.appendChild(label);
}
const catalog=homeCatalog(b.id);
if(catalog){
  btn.setAttribute('aria-haspopup','dialog');
  btn.setAttribute('aria-controls','housePicker');
  const label=document.createElement('small');
  label.className='house-picker-link';
  label.textContent='種類を選ぶ（'+catalog.designs.length+'種類）';
  btn.appendChild(label);
  btn.addEventListener('click',()=>openHousePicker(b.id));
}else btn.addEventListener('click',()=>selectBuildTool(b));
return btn;
}
if(!active){
const title=document.createElement('div');title.className='category-view-heading';title.textContent=groups.length?'建てたいもののカテゴリを選んでね':'メニューを閉じて、地図の工場をタップしよう';root.appendChild(title);
const picker=document.createElement('div');picker.className='category-picker';
groups.forEach(group=>{
const tile=document.createElement('button');tile.type='button';tile.className='category-picker-item';
tile.classList.toggle('starter-guide-target',group.ids.includes(target));
const capacityKey=INFRA_CATEGORY_CAPACITY[group.name];
const unlockLevel=capacityKey?infrastructureUnlockLevel(capacityKey):null;
const locked=capacityKey&&!infrastructureUnlocked(capacityKey);
tile.classList.toggle('category-locked',Boolean(locked));
tile.innerHTML='<span class="category-picker-icon">'+group.emoji+'</span><strong>'+group.name+'</strong><small>'+(locked?'🔒 Lv.'+unlockLevel+'で解放':categoryCount(group)+'種類')+'</small>';
tile.addEventListener('click',()=>{
const viewed=acknowledgeInfraCategory(group.name);
renderMenu.activeCategory=group.name;renderMenu();
if(viewed)save(false);
});
picker.appendChild(tile);
});
root.appendChild(picker);
}else{
const top=document.createElement('div');top.className='category-detail-top';
const back=document.createElement('button');back.type='button';back.className='category-back';back.textContent='‹ カテゴリ一覧';
back.addEventListener('click',()=>{state.infraGuideFocus=[];renderMenu.activeCategory=null;renderMenu();});
const heading=document.createElement('div');heading.className='category-detail-heading';heading.innerHTML='<span>'+active.emoji+'</span><strong>'+active.name+'</strong><small>'+categoryCount(active)+'種類</small>';
top.append(back,heading);root.appendChild(top);
if(active.coverageType)root.appendChild(leisureMenuInfo(active));
if(active.ids.some(id=>state.infraGuideFocus.includes(id))){
const notice=document.createElement('p');notice.className='sub infra-guide-notice';notice.textContent='✨ 新しく解放された施設を確認しよう。建てたい場合は施設を選んでね。';root.appendChild(notice);
}
const capacityKey=INFRA_CATEGORY_CAPACITY[active.name];
if(capacityKey&&!infrastructureUnlocked(capacityKey)){
const notice=document.createElement('p');notice.className='sub infra-unlock-notice';
notice.textContent='🔒 街 Lv.'+infrastructureUnlockLevel(capacityKey)+' で解放されるよ。解放までは住宅の昇級条件・満足度の減点には含まれないよ。';
root.appendChild(notice);
}else if(capacityKey){
root.appendChild(homeStatusLegend('対応済み','未対応'));
}
if(active.ids.includes('road')){
  const grid=document.createElement('div');grid.className='buildings category-buildings road-choices';
  TownRoads.designs.forEach((design,index)=>grid.appendChild(makeRoadButton(design,index)));
  const note=document.createElement('p');note.className='sub road-choice-note';
  note.textContent='新しく敷く道路の見た目を選ぼう。T字路と十字路には、自動で信号と横断歩道が付くよ。';
  if(state.entrance)note.textContent+=' 北の海から続く道の先まで敷くと、街の入口につながるよ。';
  root.append(grid,note);
}else if(active.name==='ツール'){
const grid=document.createElement('div');grid.className='buildings category-buildings';
const erase=document.createElement('button');erase.type='button';erase.className='build erase-tool'+(state.selected==='bulldozer'?' selected':'');
erase.innerHTML='<span class="emoji">🚜</span><strong>撤去</strong><small>費用なし</small><small>道路・建物を撤去</small>';
erase.addEventListener('click',()=>{
clearPlacementPreview();state.selected=state.selected==='bulldozer'?null:'bulldozer';state.moveSource=null;updateMoveHighlight();
document.getElementById('guide').textContent=state.selected?'撤去ツール：マスをタップして道路や建物を取り除こう。':'ツールを選んでマップをタップしよう。';
renderMenu.activeCategory=null;renderMenu();updateToolStatus();setMenuOpen(false);
});
const move=document.createElement('button');move.type='button';move.className='build move-tool'+(state.selected==='move'?' selected':'');
move.innerHTML='<span class="emoji">↔️</span><strong>移動</strong><small>建物を移動</small><small>費用なし</small>';
move.addEventListener('click',()=>{
clearPlacementPreview();state.selected=state.selected==='move'?null:'move';state.moveSource=null;updateMoveHighlight();
document.getElementById('guide').textContent=state.selected?'移動ツール：移動したい建物をタップしてから、移動先を選んでね。':'ツールを選んでマップをタップしよう。';
renderMenu.activeCategory=null;renderMenu();updateToolStatus();setMenuOpen(false);
});
grid.append(erase,move);root.appendChild(grid);
}else{
const grid=document.createElement('div');grid.className='buildings category-buildings';
groupItems(active).forEach(b=>{
  const card=makeBuildButton(b),needs=state.level>=requiredConstructionLevel(b)&&!isAtBuildingLimit(b)?constructionCost(b):null;
  grid.appendChild(withAcquisitionShortages(card,needs));
});
root.appendChild(grid);
}
}
function groupItems(group){return group.ids.map(id=>BUILDINGS.find(b=>b.id===id)).filter(Boolean)}
const systemInfoByCategory={'警察':'policeSystemInfo','医療':'healthSystemInfo','消防':'fireSystemInfo','水道':'waterSystemInfo','ゴミ処理':'garbageSystemInfo','下水':'sewageSystemInfo','発電':'powerSystemInfo'};
const visibleSystemInfo=systemInfoByCategory[renderMenu.activeCategory]||'';
document.querySelectorAll('.system-info-item').forEach(panel=>{panel.hidden=panel.id!==visibleSystemInfo;});
refreshPoliceCoverage();refreshHealthCoverage();refreshFireCoverage();
refreshResidentialServiceStatus();
}
function seededRandom(seed){
let x=(Number(seed)||1)>>>0;
return function(){x+=0x6D2B79F5;let t=x;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296};
}
function terrainNoise(x,z){
const col=Math.floor(x),row=Math.floor(z);
const smooth=t=>t*t*(3-2*t);
const sample=(c,r)=>{
const n=Math.imul(c,374761393)+Math.imul(r,668265263);
return ((Math.imul(n^(n>>>13),1274126177)>>>0)/4294967296);
};
const u=smooth(x-col),v=smooth(z-row);
const upper=THREE.MathUtils.lerp(sample(col,row),sample(col+1,row),u);
const lower=THREE.MathUtils.lerp(sample(col,row+1),sample(col+1,row+1),u);
return THREE.MathUtils.lerp(upper,lower,v);
}
function sandCover(x,z){
const shore=Math.hypot((x+12)/8,(z-14)/6)+(terrainNoise(x*.44,z*.44)-.5)*.48;
return 1-THREE.MathUtils.smoothstep(shore,.89,1.04);
}
const COAST_SAND_WIDTH=3.8;
const COAST_DISTANCE_GLSL=`
float coastDistance(vec2 p) {
  vec2 q=abs(p)-vec2(${MAP_EDGE_X.toFixed(2)},${MAP_EDGE_Z.toFixed(2)});
  float curve=length(max(q,0.0))+min(max(q.x,q.y),0.0);
  return curve-${COAST_SAND_WIDTH.toFixed(2)}+0.47*sin(p.x*0.35+p.y*0.19)+0.22*sin(p.y*0.93-p.x*0.67);
}
`;
function coastlineDistance(x,z){
const dx=Math.abs(x)-MAP_EDGE_X,dz=Math.abs(z)-MAP_EDGE_Z;
const curve=Math.hypot(Math.max(dx,0),Math.max(dz,0))+Math.min(Math.max(dx,dz),0);
return curve-COAST_SAND_WIDTH+.47*Math.sin(x*.35+z*.19)+.22*Math.sin(z*.93-x*.67);
}
function makeGrassTexture(width,depth){
const canvas=document.createElement('canvas');
const textureWidth=2048,textureHeight=1024;
canvas.width=textureWidth;canvas.height=textureHeight;
const context=canvas.getContext('2d');
const image=context.createImageData(textureWidth,textureHeight),pixels=image.data;
for(let row=0;row<textureHeight;row++)for(let col=0;col<textureWidth;col++){
const x=((col+.5)/textureWidth-.5)*width,z=((row+.5)/textureHeight-.5)*depth;
const shade=terrainNoise(x*.19,z*.19)*.66+terrainNoise(x*.89,z*.89)*.24+terrainNoise(col*.71,row*.71)*.10;
const coast=coastlineDistance(x,z);
const sand=Math.max(sandCover(x,z),THREE.MathUtils.smoothstep(coast,-4.1,-2.35));
const i=(row*textureWidth+col)*4;
const wet=THREE.MathUtils.smoothstep(coast,-.9,0)*13;
pixels[i]=THREE.MathUtils.lerp(47+43*shade,112+24*shade-wet,sand);
pixels[i+1]=THREE.MathUtils.lerp(71+53*shade,96+27*shade-wet,sand);
pixels[i+2]=THREE.MathUtils.lerp(25+23*shade,70+22*shade-wet*.6,sand);
pixels[i+3]=255;
}
context.putImageData(image,0,0);
return new THREE.CanvasTexture(canvas);
}
function makeCoastalGround(width,depth){
const material=new THREE.MeshStandardMaterial({map:makeGrassTexture(width,depth),roughness:1});
material.onBeforeCompile=shader=>{
shader.vertexShader='varying vec2 coastPosition;\n'+shader.vertexShader.replace(
'#include <begin_vertex>',
'#include <begin_vertex>\ncoastPosition=(modelMatrix*vec4(position,1.0)).xz;'
);
shader.fragmentShader='varying vec2 coastPosition;\n'+COAST_DISTANCE_GLSL+shader.fragmentShader.replace(
'#include <clipping_planes_fragment>',
'#include <clipping_planes_fragment>\nif(coastDistance(coastPosition)>0.0)discard;'
);
};
const ground=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),material);
ground.rotation.x=-Math.PI/2;
ground.position.y=.055;
ground.receiveShadow=true;
ground.name='landscape-ground';
return ground;
}
function makeCoastalWater(){
const material=new THREE.ShaderMaterial({
fog:true,
uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{
  time:{value:0},seaTint:{value:new THREE.Color()},glint:{value:new THREE.Color(0)},sunSide:{value:0}
}]),
vertexShader:`
varying vec2 coastPosition;
#include <fog_pars_vertex>
void main() {
  coastPosition=(modelMatrix*vec4(position,1.0)).xz;
  vec4 mvPosition=modelViewMatrix*vec4(position,1.0);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}
`,
fragmentShader:`
uniform float time;
uniform vec3 seaTint,glint;
uniform float sunSide;
varying vec2 coastPosition;
#include <fog_pars_fragment>
${COAST_DISTANCE_GLSL}
float waveCell(vec2 p) {
  vec3 q=fract(p.xyx*vec3(0.1031,0.1030,0.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float waveNoise(vec2 p) {
  vec2 cell=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(waveCell(cell),waveCell(cell+vec2(1,0)),f.x),
             mix(waveCell(cell+vec2(0,1)),waveCell(cell+vec2(1,1)),f.x),f.y);
}
void main() {
  vec2 p=coastPosition;
  float shore=coastDistance(p);
  float depth=max(shore,0.0);
  float swell=sin(dot(p,vec2(2.1,3.5))-time*1.35);
  float ripples=sin(dot(p,vec2(-8.8,6.0))+swell*0.95+time*1.8);
  float detail=sin(dot(p,vec2(18.7,15.3))+ripples*0.9-time*2.4);
  vec3 shallows=mix(vec3(0.43,0.72,0.66),vec3(0.10,0.53,0.61),smoothstep(0.0,3.4,depth));
  vec3 blue=mix(vec3(0.08,0.38,0.58),vec3(0.035,0.19,0.36),smoothstep(8.0,30.0,depth));
  vec3 water=mix(shallows,blue,smoothstep(2.0,10.0,depth));
  water+=(swell*0.017+ripples*0.010+detail*0.005)*vec3(0.70,0.94,1.0);
  float wash=shore-(0.14+0.11*sin(time*1.15+dot(p,vec2(0.56,0.42))));
  float foam=(1.0-smoothstep(0.04,0.28,abs(wash)))*(0.25+0.47*smoothstep(-0.5,0.8,swell));
  water=mix(water,vec3(0.93,0.95,0.85),foam)*seaTint;
  if(glint.r>0.0){
    // Long streaks of reflected light break into glints on the wave crests.
    vec2 view=p-cameraPosition.xz;
    float aligned=dot(view/max(0.01,length(view)),normalize(vec2(sunSide*0.55,-1.0)));
    float drift=waveNoise(p*vec2(0.72,1.83)+vec2(0.07,0.19)*time);
    float path=smoothstep(0.89,1.0,aligned+(drift-0.54)*0.07+ripples*0.012);
    float sparkle=waveNoise(p*vec2(3.5,15.0)+vec2(swell*0.36,drift+time*0.72));
    float crest=smoothstep(0.62,0.94,sparkle*0.78+drift*0.22+detail*0.06);
    water+=glint*(0.031+path*(0.115+0.54*crest))*smoothstep(0.0,2.0,depth);
  }
  gl_FragColor=vec4(water,1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}
`
});
const water=new THREE.Mesh(new THREE.PlaneGeometry(1100,1100),material);
water.rotation.x=-Math.PI/2;
water.position.y=.025;
water.name='landscape-ocean';
return water;
}
// The close view keeps all parts. Two thresholds avoid switching repeatedly
// during a slow pinch. Cached geometry owns one index buffer for both views.
let overview=false;
const homeDetails=new Map();
function updateMapDetail(distance=camera.position.distanceTo(controls.target)){
  setMapOverview(overview?distance>45:distance>=52);
}
function setMapOverview(next){
  if(next===overview)return;
  overview=next;
  for(const [geometry,count] of homeDetails)geometry.setDrawRange(0,overview?count:Infinity);
  for(const {mesh,near,far} of landscapeBatches)if(far)mesh.geometry=overview?far:near;
}
function createLandscape(){
const material=new THREE.MeshLambertMaterial();
const shadow=new THREE.MeshBasicMaterial({color:0x273722,transparent:true,opacity:.20,depthWrite:false});
const batches={
groundShadow:{geometry:new THREE.CircleGeometry(1,10).rotateX(-Math.PI/2),material:shadow},
trunk:{geometry:new THREE.CylinderGeometry(.75,1,1,6),material},
pine:{geometry:new THREE.ConeGeometry(1,1,8),material},
foliage:{geometry:new THREE.IcosahedronGeometry(1,1),material},
rock:{geometry:new THREE.DodecahedronGeometry(1),material}
};
const regionSize=36,regionsAcross=Math.ceil(MAP_COLS/regionSize),regionsDown=Math.ceil(MAP_ROWS/regionSize);
const regions=Array.from({length:regionsAcross*regionsDown},()=>Object.fromEntries(Object.keys(batches).map(name=>[name,[]])));
const up=new THREE.Vector3(0,1,0),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3();
function add(type,index,x,y,z,w,h,d,color,yaw=0,{requiresOpenLand=false}={}){
const matrix=new THREE.Matrix4().compose(position.set(x,y,z),rotation.setFromAxisAngle(up,yaw),scale.set(w,h,d));
const regionRow=Math.floor(index/MAP_COLS/regionSize),regionCol=Math.floor(index%MAP_COLS/regionSize);
regions[regionRow*regionsAcross+regionCol][type].push({index,matrix,color:new THREE.Color(color),requiresOpenLand});
}
tiles.forEach(({x,z},index)=>{
const previousRow=Math.floor(index/MAP_COLS)-(MAP_ROWS-PREVIOUS_MAP_SIZE)/2;
const previousCol=index%MAP_COLS-(MAP_COLS-PREVIOUS_MAP_SIZE)/2;
const oldRow=previousRow-(PREVIOUS_MAP_SIZE-OLD_MAP_SIZE)/2,oldCol=previousCol-(PREVIOUS_MAP_SIZE-OLD_MAP_SIZE)/2;
const inOldMap=oldRow>=0&&oldRow<OLD_MAP_SIZE&&oldCol>=0&&oldCol<OLD_MAP_SIZE;
const inPreviousMap=previousRow>=0&&previousRow<PREVIOUS_MAP_SIZE&&previousCol>=0&&previousCol<PREVIOUS_MAP_SIZE;
const seed=inOldMap?oldRow*OLD_MAP_SIZE+oldCol+83291
  :inPreviousMap?previousRow*PREVIOUS_MAP_SIZE+previousCol+850003:index+1850003;
const rand=seededRandom(seed);
const sand=sandCover(x,z),grove=terrainNoise(x*.18+14,z*.18+21);
const radius=Math.hypot(x,z);
const treeLimit=radius>7.4&&sand<.22 ? THREE.MathUtils.smoothstep(grove,.46,.81)*.57 : 0;
const roll=rand();
const px=x+(rand()-.5)*.095,pz=z+(rand()-.5)*.095;
if(roll<treeLimit){
const height=.58+rand()*.52,width=.14+rand()*.065,yaw=rand()*Math.PI*2;
add('groundShadow',index,px+.045,.061,pz+.035,width*1.2,1,width*.9,0xffffff);
add('trunk',index,px,.06+height*.26,pz,.025,height*.52,.025,0x795333,yaw);
if(rand()<.64){
const green=[0x285034,0x2e5e36,0x406d34][Math.floor(rand()*3)];
add('pine',index,px,.06+height*.55,pz,width,height*.66,width,green,yaw);
add('pine',index,px,.06+height*.79,pz,width*.75,height*.52,width*.75,green,yaw);
}else{
const green=[0x587f39,0x739948,0x3b7548][Math.floor(rand()*3)];
add('foliage',index,px,.06+height*.67,pz,width,height*.32,width*.87,green,yaw);
add('foliage',index,px-.05,.06+height*.59,pz+.04,width*.65,height*.23,width*.65,green,yaw+.8);
}
}else if(radius>6.1&&roll<treeLimit+(sand>.4?.023:.012)){
const width=.09+rand()*.105,yaw=rand()*Math.PI*2;
const color=[0x57675b,0x5e6976,0x706b56][Math.floor(rand()*3)];
add('groundShadow',index,px+.035,.061,pz+.035,width*1.15,1,width*.95,0xffffff,0,{requiresOpenLand:true});
add('rock',index,px,.06+width*.49,pz,width,width*.63,width*.84,color,yaw,{requiresOpenLand:true});
}
});
const regionWidth=regionSize*CELL_SPACING;
regions.forEach((region,index)=>{
const center=new THREE.Vector3((index%regionsAcross+.5)*regionWidth-MAP_EDGE_X,.5,(Math.floor(index/regionsAcross)+.5)*regionWidth-MAP_EDGE_Z);
for(const [name,instances] of Object.entries(region)){
if(!instances.length)continue;
const {geometry,material}=batches[name],regionalGeometry=geometry.clone();
// Three.js r128 can cull the batch when its geometry supplies the whole region's bounds.
regionalGeometry.boundingSphere=new THREE.Sphere(center,Math.hypot(regionWidth/2,regionWidth/2)+1.4);
const mesh=new THREE.InstancedMesh(regionalGeometry,material,instances.length);
mesh.name='landscape-'+name;
mesh.frustumCulled=true;
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
// Three.js r128 selects the shader before drawing, even for a batch with zero visible instances.
mesh.setColorAt(0,instances[0].color);
mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
scene.add(mesh);
let far=null;
if(name==='foliage'){
  far=new THREE.IcosahedronGeometry(1,0);
  far.boundingSphere=regionalGeometry.boundingSphere;
}
landscapeBatches.push({mesh,instances,near:regionalGeometry,far});
}
});
}
function refreshLandscape(){
for(const {mesh,instances} of landscapeBatches){
let count=0;
for(const item of instances){
if(state.grid[item.index]||state.entrance?.reserved.has(item.index)||sceneryClearing.has(item.index)||(item.requiresOpenLand&&!landCellOpen(item.index)))continue;
mesh.setMatrixAt(count,item.matrix);
mesh.setColorAt(count,item.color);
count++;
}
mesh.count=count;
mesh.instanceMatrix.needsUpdate=true;
mesh.instanceColor.needsUpdate=true;
}
}
// One vertex-coloured mesh per home. Keep materials independent for service and move tints.
const civicIds=new Set(BUILDING_CATEGORIES.find(category=>category.name==='行政').ids);
function isRoadFacingFacility(b){return Boolean(b.leisureCost||PRODUCTION_FACILITIES.has(b.id)||civicIds.has(b.id)||b.powerCapacity||b.healthCapacity||b.policeCapacity||b.fireCapacity||b.waterCapacity||b.sewageCapacity||b.garbageCapacity)}
const roadFacingBuildings=new Map(BUILDINGS.filter(b=>isRoadFacingFacility(b)||b.id==='house'||b.id==='tower'||b.id==='future_home'||b.id==='eco_tower'||b.id==='mega_tower').map(b=>[b.id,b]));
const houseShapes=new Map();
function makeHomeModel(id,level,seed,designId,pattern){
const catalog=homeCatalog(id);
const design=catalog?.byId.get(designId);
// Keep the original geometry and seed-based palette for pre-picker saves.
const variant=design ? design.id+(catalog.patterns?.includes(pattern)?':'+pattern:'') : Math.floor(seededRandom(seed)()*3);
const key=id+':'+level+':'+variant;
if(!houseShapes.has(key))houseShapes.set(key,design?catalog.geometry(design,level,modelParts(0,true),pattern):homeGeometry(id,level,variant));
const mesh=new THREE.Mesh(houseShapes.get(key),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82}));
mesh.userData.sharedHome=true;
mesh.castShadow=mesh.receiveShadow=true;
// The town's spawn animation scales the parent horizontally by 1.3.
const unit=CELL_SPACING*roadFacingBuildings.get(id).cols/2;
mesh.scale.set(unit*.96/1.3,unit*.82,unit*.96/1.3);
return mesh;
}

function modelParts(v,home=false){
const wall=[0xffedd2,0xfff4e3,0xffdfba][v],tile=[0xde5823,0xc54620,0xeb712c][v];
const oak=0xaf5828,frame=0x60351e,glass=windowGlass(0x4485ad),white=0xfff6e5,stone=0xd9c5aa;
const leaf=[0x78ad28,0x559d39,0x91b52c][v],pink=0xff7992;
const positions=[],normals=[],colors=[],indices=[],detail=[],lights=modelLights();
const cube=new THREE.BoxGeometry(),ball=new THREE.IcosahedronGeometry(.5,0);
const point=new THREE.Vector3(),color=new THREE.Color();
function part(shape,x,y,z,w,h,d,c,rx=0,rz=0){
const start=positions.length/3,rot=new THREE.Euler(rx,0,rz);
const {position,normal}=shape.attributes;
color.setHex(lights.color(c,start,position.count,x,y,z)).multiplyScalar(.70);
for(let i=0;i<position.count;i++){
point.fromBufferAttribute(position,i);
point.set(point.x*w,point.y*h,point.z*d).applyEuler(rot);
positions.push(x+point.x,y+point.y,z+point.z);
point.fromBufferAttribute(normal,i);
point.set(point.x/w,point.y/h,point.z/d).normalize().applyEuler(rot);
normals.push(point.x,point.y,point.z);
colors.push(color.r,color.g,color.b);
}
// Keep slabs, walls, roof lines and custom curved shapes in the overview.
// Move small trim, individual flowers and window bars to the end of the index.
let target=indices;
if(home){
  const a=Math.abs(w),b=Math.abs(h),c=Math.abs(d);
  const span=Math.max(a,b,c),second=Math.max(Math.min(a,b),Math.min(b,c),Math.min(a,c));
  if(span<.24||span<.75&&second<.145)target=detail;
}
if(shape.index)for(const i of shape.index.array)target.push(start+i);
else for(let i=0;i<position.count;i++)target.push(start+i);
}
// Y is the bottom of a block, or the centre line of a sloping roof board.
function block(x,y,z,w,h,d,c){part(cube,x,y+h/2,z,w,h,d,c)}
function bush(x,y,z,s,c=leaf){part(ball,x,y+s*.34,z,s,s*.8,s,c)}
function tree(x,y,z,s,c=leaf){
block(x,y,z,.075*s,.55*s,.075*s,oak);
bush(x,y+.35*s,z,.48*s,c);
bush(x-.14*s,y+.27*s,z+.04*s,.32*s,0x52862c);
bush(x+.12*s,y+.42*s,z,.3*s,c);
}
function flowers(x,y,z,w){
block(x,y,z,w,.085,.13,0x488729);
for(let i=-1;i<=1;i++)bush(x+i*w*.31,y+.057,z,.104,i===0?white:pink);
}
function finish(sharedLighting=false){
const geo=new THREE.BufferGeometry();
geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
lights.bake(geo,sharedLighting);
if(home){
  // WebGL normalizes these bytes at fetch time. Positions stay full precision.
  geo.setAttribute('normal',new THREE.BufferAttribute(Int8Array.from(normals,n=>Math.round(n*127)),3,true));
  geo.setAttribute('color',new THREE.BufferAttribute(Uint8Array.from(colors,c=>Math.round(c*255)),3,true));
}else{
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
}
geo.setIndex(detail.length?indices.concat(detail):indices);
if(indices.length&&detail.length){
  homeDetails.set(geo,indices.length);
  if(overview)geo.setDrawRange(0,indices.length);
}
return geo;
}

return {cube,ball,part,block,bush,tree,flowers,finish,wall,tile,oak,frame,glass,white,stone,leaf,pink,windowGlass,lampLight};
}
function windowGlass(day,night=0xffbb61){return {day,night,pane:true};}
// A spill value is the height above the road, or a vehicle light type.
function lampLight(day,night=0xffebaa,spill=0){return {day,night,spill};}
// Preserve the original colour buffer and add three bytes per vertex only
// on lit models or surfaces sharing a road material with a lit variant.
function modelLights(){
  const ranges=[],spots=[];
  function color(c,start,count,x,y,z){
    if(!c?.night)return c;
    if(c.spill)spots.push({x,y,z,color:c.night,spill:c.spill});
    // Vary the brightness by pane, never by frame or the game's random state.
    const seed=Math.sin(73*x+157*y+49*z)*4127;
    const u=seed-Math.floor(seed);
    const power=c.pane?(u<.16&&y>1 ? .09 : .62+.38*u):1;
    ranges.push({start,end:start+count,r:Math.round((c.night>>16)*power),
      g:Math.round((c.night>>8&255)*power),b:Math.round((c.night&255)*power)});
    return c.day;
  }
  function bake(geo,shared){
    if(!ranges.length&&!shared)return;
    const emission=new Uint8Array(geo.attributes.position.count*3);
    for(const {start,end,r,g,b} of ranges)for(let i=start*3;i<end*3;i+=3){
      emission[i]=r;emission[i+1]=g;emission[i+2]=b;
    }
    geo.setAttribute('townLight',new THREE.BufferAttribute(emission,3,true));
    if(spots.length)geo.userData.lampSpots=spots;
  }
  return {color,bake};
}
// Static structures share a single vertex-coloured mesh per design.
// Moving parts live under the same local transform, with the gate at +Z.
const plantShapes=new Map();
function makePlant(spec,seed){
const group=new THREE.Group(),site=new THREE.Group(),updates=[];
const unit=spec.cols*CELL_SPACING*.48;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const id=spec.id,phase=seededRandom(seed)()*Math.PI*2;
const white=0xf3f2e8,steel=0x738394,dark=0x283648,gold=0xffb626,orange=0xf46c15,blue=0x235fa6,teal=0x139b99;
function mesh(key,build,x=0,y=0,z=0){
if(!plantShapes.has(key))plantShapes.set(key,build());
const m=new THREE.Mesh(plantShapes.get(key),new THREE.MeshStandardMaterial({vertexColors:!!plantShapes.get(key).attributes.color,roughness:.72}));
m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;site.add(m);return m;
}
const wind=id==='wind_plant',large=id==='large_wind_plant',solar=id==='solar_plant',oil=id==='oil_plant',coal=id==='coal_plant',nuclear=id==='nuclear_plant';
const towers=wind?[[0,-.24,1.5,.758]]:large?[[0,-.57,1.64,.498],[-.55,.12,1.016,.414],[.55,.12,1.016,.414]]:[];
const panels=[[-.43,.49],[.43,.49],[-.43,-.14],[.43,-.14]];
const outlets=coal?[[.59,1.865,-.435]]:oil?[[.13,1.51,-.404],[.52,1.51,-.404]]:nuclear?[[-.448,1.335,-.434],[.448,1.335,-.434]]:[];
mesh(id,()=>{
const {block,part,tree,flowers,finish}=modelParts(0);
const drum=new THREE.CylinderGeometry(.5,.5,1,20);
function cyl(x,y,z,r,h,c){part(drum,x,y+h/2,z,2*r,h,2*r,c)}
function hall(x,z,w,h,d,c,trim){
block(x,.087,z,w,h,d,c);
block(x,h+.09,z,w+.036,.046,d+.036,trim);
block(x,h*.71+.09,z+d/2,w*.885,.092,.019,windowGlass(0x325572));
block(x+w/2,h*.71+.09,z,.018,.092,d*.84,windowGlass(0x325572));
block(x,.09,z+d/2+.01,Math.min(.19,w*.36),Math.min(.24,h*.64),.023,dark);
}
block(0,0,0,2,.086,2,0xb8b6a9);
block(0,.073,0,1.945,.014,1.942,wind||large||solar?0x90b944:0x829d48);
if(!wind&&!large&&!solar)block(0,.078,-.04,1.72,.013,1.654,0xb5b7af);
block(0,.086,.706,.32,.012,.552,0xd8cdb6);
for(const sign of [-1,1]){
block(sign*.177,.09,.929,.078,.225,.081,white);
block(sign*.177,.31,.929,.083,.032,.086,gold);
block(sign*.577,.16,.929,.739,.021,.023,dark);
block(sign*.912,.154,0,.023,.022,1.836,dark);
for(let j=0;j<9;j++){
block(sign*(.231+j*.086),.088,.929,.017,.126,.016,dark);
block(sign*.912,.087,-.884+j*.22,.018,.109,.018,dark);
}
flowers(sign*.513,.09,.835,.318);
tree(sign*.794,.09,.745,.462);
tree(sign*.782,.09,-.762,.531);
}
for(let i=-3;i<=3;i++)block(i*.04,.09,.93,.014,.153,.021,dark);
block(0,.238,.93,.33,.024,.024,dark);
if(wind||large){
const pole=new THREE.CylinderGeometry(.032,.073,1,10);
for(const [x,z,h] of towers){
cyl(x,.09,z,.121,.082,steel);
part(pole,x,(h+.1)/2,z,1,h-.1,1,white);
block(x,h-.048,z,.112,.102,.22,white);
}
hall(.39,.484,.431,.292,.326,large?teal:0xc0bba7,white);
for(const x of [.262,.39,.518]){
cyl(x,.516,.461,.022,.139,dark);
for(let j=0;j<3;j++)cyl(x,.531+j*.04,.461,.036,.015,steel);
}
block(0,.091,.213,.172,.01,.593,0xe6ce95);
tree(-.555,.09,-.488,.722);
}else if(solar){
for(const [x,z] of panels)for(const k of [-1,1])block(x+.223*k,.088,z,.033,.238,.037,steel);
hall(.248,-.635,.692,.39,.385,white,gold);
block(.149,.527,-.658,.205,.105,.135,steel);
tree(-.502,.09,-.659,.835);
}else if(coal){
hall(-.261,-.298,1.036,.664,.795,0xb14b2d,0x75331f);
for(let i=0;i<3;i++){
const x=-.606+i*.345;
for(const k of [-1,1])part(new THREE.BoxGeometry(),x+k*.087,.86,-.298,.224,.054,.824,0x983821,0,-k*.5);
block(x,.195,.111,.192,.398,.027,0xffb456);
block(x,.19,.13,.024,.407,.019,dark);
}
const heap=new THREE.SphereGeometry(.5,9,4,0,Math.PI*2,0,Math.PI/2);
for(const [x,z,h] of [[-.49,.47,.514],[-.28,.468,.361],[-.637,.382,.342]])part(heap,x,.092,z,.497,h,.519,0x252637);
part(new THREE.BoxGeometry(),.197,.341,.347,.229,.103,.928,dark,.531);
for(const x of [.087,.307])part(new THREE.BoxGeometry(),x,.406,.347,.019,.036,.925,gold,.531);
cyl(.59,.09,-.435,.179,.234,steel);
for(let j=0;j<7;j++)cyl(.59,.324+j*.22,-.435,.126-j*.006,.221,j%2?white:0xd83e24);
cyl(.59,1.869,-.435,.076,.009,dark);
block(.413,.254,-.393,.399,.153,.161,steel);
cyl(.59,1.171,-.435,.166,.046,gold);
}else if(oil){
hall(0,-.379,1.51,.587,.731,0xb8c1c8,white);
for(const [x,h,z] of outlets){
cyl(x,.72,z,.088,.79,steel);
cyl(x,1.361,z,.093,.15,orange);
cyl(x,1.147,z,.131,.031,gold);
cyl(x,1.51,z,.073,.009,dark);
}
for(const x of [-.57,-.097]){
cyl(x,.091,.377,.22,.467,white);
cyl(x,.383,.377,.224,.091,orange);
cyl(x,.559,.377,.223,.029,steel);
cyl(x,.585,.377,.188,.02,white);
}
for(const x of [.324,.477]){
part(drum,x,.32,.221,.077,.543,.077,orange,Math.PI/2);
cyl(x,.09,.462,.039,.248,orange);
}
}else if(nuclear){
const profile=[[.365,.212],[.321,.484],[.277,.784],[.263,1.02],[.278,1.166],[.318,1.335],[.288,1.335],[.246,1.088],[.235,.77]];
const cooling=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),24);
for(const [x,h,z] of outlets){
cyl(x,.09,z,.332,.151,steel);
part(cooling,x,0,z,1,1,1,white);
cyl(x,1.068,z,.281,.077,blue);
cyl(x,1.147,z,.244,.006,dark);
}
cyl(0,.091,.229,.374,.343,white);
part(new THREE.SphereGeometry(.374,20,10,0,Math.PI*2,0,Math.PI/2),0,.433,.229,1,1,1,white);
cyl(0,.415,.229,.377,.046,blue);
hall(-.128,.558,.788,.292,.29,blue,white);
hall(.588,.387,.342,.236,.329,white,steel);
}else if(id==='fusion_plant'){
cyl(0,.092,0,.808,.232,dark);
cyl(0,.302,0,.823,.045,white);
cyl(0,.347,0,.667,.075,steel);
cyl(0,.422,0,.182,.915,0x2385ac);
for(const y of [.444,.61,1.201,1.327])cyl(0,y,0,.237,.049,gold);
hall(0,.751,.425,.19,.206,0xd77b27,white);
for(let i=0;i<6;i++){
const a=(i+.5)*Math.PI/3,x=Math.sin(a),z=Math.cos(a);
const clamp=new THREE.TorusGeometry(.217,.081,7,24).rotateY(a+Math.PI/2);
part(clamp,x*.49,.911,z*.49,1,1,1,white);
cyl(x*.647,.351,z*.647,.068,.446,0xc57535);
cyl(x*.647,.352,z*.647,.091,.147,steel);
}
}
return finish();
});
for(const [i,[x,z,h,r]] of towers.entries()){
const rotor=mesh(id+'-rotor',()=>{
const {part,finish}=modelParts(0);
const wing=new THREE.CylinderGeometry(.036,.088,.738,5);
const tip=new THREE.CylinderGeometry(.016,.037,.192,5);
for(let j=0;j<3;j++){
const a=j*Math.PI*2/3;
for(const [shape,t,c] of [[wing,.441,white],[tip,.904,large?teal:0xe03728]])
part(shape,-Math.sin(a)*t,Math.cos(a)*t,0,1,1,.598,c,0,a);
}
part(new THREE.SphereGeometry(.105,12,8),0,0,0,1,1,1,white);
return finish();
},x,h,z+.157);
rotor.scale.setScalar(r);
updates.push(t=>rotor.rotation.z=phase+i*1.21-t*(.95+.11*i));
}
if(solar){

const trackers=[];
for(const [x,z] of panels){
const panel=mesh('solar-array',()=>{
const {block,finish}=modelParts(0);
block(0,-.026,0,.764,.04,.468,white);
for(let a=-2;a<=2;a++)for(let b=-1;b<=1;b++)block(a*.148,.014,b*.146,.14,.011,.137,0x163e9e);
return finish();
},x,.319,z);
trackers.push(panel);
}
updates.push(t=>{const tilt=.37+.128*Math.sin(t*.218);for(const p of trackers)p.rotation.x=tilt});
}
for(const [j,[x,y,z]] of outlets.entries()){
for(let k=0;k<4;k++){
const puff=mesh('vapour',()=>new THREE.IcosahedronGeometry(1,0));
puff.castShadow=puff.receiveShadow=false;
puff.material.color.setHex(nuclear?0xffffff:0x605c59);
puff.material.transparent=true;puff.material.depthWrite=false;
updates.push(t=>{
const u=(t*.356+phase+j*.372+k*.25)%1;
puff.position.set(x+.149*u*u,y+.034+u*.762,z+.048*Math.sin(u*5+j));
puff.scale.setScalar((nuclear?.119:.053)+u*.135);
puff.material.opacity=Math.sin(u*Math.PI)*(nuclear?.46:.39);
});
}
}
if(id==='fusion_plant'){
const ring=mesh('plasma',()=>new THREE.TorusGeometry(.49,.128,12,48).rotateX(Math.PI/2),0,.911,0);
ring.material.color.setHex(0x00769a);
ring.material.emissive.setHex(0x00dbff);
updates.push(t=>ring.material.emissiveIntensity=.57+.43*Math.sin(t*2.25+phase));
}
group.tickFacility=t=>{for(const update of updates)update(t)};
group.tickFacility(0);
return group;
}
function homeGeometry(id,l,v){
const {cube,ball,part,block,bush,tree,flowers,finish,wall,tile,oak,frame,glass,white,stone,leaf,pink}=modelParts(v,true);
function pane(x,y,z,w,h,side=0){
function strip(u,b,t,a,r,d,c){
if(side)block(x+side*t,y+b,z+u,d,r,a,c);
else block(x+u,y+b,z+t,a,r,d,c);
}
strip(0,0,0,w,h,.032,frame);
strip(0,.03,.018,w-.055,h-.06,.018,glass);
strip(0,.03,.033,.022,h-.06,.014,frame);
strip(0,0,.018,w+.04,.028,.072,white);
}
function balcony(x,y,z,w){
block(x,y,z-.11,w,.055,.32,white);
block(x,y+.055,z+.035,w,.17,.024,0x79b6cb);
block(x,y+.22,z+.035,w+.02,.027,.04,oak);
for(const k of [-1,0,1])block(x+k*(w/2-.015),y+.05,z+.054,.021,.174,.021,frame);
}
function roof(x,y,z,w,d,solar=false){
// Ridge along X. Fill both gable ends with the same triangular prism.
const rise=d*.26,angle=Math.atan(.52);
const prism=new THREE.CylinderGeometry(1,1,1,3,1,false);
prism.rotateZ(Math.PI/2);
prism.rotateX(-Math.PI/2);
part(prism,x,y+rise/3,z,w,rise/1.5,d/Math.sqrt(3),wall);
const span=d/2+.085;
for(const sign of [-1,1]){
function board(u,t,offset,width,height,length,c){
part(cube,x+u,y+rise-t*.52+offset,z+sign*t,width,height,length,c,sign*angle);
}
board(0,span/2,.015,w+.16,.068,span/Math.cos(angle),tile);
for(let j=1;j<=4;j++)board(0,span*j/4,.052,w+.17,.019,.034,0xf06e2d);
if(solar&&sign===1){
board(0,span*.5,.086,w*.73,.04,span*.78,0xc6cbd2);
for(let i=-2;i<=2;i++)for(const r of [-1,1])
board(i*w*.14,span*(.5+r*.16),.115,w*.132,.021,span*.335,0x233f72);
}
}
block(x,y+rise+.03,z,w+.19,.055,.085,0xf58035);
}
function drawSmartHome(){
const ice=0xe3eff5,ink=0x172b40,blue=windowGlass([0x255477,0x215d76,0x244969][v],0x67b5ec),cyan=0x14faff;
const count=[0,2,3,5,7,8][l],step=.45,top=.09+count*step;
// Reuse a rounded footprint for the glazed wings and white balcony edges.
const outline=new THREE.Shape();
outline.moveTo(-.32,-.5);
outline.lineTo(.32,-.5);outline.quadraticCurveTo(.5,-.5,.5,-.32);
outline.lineTo(.5,.32);outline.quadraticCurveTo(.5,.5,.32,.5);
outline.lineTo(-.32,.5);outline.quadraticCurveTo(-.5,.5,-.5,.32);
outline.lineTo(-.5,-.32);outline.quadraticCurveTo(-.5,-.5,-.32,-.5);
const shell=new THREE.ExtrudeGeometry(outline,{depth:1,bevelEnabled:false,curveSegments:3}).rotateX(-Math.PI/2);
function slab(x,y,z,w,h,d,c){part(shell,x,y,z,w,h,d,c)}
function solar(x,y,z,w,d){
part(cube,x,y,z,w,.042,d,ice,.16);
for(let i=-1;i<=1;i++)part(cube,x+i*w*.321,y+.029,z,w*.304,.017,d*.93,0x1b3974,.16);
}
slab(0,0,0,2,.088,2,stone);
block(0,.088,.774,.431,.024,.423,white);
for(const side of [-1,1]){
block(side*.91,.088,-.14,.109,.061,1.284,leaf);
block(side*.246,.088,.787,.038,.157,.038,ink);
block(side*.246,.245,.787,.04,.047,.04,0xffda7a);
if(side<0||l>=3){
tree(side*.79,.09,.632,.694,side>0&&l===5?pink:leaf);
flowers(side*.504,.092,.806,.39);
}
}
// Recessed entrance and illuminated control core on the +Z side.
slab(0,.09,.467,.492,.628,.322,white);
block(0,.112,.627,.397,.553,.044,ink);
for(const side of [-1,1]){
block(side*.173,.123,.653,.014,.501,.014,cyan);
block(side*.068,.112,.656,.129,.36,.023,oak);
block(side*.024,.236,.675,.012,.105,.016,stone);
}
part(new THREE.TorusGeometry(.066,.013,6,20),0,.566,.657,1,1,1,cyan);
part(ball,0,.566,.661,.066,.066,.026,0x96ffff);
for(let f=0;f<count;f++){
const y=.09+f*step;
for(const side of [-1,1]){
const setback=(l===1&&f===1&&side>0)||(l===2&&f===2);
const x=side*(l===4?.568:l===5?.439-.009*f:.43);
const width=l===4?.574:l===5?.836-.024*f:.783;
const z=setback?-.315:-.147;
const front=z+.573;
slab(x,y,z,width,step,1.146,blue);
for(const a of [-1,1]){
block(x+a*width*.203,y,front,.025,step,.026,ink);
block(x+side*width/2,y,z+a*.267,.023,step,.029,ink);
}
block(x,y+.329,front+.008,.134,.018,.018,0xffc370);
const lip=l===5?.152:.086;
slab(x,y+step-.059,z,width+lip,.061,1.313,ice);
if(f>0){
block(x,y+.005,front+.052,width*.765,.105,.022,0x78b8ce);
block(x,y+.108,front+.052,width*.778,.014,.024,ink);
if((f+v)%2===(side>0?1:0))bush(x+side*.201,y+.05,front+.026,.142,leaf);
}
if(l===3||l===5){
const edge=x+side*(width/2-.012);
block(edge,y,z+.336,.055,step,.104,white);
}
}
}
if(l<3){
block(0,.09,-.159,.154,top-.09,1.111,ink);
// EV bay and charger.
block(.562,.09,.675,.457,.023,.576,0xacb2b6);
slab(.547,.158,.642,.294,.134,.504,white);
slab(.547,.281,.594,.266,.108,.293,ink);
slab(.547,.373,.59,.241,.036,.262,ice);
for(const side of [-1,1]){
block(.547+side*.092,.22,.897,.075,.026,.018,cyan);
for(const z of [.485,.791])block(.547+side*.14,.118,z,.042,.101,.099,ink);
}
block(.811,.09,.779,.079,.264,.076,ink);
block(.811,.249,.821,.05,.074,.016,cyan);
solar(-.43,top+.067,-.21,.687,.785);
if(l===2){
for(const x of [.329,.813])block(x,.112,.734,.025,.466,.03,ink);
solar(.57,.579,.65,.602,.646);
part(cube,0,1.045,.499,1.636,.059,.092,ice,0,.105);
tree(.589,top,-.29,.488);
}
}
if(l===3||l===5){
// Panoramic lift shaft, framed by the two wings.
slab(0,.09,-.09,.264,top-.09,1.176,0x087f96);
for(const side of [-1,1]){
block(side*.138,.714,.503,.05,top-.714,.061,white);
block(side*.101,.716,.519,.016,top-.716,.019,cyan);
}
for(let i=2;i<count;i++)block(0,.09+i*step,.507,.177,.027,.02,cyan);
}
if(l===3){
for(const x of [-.62,.62])for(const z of [-.52,.126])block(x,top,z,.035,.346,.035,ink);
solar(0,top+.373,-.187,1.51,.922);
flowers(-.452,top,.302,.491);
}
if(l===4){
// Skybridge, with open space underneath.
const y=.09+step*4;
slab(0,.09,.131,.662,.451,.647,blue);
flowers(0,.546,.101,.46);
block(0,y,.184,.64,.327,.426,0x4e9fb5);
for(const dy of [0,.31])block(0,y+dy,.184,.648,.046,.49,ice);
for(const x of [-.136,0,.136])block(x,y,.408,.017,.32,.024,ink);
for(const side of [-1,1]){
const x=side*.568;
tree(x,top,.21,.437);
for(const dx of [-.22,.22])block(x+dx,top,-.242,.029,.264,.029,oak);
part(cube,x,top+.279,-.257,.631,.047,.719,ice,0,side*.103);
}
}
if(l===5){
// Open solar ring, roof garden and pool.
slab(0,top,-.142,1.51,.066,1.262,ice);
slab(.314,top+.066,.079,.622,.093,.621,0x17dcec);
flowers(-.357,top+.067,.343,.49);
tree(-.374,top+.066,-.175,.589);
for(const x of [-.56,.56])for(const z of [-.45,.171])block(x,top+.065,z,.027,.444,.029,ink);
const ring=new THREE.TorusGeometry(.708,.108,8,40).rotateX(Math.PI/2);
part(ring,0,top+.508,-.14,1,.489,.84,ice);
part(ring,0,top+.541,-.14,1,.251,.84,0x264986);
part(ring,0,top+.476,-.14,1,.231,.84,cyan);
}
}
function drawTower(){
const floors=[0,3,4,6,8,10][l],step=.48,base=.1,top=base+step*floors;
const brick=[0xb85430,0xc36a44,0x994932][v],metal=0x424956,rail=0x6ba6bd;
const drum=new THREE.CylinderGeometry(.5,.5,1,12);
function round(x,y,z,w,h,d,c){part(drum,x,y+h/2,z,w,h,d,c)}
// Side windows and rear elevation of a single storey.
function storey(y,sign){
const x=sign*.39;
block(x,y,-.15,.78,step,1.25,wall);
block(sign*.782,y+.155,-.44,.016,.21,.22,glass);
block(sign*.782,y+.155,.107,.016,.21,.22,glass);
block(x,y+.122,-.782,.49,.267,.024,glass);
block(x,y+.122,-.8,.028,.267,.018,white);
}
function terrace(y,sign,f){
const x=sign*.455;
const w=l===1?.426:l===2?.57:.67;
if(l===5){
// Wrap the balcony around the corner with a rounded outer end.
for(const [dy,h,c] of [[0,.06,white],[.06,.125,rail],[.185,.016,0xa3cfda]]){
block(sign*.41,y+dy,.615,.558,h,.247,c);
round(sign*.69,y+dy+.001,.565,.347,h,.347,c);
block(sign*.822,y+dy+.002,.36,.082,h,.425,c);
}
}else{
block(x,y,.579,w,.051,.26,white);
block(x,y+.05,.692,w,.127,.03,l===1?oak:l===2?wall:rail);
block(x,y+.175,.692,w+.01,.022,.036,l===1?frame:metal);
for(const side of [-1,1])block(x+side*(w/2-.012),y+.05,.58,.027,.135,.205,l<3?oak:rail);
}
if(l===1||((f+(sign>0?1:0)+v)%3===0)){
const px=x+sign*(w*.29);
block(px,y+.055,.583,.139,.122,.122,stone);
bush(px,y+.178,.586,.156);
if(l===1)bush(px,y+.255,.612,.08,pink);
}
}
// Paved forecourt with the shared entrance facing local +Z.
block(0,0,0,2,.1,2,stone);
block(0,.101,.748,.482,.025,.48,white);
for(const sign of [-1,1]){
block(sign*.882,.1,-.104,.185,.068,1.552,leaf);
if(l!==2||sign<0){
tree(sign*.801,.102,.716,.694,sign===1&&l>=4?0xe05e39:leaf);
flowers(sign*.52,.1,.819,.39);
}
block(sign*.253,.1,.68,.044,.145,.045,metal);
block(sign*.253,.245,.68,.058,.072,.059,0xffcd66);
}
const lobby=l===5?2:1;
for(let f=0;f<floors;f++){
const y=base+f*step;
for(const sign of [-1,1]){
if(l===4&&sign>0&&f===floors-1)continue;
storey(y,sign);
if(f<lobby){
pane(sign*.5,y+.087,.48,.37,.3);
}else{
pane(sign*.451,y+.044,.48,l===1?.335:.51,.389);
terrace(y,sign,f);
}
}
if(f>=lobby&&l<4){
block(0,y,.495,.292,step,.056,l===1?stone:brick);
block(0,y+.15,.531,.139,.195,.025,glass);
}
}
const lobbyH=lobby*step;
block(0,.109,.495,.518,lobbyH-.025,.064,frame);
block(0,.128,.534,.429,lobbyH-.081,.029,glass);
for(const x of [-.215,0,.215])block(x,.126,.555,.023,lobbyH-.075,.021,oak);
block(0,.101+lobbyH-.061,.584,.64,.059,.345,l<3?oak:metal);
if(l===5)block(0,.57,.568,.439,.025,.021,0xffc064);
block(0,.1+lobbyH-.084,.68,.505,.027,.032,0xffca59);
for(const x of [-.265,.265])block(x,.294,.551,.032,.151,.041,0xffd367);
if(l===1){
roof(0,top,-.15,1.56,1.25);
return;
}
const deck=top+.067;
block(l===4?-.39:0,top,-.15,l===4?.853:1.65,.067,1.342,white);
if(l===2){
// Roof tank and covered cycle parking.
block(-.39,deck,-.382,.487,.312,.451,wall);
block(-.39,deck+.312,-.382,.51,.036,.485,stone);
for(const x of [.232,.51])block(x,deck,-.16,.043,.195,.051,metal);
round(.37,deck+.159,-.16,.38,.367,.38,0xb1baca);
for(const y of [.16,.341,.515])round(.37,deck+y,-.16,.4,.024,.4,metal);
for(const x of [.352,.86])block(x,.104,.641,.03,.396,.03,metal);
block(.605,.485,.669,.565,.036,.34,metal);
const wheel=new THREE.TorusGeometry(.068,.012,4,10).rotateY(Math.PI/2);
for(const x of [.49,.72]){
for(const z of [.612,.794]){
part(wheel,x,.182,z,1,1,1,metal);
}
block(x,.213,.702,.035,.035,.186,brick);
block(x,.21,.776,.026,.113,.026,metal);
block(x,.312,.776,.108,.024,.021,metal);
}
}
if(l===3){
block(.543,deck,-.552,.414,.284,.386,stone);
for(const x of [-.51,0,.51]){
block(x,deck,-.154,.045,.19,.081,metal);
part(cube,x,deck+.207,-.11,.502,.039,.768,white,.35);
for(const z of [-1,1])part(cube,x,deck+.24-z*.063,-.11+z*.179,.475,.022,.353,0x224581,.35);
}
}
if(l>=4){
for(const x of [-.1,0,.1])block(x,base+lobbyH,.538,.044,step*(floors-lobby),.098,oak);
if(l===4){
block(.392,deck-step,-.108,.834,.055,1.385,white);
tree(.492,deck-step+.05,.167,.73,0xdd5930);
flowers(.455,deck-step+.052,.462,.573);
}
const x=l===4?-.39:-.227;
block(x,deck,-.315,.727,.378,.608,oak);
pane(x,deck+.031,-.006,.59,.32);
block(x,deck+.378,-.315,.807,.046,.687,white);
flowers(x,deck,.377,.683);
tree(-.66,deck,.15,.59);
if(l===5){
for(const a of [-.584,.13])block(a,deck,.283,.034,.412,.036,oak);
for(let j=0;j<9;j++)block(-.59+j*.09,deck+.402,.119,.067,.036,.544,oak);
// Rooftop pool with a raised coping and water inset.
block(.481,deck,-.011,.612,.124,.836,white);
block(.481,deck+.124,-.011,.531,.011,.754,0x21cde1);
block(.481,deck+.055,.4,.609,.133,.029,rail);
flowers(.475,deck,-.639,.478);
}
}
}
function drawHouse(){
block(0,0,0,2,.09,2,0x8dbf45);
block(0,0,.967,2,.105,.066,stone);
const door=l===1?-.22:l===2?-.47:l===3?-.55:-.12;
for(let i=0;i<3;i++)block(door,.09,.46+i*.184,.32,.027,.153,stone);
block(door,.09,.34,.41,.078,.2,stone);
block(door,.15,.31,.254,.471,.052,frame);
block(door,.15,.339,.207,.44,.018,oak);
block(door,.43,.352,.137,.127,.014,glass);
block(door+.07,.316,.36,.029,.042,.031,0xffcc54);
block(door-.183,.457,.34,.07,.154,.073,frame);
block(door-.183,.477,.354,.058,.115,.073,0xffdc77);
const floor=.72;
if(l<=3){
const w=[0,1.03,1.46,1.10][l],x=l===3?-.32:0;
block(x,.09,-.19,w,floor,1,wall);
pane(l===1?.215:l===2?.24:-.02,.295,.31,l===1?.34:.53,.35);
if(l<3)roof(x,.81,-.19,w,1);
else block(x,.784,-.19,w+.12,.067,1.12,tile);
if(l===1||l===2){
block(door,.638,.412,l===1?.4:.51,.055,.31,tile);
if(l===2){
for(const k of [-1,1])block(door+k*.217,.1,.52,.044,.54,.044,oak);
flowers(.24,.231,.409,.54);
for(let i=0;i<6;i++)block(.04+i*.14,.09,.801,.075,.23,.048,white);
block(.39,.167,.80,.81,.042,.036,white);
tree(.765,.09,.55,.86);
}
}else{
// Upper floor and carport
block(-.365,.81,-.225,.95,.68,.92,wall);
roof(-.365,1.49,-.225,.95,.92);
pane(-.365,.926,.235,.62,.448);
balcony(-.365,.86,.465,.78);
flowers(-.365,.95,.474,.65);
block(.57,.09,.24,.64,.025,1.38,stone);
for(const z of [-.47,.41])block(.846,.1,z,.045,.64,.045,oak);
block(.56,.73,0,.71,.065,1.12,tile);
block(.557,.17,.16,.407,.164,.695,white);
block(.557,.32,.098,.348,.167,.39,glass);
block(.557,.47,.098,.37,.036,.41,white);
for(const k of [-1,1]){
block(.557+k*.142,.242,.509,.088,.051,.018,0xffcf61);
for(const z of [-.05,.376])block(.557+k*.19,.117,z,.055,.119,.153,0x30323a);
}
flowers(-.056,.09,.739,.585);
}
for(const k of [-1,1]){
pane(x+k*w/2,.293,-.19,.48,.35,k);
if(l===3)pane(-.365+k*.475,1.01,-.225,.438,.32,k);
}
pane(x,.31,-.705,.55,.31);
if(l!==2)flowers(l===1?.432:-.83,.09,.53,l===1?.43:.24);
}else{
// Garage, timber cladding and stacked terraces
block(.51,.09,.53,.66,.023,.80,stone);
block(0,.09,-.21,1.68,floor,1.04,wall);
pane(-.558,.19,.31,.475,.521);
block(.497,.114,.328,.625,.567,.039,frame);
for(let i=0;i<6;i++)block(.497,.122+i*.09,.351,.583,.08,.02,oak);
tree(-.708,.09,.645,.92);
flowers(-.471,.09,.783,.304);
for(let i=1;i<=(l===5?2:1);i++){
const y=.09+floor*i;
block(0,y,-.246,1.68,.72,.968,white);
if(l===4){
block(.507,y,.282,.632,.692,.151,oak);
pane(.507,y+.179,.36,.404,.365);
pane(-.329,y+.072,.24,.832,.545);
balcony(-.326,y,.54,1.034);
}else{
pane(-.583,y+.051,.24,.416,.596);
pane(.391,y+.05,.24,.773,.574);
balcony(.365,y,.55,1.042);
flowers(.685,y+.067,.421,.27);
}
}
for(const k of [-1,1])for(let i=0;i<l-2;i++){
pane(k*.84,.248+i*floor,-.18,.682,.402,k);
pane(.389*k,.248+i*floor,-.737,.593,.402);
}
if(l===4)roof(0,1.53,-.246,1.68,.968,true);
else{
for(let j=0;j<5;j++)block(-.327+j*.06,.81,.286,.038,1.44,.09,oak);
block(0,2.25,-.105,1.824,.092,1.419,white);
balcony(0,2.297,.551,1.775);
for(const k of [-1,1]){
block(k*.871,2.334,-.134,.037,.192,1.38,0x87bdca);
for(const z of [-.543,.104])block(k*.375,2.34,z,.042,.462,.043,oak);
flowers(.581*k,2.342,.319,.469);
}
for(let j=-3;j<=3;j++)block(j*.145,2.8,-.211,.118,.056,.861,tile);
for(const z of [-.543,.104])block(0,2.752,z,1.013,.05,.055,oak);
tree(-.655,2.342,-.195,.76,0xe56532);
tree(.644,2.342,-.28,.69);
}
}
}
if(id==='future_home')drawSmartHome();
else if(id==='tower')drawTower();
else drawHouse();
return finish();
}
// Medical lots use +Z for the entrance. Keep moving parts separate from the cached facade.
const facilityShapes=new Map();
function makeMedical(spec,seed){
const group=new THREE.Group(),site=new THREE.Group();
const unit=spec.cols*CELL_SPACING*.48;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const clinic=spec.id==='clinic',university=spec.id==='university_hospital';
const phase=seededRandom(seed)()*24;
const white=0xfff7e9,teal=0x009b94,deep=0x125460,glass=windowGlass(0x377e9d,0xb3def2),wood=0xb46832;
const steel=0x77848e,dark=0x243344,red=0xdc202a,stone=0xd6cab9;
const floors=university?8:4,step=university?.253:.349,roof=.09+step*floors;
const padX=.334,padZ=-.319,padY=roof+.104;
facilityPart(site,spec.id,({block,part,cube,bush,tree,flowers})=>{
function cross(y,z,s){
block(0,y-s/6,z,s,s/3,.026,teal);
block(0,y-s/2,z+.002,s/3,s,.026,teal);
}
function doors(z,w,h){
block(0,.1,z,w,h,.036,deep);
for(const side of [-1,1])block(side*w*.229,.11,z+.022,w*.414,h-.044,.02,0x80bdd1);
}
block(0,0,0,2,.085,2,stone);
block(0,.085,0,1.94,.008,1.94,0x8cb34a);
block(0,.093,.575,.42,.013,.813,stone);
for(const side of [-1,1]){
block(side*.238,.09,.905,.036,.136,.036,dark);
block(side*.238,.226,.905,.039,.026,.039,0xffc04f);
if(clinic||side<0)flowers(side*.53,.094,.768,.45);
if(!clinic||side>0)tree(side*.832,.096,.736,.484);
bush(side*.841,.094,.451,.186);
}
if(clinic){
block(0,.094,-.179,1.428,.638,1.074,white);
const gable=new THREE.CylinderGeometry(1,1,1,3,1,false).rotateX(Math.PI/2).rotateZ(Math.PI);
part(gable,0,.732+.398/3,-.179,1.428/Math.sqrt(3),.398/1.5,1.074,white);
const a=Math.atan(.398/.714);
for(const side of [-1,1]){
part(cube,side*.391,.936,-.179,.917,.069,1.219,teal,0,-side*a);
part(cube,side*.391,.908,.436,.916,.043,.039,wood,0,-side*a);
block(side*.49,.263,.365,.317,.266,.034,glass);
block(side*.49,.26,.388,.024,.272,.023,white);
block(side*.718,.282,-.164,.021,.247,.48,glass);
block(side*.48,.095,.427,.372,.096,.163,wood);
flowers(side*.48,.186,.427,.36);
block(side*.216,.247,.687,.019,.018,.488,steel);
for(const z of [.489,.89])block(side*.216,.102,z,.019,.15,.019,steel);
}
doors(.378,.396,.436);
block(0,.543,.446,.518,.044,.207,deep);
cross(.783,.387,.234);
return;
}
// Window ribbons, atrium and weather-protected drop-off.
block(0,.094,-.315,1.671,roof-.094,.984,white);
for(let j=0;j<floors;j++){
const y=.09+j*step+step*.246;
block(0,y,.184,1.642,step*.506,.029,glass);
block(0,y,-.813,1.624,step*.5,.021,glass);
for(const side of [-1,1]){
block(side*.837,y,-.312,.02,step*.501,.865,glass);
for(let n=0;n<3;n++)block(side*(.372+n*.176),y,.202,.018,step*.506,.022,deep);
}
}
block(0,.09,.229,.522,roof+.009,.155,white);
block(0,.11,.316,.388,roof-.246,.026,glass);
for(const side of [-1,1]){
block(side*.229,.1,.326,.038,roof-.025,.039,wood);
block(side*.088,.114,.338,.014,roof-.256,.022,deep);
}
for(let j=1;j<floors;j++)block(0,.09+j*step,.334,.389,.016,.018,deep);
cross(roof-.021,.345,.197);
doors(.359,.348,.311);
const end=university?.787:.316;
block((end-.325)/2,.442,.445,end+.325,.054,.313,deep);
block((end-.325)/2,.496,.442,end+.324,.018,.301,0x469799);
for(const x of [-.29,end-.042])block(x,.094,.558,.043,.352,.043,wood);
block(.515,.094,.59,.452,.011,.775,steel);
for(const x of [.326,.704])block(x,.106,.76,.013,.005,.35,white);
block(0,roof,-.321,1.716,.044,1.026,stone);
for(const x of university?[-.632,-.334]:[-.58,-.281,.5]){
block(x,roof+.044,-.48,.237,.162,.296,steel);
for(let i=0;i<4;i++)block(x,roof+.207,-.573+i*.061,.202,.014,.029,dark);
}
if(university){
block(-.577,.098,.417,.513,.713,.604,white);
for(let j=0;j<3;j++)block(-.577,.162+j*.231,.723,.463,.113,.021,glass);
block(-.577,.81,.42,.539,.026,.621,0x77a839);
flowers(-.576,.835,.598,.386);
tree(-.662,.836,.343,.443);
block(.577,.099,.258,.516,.534,.198,white);
block(.577,.632,.256,.536,.022,.219,0x78a547);
flowers(.579,.653,.257,.385);
block(padX,padY-.059,padZ,.927,.059,.919,0x398459);
part(new THREE.RingGeometry(.318,.337,36).rotateX(-Math.PI/2),padX,padY+.003,padZ,1,1,1,white);
for(const x of [-.104,.104])block(padX+x,padY,padZ,.042,.005,.326,white);
block(padX,padY,padZ,.212,.005,.042,white);
for(const x of [-.43,.43])for(const z of [-.423,.423])block(padX+x,padY,padZ+z,.025,.047,.025,0xff8b18);
}
});
if(clinic){
const cherry=facilityPart(site,'sakura',({block,bush})=>{
block(0,0,0,.055,.594,.055,wood);
bush(0,.472,0,.306,0xff91b0);
bush(-.088,.39,.054,.196,0xffc5cf);
bush(.094,.436,.026,.198,0xf888ab);
});
cherry.position.set(-.769,.094,.585);
group.tickFacility=t=>{cherry.rotation.z=.03*Math.sin((t+phase)*1.7)};
return group;
}
const van=new THREE.Group();
site.add(van);van.position.set(.506,.109,.644);van.rotation.y=-.156;
facilityPart(van,'ambulance',({block,part,cube})=>{
block(0,.037,0,.212,.147,.404,white);
block(0,.178,-.043,.212,.067,.318,white);
block(0,.106,.001,.217,.026,.407,red);
part(cube,0,.184,.15,.207,.088,.025,dark,-.673);
for(const side of [-1,1]){
block(side*.107,.154,-.035,.01,.052,.239,glass.day);
for(const z of [-.121,.127])part(new THREE.CylinderGeometry(.044,.044,.023,10).rotateZ(Math.PI/2),side*.104,.044,z,1,1,1,dark);
block(side*.069,.077,.208,.044,.025,.014,0xffdf87);
}
});
const light=facilityPart(van,'beacon',({block})=>block(0,.245,.072,.146,.034,.051,red));
light.material.emissive.setHex(0xff1207);
const blink=t=>{light.material.emissiveIntensity=.1+1.6*Math.pow(.5+.5*Math.cos((t+phase)*9),4)};
group.tickFacility=blink;
if(!university)return group;
addHelicopter(group,site,phase,padX,padY,padZ,false);
return group;
}
function facilityPart(parent,key,draw){
if(!facilityShapes.has(key)){
const parts=modelParts(0,/^(eco|mega)-design:[^:]+:[1-5]$/.test(key));
draw(parts);
facilityShapes.set(key,parts.finish());
}
const m=new THREE.Mesh(facilityShapes.get(key),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.73}));
m.castShadow=m.receiveShadow=true;
parent.add(m);
return m;
}
function addHelicopter(group,site,phase,padX,padY,padZ,police){
const animateLights=group.tickFacility;
const white=0xfff7e9,dark=0x172230,steel=0x77848e,red=police?0x172e62:0xdc202a;
const craft=new THREE.Group();
site.add(craft);
facilityPart(craft,police?'policeHeli':'rescue',({block,part,cube})=>{
part(new THREE.SphereGeometry(.5,14,9),0,.143,.018,.245,.204,.419,white);
part(new THREE.SphereGeometry(.5,12,7),0,.162,.122,.232,.149,.235,dark);
block(0,.148,.226,.013,.075,.022,white);
block(0,.219,-.024,.128,.053,.212,red);
part(cube,0,.168,-.278,.052,.043,.356,red,.165);
block(0,.196,-.445,.029,.124,.081,red);
for(const side of [-1,1]){
block(side*.085,.012,.017,.018,.018,.287,dark);
block(side*.079,.02,.019,.016,.088,.022,steel);
block(side*.118,.121,.013,.012,.035,.156,red);
}
block(0,.269,0,.023,.05,.023,dark);
});
const rotor=facilityPart(craft,'mainRotor',({block})=>{
block(0,0,0,.798,.01,.024,dark);block(0,0,0,.024,.01,.798,dark);
});
rotor.position.y=.311;
const tail=facilityPart(craft,'tailRotor',({block})=>block(0,-.076,0,.015,.152,.016,dark));
tail.position.set(.026,.236,-.446);
group.tickFacility=t=>{
animateLights(t);
// A 24-second cycle with a smooth climb, hover and touchdown.
const u=(t+phase)%24;
const p=Math.max(0,Math.min(1,(u-6)/3,(19-u)/3));
const lift=p*p*(3-2*p);
craft.position.set(padX-.287*lift,padY+.006+.703*lift,padZ+.23*lift);
craft.rotation.y=-.53-.53*lift;
craft.rotation.z=.037*lift*Math.sin(2*u);
rotor.rotation.y=-(t+phase)*15;
tail.rotation.x=(t+phase)*31;
};
group.tickFacility(-phase);

}

function makePolice(spec,seed){
const group=new THREE.Group(),site=new THREE.Group();
const unit=spec.cols*CELL_SPACING*.48;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const small=spec.id==='koban',hq=spec.id==='police_hq';
const phase=seededRandom(seed)()*24;
const navy=0x202e55,white=0xfff3dd,glass=windowGlass(0x265484,0xffc769),gold=0xffb717,metal=0x636f80,black=0x151a23;
const floors=hq?8:3,step=hq?.274:.445,roof=.096+floors*step;
const padX=-.133,padZ=-.276,padY=roof+.13;
function lamp(parent,x,y,z,w,h,d){
const light=facilityPart(parent,'signal',({block})=>block(0,0,0,1,1,1,0xb81013));
light.position.set(x,y,z);
light.scale.set(w,h,d);
light.material.emissive.setHex(0xff1104);
return light.material;
}
facilityPart(site,spec.id,({block,part,cube,tree,flowers,bush})=>{
function badge(y,z,r){
for(let j=0;j<6;j++)part(cube,0,y,z,r*.32,r*2,.025,gold,0,j*Math.PI/6);
part(new THREE.SphereGeometry(r*.49,10,6),0,y,z+.018,1,1,.66,0xffcd30);
}
function lobby(z,w,h){
block(0,.11,z,w,h,.037,navy);
for(let k=-1.5;k<2;k++)block(k*w*.239,.122,z+.022,w*.217,h-.046,.02,0x58819b);
block(0,.11+h*.65,z+.043,w,.019,.015,metal);
}
block(0,0,0,2,.092,2,0xc7b8a3);
block(0,.092,.623,.388,.015,.714,white);
block(0,.108,.65,.065,.007,.649,gold);
block(0,.109,.936,.181,.008,.051,gold);
for(const sign of [-1,1]){
block(sign*.903,.094,-.189,.115,.098,1.319,0x689638);
if(sign<0||hq)tree(sign*(small?.755:.796),.094,.585,small?.789:hq?.755:.806);
if(sign<0&&!hq)flowers(-.585,.095,.809,.388);
else bush(sign*.796,.093,.817,.212);
}
if(small){
block(0,.093,-.138,1.293,.837,1.201,white);
const gable=new THREE.CylinderGeometry(1,1,1,3,1,false).rotateX(Math.PI/2).rotateZ(Math.PI);
part(gable,0,1.051,-.138,1.293/Math.sqrt(3),.242,1.2,white);
for(const side of [-1,1]){
const angle=-side*.512;
part(cube,side*.364,1.105,-.136,.862,.074,1.392,navy,0,angle);
for(let k=-4;k<=4;k++)part(cube,side*.364,1.15,-.136+k*.151,.846,.025,.027,metal,0,angle);
block(side*.649,.328,-.15,.026,.372,.696,glass);
}
block(0,1.318,-.136,.096,.075,1.413,navy);
lobby(.467,.963,.599);
block(0,.719,.519,1.106,.038,.159,navy);
badge(1.01,.493,.13);
// Bicycle with its wheels parallel to the side wall.
const wheel=new THREE.TorusGeometry(.099,.014,5,14).rotateY(Math.PI/2);
for(const z of [.21,.544])part(wheel,.774,.206,z,1,1,1,black);
part(cube,.774,.263,.377,.024,.027,.348,white,.281);
block(.774,.202,.532,.022,.245,.023,metal);
block(.774,.436,.532,.152,.021,.021,black);
block(.774,.279,.26,.024,.127,.024,metal);
block(.774,.393,.26,.057,.021,.106,black);
block(.774,.319,.594,.127,.088,.115,metal);
return;
}
// Office wings, glazed atrium and radio equipment.
block(0,.096,-.278,1.654,roof-.096,1.053,white);
for(let f=0;f<floors;f++){
const y=.096+f*step;
block(0,y+step*.272,.253,1.527,step*.478,.02,glass);
block(0,y+step*.272,-.813,1.516,step*.478,.023,glass);
for(const k of [-1,1]){
block(k*.83,y+step*.272,-.267,.019,step*.478,.858,glass);
for(const n of [1,2,3,4])block(.16*n*k,y+step*.27,.266,.015,step*.479,.016,navy);
}
if(!hq&&f>0)block(0,y-.035,-.27,1.684,.104,1.104,navy);
}
if(hq){
block(0,.105,.298,.696,roof-.05,.135,navy);
block(0,.118,.369,.506,roof-.081,.023,glass);
for(let j=-2;j<=2;j++)block(.105*j,.127,.391,.013,roof-.102,.014,navy);
for(let j=2;j<=floors;j++)block(0,.09+j*step,.394,.514,.017,.016,navy);
}
for(const k of [-1,1]){
block(k*.298,.097,.306,.065,roof-.06,.196,white);
block(k*.289,.097,.534,.069,.393,.079,white);
if(k===1||hq){
block(k*.513,.094,.627,.349,.011,.679,metal);
for(const x of [-.161,.161])block(k*.513+x,.106,.627,.014,.007,.658,white);
block(k*.513,.106,.906,.331,.007,.014,white);
}
}
lobby(.408,.514,.365);
block(0,.49,.463,.822,.109,.349,hq?navy:white);
badge(.56,.653,.093);
block(0,roof,-.278,1.699,.052,1.085,white);
block(0,roof+.053,-.278,1.608,.011,.995,metal);
const mastX=hq?.617:.046;
block(mastX,roof+.064,-.516,.043,.754,.043,metal);
for(let j=0;j<3;j++)block(mastX,roof+.314+j*.158,-.516,.208-j*.036,.022,.027,metal);
if(hq){
for(const y of [.363,.582])part(new THREE.SphereGeometry(.086,12,7),mastX,roof+y,-.451,1,1,.38,white);
block(padX,padY-.065,padZ,.969,.065,.959,0x477d68);
part(new THREE.RingGeometry(.327,.346,32).rotateX(-Math.PI/2),padX,padY+.004,padZ,1,1,1,white);
for(const a of [-.107,.107])block(padX+a,padY,padZ,.044,.007,.333,white);
block(padX,padY,padZ,.224,.007,.039,white);
}else{
block(-.412,roof+.066,-.338,.485,.219,.429,white);
for(const x of [.376,.61]){
block(x,roof+.066,-.34,.19,.153,.192,white);
part(new THREE.CylinderGeometry(.064,.064,.024,12).rotateX(Math.PI/2),x,roof+.145,-.232,1,1,1,metal);
}
for(const x of [-.426,-.3]){
part(new THREE.ConeGeometry(.052,.157,8),x,.176,.654,1,1,1,0xee4312);
block(x,.094,.654,.108,.021,.108,black);
}
}
});
if(small){
const beacon=lamp(site,0,.791,.496,.102,.107,.076);
group.tickFacility=t=>{beacon.emissiveIntensity=.89+.23*Math.sin(2*(t+phase))};
group.tickFacility(0);
return group;
}
const lights=[];
for(const side of hq?[-1,1]:[1]){
const car=new THREE.Group();
car.position.set(side*.515,.11,.622);site.add(car);
facilityPart(car,'patrolCar',({part,block,cube})=>{
block(0,.038,0,.221,.065,.445,black);
block(0,.103,0,.219,.048,.436,white);
block(0,.15,-.024,.197,.068,.188,glass.day);
block(0,.218,-.024,.203,.019,.192,white);
for(const k of [-1,1]){
part(cube,0,.181,-.024+k*.115,.196,.083,.024,navy,-k*.573);
block(k*.102,.144,-.028,.01,.078,.014,black);
for(const z of [-.131,.131])part(new THREE.CylinderGeometry(.045,.045,.022,10).rotateZ(Math.PI/2),k*.111,.046,z,1,1,1,black);
block(k*.075,.088,.224,.049,.026,.012,0xffe291);
}
block(0,.067,.225,.034,.034,.011,gold);
});
lights.push(lamp(car,0,.238,-.021,.163,.036,.05));
}
const beacon=hq?lamp(site,.617,roof+.818,-.516,.04,.063,.04):lamp(site,-.46,roof+.287,-.338,.084,.09,.084);
group.tickFacility=t=>{
const time=t+phase;
beacon.emissiveIntensity=.14+1.43*Math.pow(.5+.5*Math.cos(time*3.6),6);
lights.forEach((light,i)=>{light.emissiveIntensity=.1+1.68*Math.pow(.5+.5*Math.cos(time*8+i*Math.PI),4)});
};
if(hq)addHelicopter(group,site,phase,padX,padY,padZ,true);
group.tickFacility(-phase);
return group;
}
// Vehicles and main doors face local +Z. Each moving bay has its own cycle.
function makeFireStation(spec,seed){
const group=new THREE.Group(),site=new THREE.Group();
const unit=spec.cols*CELL_SPACING*.48;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const count=spec.cols-1,small=count===1,central=count===3;
const phase=seededRandom(seed)()*24;
const red=0xd41f19,white=0xfff3df,steel=0x89949e,black=0x1b2533,glass=windowGlass(0x24577c,0xffc376),gold=0xffbb23;
const width=small?.82:central?.43:.589,left=small?-.65:-.818;
const end=left+count*width,door=(end+.811)/2,mid=(left+end)/2;
const roof=small?1.11:central?1.922:1.451;
const padX=-.136,padY=roof+.108,padZ=-.326;
const floor=.102,lintel=.628,front=.21;
facilityPart(site,spec.id,({block,part,cube,flowers,tree,bush})=>{
block(0,0,0,2,.091,2,0xc3b7a8);
block(mid,.092,.486,count*width,.009,.904,0x747e87);
for(const sign of [-1,1]){
block(sign*.913,.09,-.215,.095,.115,1.228,0x65962f);
tree(sign*.87,.092,.474,.455);
flowers(sign*.825,.092,.828,.275);
}
const back=-.812;
block(0,.093,back,small?1.48:1.68,lintel-.093,.082,white);
block(mid,.092,-.289,count*width,.01,.982,0x524f53);
block(door,.094,-.293,.813-end,roof-.094,1.011,white);
block(door,.098,.226,.264,.352,.03,black);
for(const k of [-1,1])block(door+k*.06,.109,.248,.108,.307,.023,glass);
block(door,.455,.275,.343,.043,.185,red);
block(door,.092,.621,.085,.01,.669,gold);
for(let j=0;j<=count;j++){
const x=left+j*width;
block(x,.095,-.291,.058,.538,1.035,white);
block(x,.104,.588,.013,.004,.701,gold);
if(j<count){
const a=x+width/2;
for(const flank of [-1,1])block(a+flank*(width/2-.032),.102,-.309,.009,.51,.945,0x625955);
block(a,.102,-.726,width-.055,.528,.018,black);
for(const k of [-1,1])part(new THREE.BoxGeometry(width*.916,.006,.015).rotateY(k*.41),a,.107,.813,1,1,1,gold);
}
}
block(mid,lintel,.198,count*width+.067,.127,.19,red);
for(let j=0;j<6;j++)part(cube,mid,lintel+.063,.305,.024,.14,.026,gold,0,j*Math.PI/6);
const stories=small?1:central?4:2;
const step=(roof-lintel)/stories;
const wide=small?1.492:1.669;
block(0,lintel,-.315,wide,roof-lintel,1.045,white);
for(let j=0;j<stories;j++){
const y=lintel+j*step;
block(0,y+step*.351,.213,wide-.142,step*.484,.022,glass);
block(0,y+step*.351,-.841,wide-.142,step*.484,.022,glass);
for(let k=-3;k<=3;k++)block(k*wide*.12,y+step*.35,.231,k%2?.014:.048,step*.487,.016,k%2?black:white);
for(const k of [-1,1])block(k*wide*.5,y+step*.351,-.309,.02,step*.484,.842,glass);
if(!small)block(0,y,-.315,wide+.02,.045,1.061,j===1||!central?red:white);
}
if(small){
const gable=new THREE.CylinderGeometry(1,1,1,3,1,false).rotateX(Math.PI/2).rotateZ(Math.PI);
part(gable,0,roof+.083,-.317,wide/Math.sqrt(3),.166,1.052,white);
for(const k of [-1,1]){
part(cube,k*.408,roof+.118,-.315,.877,.056,1.173,red,0,-k*.321);
for(let i=0;i<5;i++)part(cube,k*(.095+i*.167),roof+.255-i*.055,-.315,.023,.025,1.181,0xab231c);
}
block(0,roof+.256,-.315,.069,.065,1.21,red);
return;
}
block(0,roof,-.318,1.705,.054,1.105,white);
block(0,roof+.054,-.318,1.633,.012,1.034,steel);
if(central){
// Stairwell, training tower and rooftop helipad.
block(door,.484,.22,.331,roof-.434,.08,red);
block(door,.511,.268,.24,roof-.51,.018,glass);
for(let j=0;j<5;j++){
const y=.536+j*.289;
part(cube,door,y+.106,.288,.281,.022,.021,gold,0,j%2?-.709:.709);
block(door,y,.282,.246,.022,.024,black);
}
block(.68,roof,-.542,.316,.765,.363,white);
for(let j=5;j<7;j++){
const y=roof+.068+(j-5)*.346;
block(.72,y,-.207,.263,.346,.311,white);
block(.723,y+.034,-.044,.207,.24,.022,black);
block(.725,y,-.008,.288,.031,.179,red);
block(.725,y+.129,.061,.282,.012,.017,steel);
for(let k=-2;k<=2;k++)block(.725+.061*k,y,.061,.012,.132,.012,steel);
}
block(.702,roof+.76,-.313,.376,.062,.823,red);
block(padX,padY-.04,padZ,1.035,.04,.945,0x498151);
part(new THREE.RingGeometry(.333,.352,32).rotateX(-Math.PI/2),padX,padY+.003,padZ,1,1,1,white);
for(const k of [-1,1])block(padX+k*.1,padY,padZ,.042,.006,.335,white);
block(padX,padY,padZ,.218,.006,.041,white);
}else{
// Open hose drying rack, aerial and rooftop vents.
for(const k of [-1,1]){
block(-.573+k*.155,roof+.062,-.475,.04,.55,.167,red);
block(.357+k*.153,roof+.066,-.254,.213,.126,.2,white);
}
block(-.573,roof+.61,-.475,.405,.053,.286,red);
for(let k=-2;k<=2;k++)block(-.573+k*.054,roof+.174,-.462,.032,.452,.036,0xe8bd86);
block(.082,roof+.063,-.56,.027,.574,.027,steel);
block(.082,roof+.472,-.56,.239,.018,.02,steel);
}
});
const actions=[];
for(let j=0;j<count;j++){
const x=left+width*(j+.5),isLadder=j===1;
const shutter=facilityPart(site,'fire-shutter',({block})=>{
block(0,-1,0,1,1,.021,steel);
for(let i=1;i<=9;i++)block(0,-i*.1,.012,1,.018,.009,white);
block(0,-1,.013,1,.059,.012,red);
});
shutter.position.set(x,lintel,front);
const truck=new THREE.Group();
site.add(truck);
truck.scale.setScalar(small?1.19:central?.88:1);
truck.position.set(x,floor,.533);
facilityPart(truck,'fire-engine',({block,part,cube})=>{
block(0,.055,0,.276,.185,.555,red);
block(0,.227,.152,.282,.119,.236,red);
block(0,.213,.276,.242,.098,.014,glass.day);
block(0,.12,.281,.278,.028,.014,white);
block(0,.069,.282,.287,.036,.024,steel);
block(0,.109,.291,.119,.064,.013,black);
for(const side of [-1,1]){
block(side*.101,.126,.292,.054,.039,.014,0xffe593);
block(side*.141,.203,.153,.014,.094,.173,glass.day);
block(side*.141,.122,.15,.014,.031,.248,white);
block(side*.14,.118,-.128,.013,.106,.26,steel);
for(let k=0;k<3;k++)block(side*.149,.135+.032*k,-.127,.008,.011,.25,white);
for(const z of [-.173,.167])part(new THREE.CylinderGeometry(.06,.06,.028,10).rotateZ(Math.PI/2),side*.137,.061,z,1,1,1,black);
}
block(0,.242,-.129,.253,.024,.271,steel);
});
const lamp=facilityPart(truck,'fire-light',({block})=>{
for(const k of [-1,1])block(.083*k,.351,.161,.071,.043,.067,red);
});
lamp.material.emissive.setHex(0xff1603);
let boom,extension;
if(isLadder){
boom=new THREE.Group();truck.add(boom);boom.position.set(0,.424,-.21);
facilityPart(truck,'ladder-base',({block})=>block(0,.26,-.21,.147,.167,.115,steel));
for(const inner of [false,true]){
const section=facilityPart(boom,inner?'ladder-tip':'ladder-rails',({block})=>{
for(const side of [-1,1])block(side*(inner?.045:.072),0,.264,.014,.028,.561,white);
for(let n=0;n<8;n++)block(0,.006,.071*n,inner?.087:.145,.013,.014,steel);
});
if(inner){extension=section;section.position.y=.029}
}
}
actions.push(t=>{
const u=(t+phase+j*5+21)%24;
const smooth=v=>{v=Math.min(1,Math.max(0,v));return v*v*(3-2*v)};
const windowAt=(a,b,c,d)=>smooth((u-a)/(b-a))-smooth((u-c)/(d-c));
// Retract before reversing, and clear the doorway before closing.
truck.position.z=.541-.799*windowAt(12,14,18,20);
shutter.scale.set(width-.056,.034+.483*windowAt(14,15,17,18),1);
lamp.material.emissiveIntensity=.11+1.52*Math.pow(.5+.5*Math.cos((t+phase)*8+j*2),4);
if(boom){
boom.rotation.x=-1.02*windowAt(1,3,9,11);
extension.position.z=.405*windowAt(3,5,7,9);
}
});
}
if(small){
const beacon=facilityPart(site,'fire-roof-lamp',({block})=>block(0,roof+.313,-.309,.083,.102,.083,red));
beacon.material.emissive.setHex(0xff2400);
actions.push(t=>{beacon.material.emissiveIntensity=.84+.71*Math.sin((t+phase)*4)});
}
group.tickFacility=t=>{for(const act of actions)act(t)};
if(central)addHelicopter(group,site,phase,padX,padY,padZ,false);
group.tickFacility(-phase);
return group;
}

// Waterworks are drawn on a two-unit square with the access gate on +Z.
function makeWaterworks(spec,seed){
const group=new THREE.Group(),site=new THREE.Group(),animations=[];
const unit=spec.cols*CELL_SPACING*.48;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const tower=spec.id==='water_tower',tank=spec.id==='water_tank';
const phase=seededRandom(seed)()*6.28;
const blue=0x086fd5,navy=0x164f95,white=0xfff8ed,steel=0x8094a7,gold=0xffac12;
const pumpX=[-.195,.139,.473],gate=tower||tank?0:-.593;
facilityPart(site,spec.id,({block,part,cube,ball,tree,flowers})=>{
const drum=new THREE.CylinderGeometry(.5,.5,1,32);
function cyl(x,y,z,r,h,c){part(drum,x,y+h/2,z,2*r,h,2*r,c)}
function hoop(x,y,z,r,t,c){
part(new THREE.TorusGeometry(r,t,6,36).rotateX(Math.PI/2),x,y,z,1,1,1,c);
}
function drop(x,y,z,r){
part(new THREE.SphereGeometry(r,14,8),x,y,z,1,1,.376,blue);
part(new THREE.ConeGeometry(r*.864,r*1.62,14),x,y+r*1.299,z,1,1,.38,blue);
part(ball,x-r*.43,y-r*.17,z+r*.349,r*.237,r*.61,r*.111,white);
}
function ladder(x,z,base,h){
for(const dx of [-.076,.076])block(x+dx,base,z,.019,h,.023,gold);
for(let y=base+.062;y<base+h;y+=.098)block(x,y,z,.153,.014,.019,gold);
}
block(0,0,0,2,.087,2,0xd3c9b6);
block(0,.087,0,1.925,.012,1.918,0x88b643);
block(gate,.099,.544,.388,.012,.86,0xe2d4b9);
for(const k of [-1,1]){
block(gate+k*.191,.096,.923,.072,.241,.086,white);
block(gate+k*.191,.337,.923,.082,.026,.096,blue);
block(gate,.129+(k+1)*.065,.929,.314,.019,.021,steel);
if(tower||tank)tree(k*.763,.1,-.677,.61);
else if(k<0)tree(-.841,.1,.344,.498);
flowers(k*.795,.099,.787,.273);
}
for(let j=-3;j<=3;j++)block(gate+j*.044,.12,.93,.014,.146,.019,steel);
if(tower||tank){
for(const k of [-1,1])block(k*.552,.101,.906,.626,.101,.084,0x619029);
}else block(.258,.101,.916,1.19,.093,.086,0x619029);
if(tower){
cyl(0,.105,0,.094,1.711,steel);
for(const k of [-1,1])for(const j of [-1,1]){
const x=k*.409,z=j*.409;
block(x,.103,z,.184,.135,.184,white);
block(x,.227,z,.081,1.696,.082,0x389bc2);
for(const y of [.633,1.444]){
part(cube,0,y,z,1.135,.041,.034,0x53a8c9,0,k*.764);
part(cube,x,y,0,.034,.041,1.135,0x53a8c9,j*.764);
}
block(0,1.032,z,.876,.049,.051,steel);
block(x,1.032,0,.051,.049,.876,steel);
}
ladder(.477,.161,.108,1.947);
part(new THREE.CylinderGeometry(.687,.189,.395,32),0,1.839,0,1,1,1,white);
cyl(0,1.936,0,.812,.078,steel);
cyl(0,2.014,0,.686,.686,white);
cyl(0,2.215,0,.692,.092,blue);
drop(0,2.303,.697,.111);
hoop(0,2.179,0,.796,.012,gold);
for(let i=0;i<18;i++){
const a=i*Math.PI/9;
block(.795*Math.cos(a),2.014,.795*Math.sin(a),.013,.17,.013,gold);
}
cyl(0,2.687,0,.739,.057,navy);
part(new THREE.ConeGeometry(.744,.371,32),0,2.926,0,1,1,1,blue);
cyl(0,3.066,0,.067,.079,steel);
// Graduated sight glass on the tank wall.
block(.341,2.163,.61,.134,.476,.062,navy);
for(let j=0;j<5;j++)block(.39,2.2+j*.094,.648,.032,.012,.016,white);
return;
}
if(tank){
const profile=[[.746,.1],[.746,.697],[.684,.697],[.684,.13]];
part(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48),0,0,-.109,1,1,1,white);
cyl(0,.1,-.109,.747,.045,steel);
hoop(0,.374,-.109,.729,.041,blue);
drop(0,.393,.659,.074);
ladder(-.293,.591,.113,.694);
block(0,.706,-.109,.154,.035,1.493,steel);
for(const k of [-1,1]){
block(k*.072,.851,-.109,.012,.015,1.49,steel);
for(let j=-3;j<=3;j++)block(k*.072,.739,-.109+j*.24,.012,.119,.012,steel);
const z=-.109+k*.171;
cyl(k*.837,.099,z,.055,.723,blue);
part(new THREE.TorusGeometry(.145,.055,8,18,Math.PI),k*.692,.822,z,1,1,1,blue);
cyl(k*.547,.776,z,.056,.053,blue);
for(const y of [.243,.565])cyl(k*.837,y,z,.067,.031,steel);
}
block(.627,.106,.522,.376,.348,.371,white);
block(.627,.454,.522,.405,.04,.399,blue);
block(.627,.107,.711,.129,.245,.02,steel);
block(.821,.243,.512,.014,.118,.195,navy);
return;
}
// Pump hall, three parallel motor shafts and maintenance gantry.
block(gate,.098,.189,.374,.018,.781,0xe2d4b9);
block(0,.099,-.537,1.766,1.099,.659,white);
for(let i=0;i<3;i++){
const x=(i-1)*.591;
const shape=new THREE.Shape();
shape.moveTo(-.295,0);shape.lineTo(.295,0);shape.lineTo(.295,.228);shape.closePath();
part(new THREE.ExtrudeGeometry(shape,{depth:.662,bevelEnabled:false}),x,1.197,-.868,1,1,1,white);
part(cube,x,1.328,-.537,.646,.042,.738,blue,0,.369);
block(x,.811,-.197,.513,.278,.018,0x316680);
for(const dx of [-.119,.119])block(x+dx,.812,-.184,.018,.275,.013,white);
block(.888,.815,-.723+i*.191,.019,.189,.129,steel);
}
block(gate,.107,-.188,.293,.339,.036,navy);
block(gate,.107,-.164,.019,.339,.015,white);
block(gate,.456,-.144,.433,.043,.214,blue);
drop(gate,.604,-.176,.057);
block(.135,.099,.289,1.044,.064,.982,0xbac4c9);
for(const x of [-.359,.639])block(x,.143,.092,.042,.621,.042,gold);
block(.14,.764,.092,1.06,.061,.068,gold);
block(.194,.674,.092,.074,.105,.077,steel);
for(const x of pumpX){
part(drum,x,.345,.064,.255,.401,.255,blue,Math.PI/2);
part(drum,x,.345,.337,.157,.182,.157,steel,Math.PI/2);
part(drum,x,.345,.501,.117,.206,.117,blue,Math.PI/2);
for(const z of [.26,.416,.55])part(drum,x,.345,z,.196,.024,.196,steel,Math.PI/2);
part(new THREE.TorusGeometry(.106,.058,8,10,Math.PI/2).rotateY(-Math.PI/2),x,.239,.595,1,1,1,blue);
cyl(x,.164,.701,.058,.075,blue);
cyl(x,.408,.488,.017,.099,steel);
block(x,.159,.087,.164,.122,.276,navy);
for(const dx of [-.06,0,.06])block(x+dx,.454,.058,.021,.025,.284,navy);
}
block(.782,.101,.342,.219,.052,.98,white);
for(const x of [.681,.882])block(x,.147,.342,.021,.047,.981,white);
});
if(tower){
// Decorative level only. Service capacity remains fixed.
const level=facilityPart(site,'water-gauge',({block})=>block(0,0,0,.069,1,.012,0x16eaff));
level.position.set(.329,2.191,.649);
animations.push(t=>level.scale.y=.26+.13*Math.sin(t*.64));
}else if(tank){
// Animate the actual surface mesh. The moving vertices belong only to this tank.
const surface=new THREE.RingGeometry(0,.69,40,11).rotateX(-Math.PI/2);
const tint=new THREE.BufferAttribute(new Float32Array(surface.attributes.position.count*3),3);
surface.setAttribute('color',tint.setUsage(THREE.DynamicDrawUsage));
const water=new THREE.Mesh(surface,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,flatShading:true}));
water.position.set(0,.639,-.109);
site.add(water);
const pos=surface.attributes.position;
pos.setUsage(THREE.DynamicDrawUsage);
const distances=[];
for(let i=0;i<pos.count;i++)distances.push(Math.hypot(Math.abs(pos.getX(i))-.547,Math.abs(pos.getZ(i))-.171));
animations.push(t=>{
for(let i=0;i<pos.count;i++){
const swell=Math.sin(distances[i]*25-t*4)+.58*Math.sin(pos.getZ(i)*14+t*3);
pos.setY(i,.011*swell);
const crest=Math.max(0,swell-.59);
tint.setXYZ(i,.025+.26*crest,.388+.097*swell,.54+.093*swell);
}
tint.needsUpdate=true;
pos.needsUpdate=true;
});
for(const k of [-1,1]){
const stream=facilityPart(site,'water-stream',({part})=>part(new THREE.CylinderGeometry(.036,.046,.18,10),0,0,0,1,1,1,0x30d9ff));
stream.position.set(k*.547,.704,-.109+k*.171);
const ripple=facilityPart(site,'water-ripple',({part})=>part(new THREE.TorusGeometry(.063,.008,5,18).rotateX(Math.PI/2),0,0,0,1,1,1,0xd7ffff));
ripple.position.copy(stream.position);
animations.push(t=>{
const u=(t*1.41+(k+1)*.25)%1;
stream.scale.x=stream.scale.z=.94+.12*Math.cos(t*12+k);
ripple.position.y=.652+.005*Math.sin(t*5);
ripple.scale.setScalar(.45+u*1.28);
});
}
}else{
for(const [i,x] of pumpX.entries()){
const fan=facilityPart(site,'pump-fan',({part,cube})=>{
for(let j=0;j<3;j++)part(cube,0,0,0,.221,.027,.014,0x9ad8ff,0,j*Math.PI/3);
});
fan.position.set(x,.345,.282);
const valve=facilityPart(site,'pump-wheel',({part,block})=>{
part(new THREE.TorusGeometry(.065,.011,6,20).rotateX(Math.PI/2),0,0,0,1,1,1,0xe9261d);
block(0,-.008,0,.132,.016,.013,0xe9261d);
block(0,-.008,0,.013,.016,.132,0xe9261d);
});
valve.position.set(x,.508,.488);
animations.push(t=>{fan.rotation.z=3.6*t+i;valve.rotation.y=.96*Math.sin(.83*t+i)});
}
const flow=facilityPart(site,'pump-channel',({block})=>{
block(0,0,0,.176,.02,.951,0x13b8dc);
for(let j=-3;j<=3;j++)block(0,.021,j*.123,.097,.005,.011,0xa5f4fa);
});
flow.position.set(.782,.154,.342);
animations.push(t=>flow.position.y=.157+.007*Math.sin(3*t));
}
group.tickFacility=t=>{for(const update of animations)update(t+phase)};
group.tickFacility(0);
return group;
}

// Sewer lots use the same front (+Z) and footprint as the other utility models.
function makeSewer(spec,seed){
const group=new THREE.Group(),site=new THREE.Group(),updates=[];
const unit=spec.cols*CELL_SPACING*.48,phase=seededRandom(seed)()*6.28;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const small=spec.id==='small_sewer_pipe',large=spec.id==='large_sewage_plant';
const green=0x255f36,roof=0x526037,steel=0x889198,stone=0xcaba9f,dark=0x273436;
const gold=0xffb523,orange=0xfa580a;
const pipes=small?[-.109]:[-.354,.354],radius=small?.247:.159;
const mouth=small?.645:.496;
facilityPart(site,spec.id,({block,part,cube,ball,flowers,tree})=>{
const drum=new THREE.CylinderGeometry(.5,.5,1,24);
function rail(x,y,z,width){
for(const h of [.061,.133])block(x,y+h,z,width,.014,.014,gold);
const n=Math.ceil(width/.208);
for(let k=0;k<=n;k++)block(x-width/2+k*width/n,y,z,.014,.144,.014,gold);
}
block(0,0,0,2,.088,2,stone);
block(0,.088,0,1.946,.012,1.931,0x819846);
block(0,.1,0,1.631,.013,1.61,0xb5ab94);
block(0,.1,.863,.33,.013,.263,stone);
for(const k of [-1,1]){
tree(k*.806,.103,-.657,small?.68:.538);
flowers(k*.765,.1,.801,.317);
block(k*.47,.1,.899,.527,.11,.078,0x5f852e);
block(k*.177,.11,.923,.065,.213,.079,stone);
}
for(let j=-3;j<=3;j++)block(j*.041,.11,.921,.015,.175,.018,dark);
block(0,.279,.921,.313,.019,.025,steel);
if(!small){
const w=large?1.526:1.311,h=large?.684:.936;
block(0,.111,-.638,w,h,.465,0xe0d4b8);
block(0,h-.168,-.397,w*.896,.174,.022,dark);
for(let j=-4;j<=4;j++)block(j*w*.093,h-.168,-.38,.016,.176,.019,stone);
part(cube,0,h+.131,-.638,w+.083,.048,.576,roof,.19);
for(let i=-4;i<=4;i++)part(cube,i*w*.11,h+.162,-.638,.015,.016,.575,green,.19);
if(large){
block(0,.118,-.382,.2,.292,.04,green);
block(0,.922,-.686,1.137,.144,.235,dark);
block(0,1.061,-.686,1.213,.039,.299,roof);
part(drum,.674,.989,-.741,.097,.38,.097,steel);
part(new THREE.ConeGeometry(.084,.081,12),.674,1.21,-.741,1,1,1,steel);
}else{
part(drum,.541,1.092,-.675,.084,.089,.084,dark);
}
}
if(large){
const profile=[[.376,.113],[.376,.422],[.343,.422],[.343,.128]];
const basin=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),36);
for(const sign of [-1,1]){
const x=.407*sign;
part(basin,x,0,.046,1,1,1,stone);
part(drum,x,.406,.046,.089,.166,.089,steel);
part(drum,.733*sign,.219,.373,.086,.484,.086,green,Math.PI/2);
part(drum,.733*sign,.267,.486,.022,.095,.022,steel);
part(drum,.733*sign,.148,.599,.092,.166,.092,green);
block(0.358*sign,.115,.593,.032,.21,.346,stone);
}
for(const z of [.433,.753]){
block(0,.114,z,1.325,.191,.034,stone);
rail(0,.305,z,1.306);
}
for(const x of [-.646,.646])block(x,.113,.591,.034,.189,.313,stone);
return;
}
if(small){
block(0,.113,-.455,1.27,.192,.644,stone);
block(.593,.111,.32,.261,.496,.241,steel);
block(.593,.361,.448,.187,.143,.02,dark);
for(const k of [-1,1])block(.59+k*.044,.413,.463,.041,.043,.018,k<0?gold:green);
rail(0,.305,-.743,1.239);
}else{
block(0,.718,-.139,1.61,.052,.216,steel);
for(const z of [-.238,-.038])rail(0,.769,z,1.57);
for(const x of [-.665,0,.665])block(x,.111,-.139,.046,.608,.125,stone);
for(let j=0;j<7;j++)block(.733,.114,.018+j*.084,.151,.611-j*.088,.085,stone);
}
const width=small?.806:.632;
for(const x of pipes){
if(small){
part(drum,x,.369,-.578,radius*2,.287,radius*2,green);
part(new THREE.TorusGeometry(.287,radius,10,14,Math.PI/2).rotateY(Math.PI/2),x,.358,-.291,1,1,1,green);
}
const start=small?-.292:-.409;
part(drum,x,mouth,(start+.116)/2,2*radius,.116-start,2*radius,green,Math.PI/2);
for(const z of [start+.022,.116])part(drum,x,mouth,z,radius*2.23,.049,radius*2.23,steel,Math.PI/2);
for(let j=0;j<8;j++){const a=j*Math.PI/4;part(ball,x+Math.sin(a)*radius,mouth+Math.cos(a)*radius,.147,.026,.026,.024,0xc7c7c5)}
part(drum,x,mouth,.145,radius*1.84,.018,radius*1.84,dark,Math.PI/2);
part(drum,x,mouth+radius+.043,small?-.19:.038,.042,.12,.042,green);
for(const k of [-1,1])block(x+k*width/2,.112,.393,.044,.171,.695,stone);
block(x,.114,.739,width+.045,.168,.041,stone);
for(let j=-4;j<=4;j++)part(cube,x+j*width*.098,.257,.582,.026,.034,.256,steel,.398);
for(const z of [.474,.689])block(x,z<.5?.293:.204,z,width,.032,.036,dark);
}
});
// All water effects are visual only. Each instance owns its animated vertex data.
function water(geo,x,y,z,flow=false){
const pos=geo.attributes.position,base=pos.array.slice();
const colors=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
geo.setAttribute('color',colors.setUsage(THREE.DynamicDrawUsage));
const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true}));
site.add(m);m.position.set(x,y,z);
if(!flow)pos.setUsage(THREE.DynamicDrawUsage);
updates.push(t=>{
for(let i=0;i<pos.count;i++){
const a=base[3*i],b=base[3*i+2];
const ripple=Math.sin(38*b-6*t+9*a)+.55*Math.sin(24*a+t*3);
if(!flow)pos.setY(i,base[3*i+1]+ripple*.006);
const shine=.057*ripple+.23*Math.max(0,ripple-1);
if(large)colors.setXYZ(i,.104+shine,.392+shine,.311+shine);
else colors.setXYZ(i,.41+shine,.462+shine,.305+shine);
}
if(!flow)pos.needsUpdate=true;
colors.needsUpdate=true;
});
}
function wheel(x,y,z,scale){
const valve=facilityPart(site,'sewer-wheel',({block,part})=>{
part(new THREE.TorusGeometry(.091,.014,6,18).rotateX(Math.PI/2),0,0,0,1,1,1,orange);
for(const a of [0,Math.PI/3,2*Math.PI/3])part(new THREE.BoxGeometry(.174,.013,.012).rotateY(a),0,0,0,1,1,1,orange);
});
valve.position.set(x,y,z);valve.scale.setScalar(scale);
updates.push(t=>valve.rotation.y=1.42*Math.sin(t*.76+x*4));
}
if(large){
for(const sign of [-1,1]){
const x=.407*sign;
water(new THREE.RingGeometry(0,.347,30,6).rotateX(-Math.PI/2),x,.377,.046);
wheel(sign*.733,.319,.486,.609);
const arm=facilityPart(site,'settling-arm',({block})=>{
block(0,0,0,.653,.019,.032,steel);
block(.165,.016,0,.337,.017,.079,stone);
for(const z of [-.034,.034]){
block(.164,.095,z,.318,.011,.011,gold);
for(const a of [.033,.169,.319])block(a,.024,z,.012,.076,.011,gold);
}
});
arm.position.set(x,.441,.046);
updates.push(t=>arm.rotation.y=t*.274*sign);
}
water(new THREE.PlaneGeometry(1.26,.291,25,6).rotateX(-Math.PI/2),0,.265,.593);
// One dynamic mesh for the whole aeration bed.
const foam=facilityPart(site,'aeration',({part,ball})=>{
for(let j=0;j<32;j++)part(ball,0,0,0,1,1,1,0xf6fffb);
});
foam.geometry=foam.geometry.clone();
const pos=foam.geometry.attributes.position,base=pos.array.slice(),stride=pos.count/32;
pos.setUsage(THREE.DynamicDrawUsage);
const rand=seededRandom(seed+27);
const bubbles=Array.from({length:32},()=>[rand()*1.16-.58,.49+rand()*.2,rand(),1+rand()]);
updates.push(t=>{
bubbles.forEach(([x,z,start,speed],j)=>{
const u=(t*speed+start)%1,size=.038*Math.sin(Math.PI*u);
for(let i=j*stride;i<(j+1)*stride;i++)pos.setXYZ(i,x+base[i*3]*size,.25+.082*u+base[i*3+1]*size,z+base[i*3+2]*size);
});
pos.needsUpdate=true;
});
}else{
for(const x of pipes){
wheel(x,mouth+radius+.11,small?-.19:.038,small?1.24:.86);
water(new THREE.PlaneGeometry(small?.785:.611,.662,14,15).rotateX(-Math.PI/2),x,.212,.391);
const path=new THREE.QuadraticBezierCurve3(new THREE.Vector3(0,mouth-radius*.39,.119),new THREE.Vector3(0,mouth-radius*.39,.326),new THREE.Vector3(0,.173,.373));
const jet=new THREE.TubeGeometry(path,14,radius*.439,10,false);
jet.scale(1.47,1,1);
water(jet,x,0,0,true);
const foam=facilityPart(site,'outlet-foam',({part,ball})=>{
for(let i=-4;i<=4;i++)part(ball,i*.037,0,.023*Math.sin(i*4),.057,.039,.054,0xdde6c9);
});
foam.position.set(x,.221,.459);
foam.scale.x=small?1.27:.875;
updates.push(t=>foam.position.y=.229+.014*Math.sin(t*11+x));
}
if(!small){
const beacon=facilityPart(site,'sewer-beacon',({block})=>block(.541,1.13,-.675,.063,.081,.063,orange));
beacon.material.emissive.setHex(0xff6200);
updates.push(t=>beacon.material.emissiveIntensity=.71+.67*Math.sin(4*t));
}
}
group.tickFacility=t=>{for(const update of updates)update(t+phase)};
group.tickFacility(0);
return group;
}

// Waste facilities share a +Z access gate and use local coordinates on a 2-unit plot.
function makeWasteFacility(spec,seed){
const group=new THREE.Group(),site=new THREE.Group(),updates=[];
const unit=spec.cols*CELL_SPACING*.48,phase=seededRandom(seed)()*16;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const depot=spec.id==='garbage_site',burner=spec.id==='incinerator';
const green=0x258547,forest=0x195634,cream=0xfff4dc,metal=0x8f9ba4,dark=0x27333a;
const gold=0xffba16,orange=0xeb6019,blue=0x266cb2,glass=windowGlass(0x284961,0xf6ba7b),card=0xc58a48;
const bins=[blue,gold,green],beltAngle=Math.atan2(.48,.697);
function bale({block},x,y,z,c){
block(x,y,z,.19,.17,.173,c);
for(const k of [-1,1])block(x+k*.052,y-.002,z,.013,.176,.18,cream);
}
facilityPart(site,spec.id,parts=>{
const {block,part,cube,tree,ball}=parts;
const drum=new THREE.CylinderGeometry(.5,.5,1,16);
block(0,0,0,2,.084,2,0xd5c7ad);
block(0,.084,0,1.93,.017,1.93,0x738e43);
block(0,.09,0,1.654,.019,1.92,0x92918a);
for(const side of [-1,1]){
tree(side*.862,.105,-.062,.614);
block(side*.69,.103,.854,.436,.178,.137,0x75a62e);
block(side*.899,.103,-.033,.089,.132,1.738,0x72a132);
for(const pos of [.445,.916]){
block(side*pos,.105,.913,.075,.303,.086,cream);
block(side*pos,.408,.913,.085,.021,.097,0xe8c8a1);
}
// Leaves of the open gate extend into the lot.
for(const y of [.139,.355])block(side*.428,y,.793,.024,.023,.249,forest);
for(let i=0;i<6;i++)block(side*.428,.14,.675+i*.044,.017,.226,.019,forest);
}
for(let j=-4;j<=4;j++)part(new THREE.BoxGeometry(.043,.007,.118).rotateY(-.43),j*.084,.112,.886,1,1,1,gold);
function bin(x,z,w,c){
block(x,.127,z,w,.194,.192,c);
block(x,.319,z,w+.014,.025,.212,c);
for(const k of [-1,1])block(x+k*w*.341,.109,z+.069,.034,.042,.036,dark);
}
if(depot){
block(0,.108,-.805,1.525,.713,.058,0xb2ad94);
for(const k of [-1,1]){
block(k*.736,.11,-.499,.052,.691,.63,cream);
block(k*.613,.111,.32,.023,.006,.783,cream);
block(k*.311,.738,-.189,.298,.052,.048,0xffd970);
}
// Curved metal canopy with standing seams and a recessed gable vent.
const arch=new THREE.Shape();
arch.moveTo(-.765,0);
arch.quadraticCurveTo(0,.85,.765,0);
arch.closePath();
part(new THREE.ExtrudeGeometry(arch,{depth:.692,bevelEnabled:false}),0,.797,-.839,1,1,1,cream);
for(let i=0;i<14;i++){
const x=(i-6.5)*.115,y=1.253-.72*x*x,angle=Math.atan(-1.44*x);
part(cube,x,y,-.49,.115/Math.cos(angle)+.011,.052,.825,0x52c783,0,angle);
part(cube,x,y+.029,-.49,.012,.013,.826,0x319468,0,angle);
}
block(0,.881,-.135,.366,.168,.026,metal);
for(let j=0;j<4;j++)block(0,.903+j*.036,-.116,.32,.021,.016,dark);
bins.forEach((c,i)=>bin(-.532+i*.311,-.324,.259,c));
for(let j=0;j<3;j++)part(ball,.418+(j%2)*.152,.201+(j===2?.13:0),-.343,.172,.213,.191,cream);
for(let j=0;j<7;j++)block(.315+j*.054,.11,-.226,.012,.373,.014,metal);
for(const y of [.119,.301,.471])block(.475,y,-.226,.347,.014,.017,metal);
return;
}
if(burner){
block(0,.11,-.355,1.594,1.008,.965,cream);
block(0,.11,.044,.318,1.274,.336,orange);
block(0,1.384,.044,.335,.033,.354,cream);
for(let j=-1;j<=1;j++)block(j*.097,1.058,.216,.042,.206,.016,glass);
block(.803,.77,-.362,.021,.195,.771,glass);
for(const x of [-.463,.463]){
block(x,.818,.136,.526,.155,.033,glass);
for(let j=-1;j<=1;j++)block(x+j*.132,.818,.155,.015,.155,.016,cream);
block(x,.651,.182,.549,.046,.183,metal);
block(x,.724,.162,.142,.032,.042,dark);
block(x,.718,.185,.117,.017,.012,0xffc041);
block(x,.111,.136,.481,.534,.025,dark);
for(const sign of [-1,1]){
block(x+sign*.24,.11,.166,.036,.545,.039,gold);
for(let j=0;j<5;j++)part(cube,x+sign*.24,.155+j*.097,.188,.039,.046,.011,dark,0,-.34);
block(x+sign*.23,.111,.408,.017,.006,.451,cream);
}
}
block(.678,.11,.523,.296,.322,.337,cream);
block(.678,.269,.698,.239,.106,.019,glass);
block(.678,.432,.523,.331,.039,.398,orange);
for(const x of [-.493,-.073]){
block(x,1.119,-.278,.308,.242,.338,metal);
for(let j=0;j<4;j++)block(x,1.16+j*.042,-.098,.242,.021,.02,dark);
}
part(new THREE.TorusGeometry(.128,.043,8,14,Math.PI),.264,1.119,-.093,1,1,1,metal);
part(new THREE.TorusGeometry(.21,.053,8,18,Math.PI),-.283,1.348,-.281,1,1,1,metal);
for(let j=0;j<5;j++){
const r=.187-j*.017;
part(new THREE.CylinderGeometry(r-.017,r,.226,20),.443,1.231+.225*j,-.54,1,1,1,j%2?cream:0xd8381a);
}
part(drum,.443,2.245,-.54,.187,.011,.187,dark);
part(drum,.443,2.222,-.54,.231,.039,.231,0xc8341f);
return;
}
// Stepped green roofs and photovoltaic arrays.
const turf=0x85b82c;
function solar(x,y,z,w,d){
const tilt=.31;
part(cube,x,y,z,w,.027,d,cream,tilt);
for(let j=-1;j<=1;j++)for(let i=0;i<6;i++){
const dz=j*d*.31;
part(cube,x+(i-2.5)*w*.16,y+.016-dz*Math.sin(tilt),z+.006+dz*Math.cos(tilt),w*.15,.01,d*.284,0x233e79,tilt);
}
}
block(0,.11,-.541,1.652,1.028,.65,cream);
block(.396,.855,-.21,.835,.153,.036,glass);
block(.827,.801,-.533,.019,.186,.53,glass);
for(let j=-3;j<=3;j++)block(.396+.105*j,.854,-.188,.013,.155,.018,green);
block(0,1.138,-.541,1.624,.049,.619,turf);
block(.267,1.186,-.59,1.01,.21,.474,cream);
block(.267,1.396,-.59,.992,.039,.458,turf);
for(const x of [.028,.503])solar(x,1.49,-.569,.431,.329);
block(-.41,.11,-.422,.84,1.036,.86,cream);
block(-.41,.11,.01,.726,1.007,.035,green);
block(-.41,.435,.031,.679,.127,.018,glass);
for(let j=-2;j<=2;j++)block(-.41+.116*j,.435,.042,.012,.128,.018,forest);
block(-.41,1.146,-.422,.824,.041,.835,turf);
solar(-.412,1.265,-.19,.692,.333);
// Three arrows around the recycling emblem.
for(let k=0;k<3;k++){
const a=k*2*Math.PI/3;
part(cube,-.41-.115*Math.sin(a),.836+.115*Math.cos(a),.046,.161,.055,.032,cream,0,a);
part(new THREE.ConeGeometry(.064,.083,4),-.41+.093*Math.cos(a)-.115*Math.sin(a),.836+.093*Math.sin(a)+.115*Math.cos(a),.046,1,1,.43,cream,0,a-Math.PI/2);
}
block(.396,.246,-.186,.735,.541,.072,dark);
for(const x of [.18,.588])block(x,.751,-.134,.088,.034,.067,0xffd269);
for(let i=0;i<3;i++){
const x=-.688+.219*i;
for(let j=0;j<2;j++)bale(parts,x,.115+j*.18,.137,i===2?blue:card);
bin(.46+i*.147,.352,.125,[blue,gold,0xdc4330][i]);
}
part(cube,.222,.421,.202,.248,.057,.849,dark,beltAngle);
for(const k of [-1,1]){
const x=.222+k*.119;
part(cube,x,.504,.202,.017,.02,.849,gold,beltAngle);
for(let j=0;j<4;j++){
const z=.489-j*.185,h=.281+j*.128;
block(x,.11,z,.021,h-.11,.022,forest);
block(x,h-.016,z,.013,.099,.014,gold);
}
}
block(.222,.117,.523,.259,.107,.157,green);
});
if(depot){
const truck=new THREE.Group();
truck.position.set(-.026,.112,.411);truck.rotation.y=-.163;site.add(truck);
facilityPart(truck,'collection-truck',({block,part,cube})=>{
block(0,.084,0,.39,.112,.809,dark);
block(0,.164,.252,.379,.307,.307,cream);
block(0,.291,.408,.332,.124,.016,glass.day);
block(0,.12,.414,.388,.071,.023,green);
block(0,.18,-.148,.402,.348,.509,green);
block(0,.525,-.148,.327,.042,.483,forest);
part(cube,0,.329,-.421,.395,.35,.064,forest,.235);
for(const k of [-1,1]){
block(k*.185,.291,.247,.019,.125,.205,glass.day);
block(k*.129,.203,.411,.092,.047,.022,0xffdf87);
for(const z of [-.256,.261]){
part(new THREE.CylinderGeometry(.092,.092,.057,12).rotateZ(Math.PI/2),k*.186,.093,z,1,1,1,dark);
part(new THREE.CylinderGeometry(.043,.043,.061,10).rotateZ(Math.PI/2),k*.188,.093,z,1,1,1,metal);
}
for(let j=0;j<3;j++)block(k*.203,.21,-.319+j*.174,.014,.274,.019,forest);
}
});
const beacon=facilityPart(truck,'collection-beacon',({part})=>part(new THREE.CylinderGeometry(.041,.05,.073,10),0,.508,.226,1,1,1,orange));
beacon.material.emissive.setHex(0xff8f00);
updates.push(t=>beacon.material.emissiveIntensity=.15+1.66*Math.pow(.5+.5*Math.sin(7*t),5));
}else if(burner){
for(const [i,x] of [-.463,.463].entries()){
const shutter=facilityPart(site,'burner-door',({block})=>{
block(0,-1,0,.442,1,.022,metal);
for(let j=1;j<=9;j++)block(0,-.1*j,.013,.438,.017,.014,0x5b6570);
});
shutter.position.set(x,.65,.162);
updates.push(t=>shutter.scale.y=.048+.489*THREE.MathUtils.smoothstep(Math.cos(t*.59+i*2),-.72,.38));
}
for(let j=0;j<5;j++){
const puff=facilityPart(site,'burner-plume',({part})=>part(new THREE.SphereGeometry(.5,12,8),0,0,0,1,1,1,0xf5f5ff));
puff.castShadow=puff.receiveShadow=false;
puff.material.transparent=true;puff.material.depthWrite=false;
updates.push(t=>{
const u=(t*.314+j*.2)%1;
puff.position.set(.443+.254*u*u,2.255+.697*u,-.54+.052*Math.sin(4*u));
puff.scale.setScalar(.143+.357*u);
puff.material.opacity=.82*Math.sin(Math.PI*u);
});
}
}else{
for(let i=0;i<7;i++){
const parcel=facilityPart(site,'sorting-'+i%3,({block})=>block(0,0,0,.106,.064,.076,[blue,card,cream][i%3]));
parcel.rotation.x=beltAngle;
updates.push(t=>{
const u=(t*.235+i/7)%1;
parcel.position.set(.222+(i%3-1)*.036,.227+.475*u,.564-.695*u);
parcel.scale.setScalar(Math.min(1,u*19,(1-u)*19));
});
}
const lift=new THREE.Group();site.add(lift);
facilityPart(lift,'forklift',({block,part})=>{
block(0,.049,0,.203,.118,.27,gold);
block(0,.161,0,.112,.084,.074,dark);
block(0,.304,0,.217,.024,.173,dark);
for(const k of [-1,1]){
block(k*.087,.156,-.068,.017,.154,.019,dark);
block(k*.083,.042,.144,.02,.312,.022,dark);
for(const z of [-.081,.092])part(new THREE.CylinderGeometry(.048,.048,.027,10).rotateZ(Math.PI/2),k*.101,.048,z,1,1,1,dark);
}
});
const forks=facilityPart(lift,'lift-pallet',parts=>{
for(const k of [-1,1])parts.block(k*.062,0,.246,.029,.017,.211,dark);
bale(parts,0,.02,.25,card);
});
// Raise the load before moving and lower it at either end of the aisle.
updates.push(t=>{
const u=(t%14)/14;
const travel=THREE.MathUtils.smoothstep(u,.105,.395)-THREE.MathUtils.smoothstep(u,.605,.895);
lift.position.set(-.442+.168*travel,.111,.415+.105*travel);
lift.rotation.y=1.012;
forks.position.y=.019+.119*Math.min(1,Math.abs(Math.sin(u*2*Math.PI))*2.5);
});
}
group.tickFacility=t=>{for(const update of updates)update(t+phase)};
group.tickFacility(0);
return group;
}

// Administrative buildings. Local +Z faces the street, the courtyard spans [-1,1].
function makeCivic(spec,seed){
const group=new THREE.Group(),site=new THREE.Group(),updates=[],phase=seededRandom(seed)()*18;
group.add(site);
const unit=CELL_SPACING*.48;
group.fitCivic=sideways=>{
site.scale.set(unit*(sideways?spec.rows:spec.cols)/1.3,unit*3,unit*(sideways?spec.cols:spec.rows)/1.3);
};
group.fitCivic(false);
const id=spec.id,town=id==='town_office',city=id==='city_hall',villa=id==='mayor_residence',
store=id==='storage_center',bank=id==='bank',trade=id==='trade_center';
const roofBase=1.06,roofHeight=.286,roofZ=-.34;
const bankRidgeY=1.403,bankRidgeHeight=.037,bankRidgeZ=-.185;
const villaRoofBase=1.086,villaRoofZ=.051,villaRoofHeight=.291;
if(town||bank||villa){
  group.giftAnchor=new THREE.Object3D();
  if(villa)group.giftAnchor.position.set(0,villaRoofBase+villaRoofHeight,villaRoofZ);
  else if(bank)group.giftAnchor.position.set(0,bankRidgeY+bankRidgeHeight,bankRidgeZ);
  else group.giftAnchor.position.set(0,roofBase+roofHeight,roofZ);
  site.add(group.giftAnchor);
}
const ivory=0xffefd4,white=0xfffdf4,stone=0xdcc6a5,wood=0x804525,ink=0x253344,glass=windowGlass(0x296894,0xffcd82),
gold=0xffb52a,iron=0x82919d,blue=0x295eb7,red=0xc54729,green=0x318868,teal=0x2087a3;
facilityPart(site,id,({block,part,cube,tree,flowers})=>{
const round=new THREE.CylinderGeometry(.5,.5,1,24);
const disk=(x,y,z,d,h,c)=>part(round,x,y,z,d,h,d,c);
function windows(x,y,z,w,h,n,trim=ivory){
block(x,y,z,w,h,.025,glass);
for(let j=0;j<=n;j++)block(x-w/2+j*w/n,y,z+.016,.016,h,.016,trim);
block(x,y-.022,z,w+.037,.023,.065,trim);
}
function entrance(x,y,z,c){
block(x,y,z,.33,.339,.044,c);
for(const k of [-1,1]){
block(x+k*.076,y+.074,z+.024,.123,.23,.016,glass);
block(x+k*.029,y+.111,z+.039,.011,.07,.017,gold);
}
}
// Tapered roof with a long ridge and tile courses.
function roof(x,y,z,w,d,h,c,ridge=.61){
const shape=new THREE.CylinderGeometry(.5,.5,1,4).rotateY(Math.PI/4);
const p=shape.attributes.position;
for(let i=0;i<p.count;i++)if(p.getY(i)>0){p.setX(i,p.getX(i)*ridge);p.setZ(i,p.getZ(i)*.035)}
shape.computeVertexNormals();
part(shape,x,y+h/2,z,w*Math.SQRT2,h,d*Math.SQRT2,c);
block(x,y-.025,z,w,.032,d,c);
block(x,y+h-.014,z,w*ridge+.053,.038,.05,c);
for(let j=1;j<=4;j++){
const u=j/5;
for(const k of [-1,1])block(x,y+h*u-.008,z+k*d*(1-.965*u)/2,w*(1-u+ridge*u),.018,.026,c);
}
}
function gable(x,y,z,w,d,h,c,trim){
const triangle=new THREE.Shape();
triangle.moveTo(-w/2,0);triangle.lineTo(w/2,0);triangle.lineTo(0,h);triangle.closePath();
part(new THREE.ExtrudeGeometry(triangle,{depth:d,bevelEnabled:false}),x,y,z-d,1,1,1,c);
for(const k of [-1,1])part(cube,x+k*w/4,y+h/2,z-d/2,Math.hypot(w/2,h)+.05,.043,d+.064,trim,0,-k*Math.atan2(h,w/2));
}
block(0,0,0,2,.08,2,stone);
block(0,.08,0,1.97,.024,1.97,0x83ab43);
block(0,.104,-.32,1.73,.014,1.15,stone);
block(0,.104,.538,store?1.82:city?1.12:trade?1.64:.593,.017,.883,store?0xa4a29a:0xeadbc4);
for(const k of [-1,1]){
tree(k*.862,.104,store?-.73:.153,.562);
if(!store&&!(trade&&k>0)){
block(k*.659,.105,.882,.569,.124,.134,0x65972c);
flowers(k*.665,.105,.716,.437);
}
}
if(!store&&!trade){
for(let j=0;j<3;j++)block(0,.12,.451-j*.065,.553,.032*(j+1),.069,ivory);
}
if(town||villa){
const trim=town?wood:white,tile=town?0x394e76:red;
block(0,.116,-.339,1.494,.944,.906,ivory);
for(const k of [-1,1]){
for(const y of [.256,.733]){
windows(k*.497,y,.126,.341,.213,town?3:2,trim);
block(k*.751,y,-.332,.017,.214,.637,glass);
for(let j=-2;j<=2;j++)block(k*.763,y,-.332+j*.15,.021,.221,.025,trim);
}
for(const x of [.283,.721])block(k*x,.117,.136,.047,.931,.053,trim);
block(k*.235,.127,.312,.054,.49,.068,trim);
}
block(0,.579,-.325,1.528,.052,.956,trim);
roof(0,roofBase,roofZ,1.636,1.061,roofHeight,tile);
block(0,.123,.178,.457,.914,.199,ivory);
entrance(0,.217,.287,wood);
if(town){
roof(0,.57,-.341,1.609,1.045,.117,tile);
gable(0,.603,.422,.682,.344,.247,wood,tile);
part(round,0,.695,.447,.174,.026,.174,white,Math.PI/2);
for(const k of [-1,1])part(cube,k*.021,.716,.467,.014,.069,.011,ink,0,-k*.79);
block(.691,.105,.411,.019,.334,.029,wood);
block(.691,.322,.411,.267,.171,.036,wood);
block(.691,.339,.433,.221,.136,.015,ivory);
block(.454,.107,.493,.097,.238,.113,0xd3361d);
block(.454,.313,.493,.137,.062,.136,red);
block(.454,.313,.565,.082,.019,.012,white);
}else{
roof(0,villaRoofBase,villaRoofZ,.655,.638,villaRoofHeight,tile,.26);
windows(0,.715,.286,.316,.242,3,white);
block(0,.601,.313,.604,.05,.263,white);
for(let j=-5;j<=5;j++)block(j*.05,.64,.424,.02,.105,.021,ivory);
block(0,.74,.424,.566,.018,.031,white);
flowers(0,.659,.351,.421);
for(const k of [-1,1]){
gable(k*.494,1.246,.115,.218,.288,.106,ivory,tile);
block(k*.494,1.066,.013,.205,.18,.204,ivory);
windows(k*.494,1.128,.121,.12,.092,2,white);
block(k*.553,1.108,-.537,.105,.303,.119,ivory);
block(k*.553,1.404,-.537,.135,.039,.143,wood);
block(k*.318,.105,.911,.077,.314,.086,stone);
disk(k*.318,.441,.911,.063,.072,gold);
}
for(let j=-6;j<=6;j++)block(j*.044,.116,.907,.014,.234-.002*j*j,.018,ink);
for(const y of [.144,.275])block(0,y,.907,.589,.017,.024,ink);
disk(.569,.144,.451,.433,.079,ivory);
disk(.569,.189,.451,.375,.022,0x42c9ed);
disk(.569,.268,.451,.058,.169,stone);
disk(.569,.337,.451,.213,.036,white);
}
}else if(city){
for(const k of [-1,1]){
block(k*.613,.12,-.342,.431,.701,.837,white);
for(const y of [.229,.526])windows(k*.618,y,.084,.363,.192,3);
block(k*.613,.812,-.342,.448,.059,.861,stone);
}
block(0,.119,-.288,.961,1.611,.956,white);
for(let j=0;j<5;j++){
const y=.554+j*.237;
windows(0,y,.198,.886,.151,7,iron);
for(const k of [-1,1])block(k*.482,y,-.297,.016,.151,.834,glass);
}
block(0,1.73,-.288,1.004,.063,.998,stone);
block(-.182,1.793,-.361,.326,.14,.325,iron);
block(.241,1.79,-.407,.028,.389,.028,ink);
for(let j=0;j<3;j++)part(round,.24,1.879+j*.101,-.381,.086,.025,.086,white,1.18);
entrance(0,.216,.209,iron);
for(const k of [-1,1])block(k*.321,.122,.426,.043,.394,.045,white);
block(0,.51,.354,.762,.035,.347,0x69b9d4);
for(let j=-3;j<=3;j++)block(j*.124,.541,.354,.019,.017,.361,white);
}else if(bank){
block(0,.117,-.319,1.448,.913,.842,ivory);
block(0,1.039,-.326,1.522,.041,.956,green);
for(const k of [-1,1])for(const y of [.242,.668])windows(k*.456,y,.109,.427,.235,3,stone);
entrance(0,.215,.124,gold);
block(0,.12,.218,1.421,.095,.291,stone);
for(const x of [-.59,-.222,.222,.59]){
disk(x,.601,.292,.116,.79,white);
for(const y of [.238,.946]){
disk(x,y,.292,.178,.062,stone);
disk(x,y+.032,.292,.15,.032,ivory);
}
}
block(0,.982,.225,1.504,.085,.427,ivory);
gable(0,1.067,.434,1.455,1.232,.339,stone,green);
block(0,bankRidgeY,bankRidgeZ,.059,bankRidgeHeight,1.326,green);
for(const k of [-1,1])for(let j=1;j<=4;j++)block(k*.144*j,1.428-j*.067,-.185,.033,.023,1.288,green);
part(round,0,1.195,.455,.224,.033,.224,gold,Math.PI/2);
for(let j=-1;j<=1;j++)block(0,1.181+j*.037,.483,.11,.024,.017,ivory);
}else if(store){
block(0,.119,-.429,1.751,.712,.895,ivory);
for(const x of [-.437,.437]){
gable(x,.831,.029,.874,.924,.221,white,blue);
disk(x,1.074,-.467,.107,.093,iron);
for(const k of [-1,1])for(let j=1;j<=4;j++)block(x+k*j*.088,1.079-.0445*j,-.434,.019,.016,.964,0x467cce);
}
for(const x of [-.558,0,.558]){
windows(x,.657,.031,.442,.108,3,iron);
block(x,.12,.038,.451,.432,.043,ink);
block(x,.554,.086,.477,.053,.141,iron);
for(let j=-3;j<=3;j++)part(cube,x+j*.058,.139,.068,.03,.043,.016,gold,0,-.48);
}
for(const k of [-1,1])for(let j=0;j<(k<0?2:1);j++){
block(k*.733,.123+j*.192,.429,.186,.188,.193,0xd39a55);
for(const sign of [-1,1])part(cube,k*.733,.214+j*.192,.534,.229,.018,.017,wood,0,sign*.78);
}
}else{
block(0,.118,-.442,1.482,.672,.77,ivory);
block(.562,.129,-.046,.316,.439,.022,iron);
for(let j=0;j<7;j++)block(.562,.17+j*.055,-.029,.317,.016,.017,ink);
block(-.183,.119,-.352,1.16,1.011,.816,ivory);
for(let j=0;j<3;j++)block(-.184,.205+j*.315,.062,1.071,.232,.022,teal);
disk(-.244,.698,.043,.823,1.147,teal);
for(let j=0;j<=4;j++)disk(-.244,.151+j*.279,.043,.844,.038,white);
for(let j=0;j<18;j++)block(-.244+.411*Math.cos(j*Math.PI/9),.128,.043+.411*Math.sin(j*Math.PI/9),.016,1.145,.016,ivory);
disk(-.244,.514,.043,.962,.076,0xf58021);
entrance(-.244,.124,.45,gold);
for(let i=0;i<2;i++){
const x=.332+i*.286;
block(x,.123,.182,.259,.213,.32,i?blue:red);
for(let j=-2;j<=2;j++)block(x+j*.049,.128,.346,.014,.199,.018,iron);
}
block(.53,.18,.527,.212,.19,.299,white);
block(.53,.163,.739,.214,.153,.143,white);
block(.53,.236,.814,.186,.064,.013,glass.day);
for(const k of [-1,1])for(const z of [.439,.723])block(.53+k*.099,.12,z,.039,.099,.081,ink);
}
});
if(town||city||trade){
for(let j=0;j<(town?1:2);j++){
const x=(city ? .437 : -.767)+j*.254,z=.52;
const pole=facilityPart(site,'civic-pole',({block})=>block(0,.104,0,.014,.746,.014,iron));
pole.position.set(x,0,z);
const flag=facilityPart(site,trade||j?'civic-blue':'civic-sun',({block,part})=>{
block(.113,0,0,.226,.149,.012,trade||j?blue:white);
part(new THREE.CylinderGeometry(.043,.043,.021,14),.113,0,0,1,1,1,trade||j?white:0xd52336,Math.PI/2);
});
flag.position.set(x,.76,z);
updates.push(t=>{flag.rotation.y=-.125+.311*Math.sin(t*3+j);flag.rotation.z=.069*Math.sin(4*t+j)});
}
}else if(villa){
for(let j=0;j<6;j++){
const jet=facilityPart(site,'fountain-water',({part})=>part(new THREE.SphereGeometry(.5,8,6),0,.5,0,.024,1,.024,0x64cfff));
jet.position.set(.569+.054*Math.cos(j*Math.PI/3),.354,.451+.054*Math.sin(j*Math.PI/3));
updates.push(t=>jet.scale.y=.152+.082*Math.sin(t*3+j));
}
}else if(bank){
const lamps=facilityPart(site,'bank-lamps',({block})=>{
for(const k of [-1,1])block(k*.312,.509,.168,.073,.113,.075,0xffd884);
});
lamps.material.emissive.setHex(0xff960e);
updates.push(t=>lamps.material.emissiveIntensity=.54+.41*Math.sin(t*2));
}else if(store){
for(let i=0;i<3;i++){
const shutter=facilityPart(site,'warehouse-shutter',({block})=>{
block(0,-1,0,.427,1,.024,iron);
for(let j=1;j<=8;j++)block(0,-j*.11,.015,.427,.021,.014,0x596479);
});
shutter.position.set((i-1)*.558,.556,.072);
updates.push(t=>shutter.scale.y=.037+.354*THREE.MathUtils.smoothstep(Math.cos(t*.69+2*i),-.6,.36));
}
const lift=facilityPart(site,'warehouse-lift',({block,part})=>{
block(0,.051,0,.218,.116,.185,gold);
block(0,.303,0,.214,.022,.199,ink);
for(const k of [-1,1]){
block(k*.094,.138,0,.018,.173,.019,ink);
block(.119,.044,k*.066,.019,.289,.016,ink);
block(.211,.045,k*.062,.189,.018,.024,ink);
for(const x of [-.078,.081])part(new THREE.CylinderGeometry(.052,.052,.035,10),x,.052,k*.091,1,1,1,ink,Math.PI/2);
}
block(.215,.064,0,.155,.154,.156,0xc7803a);
block(.215,.064,.079,.024,.155,.012,stone);
});
updates.push(t=>lift.position.set(-.103+.369*Math.sin(t*.69),.123,.587));
}
if(trade){
const globe=facilityPart(site,'trade-globe',({part})=>{
part(new THREE.SphereGeometry(.292,24,16),0,0,0,1,1,1,0x165f99);
for(let j=0;j<6;j++)part(new THREE.TorusGeometry(.296,.009,5,32).rotateY(j*Math.PI/6),0,0,0,1,1,1,gold);
for(let j=-2;j<=2;j++)part(new THREE.TorusGeometry(Math.sqrt(.296**2-(j*.112)**2),.009,5,32),0,j*.112,0,1,1,1,gold,Math.PI/2);
for(const [lon,lat,w,h] of [[0,.48,1.28,.64],[.23,-.14,.61,.88],[1.27,.49,1.39,.76],[1.94,-.48,.56,.43],[3.93,.65,1.12,.68],[4.38,-.21,.56,.97]]){
part(new THREE.SphereGeometry(.299,8,6,lon,w,Math.PI/2-lat-h/2,h),0,0,0,1,1,1,gold);
}
});
globe.position.set(-.244,1.557,.043);
group.giftAnchor=new THREE.Object3D();
group.giftAnchor.position.copy(globe.position);
group.giftAnchor.position.y+=.305;
site.add(group.giftAnchor);
updates.push(t=>globe.rotation.y=t*.43);
}
group.tickFacility=t=>{for(const update of updates)update(t+phase)};
group.tickFacility(0);
return group;
}

// Production buildings use a shared paved forecourt. All loading bays face local +Z.
function makeIndustry(spec,seed){
const group=new THREE.Group(),site=new THREE.Group(),actions=[];
const id=spec.id,unit=spec.cols*CELL_SPACING*.48,phase=seededRandom(seed)()*17;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const factory=id==='factory',tech=id===HIGH_TECH_FACTORY.id,shop=id==='workshop',
hardware=id==='hardware_store',farm=id==='farm_shop',furniture=id==='furniture_store',
garden=id==='garden_store',donut=id==='donut_shop',fashion=id==='apparel_store',
burger=id==='fast_food_store',electric=id==='electronics_store';
const cream=0xffeed2,white=0xfffbef,ink=0x202e40,steel=0x94a1ae,glass=windowGlass(0x31516b,0xffb957),sky=0x72bfd1,
wood=0x844526,oak=0xd59149,brick=0xba4b30,red=0xd62c21,gold=0xffb512,green=0x277042,
lime=0x80ba39,pink=0xff669c,violet=0x763f9e,blue=0x1c59af,orange=0xf87c17,cyan=0x31e7ff;
function moving(key,draw,x,y,z,update){
const m=facilityPart(site,id+'-'+key,draw);
m.position.set(x,y,z);
actions.push(t=>update(m,t));
return m;
}
function pulse(key,draw,color,speed){
const m=moving(key,draw,0,0,0,(obj,t)=>obj.material.emissiveIntensity=.44+.38*Math.sin(t*speed));
m.material.emissive.setHex(color);
}
facilityPart(site,id,({block,part,cube,ball,bush,flowers})=>{
const drum=new THREE.CylinderGeometry(.5,.5,1,20);
function disk(x,y,z,w,h,c){part(drum,x,y,z,w,h,w,c)}
function front(x,y,z,w,h,c){part(drum,x,y,z,w,h,w,c,Math.PI/2)}
function profile(points,z,d,c){
const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
part(new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}),0,0,z-d,1,1,1,c);
}
function gable(y,h,c,trim){
profile([[-.8,y],[0,y+h],[.8,y]],.372,1.199,c);
for(const k of [-1,1])part(cube,k*.407,y+h/2,-.225,Math.hypot(.82,h)+.05,.057,1.312,trim,0,-k*Math.atan2(h,.82));
}
function pane(x,y,z,w,h,c,frame,n){
block(x,y,z,w,h,.026,c);
for(let i=0;i<=n;i++)block(x-w/2+i*w/n,y,z+.021,.024,h,.023,frame);
for(const v of [y,y+h])block(x,v,z+.019,w+.033,.033,.042,frame);
}
function door(x,c){
pane(x,.121,.421,.347,.578,glass,c,2);
for(const k of [-1,1])block(x+k*.041,.318,.46,.016,.122,.021,gold);
block(x,.122,.542,.415,.028,.167,cream);
}
function awning(x,w,n,c){
for(let i=0;i<n;i++){
const px=x-w/2+(i+.5)*w/n,col=i%2?white:c;
part(cube,px,.779,.529,w/n,.047,.38,col,.39);
block(px,.633,.697,w/n,.078,.035,col);
}
}
function pot(x,z,h,c){
part(new THREE.CylinderGeometry(.082,.06,.141,10),x,.189,z,1,1,1,oak);
bush(x,.245,z,h,green);
for(let j=-1;j<=1;j++)bush(x+j*.058,.224+h*.556,z,.075,c);
}
block(0,0,0,2,.092,2,0xd5c8ae);
block(0,.092,0,1.956,.017,1.947,0x85ab46);
block(0,.109,.638,1.783,.013,.696,factory||tech?steel:0xe1d6c2);
for(const k of [-1,1]){
for(let i=0;i<4;i++)bush(k*.889,.105,-.675+i*.302,.189,i%2?green:lime);
flowers(k*.81,.123,.881,.279);
}
if(factory){
block(0,.109,-.23,1.588,.954,1.188,brick);
for(let j=0;j<7;j++)block(0,.183+j*.124,.365,1.581,.008,.007,0x8f3622);
for(let j=0;j<3;j++){
const x=-.798+j*.532;
profile([[x,1.057],[x+.532,1.057],[x+.532,1.369]],.372,1.217,brick);
part(cube,x+.261,1.218,-.236,.627,.042,1.257,ink,0,.531);
block(x+.531,1.088,-.225,.02,.226,1.04,glass);
for(let k=-3;k<=3;k++)block(x+.546,1.078,-.225+k*.152,.02,.24,.019,steel);
}
for(const k of [-1,1]){
pane(k*.361,.793,.373,.473,.187,glass,ink,3);
block(k*.796,.635,-.23,.021,.239,.949,glass);
}
block(.269,.122,.382,.763,.558,.038,ink);
block(.269,.677,.422,.827,.058,.205,steel);
for(let j=-4;j<=4;j++)part(cube,.269+j*.076,.157,.416,.041,.082,.025,gold,0,-.45);
disk(-.562,.449,.594,.309,.478,steel);
disk(-.562,.677,.594,.331,.036,ink);
front(-.562,.511,.745,.124,.03,white);
part(cube,-.551,.525,.765,.013,.051,.018,ink,0,-.688);
part(new THREE.TorusGeometry(.129,.039,7,14,Math.PI),-.433,.674,.588,1,1,1,steel);
for(let i=0;i<3;i++)block(-.279,.128+i*.056,.803,.258,.035,.209,oak);
disk(.481,1.39,-.481,.215,.948,brick);
disk(.481,1.864,-.481,.253,.063,ink);
return;
}
if(tech){
block(0,.11,-.262,1.696,.833,1.064,white);
block(0,.119,.281,1.125,.644,.039,ink);
block(0,.77,.383,1.241,.092,.346,steel);
for(const k of [-1,1]){
const x=k*.671;
block(x,.776,-.338,.431,.394,.737,white);
block(x,.911,.036,.408,.149,.027,sky);
block(x,1.17,-.338,.448,.05,.756,steel);
block(x,.206,.282,.247,.476,.03,ink);
block(k*.536,.12,.433,.063,.641,.243,steel);
for(let j=0;j<7;j++)part(new THREE.BoxGeometry(.044,.009,.087).rotateY(-.51),k*.402,.13,.532+j*.063,1,1,1,gold);
part(new THREE.TorusGeometry(.158,.039,7,15,Math.PI),k*.419,1.212,-.311,1,1,1,steel);
}
for(const y of [.974,1.563])disk(0,y,-.189,.661,.088,ink);
for(let j=0;j<8;j++)disk(.304*Math.sin(j*.7854),1.265,-.189+.304*Math.cos(j*.7854),.026,.547,steel);
disk(0,1.629,-.189,.536,.066,steel);
block(-.128,.254,.548,.722,.055,.229,steel);
block(-.128,.313,.548,.722,.03,.218,ink);
for(const x of [-.412,.161])block(x,.122,.548,.052,.143,.159,steel);
disk(.346,.222,.55,.246,.189,steel);
for(const k of [-1,1]){
for(let j=-1;j<=1;j++)block(k*.67+j*.104,.926,.058,.012,.144,.017,ink);
block(k*.687,1.259,-.31,.031,.185,.038,steel);
block(k*.688,1.237,-.31,.194,.051,.038,steel);
}
block(0,.801,.56,.327,.032,.023,cyan);
return;
}
const accent=shop||furniture?wood:hardware||electric?blue:farm||burger?red:garden?green:donut?pink:violet;
const wall=shop?oak:farm?red:garden?sky:donut?0xffbbcf:fashion?0xe4c6e9:burger?red:cream;
block(0,.109,-.229,1.582,.896,1.196,wall);
for(const k of [-1,1]){
block(k*.797,.248,-.238,.019,.487,.924,garden?sky:glass);
for(let i=-2;i<=2;i++)block(k*.813,.228,-.238+i*.229,.022,.541,.031,accent);
block(k*.786,.112,.378,.053,.917,.052,accent);
}
if(shop||farm||garden){
gable(1,.491,wall,farm?ink:accent);
block(0,.977,.394,1.626,.058,.061,farm?cream:accent);
if(garden){
for(const k of [-1,1]){
part(cube,k*.405,1.282,-.219,.936,.023,1.22,sky,0,-k*.54);
for(let j=0;j<7;j++)part(cube,k*.405,1.309,-.822+j*.2,.953,.026,.024,green,0,-k*.54);
}
block(0,1.52,-.215,.056,.057,1.291,green);
}
}else{
block(0,1.009,-.227,1.682,.071,1.267,accent);
block(0,1.079,-.227,1.589,.027,1.182,white);
}
if(shop||farm){
block(0,.121,.376,1.362,.736,.023,shop?0x542c19:wood);
for(const k of [-1,1])block(k*.657,.121,.442,.102,.861,.111,shop?wood:cream);
if(shop){
for(const k of [-1,1]){
block(k*.338,.121,.695,.054,.263,.061,wood);
part(cube,0,1.123,.477+k*.025,.062,.561,.044,wood,0,k*.79);
}
block(0,.368,.692,.811,.062,.294,oak);
part(cube,.128,1.251,.481,.265,.102,.052,white,0,.79);
for(let j=0;j<5;j++)part(cube,.104+j*.032,1.135+j*.032,.481,.022,.028,.041,white);
for(const k of [-1,1]){
block(k*.421,.451,.414,.324,.038,.096,oak);
for(let j=0;j<3;j++)block(k*.422+(j-1)*.082,.489,.417,.054,.098+j*.044,.059,j%2?steel:oak);
}
part(cube,-.173,1.296,.518,.208,.094,.063,steel,0,.768);
for(let j=0;j<4;j++)block(.642,.124+j*.081,.68,.329,.07,.337,j%2?oak:wood);
for(let j=0;j<3;j++)part(cube,-.708+j*.062,.388,.683,.049,.466+j*.086,.071,oak,0,-.12);
}else{
awning(0,1.433,11,green);
for(const k of [-1,1])for(let j=1;j<=4;j++)part(ball,k*j*.045,1.058+j*.069,.41,.083,.123,.058,gold,0,-k*.63);
for(let i=0;i<4;i++){
const x=-.499+i*.333;
block(x,.125,.679,.317,.172,.262,oak);
for(let j=0;j<6;j++)part(ball,x+(j%3-1)*.09,.318+.059*Math.floor(j/3),.732-.104*Math.floor(j/3),.104,.116,.11,[red,gold,violet,lime][i]);
}
block(0,1.471,-.392,.261,.231,.263,cream);
part(new THREE.ConeGeometry(.245,.145,4).rotateY(Math.PI/4),0,1.765,-.392,1,1,1,ink);
}
return;
}
pane(0,.171,.381,1.486,.613,garden?sky:glass,accent,6);
door(furniture?-.441:donut?.448:0,accent);
if(hardware){
for(const k of [-1,1]){
block(k*.481,.217,.403,.481,.54,.024,sky);
for(let j=0;j<3;j++){
const x=k*.472+(j-1)*.121;
block(x,.374,.437,.029,.219,.027,orange);
block(x,.58,.437,.088,.048,.047,steel);
}
}
block(0,.812,.412,1.691,.094,.205,orange);
block(0,1.039,.249,.97,.447,.161,blue);
part(cube,0,1.259,.351,.522,.087,.046,steel,0,.343);
part(new THREE.TorusGeometry(.083,.031,6,16),-.261,1.166,.351,1,1,1,steel);
part(new THREE.TorusGeometry(.106,.043,6,16,4.72).rotateZ(.982),.257,1.35,.351,1,1,1,steel);
for(let j=0;j<4;j++)block(-.552,.122+j*.062,.653,.312,.053,.22,j%2?white:green);
for(let j=0;j<2;j++){
const x=.398+j*.173;
block(x,.218,.712,.141,.105,.212,steel);
block(x,.32,.607,.144,.031,.027,orange);
for(const k of [-1,1])block(x+k*.052,.125,.781,.033,.096,.034,ink);
}
}else if(furniture){
pane(.356,.735,.402,.721,.257,sky,wood,3);
block(-.39,.766,.414,.757,.479,.058,oak);
block(-.405,.943,.506,.279,.078,.182,cream);
block(-.405,1.015,.444,.279,.144,.06,cream);
for(const k of [-1,1])part(cube,-.405+k*.096,.876,.526,.032,.158,.032,wood,0,k*.24);
block(.31,.205,.533,.551,.213,.171,0x329289);
block(.31,.19,.633,.56,.116,.199,0x65beb0);
block(.293,.12,.808,.271,.118,.137,wood);
block(.293,.238,.808,.351,.033,.178,oak);
block(.667,.118,.565,.024,.453,.024,gold);
}else if(garden){
front(0,1.092,.413,.384,.041,green);
block(0,1.039,.46,.141,.119,.055,white);
part(cube,-.099,1.116,.46,.031,.142,.038,white,0,.848);
part(new THREE.TorusGeometry(.057,.014,5,12),.068,1.115,.46,1,1,1,white);
for(const k of [-1,1])for(let j=0;j<3;j++)pot(k*(.329+.199*j),.68+j%2*.11,.193+j*.087,[orange,pink,violet][j]);
}else if(donut){
awning(-.229,.993,9,pink);
for(const y of [.181,.392])block(-.268,y,.475,.899,.025,.179,cream);
pot(-.464,.689,.129,pink);
for(let j=0;j<6;j++)part(new THREE.TorusGeometry(.055,.026,6,14),-.538+j%3*.261,.28+Math.floor(j/3)*.211,.456,1,1,1,[pink,oak,cream][j%3]);
for(const k of [-1,1])pot(k*.719,.66,.219,pink);
}else if(fashion){
part(new THREE.CylinderGeometry(.5,.68,.323,4).rotateY(Math.PI/4),0,1.266,-.222,1.692,1,1.223,violet);
block(0,1.43,-.222,1.245,.041,.917,violet);
for(const k of [-1,0,1]){
block(k*.432,1.11,.247,.214,.222,.136,cream);
pane(k*.432,1.121,.326,.174,.201,glass,cream,2);
front(k*.432,1.333,.331,.204,.054,cream);
front(k*.432,1.333,.353,.157,.035,glass);
}
block(0,.861,.416,.618,.306,.062,violet);
for(const k of [-1,1])part(cube,k*.089,1.017,.458,.224,.019,.018,gold,0,-k*.536);
block(0,.955,.458,.371,.021,.02,gold);
part(new THREE.TorusGeometry(.046,.011,5,14,4.71),0,1.111,.46,1,1,1,gold);
for(const k of [-1,1])flowers(k*.52,.129,.721,.412);
}else if(burger){
for(const k of [-1,1]){
awning(k*.489,.573,5,red);
disk(k*.581,.351,.73,.259,.041,white);
disk(k*.581,.233,.73,.041,.21,steel);
disk(k*.581,.539,.73,.018,.394,ink);
part(new THREE.ConeGeometry(.229,.134,12),k*.581,.764,.73,1,1,1,gold);
for(const j of [-1,1])disk(k*.581+j*.169,.195,.793,.088,.143,red);
}
block(0,.917,.392,1.655,.036,.047,gold);
}else if(electric){
block(0,.809,.404,1.586,.213,.07,blue);
block(0,.861,.483,.428,.423,.103,blue);
profile([[.012,1.236],[-.144,1.035],[-.025,1.035],[-.088,.914],[.161,1.106],[.044,1.106],[.136,1.236]],.558,.042,gold);
for(const k of [-1,1])block(k*.482,.343,.441,.442,.336,.041,ink);
block(.472,1.105,-.396,.038,.21,.044,steel);
block(-.354,1.103,-.321,.456,.141,.457,steel);
}
});
// Only moving parts are separate meshes. Geometry is cached across placements.
if(factory){
moving('door',({block})=>{
block(0,-1,0,.729,1,.019,steel);
for(let j=1;j<9;j++)block(0,-.11*j,.013,.724,.021,.016,ink);
},.269,.681,.414,(m,t)=>m.scale.y=.057+.449*THREE.MathUtils.smoothstep(Math.cos(t*.68),-.8,.53));
for(let j=0;j<4;j++){
const puff=moving('steam',({part})=>part(new THREE.SphereGeometry(.5,10,7),0,0,0,1,1,1,white),.481,1.91,-.481,(m,t)=>{
const u=(t*.331+j*.25)%1;
m.position.set(.481+.26*u*u,1.914+u*.678,-.481);
m.scale.setScalar(.127+u*.284);
m.material.opacity=.77*Math.sin(u*Math.PI);
});
puff.material.transparent=true;puff.material.depthWrite=false;puff.castShadow=false;
}
}else if(tech){
pulse('core',({part,block})=>{
part(new THREE.CylinderGeometry(.112,.112,.544,16),0,1.272,-.189,1,1,1,cyan);
for(const k of [-1,1])for(let i=0;i<4;i++)block(k*.683,.241+i*.119,.308,.159,.038,.025,cyan);
},cyan,3);
moving('rings',({part})=>{
for(const y of [-.129,.129])part(new THREE.TorusGeometry(.211,.016,6,24),0,y,0,1,1,1,cyan,Math.PI/2);
},0,1.269,-.189,(m,t)=>m.position.y=1.269+.091*Math.sin(t*2));
for(let j=0;j<3;j++)moving('parts',({block})=>{
block(0,0,0,.116,.099,.105,white);
block(0,.024,.055,.068,.046,.008,cyan);
},0,.346,.549,(m,t)=>{
const u=(t*.236+j/3)%1;
m.position.x=-.415+.549*u;
m.scale.setScalar(Math.min(1,u*11,(1-u)*11));
});
moving('robot',({block,part,cube})=>{
part(cube,-.056,.109,0,.077,.26,.082,gold,0,.474);
part(cube,-.216,.203,0,.251,.072,.078,gold,0,.16);
for(const [x,y] of [[0,0],[-.116,.222],[-.329,.183]])part(new THREE.CylinderGeometry(.049,.049,.102,12),x,y,0,1,1,1,orange,Math.PI/2);
for(const k of [-1,1])part(cube,-.329+k*.042,.126,0,.021,.083,.024,steel,0,k*.31);
},.346,.329,.55,(m,t)=>m.rotation.z=-.136+.172*Math.sin(t*4.448));
}else if(shop){
moving('hammer',({block})=>{
block(0,0,0,.034,.245,.031,wood);
block(0,.215,0,.146,.055,.062,steel);
},.175,.439,.681,(m,t)=>m.rotation.z=.83+.764*Math.sin(t*5));
}else if(hardware){
pulse('lamps',({block})=>{
for(const x of [-.591,0,.591])block(x,.796,.523,.175,.036,.033,cream);
},gold,2.1);
}else if(farm){
moving('vane',({part,ball,block,cube})=>{
block(0,0,0,.019,.137,.018,gold);
part(ball,0,.141,0,.169,.091,.054,gold);
part(ball,.065,.191,0,.072,.068,.061,gold);
part(cube,-.081,.176,0,.052,.098,.035,gold,0,.646);
block(.098,.182,0,.045,.017,.024,orange);
},0,1.826,-.392,(m,t)=>m.rotation.y=t*.85);
}else if(furniture){
pulse('standing-lamp',({part})=>part(new THREE.CylinderGeometry(.065,.116,.128,10),.667,.594,.565,1,1,1,cream),gold,1.79);
}else if(garden){
for(const k of [-1,1])moving('basket',({block,part,bush})=>{
block(0,-.238,0,.013,.239,.013,ink);
part(new THREE.CylinderGeometry(.093,.062,.113,9),0,-.277,0,1,1,1,wood);
bush(0,-.276,0,.166,green);
for(let j=-1;j<=1;j++)bush(j*.052,-.234,.061,.066,pink);
},k*.49,1.071,.595,(m,t)=>m.rotation.z=.203*Math.sin(t*2+k));
}else if(donut){
moving('icing',({part,cube})=>{
part(new THREE.TorusGeometry(.342,.161,11,32),0,0,0,1,1,1,oak);
part(new THREE.TorusGeometry(.342,.153,11,32),0,0,.062,1,1,1,pink);
for(let j=0;j<22;j++){
const a=j*Math.PI/11,r=.342+.055*Math.sin(j*5);
part(cube,r*Math.cos(a),r*Math.sin(a),.211,.064,.023,.029,[cream,gold,violet,cyan][j%4],0,a*4.6);
}
},0,1.594,-.153,(m,t)=>{m.rotation.x=-.32;m.rotation.z=t*.354});
}else if(fashion){
for(let j=0;j<4;j++)moving('dress'+j,({block,part,ball})=>{
block(0,0,0,.019,.423,.019,gold);
const c=[gold,sky,pink,0x52c787][j];
part(new THREE.CylinderGeometry(.038,.102,.161,9),0,.154,0,1,1,.73,c);
part(ball,0,.298,0,.151,.198,.097,c);
},[-.623,-.352,.352,.623][j],.195,.541,(m,t)=>m.rotation.y=.86*Math.sin(t*1.48+j));
}else if(burger){
moving('sign',({part,ball})=>{
for(const [y,r,h,c] of [[.063,.424,.126,oak],[.176,.432,.113,0x743b22],[.246,.454,.044,lime],[.305,.422,.072,red]])part(new THREE.CylinderGeometry(r,r,h,24),0,y,0,1,1,1,c);
part(new THREE.BoxGeometry(.681,.037,.681).rotateY(.53),0,.219,0,1,1,1,gold);
part(new THREE.SphereGeometry(.436,24,10,0,Math.PI*2,0,Math.PI/2),0,.339,0,1,.577,1,0xf29b38);
for(let j=0;j<15;j++){
const r=.15+.175*(j%3)/2;
part(ball,r*Math.cos(j*2.4),.339+.252*Math.sqrt(1-(r/.436)**2),r*Math.sin(j*2.4),.052,.019,.024,cream);
}
},0,1.109,-.179,(m,t)=>m.rotation.y=t*.562);
}else if(electric){
moving('dish',({part,block})=>{
part(new THREE.CylinderGeometry(.216,.068,.117,20),0,.067,0,1,1,1,steel,.872);
block(0,.109,.083,.019,.119,.027,ink);
},.472,1.313,-.396,(m,t)=>m.rotation.y=1.125*Math.sin(.79*t));
for(const k of [-1,1])moving('display',({block})=>block(0,0,0,.391,.273,.021,white),k*.482,.375,.476,(m,t)=>m.material.color.setHSL((t*.119+k*.23+1)%1,.82,.553));
}
group.tickFacility=t=>{for(const animate of actions)animate(t+phase)};
group.tickFacility(0);
return group;
}

// Eco tower: shared geometry per level, front lobby along +Z.
function makeEcoTower(level,seed){
const group=new THREE.Group(),site=new THREE.Group(),unit=3*CELL_SPACING*.48;
group.add(site);
site.scale.set(unit/1.3,unit,unit/1.3);
const phase=seededRandom(seed)()*9,steps=[],floors=[0,3,5,7,9,11][level];
const pitch=.365,top=.154+pitch*floors;
const ivory=0xfff5dc,wood=0xb7692d,glass=windowGlass(0x197777,0x4faaa6),frame=0x19444a,leaf=0x68a632,blue=0x244f98;
facilityPart(site,'eco-stage-'+level,({block,part,cube,tree,flowers,bush})=>{
const outline=new THREE.Shape();
outline.moveTo(-.5,-.5);outline.lineTo(.5,-.5);outline.lineTo(.5,.35);
outline.quadraticCurveTo(.5,.5,.345,.5);outline.lineTo(-.345,.5);
outline.quadraticCurveTo(-.5,.5,-.5,.35);outline.closePath();
const slab=new THREE.ExtrudeGeometry(outline,{depth:1,bevelEnabled:false,curveSegments:4}).rotateX(Math.PI/2);
block(0,0,0,2,.089,2,ivory);
block(0,.089,0,1.97,.035,1.97,leaf);
block(0,.124,.69,.476,.02,.604,ivory);
for(const k of [-1,1]){
tree(k*.85,.124,.574,.534);
flowers(k*.587,.126,.836,.497);
block(k*.252,.125,.558,.048,.334,.048,wood);
block(k*.091,.144,.456,.159,.308,.029,frame);
block(k*.091,.17,.479,.132,.249,.018,0xdda14a);
}
block(0,.454,.499,.596,.042,.302,wood);
block(0,.124,-.176,.446,top-.147,.996,level===5?0x16a3a2:glass);
for(let i=1;i<=floors;i++)block(0,.126+i*pitch,.326,.426,.019,.022,frame);
for(let j=-1;j<=1;j++)block(j*.104,.505,.331,.015,top-.516,.018,frame);
for(const k of [-1,1]){
const count=level===1?floors:floors-(k===1?1:0);
const x=k*(level===1?.406:.453),w=level===1?.688:.538;
for(let i=0;i<count;i++){
const y=.124+i*pitch;
const garden=(level===3&&k===1&&i===2)||(level===4&&i===(k===1?1:4))||(level===5&&k===1&&i===7);
const z=level===5?.514+.071*Math.sin(i*1.35+k):.501;
if(!garden){
block(x,y,-.153,w,pitch,1.075,glass);
for(let j=-1;j<=1;j++)block(x+j*w*.332,y,.394,.017,pitch,.019,frame);
for(let j=-2;j<=2;j++)block(x+k*w*.502,y,-.154+j*.203,.016,pitch,.022,frame);
block(x+k*.101,y+.098,.392,.075,.164,.012,(i+k)%3===0?0xffce77:0x42968c);
}else{
block(x,y,-.508,w,pitch,.359,wood);
if(level!==5){
tree(x,y+.029,.333,.396,level===3?0xff92ae:leaf);
flowers(x,y+.036,.421,.323);
}
}
if(i>0){
if(i%2===1&&!garden)flowers(x-k*.116,y+.035,z-.075,.212);
part(slab,x,y+.035,(z-.753)/2,w+.121,.053,z+.753,ivory);
block(x,y+.12,z-.021,w+.046,.012,.018,frame);
for(const sign of [-1,1])block(x+sign*w*.448,y+.03,z-.021,.012,.094,.012,frame);
if(!garden||level!==5)block(x+k*.143,y+.036,z-.049,.211,.068,.083,i%2?leaf:0x338236);
}
}
const roof=.154+count*pitch;
part(slab,x,roof,-.124,w+.121,.058,1.265,ivory);
block(x,roof,-.128,w+.049,.036,1.166,leaf);
if(count<floors&&level!==5)tree(x,roof+.037,-.264,.461);
for(const offset of [.166,.213])block(k*offset,.497,.398,.029,top-.497,.05,wood);
}
block(0,top-.052,-.168,.287,.061,1.118,ivory);
block(0,top+.009,-.168,.283,.026,1.08,leaf);
if(level===4){
block(0,.869,.409,.291,top-.869,.081,0x307938);
for(let j=0;j<22;j++)bush(.063*Math.sin(2*j),.858+j*.109,.473,.174,j%3?leaf:0x409443);
}
if(level===1||level===3){
const x=level===1?.379:-.292,w=level===1?.56:.868;
for(const k of [-1,1])block(x+k*w*.39,top,-.166,.032,.217,.039,frame);
part(cube,x,top+.209,-.166,w,.032,.598,ivory,.286);
for(let j=-1;j<=1;j++)for(const k of [-1,1])part(cube,x+j*w*.325,top+.232-k*.041,-.166+k*.139,w*.303,.016,.278,blue,.286);
}
if(level===2){
for(const k of [-1,1])for(const j of [-1,1])block(-.442+k*.273,top,-.134+j*.335,.037,.368,.037,wood);
for(let j=-3;j<=3;j++)block(-.442+j*.099,top+.362,-.134,.055,.038,.827,wood);
block(-.433,top+.049,-.211,.421,.089,.178,ivory);
}
if(level===5){
const drum=new THREE.CylinderGeometry(.5,.5,1,40);
part(drum,0,top+.047,-.095,1.453,.086,1.453,ivory);
part(drum,0,top+.093,-.095,1.343,.033,1.343,leaf);
for(let j=0;j<8;j++){
const a=(j+.5)*Math.PI/4;
block(.673*Math.cos(a),top+.073,-.095+.673*Math.sin(a),.028,.616,.028,wood);
}
part(new THREE.RingGeometry(.562,.808,48).rotateX(-Math.PI/2),0,top+.702,-.095,1,1,1,ivory);
for(const r of [.563,.806])part(new THREE.TorusGeometry(r,.022,6,48),0,top+.692,-.095,1,1,1,ivory,Math.PI/2);
for(let j=0;j<24;j++)part(new THREE.RingGeometry(.586,.779,3,1,j*Math.PI/12,.242).rotateX(-Math.PI/2),0,top+.71,-.095,1,1,1,blue);
block(.455,.124+7*pitch+.039,.284,.528,.047,.379,ivory);
}
});
if(level===4){
for(const k of [-1,1]){
const rotor=facilityPart(site,'eco-rotor',({part,block})=>{
block(0,0,0,.023,.635,.023,frame);
for(let j=0;j<3;j++){
const path=[];
for(let i=0;i<=10;i++){
const a=j*2*Math.PI/3+i*.247,r=.117*Math.sin(i*Math.PI/10);
path.push(new THREE.Vector3(r*Math.cos(a),.188+i*.044,r*Math.sin(a)));
}
part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),12,.029,5,false),0,0,0,1,1,1,ivory);
}
});
rotor.position.set(k*.447,top-(k>0?pitch:0),-.202);
steps.push(t=>rotor.rotation.y=t*2.14+k);
}
}else{
const crown=facilityPart(site,'eco-tree',({tree,bush})=>{
tree(0,0,0,1);
if(level===5)for(let j=0;j<7;j++)bush(.223*Math.cos(j*.898),.292,.223*Math.sin(j*.898),.379,j%2?leaf:0x488336);
});
const size=level===5?1.045:.61;
crown.scale.setScalar(size);
crown.position.set(level===1?-.385:level===5?0:.439,top+(level===5?.104:level===1?.036:-pitch+.036),level===5?-.095:level===1?-.118:.211);
steps.push(t=>crown.rotation.z=.054*Math.sin(t*1.65));
}
if(level===5){
const water=facilityPart(site,'eco-pool',({block})=>block(0,0,0,.484,.016,.34,0x37d7ed));
water.position.set(.455,.124+7*pitch+.086,.284);
water.material.emissive.setHex(0x11bde9);
steps.push(t=>{water.material.emissiveIntensity=.289+.225*Math.sin(t*2);water.scale.y=1+.36*Math.cos(t*2)});
}
group.tickFacility=t=>{for(const step of steps)step(t+phase)};
group.tickFacility(0);
return group;
}

// Local +Z is the entrance. Batch static geometry and lit rooms by level.
function makeMegaTower(level,seed){
const group=new THREE.Group(),site=new THREE.Group(),unit=3*CELL_SPACING*.48;
site.scale.set(unit/1.3,unit,unit/1.3);
group.add(site);
const key='mega-'+level,phase=seededRandom(seed)()*15;
const white=0xf3f5ff,gold=0xf6af32,cyan=0x56dfff,navy=0x142b59,glass=windowGlass(0x235593,0x346c9c),steel=0x879fbd;
const pitch=.243,base=.14,top=n=>base+n*pitch;
const heights=[[0],[4],[7,8],[11,11],[13,15],[17,17]][level];
const wings=heights.map((n,i)=>({n,k:heights.length===1?0:i?1:-1}));
function floorPlan(k,i){
const inset=level===5?Math.max(0,i-13)*.041:0;
return {x:k*(level===2?.463:.548),w:k===0?1.315:level===2?.656:.553-inset,d:.931-inset};
}
function rooms(draw){
for(const {k,n} of wings)for(let i=0;i<n;i++){
const {x,w,d}=floorPlan(k,i),count=k?5:10;
for(let j=0;j<count;j++)draw(x+w*((j+.5)/count-.5),top(i)+.053,d/2-.159,w/count,i,j,k);
}
}
const deck=top(16);
facilityPart(site,key,({block,part,cube,tree,flowers})=>{
function bar(x1,y1,x2,y2,z,w,c){
part(cube,(x1+x2)/2,(y1+y2)/2,z,w,Math.hypot(x2-x1,y2-y1)+.016,.046,c,0,-Math.atan2(x2-x1,y2-y1));
}
block(0,0,0,2,.091,2,steel);
block(0,.091,0,1.966,.042,1.965,0x73a445);
block(0,.132,.625,.617,.017,.736,0xe4dbc9);
block(0,base,-.091,.761,.395,1.038,glass);
block(0,.535,-.091,.789,.042,1.055,white);
block(0,.149,.472,.481,.344,.143,gold);
block(0,.159,.549,.399,.319,.022,0xffda7b);
block(0,.156,.566,.016,.329,.018,navy);
for(const k of [-1,1])block(k*.131,.155,.564,.014,.322,.018,navy);
block(0,.472,.512,.718,.052,.397,gold);
block(0,.524,.512,.731,.027,.401,cyan);
for(const k of [-1,1]){
block(k*.282,.145,.636,.038,.347,.038,gold);
tree(k*.593,.133,.631,.471,0xff99bc);
tree(k*.861,.133,.412,.447);
flowers(k*.629,.137,.875,.544);
block(k*.36,.133,.893,.033,.121,.033,gold);
}
for(const {k,n} of wings){
const roof=top(n);
for(let i=0;i<n;i++){
const {x,w,d}=floorPlan(k,i);
block(x,top(i),-.161,w,pitch,d,glass);
block(x,top(i),-.161,w+.037,.036,d+.044,navy);
block(x,top(i)+.031,-.161,w+.042,.009,d+.046,steel);
for(const side of [-1,1]){
for(let j=-2;j<=2;j++)block(x+side*w/2,top(i),-.161+j*d*.19,.013,pitch,.014,navy);
if((i+side+k+7)%4===0)block(x+side*w*.503,top(i)+.059,-.161,.012,.137,d*.16,0xffce72);
}
}
const {x,w,d}=floorPlan(k,n-1);
block(x,roof,-.161,w+.051,.053,d+.049,white);
if(!k){
block(0,roof+.052,-.223,.467,.152,.452,steel);
block(0,roof+.204,-.223,.497,.022,.484,navy);
for(const sign of [-1,1]){
block(sign*.601,base,.349,.094,roof,.086,white);
flowers(sign*.485,roof+.051,.113,.212);
}
}else if(level<=3){
const fx=x+k*.207;
block(fx,base,.342,.084,roof+.083,.069,white);
block(fx,base,.384,.016,roof+.107,.018,cyan);
block(x-k*.197,roof,.202,.029,.196,.036,gold);
block(x,roof+.199,-.056,w,.038,.852,white);
block(x,roof+.185,-.056,w-.053,.015,.812,gold);
tree(x-k*.095,roof+.051,-.12,.244);
}else{
const mid=level===5?.328:.392;
const high=roof-.387;
for(const [a,b,c,e] of [[.755,base,mid,1.43],[mid,1.43,mid,high],[mid,high,.774,roof+.196]]){
bar(k*a,b,k*c,e,.359,.084,white);
bar(k*a,b,k*c,e,.388,.018,cyan);
}
if(level===4&&k<0){
tree(x,roof+.054,-.549,.241);
block(x,roof+.054,-.161,w-.046,.029,.829,cyan);
}else{
block(x,roof+.054,-.181,w*.789,.144,.566,glass);
bar(k*.367,roof+.094,k*.764,roof+.426,.155,.061,white);
bar(k*.737,roof,k*.737,roof+.39,.155,.032,gold);
}
}
}
rooms((x,y,z,w)=>block(x-w/2,y-.012,z,.012,.208,.017,navy));
if(level===2){
block(0,.572,-.116,.226,top(7)-.573,.317,0x198ca9);
for(const k of [-1,1])block(k*.111,.572,.078,.026,top(7)-.573,.053,cyan);
}
for(const floor of level===3?[8]:level===4?[7,11]:[]){
const y=top(floor);
block(0,y,-.083,.585,.201,.322,0x65c4df);
for(const h of [0,.19])block(0,y+h,-.083,.623,.027,.364,navy);
for(let j=0;j<4;j++)part(cube,(j-1.5)*.143,y+.102,.106,.018,.219,.024,steel,0,j%2?.632:-.632);
}
if(level===5){
const drum=new THREE.CylinderGeometry(.5,.5,1,40);
part(drum,0,deck,-.076,1.431,.375,1.066,glass);
for(const h of [-.205,.205]){
part(drum,0,deck+h,-.076,1.478,.047,1.112,gold);
part(drum,0,deck+h*1.18,-.076,1.447,.032,1.103,white);
}
for(let j=0;j<28;j++){
const a=j*Math.PI/14;
block(.712*Math.cos(a),deck-.194,-.076+.531*Math.sin(a),.021,.389,.021,navy);
}
part(new THREE.TorusGeometry(.289,.021,6,32),0,deck-.271,-.076,1,1,1,gold,Math.PI/2);
part(new THREE.ConeGeometry(.24,.706,8),0,deck+.603,-.076,1,1,1,cyan);
for(const k of [-1,1])bar(k*.177,deck+.256,0,deck+.931,.035,.021,gold);
block(0,deck+.917,-.076,.021,.212,.021,gold);
}
});
const lamps=[0,1].map(index=>{
const m=facilityPart(site,key+'-lights-'+index,({block})=>{
if(level===5){
for(let j=index;j<14;j+=2){
const a=(j+.5)*Math.PI/14;
block(.716*Math.cos(a),deck-.09,-.076+.537*Math.sin(a),.038,.16,.031,0xffd68c);
}
}
rooms((x,y,z,w,i,j,k)=>{
if((i*i*7+i*3+j*5+i*j+k*3+17)%17<5&&(i+j)%2===index)block(x,y,z+.007,w-.022,.152,.013,0xffcd71);
});
});
m.material.emissive.setHex(0xffa237);
return m;
});
let lift,beacon;
if(level===2){
lift=facilityPart(site,'mega-lift',({block})=>{
block(0,0,0,.171,.192,.151,gold);
block(0,.039,.077,.148,.118,.014,cyan);
});
lift.position.z=.12;
}
if(level===5){
beacon=facilityPart(site,'mega-beacon',({part,ball})=>part(ball,0,0,0,.046,.046,.046,0xff3423));
beacon.position.set(0,deck+1.136,-.076);
beacon.material.emissive.setHex(0xff1209);
}
group.tickFacility=time=>{
const t=time+phase;
lamps[0].material.emissiveIntensity=.55+.47*Math.sin(t*.86);
lamps[1].material.emissiveIntensity=.54+.46*Math.cos(t*.73);
if(lift)lift.position.y=.59+.519*(1-Math.cos(t*.87));
if(beacon)beacon.material.emissiveIntensity=.16+2*Math.pow(.5+.5*Math.sin(t*4),8);
};
group.tickFacility(0);
return group;
}

function makeBuilding(id,seed,upgradeLevel=1,designId=null,pattern=null){
const leisureSite=TownLeisure.byId.get(id);
if(leisureSite)return TownLeisure.model(leisureSite,seed,CELL_SPACING,{modelLights,windowGlass,lampLight});
if(PRODUCTION_FACILITIES.has(id))return makeIndustry(roadFacingBuildings.get(id),seed);
if(civicIds.has(id))return makeCivic(roadFacingBuildings.get(id),seed);
const g=new THREE.Group();
const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.78});
function box(w,h,d,c,y,x=0,z=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m}
if(upgradeLevel===0&&RESIDENTIAL_LEVELS[id]){
const plot=BUILDINGS.find(b=>b.id===id);
g.scale.set(plot.cols/2,1,plot.rows/2);
box(1.04,.08,1.04,0xb38a57,.04);
box(.74,.045,.74,0xbcb2a3,.095);
for(const x of [-.46,.46])for(const z of [-.46,.46]){
box(.06,.25,.06,0xf2bd47,.165,x,z);
box(.065,.055,.065,0x514334,.21,x,z);
}
box(.32,.16,.055,0xe8ac2d,.19,0,.47);
box(.32,.03,.06,0x554334,.19,0,.47);
return g;
}
if(roadFacingBuildings.get(id)?.garbageCapacity)return makeWasteFacility(roadFacingBuildings.get(id),seed);
if(roadFacingBuildings.get(id)?.sewageCapacity)return makeSewer(roadFacingBuildings.get(id),seed);
if(roadFacingBuildings.get(id)?.waterCapacity)return makeWaterworks(roadFacingBuildings.get(id),seed);
if(roadFacingBuildings.get(id)?.fireCapacity)return makeFireStation(roadFacingBuildings.get(id),seed);
if(roadFacingBuildings.get(id)?.policeCapacity)return makePolice(roadFacingBuildings.get(id),seed);
if(roadFacingBuildings.get(id)?.healthCapacity)return makeMedical(roadFacingBuildings.get(id),seed);
if(roadFacingBuildings.get(id)?.powerCapacity)return makePlant(roadFacingBuildings.get(id),seed);
if(id==='mega_tower'||id==='eco_tower'){
  const catalog=homeCatalog(id),design=catalog.byId.get(designId);
  if(!design)return id==='mega_tower'?makeMegaTower(upgradeLevel,seed):makeEcoTower(upgradeLevel,seed);
  return catalog.model(design,upgradeLevel,seededRandom(seed)()*Math.PI*2,3*CELL_SPACING*.48,facilityPart);
}
if(roadFacingBuildings.has(id)){
g.add(makeHomeModel(id,upgradeLevel,seed,designId,pattern));
return g;
}
return g;
}
function isRoad(i){return !!state.grid[i]&&state.grid[i].id==='road'}
// The north arm joins the highway. Building access still reads only the real grid.
function displayRoadMask(i,grid){
const mask=TownRoads.mask(grid,i,MAP_COLS);
return grid===state.grid&&state.entrance?.anchor===i?mask|4:mask;
}
function makeRoad(i,grid=state.grid){
return TownRoads.model(grid[i].roadStyle,displayRoadMask(i,grid),CELL_SPACING,modelParts);
}
function forEachCoverageCell(anchor,b,visit){
const centerRow=Math.floor(anchor/MAP_COLS)+(b.rows-1)/2;
const centerCol=anchor%MAP_COLS+(b.cols-1)/2;
const radius=b.coverage;
for(let row=Math.max(0,Math.ceil(centerRow-radius));row<=Math.min(MAP_ROWS-1,Math.floor(centerRow+radius));row++){
for(let col=Math.max(0,Math.ceil(centerCol-radius));col<=Math.min(MAP_COLS-1,Math.floor(centerCol+radius));col++){
if(Math.hypot(row-centerRow,col-centerCol)<=radius)visit(row,col);
}
}
}
function calculateCoverage(type,onlyAnchor=null){
const ranks=Array(TOTAL).fill(0);
function addFacility(item,anchor){
if(!item||item.id==='occupied')return;
const facility=BUILDINGS.find(b=>b.id===item.id&&b.coverage&&b.coverageType===type);
if(!facility)return;
forEachCoverageCell(anchor,facility,(row,col)=>{
const index=row*MAP_COLS+col;
ranks[index]=Math.max(ranks[index],facility.coverageRank);
});
}
if(onlyAnchor===null)state.grid.forEach(addFacility);
else addFacility(state.grid[onlyAnchor],onlyAnchor);
return ranks;
}
function calculateDemandSupply(capacityKey,coverageType){
return allocateSupply(collectSupply(capacityKey),coverageType);
}
function collectSupply(capacityKey){
const facilities=[],homes=[];
state.grid.forEach((item,anchor)=>{
if(!item||item.id==='occupied')return;
const building=BUILDINGS.find(b=>b.id===item.id);if(!building)return;
const row=Math.floor(anchor/MAP_COLS),col=anchor%MAP_COLS,centerRow=row+(building.rows-1)/2,centerCol=col+(building.cols-1)/2;
if(building[capacityKey]){
const capacity=infrastructureCapacity(building,capacityKey,infrastructureLevel(item));
facilities.push({anchor,row:centerRow,col:centerCol,capacity,coverage:building.coverage||null,coverageType:building.coverageType||null});
}
if(building.serviceDemand){
const demand=residentialStats(item,building).serviceDemand;
if(demand>0)homes.push({anchor,row:centerRow,col:centerCol,demand});
}
});
return {facilities,homes};
}
function createSupplyPreview(site,source=null){
  const key=infrastructureCapacityKey(site);
  const supply=collectSupply(key);
  const level=source===null?1:infrastructureLevel(state.grid[source]);
  const capacity=infrastructureCapacity(site,key,level);
  if(source===null){
    // A new facility has no grid anchor. Store only its center offset until placement.
    supply.facilities.push({anchor:null,row:(site.rows-1)/2,col:(site.cols-1)/2,
      capacity,coverage:site.coverage,coverageType:site.coverageType});
  }
  return {site,source,supply,capacity};
}
function allocateSupply(snapshot,coverageType,source=null,destination=null){
const {homes}=snapshot;
// Keep the source ID for the legend, but break distance ties in the new grid order.
const facilities=snapshot.facilities.map(f=>{
  const point={...f,remaining:f.capacity,order:f.anchor};
  if(destination!==null&&f.anchor===source){
    const origin=source??0;
    point.row+=Math.floor(destination/MAP_COLS)-Math.floor(origin/MAP_COLS);
    point.col+=destination%MAP_COLS-origin%MAP_COLS;
    point.order=destination;
  }
  return point;
});
const capacity=facilities.reduce((sum,facility)=>sum+facility.capacity,0);
const totalDemand=homes.reduce((sum,home)=>sum+home.demand,0);
const orderedHomes=homes.map(home=>{
const candidates=facilities.map(facility=>({distance:Math.hypot(home.row-facility.row,home.col-facility.col),facility}))
.filter(candidate=>!coverageType||(candidate.facility.coverageType===coverageType&&candidate.distance<=candidate.facility.coverage))
.sort((a,b)=>a.distance-b.distance||a.facility.order-b.facility.order);
return {...home,candidates,nearestDistance:candidates.length?candidates[0].distance:Infinity};
}).sort((a,b)=>a.nearestDistance-b.nearestDistance||a.anchor-b.anchor);
const servedAnchors=new Set(),servedBySelected=new Set();let servedDemand=0;
orderedHomes.forEach(home=>{
for(const candidate of home.candidates){
const facility=candidate.facility;
if(facility.remaining>=home.demand){
if(facility.anchor===source)servedBySelected.add(home.anchor);
facility.remaining-=home.demand;servedAnchors.add(home.anchor);servedDemand+=home.demand;break;
}
}
});
return {servedDemand,totalDemand,capacity,servedAnchors,servedBySelected,servedHomes:servedAnchors.size,totalHomes:homes.length,homes};
}
function calculateWaterSupply(){return calculateDemandSupply('waterCapacity',null)}
function calculatePowerSupply(){return calculateDemandSupply('powerCapacity',null)}
function calculateGarbageSupply(){return calculateDemandSupply('garbageCapacity',null)}
function calculateSewageSupply(){return calculateDemandSupply('sewageCapacity',null)}
function calculatePoliceSupply(){return calculateDemandSupply('policeCapacity','police')}
function calculateHealthSupply(){return calculateDemandSupply('healthCapacity','health')}
function calculateFireSupply(){return calculateDemandSupply('fireCapacity','fire')}
function calculateResidentSatisfaction(supplies){
const definitions=[
{key:'water',name:'水道',points:25,emoji:'💧'},
{key:'power',name:'電気',points:22,emoji:'⚡'},
{key:'police',name:'治安',points:16,emoji:'🛡️'},
{key:'sewage',name:'下水',points:13,emoji:'🚰'},
{key:'health',name:'医療',points:11,emoji:'🏥'},
{key:'fire',name:'消防',points:8,emoji:'🚒'},
{key:'garbage',name:'ゴミ処理',points:5,emoji:'🗑️'}
];
const totalDemand=supplies.water.totalDemand;
const rows=definitions.map(definition=>{
const {servedDemand}=supplies[definition.key];
const unlockLevel=infrastructureUnlockLevel(definition.key+'Capacity');
const unlocked=state.level>=unlockLevel;
const rate=totalDemand===0?1:Math.max(0,Math.min(1,servedDemand/totalDemand));
return {...definition,servedDemand,rate,unlockLevel,unlocked,score:unlocked?Math.round(definition.points*rate):definition.points};
});
return {score:rows.reduce((sum,row)=>sum+row.score,0),totalDemand,rows};
}
function updateSatisfactionDisplay(result){
const section=document.getElementById('residentSatisfactionSection');
const hud=document.getElementById('satisfactionHud');
if(hud)hud.textContent=result.score;
const badge=document.getElementById('bonusHud');
badge.hidden=!leisure.total;
badge.textContent='＋'+bonusNumber(leisure.total)+'点';
document.getElementById('bonusTotal').textContent=badge.textContent;
document.getElementById('bonusPark').textContent='＋'+bonusNumber(leisure.park);
document.getElementById('bonusEntertainment').textContent='＋'+bonusNumber(leisure.entertainment);
document.getElementById('bonusTaxRate').textContent=taxBoostLabel();
document.getElementById('bonusHomes').textContent=leisure.byHome.size
  ?'効果を受けている住宅 '+leisure.covered+' / '+leisure.byHome.size+'軒'
  :'住宅を完成させると、範囲内の施設の効果がつくよ。';
const total=document.getElementById('satisfactionTotal');
if(total)total.textContent=result.score;
const note=document.getElementById('satisfactionNote');
if(note)note.textContent=(result.totalDemand===0?'住宅がないときの満足度は100%だよ。':'内訳の数値は供給済み / 総需要。合計には項目ごとの配点を使っているよ。')+' 未解放のインフラは減点されないよ。';
result.rows.forEach(row=>{
const element=section.querySelector('.satisfaction-row[data-satisfaction="'+row.key+'"]');
if(!element)return;
const value=element.querySelector('.satisfaction-value');
const quantity=element.querySelector('.satisfaction-quantity');
const fill=element.querySelector('.satisfaction-fill');
const percent=row.rate*100;
element.classList.toggle('is-locked',!row.unlocked);
if(value)value.textContent=row.unlocked?Math.round(percent)+'%':'🔒 未解放';
if(quantity)quantity.textContent=row.unlocked?row.servedDemand+' / '+result.totalDemand:'Lv.'+row.unlockLevel;
if(fill)fill.style.width=row.unlocked?percent+'%':'0%';
});
if(document.getElementById('satisfactionDialog').open)renderSatisfactionDetails();
}
// 常時表示HUDと詳細ダイアログで同じ人口進捗を使用する。
function levelProgressData(){
const startPopulation=levelThreshold(state.level,state.populationCurveStart);
const required=populationForNextLevel(state.level,state.populationCurveStart);
const targetPopulation=startPopulation+required;
const progress=Math.max(0,Math.min(required,state.population-startPopulation));
const remaining=Math.max(0,targetPopulation-state.population);
return {targetPopulation,required,progress,remaining};
}
function updateLevelProgressDisplay(){
const fixed=developerResourcesEnabled();
document.getElementById('level').textContent=state.level;
for(const id of ['levelHudMeter','levelProgressMeter'])document.getElementById(id).hidden=fixed;
if(fixed){
document.getElementById('levelHudRemaining').textContent='固定';
document.getElementById('openLevelProgress').setAttribute('aria-label','開発者モード：街 Lv.'+state.level+' 固定');
document.getElementById('levelProgressSummary').textContent='開発者モード：街 Lv.'+state.level+' 固定';
document.getElementById('levelProgressPopulation').textContent='現在の人口 '+state.population+'人（人口は変更しないよ）';
if(document.getElementById('levelProgressDialog').open)renderNextLevelUnlocks();
return;
}
const {targetPopulation,required,progress,remaining}=levelProgressData();
document.getElementById('levelHudRemaining').textContent='あと'+remaining+'人';
document.getElementById('openLevelProgress').setAttribute('aria-label','街 Lv.'+state.level+'、次のレベルまであと'+remaining+'人（'+progress+'／'+required+'人）');
document.getElementById('levelProgressSummary').textContent='Lv.'+(state.level+1)+' まであと '+remaining+' 人';
document.getElementById('levelProgressPopulation').textContent='現在の人口 '+state.population+'人 ／ 必要な人口 '+targetPopulation+'人';
for(const id of ['levelHudMeter','levelProgressMeter']){
const meter=document.getElementById(id);
meter.max=required;meter.value=progress;
}
if(document.getElementById('levelProgressDialog').open)renderNextLevelUnlocks();
}
// 解放予定は実際の建築メニューと既存の解放条件から生成する。表示専用でゲーム判定は変えない。
function costMaterialUnlockLevel(cost){
return Math.max(1,...Object.entries(cost).filter(([key,amount])=>key!=='coin'&&amount>0).map(([key])=>key==='park_coin'?exchangeLevel('park'):MATERIALS[key]?.level??Infinity));
}
function featureUnlocks(){
return [
{level:requiredConstructionLevel(TRADE_CENTER),id:'park_medal_exchange',emoji:'🌳',name:'公園用メダルの交換',detail:'貿易センター'},
{level:TRADE_EXCHANGE.landLevel,id:'land_expansion',emoji:'🗺️',name:'土地拡張',detail:'拡張アイテムの交換も開始'},
{level:RESIDENTIAL_LEVELS.future_home[0].playerLevel,id:'future_exchange',emoji:'🔷',name:'未来型住宅用の交換',detail:'貿易センター'},
{level:HIGH_TECH_EXCHANGE_LEVEL,id:'high_tech_exchange',emoji:'🏭',name:'ハイテク建材を素材で交換',detail:'ハイテク工場'}
];
}
function highestUnlockLevel(){
return Math.max(...Object.keys(PRODUCTION_CATALOG).map(materialUnlockLevel),...BUILDINGS.map(requiredConstructionLevel),
...Object.values(RESIDENTIAL_LEVELS).flat().map(step=>step.playerLevel),...featureUnlocks().map(x=>x.level));
}
function getLevelUnlocks(level){
const materials=Object.entries(PRODUCTION_CATALOG).filter(([id])=>materialUnlockLevel(id)===level).map(([id,m])=>{
const facility=BUILDINGS.find(b=>b.id===m.facility);
return {id,emoji:m.emoji,name:m.name,detail:facility?'生産施設：'+facility.name:''};
});
const buildings=[];
const upgrades=[];
BUILDING_CATEGORIES.forEach(group=>group.ids.forEach(id=>{
const b=BUILDINGS.find(building=>building.id===id);
if(!b)return;
const requiredLevel=requiredConstructionLevel(b),materialLevel=costMaterialUnlockLevel(constructionCost(b));
if(Math.max(requiredLevel,materialLevel)===level){
buildings.push({id,emoji:b.emoji,name:b.name,detail:group.name+(materialLevel>requiredLevel?'・建材の解放により建築可能':'')});
}
(RESIDENTIAL_LEVELS[id]||[]).slice(1).forEach((next,index)=>{
if(next.playerLevel===level){
upgrades.push({id:id+':'+(index+2),emoji:b.emoji,name:b.name+' Lv.'+(index+2),detail:'アップグレード可能'});
}
});
}));
return [{name:'素材・商品',items:materials},{name:'建物・インフラ施設',items:buildings},{name:'住宅アップグレード',items:upgrades},
{name:'機能',items:featureUnlocks().filter(feature=>feature.level===level)}].filter(group=>group.items.length);
}
function renderNextLevelUnlocks(){
const next=state.level+1,groups=getLevelUnlocks(next);
document.getElementById('nextLevelUnlockTitle').textContent='🔓 Lv.'+next+' で解放されるもの';
const root=document.getElementById('nextLevelUnlockList');root.replaceChildren();
if(developerResourcesEnabled()){
document.getElementById('nextLevelUnlockTitle').textContent='🔓 開発者モードの解放';
const note=document.createElement('p');note.className='sub';note.textContent='街Lv.'+state.level+'までのレベル条件を満たしている扱いだよ。';root.appendChild(note);return;
}
if(!groups.length){
const empty=document.createElement('p');empty.className='sub next-unlock-empty';empty.textContent='このレベルで新しく解放されるものはないよ。';root.appendChild(empty);return;
}
appendUnlockGroups(root,groups);
}
function appendUnlockGroups(root,groups){
groups.forEach(group=>{
const section=document.createElement('div');section.className='next-unlock-group';
const heading=document.createElement('h4');heading.textContent=group.name;
const list=document.createElement('ul');list.className='next-unlock-items';
group.items.forEach(item=>{
const row=document.createElement('li');row.className='next-unlock-item';
const icon=document.createElement('span');icon.className='next-unlock-icon';icon.textContent=item.emoji;icon.setAttribute('aria-hidden','true');
const info=document.createElement('span');info.className='next-unlock-info';
const name=document.createElement('strong');name.textContent=item.name;
const detail=document.createElement('small');detail.textContent=item.detail;info.append(name,detail);row.append(icon,info);list.appendChild(row);
});
section.append(heading,list);root.appendChild(section);
});
}
function openLevelProgress(){
updateLevelProgressDisplay();
renderNextLevelUnlocks();
document.getElementById('levelProgressDialog').showModal();
}
function renderSatisfactionDetails(){
const details=document.getElementById('residentSatisfactionSection').cloneNode(true);
details.removeAttribute('id');
details.hidden=false;
details.querySelector('h2').remove();
details.querySelectorAll('[id]').forEach(element=>element.removeAttribute('id'));
document.getElementById('satisfactionDialogDetails').replaceChildren(details);
}
function openSatisfactionDetails(){
renderSatisfactionDetails();
document.getElementById('satisfactionDialog').showModal();
}
function refreshGarbageIndicators(){
if(garbageIndicatorsGroup&&scene)scene.remove(garbageIndicatorsGroup);
garbageIndicatorsGroup=null;
}
function refreshSewageIndicators(){
if(sewageIndicatorsGroup&&scene)scene.remove(sewageIndicatorsGroup);
sewageIndicatorsGroup=null;
}
function refreshPowerIndicators(){
if(powerIndicatorsGroup&&scene)scene.remove(powerIndicatorsGroup);
powerIndicatorsGroup=null;
}
function refreshWaterIndicators(){
if(waterIndicatorsGroup&&scene)scene.remove(waterIndicatorsGroup);
waterIndicatorsGroup=null;
}
// Match the lime range overlay across all three services. Brighter ranks
// remain distinct from each other and from the housing supply colors.
let infrastructureCoverageMaterials=null;
function coverageMaterials(){
if(!infrastructureCoverageMaterials){
infrastructureCoverageMaterials=[null,
new THREE.MeshBasicMaterial({color:0xbde946,transparent:true,opacity:.46,depthWrite:false}),
new THREE.MeshBasicMaterial({color:0xd3f45c,transparent:true,opacity:.56,depthWrite:false}),
new THREE.MeshBasicMaterial({color:0xe6ff80,transparent:true,opacity:.66,depthWrite:false})];
}
return infrastructureCoverageMaterials;
}
let installedCoverageGeometry=null,categoryCoverageGeometry=null;
function refreshCoverageOverlay(previous,type,category,visible,height,renderOrder,onlyAnchor=null){
if(!scene||!tiles.length)return previous;
if(previous){
scene.remove(previous);
previous.children.forEach(mesh=>mesh.dispose());
}
const menu=document.getElementById('gameMenu');
const categoryOpen=menu.classList.contains('open')&&renderMenu.activeCategory===category;
if(!visible||(onlyAnchor===null&&!categoryOpen))return null;
const materials=coverageMaterials();
const cellsByRank=materials.map(()=>[]);
calculateCoverage(type,onlyAnchor).forEach((rank,index)=>{if(rank)cellsByRank[rank].push(index);});
// Keep the white ground visible under range guides in the category menu.
const geometry=categoryOpen&&onlyAnchor===null
  ? categoryCoverageGeometry??=new THREE.RingGeometry(CELL_SIZE*.59,CELL_SIZE*.68,4,1,Math.PI/4).rotateX(-Math.PI/2)
  : installedCoverageGeometry??=new THREE.PlaneGeometry(CELL_SIZE*.96,CELL_SIZE*.96).rotateX(-Math.PI/2);
const group=new THREE.Group(),matrix=new THREE.Matrix4();
for(let rank=1;rank<materials.length;rank++){
const cells=cellsByRank[rank];
if(!cells.length)continue;
const overlay=new THREE.InstancedMesh(geometry,materials[rank],cells.length);
overlay.frustumCulled=false;
overlay.renderOrder=renderOrder;
cells.forEach((index,i)=>{
const tile=tiles[index];
overlay.setMatrixAt(i,matrix.makeTranslation(tile.x,height,tile.z));
});
overlay.instanceMatrix.needsUpdate=true;
group.add(overlay);
}
scene.add(group);
return group;
}
function refreshPoliceCoverage(){
policeCoverageGroup=refreshCoverageOverlay(policeCoverageGroup,'police','警察',policeCoverageVisible,.073,2);
}
function refreshFireCoverage(){
fireCoverageGroup=refreshCoverageOverlay(fireCoverageGroup,'fire','消防',fireCoverageVisible,.081,3);
}
function refreshHealthCoverage(){
healthCoverageGroup=refreshCoverageOverlay(healthCoverageGroup,'health','医療',healthCoverageVisible,.078,3);
}

function setBuildingMoveTint(mesh,active){
if(!mesh)return;
mesh.traverse(obj=>{
if(!obj.material)return;
const mats=Array.isArray(obj.material)?obj.material:[obj.material];
mats.forEach(mat=>{
if(!mat.emissive)return;
if(active){
if(!mat.userData.moveTintOriginal){mat.userData.moveTintOriginal={color:mat.emissive.clone(),intensity:mat.emissiveIntensity};}
mat.emissive.setHex(0x087a24);mat.emissiveIntensity=Math.max(.65,mat.emissiveIntensity||0);
}else if(mat.userData.moveTintOriginal){
mat.emissive.copy(mat.userData.moveTintOriginal.color);mat.emissiveIntensity=mat.userData.moveTintOriginal.intensity;
delete mat.userData.moveTintOriginal;
}
});
});
}
function updateMoveHighlight(){
if(!moveFootprint)return;
moveFootprint.count=0;
meshes.forEach(mesh=>setBuildingMoveTint(mesh,false));
if(!Number.isInteger(state.moveSource))return;
const source=state.moveSource,item=state.grid[source],b=item&&BUILDINGS.find(x=>x.id===item.id);
if(!b)return;
const row=Math.floor(source/MAP_COLS),col=source%MAP_COLS;
const matrix=new THREE.Matrix4();
for(let dr=0;dr<b.rows;dr++)for(let dc=0;dc<b.cols;dc++){
const tile=tiles[(row+dr)*MAP_COLS+col+dc];
if(tile)moveFootprint.setMatrixAt(moveFootprint.count++,matrix.setPosition(tile));
}
moveFootprint.instanceMatrix.needsUpdate=true;
setBuildingMoveTint(meshes[source],true);
}

const suppliedColor=new THREE.Color(0x9acd32);
const unsuppliedColor=new THREE.Color(0xff3333);
const otherFacilityColor=new THREE.Color(0x2993ff);
function tintHome(mesh,color){
  if(!mesh||(mesh.userData.serviceTint??null)===color)return;
  mesh.userData.serviceTint=color;
  mesh.traverse(obj=>{
    if(!obj.material)return;
    const materials=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const material of materials){
      if(!material.color)continue;
      const original=material.userData.serviceStatusOriginalColor??=material.color.clone();
      material.color.copy(original);
      if(color)material.color.lerp(color,.72);
    }
  });
}
function tintLeisureHomes({applied,other}){
  // During a drag only visit completed homes, never rebuild the city's supply or tax.
  for(const anchor of leisure.byHome.keys()){
    tintHome(meshes[anchor],applied.has(anchor)?suppliedColor:other.has(anchor)?otherFacilityColor:unsuppliedColor);
  }
}
function refreshSupplyPreview(destination){
  const {source,site,supply,capacity}=supplyPreview;
  const {homes,servedAnchors,servedBySelected}=allocateSupply(supply,site.coverageType,source,destination);
  if(!renderMenu.activeCategory){
    for(const {anchor} of homes){
      tintHome(meshes[anchor],servedBySelected.has(anchor)?suppliedColor:servedAnchors.has(anchor)?otherFacilityColor:unsuppliedColor);
    }
  }
  const range=document.getElementById('placementRange');
  const line='半径'+site.coverage+'マス・供給能力 '+capacity+' ／ この施設から '+servedBySelected.size+'軒 ／ 全体 '+servedAnchors.size+' / '+homes.length+'軒';
  range.hidden=false;
  if(range.firstChild?.textContent!==line){
    range.textContent=line;
    range.appendChild(coverageLegend('この施設','他の施設','未供給'));
  }
}
function refreshLeisurePreview(anchor,site){
  const view=TownLeisure.coverageView(facilityMove?.byHome??leisure.byHome,site,MAP_COLS,{anchor,preview:!facilityMove});
  if(!renderMenu.activeCategory)tintLeisureHomes(view);
  const range=document.getElementById('placementRange');
  range.hidden=false;
  const line=leisureEffect(site)+(facilityMove?' ／ この施設が効く住宅 ':' ／ 効果が上がる住宅 ')+view.applied.size+'軒';
  if(range.firstChild?.textContent!==line){
    range.textContent=line;
    range.appendChild(facilityMove?coverageLegend('この施設','他の施設'):coverageLegend('効果アップ','適用済み'));
  }
}
function closeLeisureDetails(){
  if(inspectedLeisureAnchor===null)return;
  inspectedLeisureAnchor=null;
  document.getElementById('leisureDetails').hidden=true;
  refreshResidentialServiceStatus();
}
function showLeisureDetails(anchor,site){
  if(document.getElementById('gameMenu').classList.contains('open'))setMenuOpen(false);
  else setLearningMenuOpen(false);
  inspectedLeisureAnchor=anchor;
  const panel=document.getElementById('leisureDetails');
  document.getElementById('leisureTitle').textContent=site.emoji+' '+site.name+'　'+leisureEffect(site);
  const other=site.coverageType==='park'?'他の公園':'他の娯楽';
  document.getElementById('leisureKey').replaceChildren(coverageLegend('この施設',other));
  panel.hidden=false;
  refreshResidentialServiceStatus();
  document.getElementById('closeLeisureDetails').focus({preventScroll:true});
}
function refreshResidentialServiceStatus(){
const menu=document.getElementById('gameMenu');
let category=menu&&menu.classList.contains('open')?renderMenu.activeCategory:null;
categoryFocus?.select(category);
const group=TownLeisure.categories.find(c=>c.name===category);
const inspected=inspectedLeisureAnchor===null?null:TownLeisure.byId.get(state.grid[inspectedLeisureAnchor]?.id);
const preview=TownLeisure.byId.get(placementBuildingId);
// A menu category takes priority until returning to the active preview.
if(placementCoverage)placementCoverage.visible=!category||!(group||preview||facilityMove||supplyPreview);
if(group||inspected||leisureCoverageGroup){
  const type=(inspected||group)?.coverageType;
  const visible=Boolean(inspected||group&&!leisureRangesHidden.has(type));
  leisureCoverageGroup=refreshCoverageOverlay(leisureCoverageGroup,type,group?.name,visible,.078,3,inspectedLeisureAnchor);
}
if(group||inspected){
  const view=TownLeisure.coverageView(leisure.byHome,inspected||group,MAP_COLS,{anchor:inspectedLeisureAnchor});
  if(group)categoryFocus?.markHomes(view.applied);
  else tintLeisureHomes(view);
  if(inspected){
    document.getElementById('leisureCounts').textContent='範囲内の住宅 '+view.inside+'軒 ／ この施設が最高点の住宅 '+view.applied.size+'軒（同点含む）';
  }else{
    const summary=document.getElementById('leisureCoverageSummary');
    if(summary)summary.textContent='適用中の住宅 '+view.applied.size+' / '+leisure.byHome.size+'軒';
  }
  return;
}
if(!category&&supplyPreview&&Number.isInteger(placementIndex)){
  refreshSupplyPreview(placementIndex);
  return;
}
if(!category&&preview&&Number.isInteger(placementIndex)){
  refreshLeisurePreview(placementIndex,preview);
  return;
}
// 建築ツール選択中は施設IDから対象カテゴリを判断し、メニューを閉じても色を維持する。
if(!category&&state.selected){
const selectedBuilding=BUILDINGS.find(building=>building.id===state.selected);
if(selectedBuilding){
if(selectedBuilding.policeCapacity)category='警察';
else if(selectedBuilding.healthCapacity)category='医療';
else if(selectedBuilding.fireCapacity)category='消防';
else if(selectedBuilding.waterCapacity)category='水道';
else if(selectedBuilding.garbageCapacity)category='ゴミ処理';
else if(selectedBuilding.sewageCapacity)category='下水';
else if(selectedBuilding.powerCapacity)category='発電';
}
}
let supply=null;
if(category==='警察')supply=calculatePoliceSupply();
else if(category==='医療')supply=calculateHealthSupply();
else if(category==='消防')supply=calculateFireSupply();
else if(category==='水道')supply=calculateWaterSupply();
else if(category==='ゴミ処理')supply=calculateGarbageSupply();
else if(category==='下水')supply=calculateSewageSupply();
else if(category==='発電')supply=calculatePowerSupply();
const capacityKey=INFRA_CATEGORY_CAPACITY[category];
if(capacityKey&&!infrastructureUnlocked(capacityKey))supply=null;
const served=supply?supply.servedAnchors:null;
if(served&&categoryFocus?.markHomes(served))return;
meshes.forEach((mesh,anchor)=>{
if(!mesh)return;
const item=state.grid[anchor];
if(!item||!RESIDENTIAL_LEVELS[item.id]||residentialLevel(item)===0)return;
tintHome(mesh,!served?null:served.has(anchor)?suppliedColor:unsuppliedColor);
});
}
// Paving is static. Keep the original per-cell groups for topology and the
// separate, animated signal meshes. Batch only identical surfaces per region.
const roadBatches=new Map(),roadBatchShapes=new WeakMap();
let roadsDirty=false,roadTraffic=null;
const animatedBuildings=[];
function rebuildRoadBatches(roadMeshes=meshes,batches=roadBatches,world=scene){
  const size=24,width=size*CELL_SPACING,groups=new Map();
  for(const road of roadMeshes){
    if(road?.userData.buildingId!=='road')continue;
    const surface=road.children[0],i=road.userData.cellIndex;
    const col=Math.floor(i%MAP_COLS/size),row=Math.floor(i/MAP_COLS/size);
    const key=surface.geometry.id+':'+col+':'+row;
    if(!groups.has(key))groups.set(key,{col,row,parts:[]});
    groups.get(key).parts.push(surface);
    surface.visible=true;
  }
  for(const [key,batch] of batches){
    const count=groups.get(key)?.parts.length||0;
    if(count>=3&&count<=batch.instanceMatrix.count)continue;
    world.remove(batch);
    batch.dispose();
    batches.delete(key);
  }
  const local=new THREE.Matrix4();
  for(const [key,{col,row,parts}] of groups){
    if(parts.length<3){
      for(const part of parts)townLighting.addGlows(part);
      continue;
    }
    let batch=batches.get(key);
    if(!batch){
      const {geometry,material}=parts[0];
      let shape=roadBatchShapes.get(geometry);
      if(!shape){
        shape=geometry.clone();
        // In r128 frustum checks use geometry bounds, including for instances.
        shape.boundingSphere=new THREE.Sphere(new THREE.Vector3(),width/Math.SQRT2+CELL_SPACING);
        roadBatchShapes.set(geometry,shape);
      }
      batch=new THREE.InstancedMesh(shape,material,THREE.MathUtils.ceilPowerOfTwo(parts.length));
      batch.position.set((col+.5)*width-MAP_EDGE_X,0,(row+.5)*width-MAP_EDGE_Z);
      batch.name='road-paving';
      batch.frustumCulled=batch.castShadow=batch.receiveShadow=true;
      townLighting.addGlows(batch);
      batches.set(key,batch);
      world.add(batch);
    }
    batch.count=parts.length;
    parts.forEach((part,i)=>{
      part.visible=false;
      part.updateWorldMatrix(true,false);
      local.copy(part.matrixWorld);
      local.elements[12]-=batch.position.x;
      local.elements[14]-=batch.position.z;
      batch.setMatrixAt(i,local);
    });
    batch.instanceMatrix.needsUpdate=true;
  }
  if(batches===roadBatches)roadsDirty=false;
}
function sync(){
entranceView?.update(state.entrance,tiles,state.population);
refreshLandscape();
animatedBuildings.length=0;
for(let i=0;i<TOTAL;i++){
const item=state.grid[i];
if(meshes[i]&&roadFacingBuildings.has(item?.id)&&residentialLevel(item)>0)faceEntranceToRoad(meshes[i],i,roadFacingBuildings.get(item.id));
if(!meshes[i])continue;
const data=meshes[i].userData;
const changedRoad=item?.id==='road'&&(data.roadMask!==displayRoadMask(i,state.grid)||data.roadStyle!==item.roadStyle);
if(!item||item.id==='occupied'||changedRoad){
  if(data.buildingId==='road')roadsDirty=true;
  meshes[i].disposeLeisure?.();scene.remove(meshes[i]);meshes[i]=null;
}else if(meshes[i].tickFacility||meshes[i].scale.x<(data.targetScale||1)-.005){
  animatedBuildings.push(meshes[i]);
}
}
state.grid.forEach((item,i)=>{
if(!item||item.id==='occupied'||meshes[i])return;
const id=item.id,p=tiles[i];
const m=id==='road'?makeRoad(i):makePlacedBuilding(item,i);
const spec=BUILDINGS.find(b=>b.id===id);const offset=id==='road'?0:(spec.cols-1)*CELL_SPACING/2;
if(roadFacingBuildings.has(id)&&residentialLevel(item)>0)faceEntranceToRoad(m,i,spec);
m.position.set(p.x+offset,.08,p.z+(id==='road'?0:(spec.rows-1)*CELL_SPACING/2));
const target=id==='road'?1:1.3;
m.userData.targetScale=target;
m.userData.cellIndex=i;
m.userData.buildingId=id;
categoryFocus.track(m,id);
// 道路は最初から1マス分の実寸で表示し、出現アニメーションで縮んで見える状態を避ける。
if(id==='road')m.scale.set(1,1,1);else m.scale.set(.02,.02,.02);
scene.add(m);meshes[i]=m;
if(id==='road')roadsDirty=true;
else animatedBuildings.push(m);
});
if(roadsDirty){
  rebuildRoadBatches();
  roadTraffic??=TownTraffic.create(scene,tiles,MAP_COLS,CELL_SPACING,modelParts,categoryFocus);
  roadTraffic.rebuild(state.grid,state.population,entranceView?.link);
}else roadTraffic?.setPopulation(state.population);
refreshPoliceCoverage();
refreshHealthCoverage();
refreshWaterIndicators();
refreshPowerIndicators();
refreshGarbageIndicators();
refreshSewageIndicators();
updateMoveHighlight();
refreshResidentialServiceStatus();
}
// Tint the final shaded pixel, including vertex and instance colours. The
// original meshes, textures, signal lights and animated materials stay intact.
function createCategoryFocus(){
  const categories=new Map(BUILDING_CATEGORIES.filter(c=>c.name!=='ツール').map(c=>[c.name,c]));
  const masks=new Map(),tracked=new WeakSet();
  let current=null,edges=null,appliedHomes=null;
  function track(root,id=null){
    if(!masks.has(id))masks.set(id,{value:0});
    const mask=masks.get(id);
    // 0 = original, 1 = white, 2 = served (green), 3 = unserved (red).
    // Only completed homes in the footprint overlay have a service status.
    const anchor=root.userData.cellIndex;
    const tint=RESIDENTIAL_LEVELS[id]&&Number.isInteger(anchor) ? {
      get value(){
        if(!mask.value||!appliedHomes||!leisure.byHome.has(anchor))return mask.value;
        return appliedHomes.has(anchor)?2:3;
      }
    } : mask;
    root.traverse(part=>{
      if(!part.material||part.name==='lamp-glow')return;
      // Street surfaces get their lights after batching. The entrance and
      // moving vehicles already have their final transforms here.
      if(id==='road'&&root.userData.buildingId!=='road'&&part.geometry)townLighting.addGlows(part);
      if(Array.isArray(part.material))part.material.forEach(material=>attach(material,part));
      else attach(part.material,part);
    });
    function attach(material,part){
      if(tracked.has(material))return;
      tracked.add(material);
      townLighting.attach(material,part);
      // Chain the coastline cutout and keep its shader cache key distinct.
      const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
      const ground=part.name==='landscape-ground';
      const boundary=part.name==='land-unlock-boundary';
      const tone=ground?'0.86 + 0.14 * min(1.0, brightness * 1.48)':
        boundary?'0.62':'0.74 + 0.26 * brightness';
      material.customProgramCacheKey=()=>key+':category:'+tone;
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer);
        shader.uniforms.townTint=tint;
        shader.fragmentShader='uniform int townTint;\n'+shader.fragmentShader.replace(
          '#include <fog_fragment>',`#include <fog_fragment>
          if (townTint != 0) {
            float brightness = clamp(dot(gl_FragColor.rgb, vec3(0.299,0.587,0.114)),0.0,1.0);
            if (townTint == 2) {
              gl_FragColor.rgb = mix(vec3(0.095,0.305,0.02),vec3(0.54,0.865,0.065),brightness);
            } else if (townTint == 3) {
              gl_FragColor.rgb = mix(vec3(0.49,0.025,0.045),vec3(1.0,0.30,0.21),brightness);
            } else {
              gl_FragColor.rgb = vec3(${tone});
            }
          }`);
      };
      material.needsUpdate=true;
    }
  }
  function select(name){
    appliedHomes=null;
    if(edges)edges.visible=false;
    const choice=categories.get(name);
    const active=choice&&document.getElementById('buildings').dataset.category===name?choice:null;
    if(active===current)return;
    current=active;
    if(active){
      document.body.dataset.focusCategory=active.name;
      if(placementPreview)track(placementPreview,placementBuildingId);
      if(roadPreviewGroup)track(roadPreviewGroup,'road');
    }else delete document.body.dataset.focusCategory;
    document.getElementById('gameMenu').scrollTop=0;
  }
  // Keep each home's actual status independent of the optional range overlay.
  function markHomes(served){
    const homes=leisure.byHome;
    if(!current||!homes.size)return false;
    appliedHomes=served;
    if(!edges||edges.instanceMatrix.count<homes.size){
      const geometry=edges?.geometry||new THREE.RingGeometry(.605,.705,4,1,Math.PI/4).rotateX(-Math.PI/2);
      const material=edges?.material||new THREE.MeshBasicMaterial();
      if(edges){scene.remove(edges);edges.dispose();}
      edges=new THREE.InstancedMesh(geometry,material,THREE.MathUtils.ceilPowerOfTwo(homes.size));
      edges.frustumCulled=false;edges.name='category-home-edges';scene.add(edges);
    }
    const matrix=new THREE.Matrix4();
    let count=0;
    for(const anchor of homes.keys()){
      const mesh=meshes[anchor];
      tintHome(mesh,null);
      if(!mesh?.visible)continue;
      const spec=roadFacingBuildings.get(mesh.userData.buildingId);
      if(!spec)continue;
      matrix.makeScale(spec.cols*CELL_SPACING,1,spec.rows*CELL_SPACING);
      edges.setMatrixAt(count,matrix.setPosition(mesh.position.x,.17,mesh.position.z));
      edges.setColorAt(count++,served.has(anchor)?suppliedColor:unsuppliedColor);
    }
    edges.count=count;edges.visible=count>0;
    edges.instanceMatrix.needsUpdate=true;
    if(edges.instanceColor)edges.instanceColor.needsUpdate=true;
    return true;
  }
  function render(){
    if(current&&!current.ids.includes('road'))camera.layers.disable(1);
    else camera.layers.enable(1);
    if(!current){renderer.render(scene,camera);return;}
    // Batches and the separate visit scene share some materials. Activate
    // the uniforms only for the local map's own render pass.
    for(const [id,mask] of masks)mask.value=current.ids.includes(id)?0:1;
    try{renderer.render(scene,camera);}
    finally{for(const mask of masks.values())mask.value=0;}
  }
  return {track,select,markHomes,render};
}
// Only project homes whose materials are complete. Keep expensive supply checks
// in update(), using its city-wide results even when hundreds of homes qualify.
function createHomeMarkers(){
  const layer=document.getElementById('homeUpgradeMarkers');
  const template=document.getElementById('homeUpgradeTemplate');
  const civic=[[mayorGift,officeScreen],[bankGift,bankScreen],[salesGift,salesScreen],[residenceGift,residenceScreen]];
  const candidates=[],pool=[];
  let count=0,dirty=true,point,box,civicMask=0;
  function invalidate(){dirty=true;}
  let enabled,lastSupply;
  function refresh(supplies){
    // Keep just the service coverage for an immediate recheck after toggling on.
    lastSupply={};
    for(const key in supplies)lastSupply[key]={servedAnchors:supplies[key].servedAnchors};
    rebuild();
  }
  function rebuild(){
    candidates.length=0;
    if(!enabled||!lastSupply){
      layer.hidden=true;
      return;
    }
    state.grid.forEach((item,anchor)=>{
      if(!RESIDENTIAL_LEVELS[item?.id])return;
      const b=roadFacingBuildings.get(item.id),target=residentialLevel(item)+1;
      const cost=previewHousingCost(item,b,target);
      if(!cost||!canPay(cost))return;
      const next=RESIDENTIAL_LEVELS[item.id][target-1];
      const {canUpgrade}=checkResidentialUpgrade(anchor,target,next,cost,b,lastSupply);
      candidates.push({anchor,item,target,canUpgrade,name:b.name});
    });
    candidates.sort((a,b)=>Number(b.canUpgrade)-Number(a.canUpgrade));
    invalidate();
  }
  function blocked(){
    return activeVisit||state.selected||placementPreview||restrictedStarterStep!==null;
  }
  function open(pin){
    const home=pin.home;
    if(blocked()||layer.hidden||pin.button.hidden||state.grid[home.anchor]!==home.item||
       residentialLevel(home.item)+1!==home.target)return false;
    closeLeisureDetails();
    setMenuOpen(false);
    showResidentialDetails(home.anchor);
    return true;
  }
  // Let the map own pointer gestures. A drag or pinch starting on an arrow
  // must still move the camera. Keyboard activation uses the actual button.
  function tap(x,y){
    if(layer.hidden||blocked())return false;
    for(let i=0;i<count;i++){
      const pin=pool[i];
      if(Math.hypot(x-pin.x,y-(pin.y-11))<=22)return open(pin);
    }
    return false;
  }
  function overlaps(x,y){
    for(const [button,p] of civic){
      if(!button.hidden&&Math.abs(x-p.x)<44&&Math.abs(y-p.y)<44)return true;
    }
    for(let i=0;i<count;i++){
      if(Math.abs(x-pool[i].x)<44&&Math.abs(y-pool[i].y)<44)return true;
    }
    return false;
  }
  function newPin(){
    const button=template.content.firstElementChild.cloneNode(true);
    const pin={button};
    button.addEventListener('click',()=>open(pin));
    layer.appendChild(button);
    return pin;
  }
  function position(){
    if(!candidates.length||blocked()){
      if(!layer.hidden)layer.hidden=true;
      return;
    }
    // Tax and sales markers can change asynchronously with a stationary camera.
    let mask=0;
    for(let i=0;i<civic.length;i++)if(!civic[i][0].hidden)mask|=1<<i;
    if(!dirty&&!layer.hidden&&mask===civicMask)return;
    civicMask=mask;
    dirty=false;
    point??=new THREE.Vector3();
    box??=new THREE.Box3();
    const previous=count;
    count=0;
    for(const home of candidates){
      const m=meshes[home.anchor];
      if(!m?.visible)continue;
      if(m.scale.x<m.userData.targetScale-.005)dirty=true;
      // The renderer has updated world matrices. Cache height per building
      // model, compensating for its temporary construction animation scale.
      m.userData.upgradeTop??=(box.setFromObject(m).max.y-m.position.y)/m.scale.y;
      point.copy(m.position);
      point.y+=m.userData.upgradeTop*m.scale.y;
      point.project(camera);
      if(point.z < -1||point.z>1||Math.abs(point.x)>1||Math.abs(point.y)>1)continue;
      const x=Math.round((1+point.x)*innerWidth/2),y=Math.round((1-point.y)*innerHeight/2);
      if(overlaps(x,y))continue;
      const pin=pool[count++]??=newPin();
      const button=pin.button;
      if(pin.home!==home){
        pin.home=home;
        button.dataset.ready=String(home.canUpgrade);
        button.setAttribute('aria-label',home.name+' Lv.'+home.target+' の建材がそろいました。'+
          (home.canUpgrade?'建設・アップグレードを確認':'不足している条件を確認'));
      }
      if(pin.x!==x||pin.y!==y){
        pin.x=x;pin.y=y;
        button.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-75%)';
      }
      if(button.hidden)button.hidden=false;
    }
    for(let i=count;i<previous;i++)pool[i].button.hidden=true;
    if(layer.hidden)layer.hidden=false;
  }
  bindDisplayToggle('toggleHomeArrows','english-town-3d-show-home-arrows',true,value=>{
    enabled=value;
    rebuild();
  });
  return {refresh,position,invalidate,tap};
}
const homeMarkers=createHomeMarkers();
// Display preferences stay in this browser, independent of town saves.
function bindDisplayToggle(id,key,defaultOn,apply){
  const toggle=document.getElementById(id);
  const label=toggle.querySelector('span');
  let enabled=defaultOn;
  try{
    const saved=localStorage.getItem(key);
    if(saved==='0'||saved==='1')enabled=saved==='1';
  }catch{/* Storage may be disabled. */}
  function refresh(){
    toggle.setAttribute('aria-pressed',String(enabled));
    label.textContent=enabled?'オン':'オフ';
    apply(enabled);
  }
  toggle.addEventListener('click',()=>{
    enabled=!enabled;
    refresh();
    try{localStorage.setItem(key,enabled?'1':'0');}catch{/* Still usable for this session. */}
  });
  refresh();
}
function createFpsCounter(){
  const counter=document.getElementById('fpsCounter');
  let enabled=false,start=null,frames=0;
  function reset(){
    start=null;
    frames=0;
    if(enabled)counter.textContent='— FPS';
  }
  bindDisplayToggle('toggleFps','english-town-3d-show-fps',false,value=>{
    enabled=value;
    counter.hidden=!enabled;
    reset();
  });
  document.addEventListener('visibilitychange',reset);
  window.addEventListener('pageshow',reset);
  return function recordFrame(now){
    if(!enabled||document.hidden)return;
    if(start===null){start=now;return;}
    frames++;
    const elapsed=now-start;
    if(elapsed<1000)return;
    const fps=frames*1000/elapsed;
    const text=(fps<10?fps.toFixed(1):Math.round(fps))+' FPS';
    if(counter.textContent!==text)counter.textContent=text;
    start=now;
    frames=0;
  };
}
function focusStartingArea(){
const {top,bottom}=landMap.startBounds(state.land);
camera.position.sub(controls.target);
// Include the beach and the bridge entrance in the starting view on narrow screens.
const z=(top+bottom-MAP_ROWS)/2-(state.land.startEdge==='north'?4:0);
controls.target.set(0,0,z*CELL_SPACING);
camera.position.add(controls.target);
controls.update();
}
// Keep the same camera, scene graph, raycasting and account UI without a GPU.
// This low-detail pass draws ground cells and depth-sorted model triangles.
function createTownRenderer(){
  const canvas=document.createElement('canvas');
  for(const antialias of [true,false]){
    for(const type of ['webgl2','webgl']){
      try{
        const context=canvas.getContext(type,{alpha:true,antialias,stencil:true});
        if(context)return new THREE.WebGLRenderer({canvas,context,alpha:true,antialias});
      }catch(error){console.warn('3D context unavailable',type,error);}
    }
  }
  const domElement=document.createElement('canvas'),ctx=domElement.getContext('2d');
  domElement.dataset.renderer='canvas3d';
  const label=document.createElement('span');
  label.textContent='軽量3D';
  label.title='WebGLが使えないため簡易描画で動作中';
  label.style.cssText='position:absolute;bottom:4px;left:5px;padding:3px 6px;color:white;background:#173550bb;font:11px sans-serif;border-radius:5px;pointer-events:none';
  document.getElementById('world').appendChild(label);
  let w,h,next=0;
  const vp=new THREE.Matrix4(),matrix=new THREE.Matrix4(),instance=new THREE.Matrix4();
  const point=(x,y,z,m)=>new THREE.Vector3(x,y,z).applyMatrix4(m);
  function polygon(points,color){
    ctx.fillStyle=color;ctx.beginPath();
    for(const v of points)ctx.lineTo((1+v.x)*w/2,(1-v.y)*h/2);
    ctx.closePath();ctx.fill();
  }
  function outside(p){
    return p.some(v=>v.z>1||v.z< -1)||p.every(v=>v.x< -1)||p.every(v=>v.x>1)||p.every(v=>v.y< -1)||p.every(v=>v.y>1);
  }
  function render(world,view){
    const now=performance.now();if(now<next)return;
    next=now+90;
    world.updateMatrixWorld();view.updateMatrixWorld();
    vp.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
    const frame=townLighting.frame;
    const tint=new THREE.Color().fromArray(frame.sky).multiplyScalar(frame.ambient/1.05);
    const surface=hex=>new THREE.Color(hex).multiply(tint).getStyle();
    const grass=[surface(0x96c98d),surface(0x91c487)],asphalt=surface(0x60707c),roof=surface(0xe5c69b);
    ctx.fillStyle=new THREE.Color(0x92d5e4).multiply(new THREE.Color().fromArray(frame.water)).getStyle();
    ctx.fillRect(0,0,w,h);
    const half=CELL_SPACING/2;
    for(let i=0;i<tiles.length;i++){
      if(!landMask[i])continue;
      const {x,z}=tiles[i],s=half-.006;
      const face=[point(x-s,0,z-s,vp),point(x+s,0,z-s,vp),point(x+s,0,z+s,vp),point(x-s,0,z+s,vp)];
      if(!outside(face))polygon(face,grass[(i+Math.floor(i/MAP_COLS))%2]);
    }
    const faces=[];
    function project(mesh){
      if(!mesh.isMesh||!mesh.geometry.attributes.position||mesh.name==='lamp-glow')return;
      const {attributes:a,index}=mesh.geometry,mat=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
      if(!mat?.visible||mat.opacity===0)return;
      const count=mesh.isInstancedMesh?mesh.count:1;
      // In r128 getX/Y return the raw signed bytes for packed home normals.
      const normalScale=a.normal?.normalized?1/127:1;
      const paving=mesh.parent?.userData.buildingId==='road'&&mesh===mesh.parent.children[0];
      for(let j=0;j<count;j++){
        if(faces.length>30000)return;
        matrix.multiplyMatrices(vp,mesh.matrixWorld);
        if(mesh.isInstancedMesh){mesh.getMatrixAt(j,instance);matrix.multiply(instance);}
        const pts=Array.from({length:a.position.count},(_,k)=>new THREE.Vector3().fromBufferAttribute(a.position,k).applyMatrix4(matrix));
        const at=k=>index?index.getX(k):k;
        for(let k=0;k+2<(index?.count??pts.length);k+=3){
          const i=at(k),v=pts[i],b=pts[at(k+1)],c=pts[at(k+2)];
          const area=(b.x-v.x)*(c.y-v.y)-(b.y-v.y)*(c.x-v.x);
          if((area<=0&&mat.side===THREE.FrontSide)||Math.abs(area)*w*h<.3||outside([v,b,c]))continue;
          const color=mat.color?.clone()||new THREE.Color();
          if(mat.vertexColors&&a.color)color.multiply(new THREE.Color().fromBufferAttribute(a.color,i));
          if(a.normal)color.multiplyScalar(.77+normalScale*(.22*a.normal.getY(i)+.1*a.normal.getX(i)));
          if(!mat.isMeshBasicMaterial)color.multiply(tint);
          if(a.townLight&&frame.lamps){
            const light=new THREE.Color().fromBufferAttribute(a.townLight,i);
            color.multiplyScalar(1-.85*Math.max(light.r,light.g,light.b)*frame.lamps);
            color.add(light.multiplyScalar(frame.lamps));
          }
          // Sort a flat tile's overlapping pavement and paint by their height
          // at its centre. Triangle centroids otherwise split roads diagonally.
          const y=paving?a.position.getY(i):0;
          const z=paving&&y<=.151?3*point(0,y,0,matrix).z:v.z+b.z+c.z;
          faces.push({z,p:[v,b,c],color:color.getStyle()});
        }
      }
    }
    for(const child of world.children){
      const id=child.userData.buildingId;
      if(id&&child.visible){
        const {x,z}=child.position;
        const v=point(x,0,z,vp);
        if(v.z>1||v.z< -1||Math.abs(v.x)>2||Math.abs(v.y)>3)continue;
        if(faces.length>28000||view.position.distanceTo(child.position)>65){
          const spec=BUILDINGS.find(b=>b.id===id);
          const dx=half*(spec?.cols||1),dz=half*(spec?.rows||1);
          const tile=[point(x-dx,.1,z-dz,vp),point(x+dx,.1,z-dz,vp),point(x+dx,.1,z+dz,vp),point(x-dx,.1,z+dz,vp)];
          if(!outside(tile))polygon(tile,id==='road'?asphalt:roof);
          continue;
        }
        // WebGL batches hide individual paving meshes. This renderer walks
        // lots one at a time, so it still needs the paving of each visible lot.
        if(world===scene&&id==='road'&&!child.children[0].visible)project(child.children[0]);
      }
      if(child.userData.buildingId||child===placementPreview||child===roadPreviewGroup||child===moveFootprint||world!==scene)
        child.traverseVisible(project);
    }
    faces.sort((a,b)=>b.z-a.z);
    for(const f of faces)polygon(f.p,f.color);
  }
  return {domElement,shadowMap:{},setPixelRatio(){},setSize(width,height){
    domElement.width=w=width;domElement.height=h=height;next=0;
  },render};
}
function init3D(){
const el=document.getElementById('world'),w=el.clientWidth,h=el.clientHeight;scene=new THREE.Scene();scene.fog=new THREE.Fog(0xcceeff,125,340);camera=new THREE.PerspectiveCamera(44,w/h,.1,440);
const initialDistance=Math.hypot(12,14,15),initialAzimuth=Math.atan2(12,15);
camera.position.setFromSphericalCoords(initialDistance,THREE.MathUtils.degToRad(90-45),initialAzimuth);
renderer=createTownRenderer();renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(w,h);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;el.appendChild(renderer.domElement);
controls=new THREE.OrbitControls(camera,renderer.domElement);controls.addEventListener('change',homeMarkers.invalidate);
controls.enableDamping=true;controls.minDistance=6;controls.maxDistance=220;
// OrbitControls measures its polar angle from straight above the map.
controls.minPolarAngle=THREE.MathUtils.degToRad(90-80);
controls.maxPolarAngle=THREE.MathUtils.degToRad(90-30);
controls.screenSpacePanning=false;
focusStartingArea();
function moveCameraTarget(nextX,nextZ){
const target=controls.target;
const x=THREE.MathUtils.clamp(nextX,-MAP_EDGE_X,MAP_EDGE_X);
const z=THREE.MathUtils.clamp(nextZ,-MAP_EDGE_Z,MAP_EDGE_Z);
// Keep the camera offset from its target when the view reaches a map edge.
camera.position.x+=x-target.x;
camera.position.z+=z-target.z;
target.x=x;
target.z=z;
}
controls.addEventListener('change',()=>moveCameraTarget(controls.target.x,controls.target.z));
const sky=new THREE.HemisphereLight(),sun=new THREE.DirectionalLight();
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00035;
scene.add(sky,sun,sun.target);
const ocean=makeCoastalWater();scene.add(ocean);
const coastMargin=COAST_SAND_WIDTH+1.5;
scene.add(makeCoastalGround(2*(MAP_EDGE_X+coastMargin),2*(MAP_EDGE_Z+coastMargin)));
const tileGeometry=new THREE.BoxGeometry(CELL_SIZE,.12,CELL_SIZE);
const tileMaterial=new THREE.MeshStandardMaterial({color:0x176b2a,emissive:0x064014,emissiveIntensity:.48});
moveFootprint=new THREE.InstancedMesh(tileGeometry,tileMaterial,Math.max(...BUILDINGS.map(b=>b.cols*b.rows)));
moveFootprint.count=0;moveFootprint.receiveShadow=true;scene.add(moveFootprint);
for(let r=0;r<MAP_ROWS;r++)for(let c=0;c<MAP_COLS;c++){
tiles.push(new THREE.Vector3(c*CELL_SPACING-MAP_OFFSET_X,0,r*CELL_SPACING-MAP_OFFSET_Z));
}
createLandscape();createLandOverlay();
townLighting=TownLighting.create(el,document.getElementById('townTime'),ocean,landOverlay);
categoryFocus=createCategoryFocus();
entranceView=TownEntrance.create(scene,CELL_SPACING,modelParts,categoryFocus);
for(const part of scene.children){
  if(part.name.startsWith('landscape-')||part===landOverlay||part===landBoundary||part===moveFootprint)categoryFocus.track(part);
}
raycaster=new THREE.Raycaster();mouse=new THREE.Vector2();
const canvas=renderer.domElement;
canvas.style.touchAction='none';
canvas.style.webkitTouchCallout='none';
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const edgePanMargin=24;
let edgeMouse=null;
function trackEdgeMouse(e){
edgeMouse=e.pointerType==='mouse'&&!e.buttons?{x:e.clientX,y:e.clientY}:null;
}
function edgePanStrength(position,size){
const margin=Math.min(edgePanMargin,size/2);
return (Math.max(0,position-size+margin)-Math.max(0,margin-position))/margin;
}
function updateEdgePan(seconds){
if(!edgeMouse||!controls.enabled||document.hidden)return;
const {x,y}=edgeMouse;
if(x<0||x>=innerWidth||y<0||y>=innerHeight)return;
const horizontal=edgePanStrength(x,innerWidth),vertical=edgePanStrength(y,innerHeight);
if(!horizontal&&!vertical)return;
if(document.elementFromPoint(x,y)!==canvas||document.querySelector('.side-menu.open,dialog[open],#factoryQuizPanel.open,#actionConfirm.open'))return;
const [rightX,,rightZ]=camera.matrixWorld.elements;
const target=controls.target;
const speed=THREE.MathUtils.clamp(camera.position.distanceTo(target)*.55,4,45);
const step=seconds*speed/Math.max(1,Math.hypot(horizontal,vertical));
moveCameraTarget(target.x+(horizontal*rightX-vertical*rightZ)*step,target.z+(horizontal*rightZ+vertical*rightX)*step);
}
document.addEventListener('pointerdown',()=>{edgeMouse=null;},true);
document.documentElement.addEventListener('pointerleave',()=>{edgeMouse=null;});
document.addEventListener('visibilitychange',()=>{
  edgeMouse=null;
  if(!document.hidden){refreshBankGift();townCloud?.syncSales?.();}
});
window.addEventListener('pageshow',refreshBankGift);
// iPadのSafariでも取りこぼさないよう、マップ領域でpointerdownを捕捉し、
// pointerupはdocumentのcapture段階で受け取る（OrbitControlsのpointer処理より先）。
let mapPointerDown=null;
const mapPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-0.06);
function setMapRay(clientX,clientY){
const rect=canvas.getBoundingClientRect();
if(!rect.width||!rect.height||clientX<rect.left||clientX>rect.right||clientY<rect.top||clientY>rect.bottom)return false;
mouse.x=(clientX-rect.left)/rect.width*2-1;
mouse.y=-((clientY-rect.top)/rect.height*2-1);
camera.updateMatrixWorld();
raycaster.setFromCamera(mouse,camera);
return true;
}
function projectToMap(clientX,clientY){
return setMapRay(clientX,clientY)?raycaster.ray.intersectPlane(mapPlane,new THREE.Vector3()):null;
}
function mapIndexForWorld(worldPoint){
if(!worldPoint)return -1;
const col=Math.round((worldPoint.x+MAP_OFFSET_X)/CELL_SPACING);
const row=Math.round((worldPoint.z+MAP_OFFSET_Z)/CELL_SPACING);
return row>=0&&row<MAP_ROWS&&col>=0&&col<MAP_COLS?row*MAP_COLS+col:-1;
}
function getMapIndexAt(clientX,clientY){
return mapIndexForWorld(projectToMap(clientX,clientY));
}
function handleMapTap(clientX,clientY){
const ground=projectToMap(clientX,clientY);
let index=mapIndexForWorld(ground);
if(ground&&!state.selected&&!placementPreview&&restrictedStarterStep===null){
  // A visible roof can project beyond the plot. Only check occlusion on a roof hit.
  const plot=resolveAnchor(index);
  for(const mesh of meshes){
    if(!mesh?.visible)continue;
    const {buildingId,cellIndex}=mesh.userData;
    if(buildingId!=='storage_center'&&buildingId!=='town_office'&&buildingId!=='city_hall'&&buildingId!=='mayor_residence')continue;
    if(plot!==cellIndex&&raycaster.intersectObject(mesh,true).length&&buildingHit()===cellIndex){
      index=cellIndex;
      break;
    }
  }
}
if(index<0){toast('マップのマスをタップしてね');return;}
if(placementPreview){
if(facilityMove||!previewHit(clientX,clientY))updatePlacementPreview(index);
return;
}
if(!state.selected){
const anchor=resolveAnchor(index);
const item=state.grid[anchor];
if(inspectedLeisureAnchor!==null){
  const same=anchor===inspectedLeisureAnchor;
  closeLeisureDetails();
  if(same||(!item&&landCellOpen(index))||item?.id==='road')return;
}
if(restrictedStarterStep!==null){
const target=starterGuideSteps[restrictedStarterStep].mapTarget;
if(target==='building-site'&&item&&RESIDENTIAL_LEVELS[item.id]&&residentialLevel(item)===0)showResidentialDetails(anchor);
if(target==='factory'&&item?.id==='factory')startFactoryQuiz(anchor);
return;
}
if(!landCellOpen(index)){openLandDialog(landMap.plotAt(index));return;}
if(state.entrance?.reserved.has(index)){toast('街の入口だよ。街側の端まで道路を敷くとつながるよ。');return;}
if(item?.id==='city_hall'){
  setMenuOpen(false);openCityStats(state.history,currentSupply);return;
}
if(item?.id==='bank'){openTownTax(anchor);return;}
if(item?.id==='town_office'){openTownMissions();return;}
if(item?.id==='mayor_residence'){openAchievements(state.missions.best);return;}
if(item?.id==='storage_center'){openMaterialInventory();return;}
const facility=TownLeisure.byId.get(item?.id);
if(facility){showLeisureDetails(anchor,facility);return;}
if(item?.id==='trade_center'){
openTradeCenter(anchor);
return;
}
if(PRODUCTION_FACILITIES.has(item?.id)){
startFactoryQuiz(anchor);
return;
}
if(item&&RESIDENTIAL_LEVELS[item.id]){
showResidentialDetails(anchor);
return;
}
if(item&&INFRA_UNLOCK_LEVELS[item.id]!==undefined){
showInfrastructureDetails(anchor);
return;
}
}
place(index);
}
function previewHit(x,y){
if(!placementPreview?.visible||!setMapRay(x,y))return false;
placementPreview.updateMatrixWorld(true);
return raycaster.intersectObjects([placementGhost,placementFootprint],true).length>0;
}
function stopCameraMomentum(){
if(!controls.enableDamping)return;
// Flush OrbitControls' private damping accumulators without making the view jump.
const position=camera.position.clone(),target=controls.target.clone();
controls.enableDamping=false;
controls.update();
camera.position.copy(position);controls.target.copy(target);
controls.update();
controls.enableDamping=true;
}
function beginPreviewGesture(e,fromHold=false){
const gesture={id:e.pointerId,x:e.clientX,y:e.clientY,fromHold,grabbed:false,moved:false,grabX:0,grabZ:0};
previewGesture=gesture;
if(!fromHold&&!previewHit(gesture.x,gesture.y))return;
const ground=projectToMap(gesture.x,gesture.y);
if(!ground||!Number.isInteger(placementIndex))return;
stopCameraMomentum();
const tile=tiles[placementIndex];
gesture.grabX=ground.x-tile.x;
gesture.grabZ=ground.z-tile.z;
gesture.grabbed=true;
syncCameraGestureMode();
}
function dragPreviewTo(e,gesture){
const point=projectToMap(e.clientX,e.clientY);
if(!point)return;
point.x-=gesture.grabX;point.z-=gesture.grabZ;
const index=mapIndexForWorld(point);
if(index>=0&&index!==placementIndex)updatePlacementPreview(index);
}
let roadLongPressTimer=null;
let roadLongPressTriggered=false;
const ROAD_HOLD_MS=300;
const BUILDING_MOVE_HOLD_MS=380;
function buildingHit(){
  const buildings=meshes.filter(m=>m?.visible&&m.userData.buildingId!=='road');
  let hit=raycaster.intersectObjects(buildings,true)[0]?.object;
  while(hit&&!Number.isInteger(hit.userData.cellIndex))hit=hit.parent;
  return hit?.userData.cellIndex;
}
function heldBuildingAt(x,y){
  if(!setMapRay(x,y))return -1;
  return buildingHit()??resolveAnchor(getMapIndexAt(x,y));
}
function beginHeldMove(press){
  if(press!==mapPointerDown||state.selected||placementPreview||cameraPanActive||restrictedStarterStep!==null)return;
  if(document.hidden||document.querySelector('dialog[open],#factoryQuizPanel.open,#actionConfirm.open'))return;
  const anchor=heldBuildingAt(press.x,press.y);
  const item=state.grid[anchor];
  if(!item||!BUILDINGS.some(b=>b.id===item.id))return;
  mapPointerDown=null;
  closeLeisureDetails();
  setLearningMenuOpen(false);
  state.selected='move';
  attemptMove(anchor);
  facilityMove.fromHold=true;
  updateToolStatus();
  beginPreviewGesture({pointerId:press.id,clientX:press.x,clientY:press.y},true);
}
function clearMapPress(){
  endRoadGesture();
  if(mapPointerDown?.holdTimer!=null)clearTimeout(mapPointerDown.holdTimer);
  mapPointerDown=null;
}
function hitsRoadGoalPin(x,y){
  const pin=roadGoalPin.index===roadStartPin.index?roadStartPin:roadGoalPin;
  if(pin.el.hidden)return false;
  const rect=pin.el.firstElementChild.getBoundingClientRect();
  return (x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom)||Math.hypot(x-pin.x,y-pin.y)<=6;
}
function moveRoadGesture(e){
  const gesture=mapPointerDown;
  if(gesture.fromGoal&&!gesture.moved){
    // A tap on the label must not edit the unrelated tile underneath it.
    const threshold=gesture.fromLabel?MAP_DRAG_THRESHOLD:3;
    if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<=threshold)return;
    gesture.moved=true;
    clearTimeout(roadLongPressTimer);
  }
  const index=getMapIndexAt(e.clientX,e.clientY);
  if(index<0||index===roadPreviewLastIndex)return;
  if(shortenRoadPreviewTo(index,gesture))return;
  // A new goal drag can only shorten unless a stationary hold unlocked drawing.
  if(!roadLongPressTriggered||gesture.fromLabel)return;
  if(gesture.retracing){
    // The original stroke can slide forward along the same tiles. Ignore drift off the route.
    if(gesture.fromGoal)return;
    const target=gesture.retracing.lastIndexOf(index);
    if(target<0)return;
    while(gesture.retracing.length>target)addRoadPreviewCell(gesture.retracing.pop());
    if(!gesture.retracing.length)gesture.retracing=null;
    roadPreviewLastIndex=index;
    updateRoadPreviewStatus(!!gesture.retracing);
    return;
  }
  extendRoadPlacementPreview(roadPreviewLastIndex,index);
}
function endRoadGesture(){
if(!mapPointerDown?.road)return;
const hadControl=roadLongPressTriggered||mapPointerDown.fromGoal;
if((mapPointerDown.fromGoal||mapPointerDown.retracing)&&roadPreviewPath.length)updateRoadPreviewStatus();
mapPointerDown=null;
clearTimeout(roadLongPressTimer);
roadLongPressTimer=null;
roadLongPressTriggered=false;
if(hadControl)syncCameraGestureMode();
}
function cancelMapGesture(){
clearMapPress();
cancelPreviewGesture();
}
const cameraPanToggle=document.getElementById('cameraPanToggle');
cameraPanToggle.addEventListener('click',()=>{
cameraPanActive=!cameraPanActive;
cancelMapGesture();
syncCameraGestureMode();
cameraPanToggle.setAttribute('aria-pressed',String(cameraPanActive));
});
canvas.addEventListener('pointerdown',e=>{
// A second finger gives the whole gesture to OrbitControls, including the first finger's release.
if(e.pointerType==='touch'&&e.isPrimary===false){cancelMapGesture();return;}
if(placementPreview){
if((e.button===0||e.button===undefined)&&!previewGesture)beginPreviewGesture(e);
return;
}
// The goal can be grabbed immediately. Elsewhere only a stationary hold takes over from the camera.
if(cameraPanActive)return;
if(e.button!==undefined&&e.button!==0){clearMapPress();return;}
if(e.isPrimary===false)return;
clearMapPress();
mapPointerDown={x:e.clientX,y:e.clientY,id:e.pointerId,road:state.selected==='road'};
if(mapPointerDown.road){
if(roadPreviewPath.length>1){
  const index=getMapIndexAt(e.clientX,e.clientY);
  mapPointerDown.fromLabel=index!==roadGoalPin.index&&hitsRoadGoalPin(e.clientX,e.clientY);
  mapPointerDown.fromGoal=index===roadGoalPin.index||mapPointerDown.fromLabel;
  if(mapPointerDown.fromGoal){
    stopCameraMomentum();
    controls.enabled=false;
    roadPreviewLastIndex=roadGoalPin.index;
    updateRoadPreviewStatus(true);
  }
}
roadLongPressTimer=setTimeout(()=>{
roadLongPressTimer=null;
if(!mapPointerDown?.road||mapPointerDown.id!==e.pointerId||state.selected!=='road')return;
if(mapPointerDown.fromGoal){roadLongPressTriggered=true;return;}
const index=getMapIndexAt(mapPointerDown.x,mapPointerDown.y);
if(index>=0){
stopCameraMomentum();
roadLongPressTriggered=true;
controls.enabled=false;
// Resume at the marked end, even if the previous drag ended over a building or locked land.
if(roadGoalPin.index!==null)extendRoadPlacementPreview(roadGoalPin.index,index);
else beginRoadPlacementPreview(index);
}
},ROAD_HOLD_MS);
}else if(!state.selected&&restrictedStarterStep===null){
  const press=mapPointerDown;
  press.holdTimer=setTimeout(()=>beginHeldMove(press),BUILDING_MOVE_HOLD_MS);
}
},true);
// Cancel drawing before OrbitControls handles a pinch; keep any already previewed segments.
document.addEventListener('touchstart',e=>{if(e.touches.length>1)cancelMapGesture();},{capture:true,passive:true});
canvas.addEventListener('wheel',()=>{
  if(!roadLongPressTriggered&&(mapPointerDown?.road||mapPointerDown?.holdTimer!=null))clearMapPress();
},{capture:true,passive:true});
document.addEventListener('pointermove',e=>{
trackEdgeMouse(e);
const gesture=previewGesture;
if(gesture?.id===e.pointerId){
if(!gesture.moved&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>MAP_DRAG_THRESHOLD){
gesture.moved=true;
if(gesture.grabbed)updatePlacementPreview(placementIndex);
}
if(gesture.grabbed&&gesture.moved)dragPreviewTo(e,gesture);
return;
}
if(!mapPointerDown||mapPointerDown.id!==e.pointerId)return;
if(mapPointerDown.road&&state.selected!=='road'){endRoadGesture();return;}
if(!roadLongPressTriggered&&!mapPointerDown.fromGoal){
// Once dragging starts, returning to the original tile must not count as a tap.
if(Math.hypot(e.clientX-mapPointerDown.x,e.clientY-mapPointerDown.y)>MAP_DRAG_THRESHOLD)cancelMapGesture();
return;
}
moveRoadGesture(e);
},true);
function finishMapGesture(e,id){
if(previewGesture&&previewGesture.id===id){
const gesture=previewGesture;
const distance=Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y);
gesture.moved=gesture.moved||distance>MAP_DRAG_THRESHOLD;
if(gesture.grabbed&&gesture.moved)dragPreviewTo(e,gesture);
cancelPreviewGesture();
if(!gesture.fromHold&&!gesture.moved&&(!gesture.grabbed||facilityMove))handleMapTap(e.clientX,e.clientY);
return;
}
if(!mapPointerDown||mapPointerDown.id!==id)return;
const start=mapPointerDown;
if(start.road){
if((roadLongPressTriggered||start.fromGoal)&&state.selected==='road')moveRoadGesture(e);
endRoadGesture();
return;
}
clearMapPress();
if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>MAP_DRAG_THRESHOLD)return;
if(!homeMarkers.tap(e.clientX,e.clientY))handleMapTap(e.clientX,e.clientY);
}
document.addEventListener('pointerup',e=>{
trackEdgeMouse(e);
finishMapGesture(e,e.pointerId);
},true);
// Safari may omit pointerup. Only finish an outstanding gesture, never replay a drag or pinch as a click.
canvas.addEventListener('click',e=>{
if(state.selected==='road'||(!previewGesture&&!mapPointerDown))return;
finishMapGesture(e,previewGesture?.id??mapPointerDown.id);
},true);
document.addEventListener('pointercancel',e=>{
edgeMouse=null;
if(previewGesture?.id===e.pointerId||mapPointerDown?.id===e.pointerId)cancelMapGesture();
},true);
window.addEventListener('blur',()=>{edgeMouse=null;cancelMapGesture();});
window.addEventListener('resize',()=>{homeMarkers.invalidate();const ww=el.clientWidth,hh=el.clientHeight;camera.aspect=ww/hh;camera.updateProjectionMatrix();renderer.setSize(ww,hh)});
sync();
const recordFrame=createFpsCounter();
let previousFrame=performance.now();
(function animate(){requestAnimationFrame(animate);
const now=performance.now(),seconds=now*.001;
townLighting.update(now);
if(activeVisit){
  edgeMouse=null;previousFrame=now;
  activeVisit.frame(seconds);
  recordFrame(now);
  return;
}
const dt=(now-previousFrame)*.001;
updateEdgePan(Math.min(dt,.05));
previousFrame=now;
TownRoads.tick(seconds);
roadTraffic?.tick(dt,seconds);
entranceView?.tick(dt);
placementGhost?.tickFacility?.(seconds);
// Compact in place so finished spawn animations leave the frame loop.
let active=0;
for(const m of animatedBuildings){
  m.tickFacility?.(seconds);
  const target=m.userData.targetScale||1;
  if(m.scale.x<target-.005){
    m.scale.x+=(target-m.scale.x)*.14;
    m.scale.y+=(1-m.scale.y)*.14;
    m.scale.z+=(target-m.scale.z)*.14;
  }else if(!m.tickFacility)continue;
  animatedBuildings[active++]=m;
}
animatedBuildings.length=active;
ocean.material.uniforms.time.value=performance.now()*.001;
controls.update();
const distance=camera.position.distanceTo(controls.target);
townLighting.apply(sky,sun,scene.fog,controls.target,distance);
updateMapDetail(distance);categoryFocus.render();
recordFrame(now);
positionMayorGift();
if(newAchievements.length&&residenceAnchor>=0)positionCivicMarker(residenceGift,residenceAnchor,true,residenceScreen);
if(bankReady)positionCivicMarker(bankGift,bankAnchor,bankReady,bankScreen);
if(salesReady)positionCivicMarker(salesGift,salesAnchor,salesReady,salesScreen);
homeMarkers.position();
positionRoadPins();
updateStarterGuideCue(roadLongPressTriggered||mapPointerDown?.fromGoal?mapPointerDown:null);
showStarterFinish()})();
}
// 玄関はローカルの +Z。Y軸の正回転順に、敷地の各辺に接する道路を数える。
function roadContacts(i,b,grid=state.grid){
const road=index=>grid[index]?.id==='road';
const row=Math.floor(i/MAP_COLS),col=i%MAP_COLS;
const counts=[0,0,0,0];
if(i<0||row+b.rows>MAP_ROWS||col+b.cols>MAP_COLS)return counts;
for(let c=col;c<col+b.cols;c++){
if(row+b.rows<MAP_ROWS&&road((row+b.rows)*MAP_COLS+c))counts[0]++;
if(row>0&&road((row-1)*MAP_COLS+c))counts[2]++;
}
for(let r=row;r<row+b.rows;r++){
if(col+b.cols<MAP_COLS&&road(r*MAP_COLS+col+b.cols))counts[1]++;
if(col>0&&road(r*MAP_COLS+col-1))counts[3]++;
}
return counts;
}
function hasAdjacentRoad(i,b){
return roadContacts(i,b).some(Boolean);
}
function faceEntranceToRoad(group,i,spec,grid=state.grid){
const counts=roadContacts(i,spec,grid);
const longest=Math.max(...counts);
// 同数なら固定順で決め、再読み込みや増築でも向きを揃える。
if(longest){
const direction=counts.indexOf(longest);
group.rotation.y=direction*Math.PI/2;
group.fitCivic?.(direction%2===1);
}
}
function resolveAnchor(i){
const item=state.grid[i];
if(item&&item.id==='occupied')return Number.isInteger(item.anchor)?item.anchor:-1;
return item?i:-1;
}
function clearBuilding(anchor){
for(let index=0;index<TOTAL;index++){
const item=state.grid[index];
if(index===anchor||(item&&item.id==='occupied'&&item.anchor===anchor))state.grid[index]=null;
}
}
function showInfrastructureDetails(anchor){
const item=state.grid[anchor];
const building=BUILDINGS.find(b=>b.id===item?.id);
const key=infrastructureCapacityKey(building);
if(!key)return;
const current=infrastructureLevel(item),title=building.name+' Lv.'+current;
const capacity=infrastructureCapacity(building,key,current);
const range=building.coverage?'効果範囲：半径'+building.coverage+'マス（変更なし）':'供給範囲：マップ全域（変更なし）';
if(current===MAX_INFRASTRUCTURE_LEVEL){
showActionConfirm(title,'供給能力 '+capacity+' ／ 最高レベル',range,'',null,building.emoji);
document.getElementById('cancelAction').focus();
return;
}
const target=current+1,cost=infrastructureUpgradeCost(building,target);
const required=requiredConstructionLevel(building);
const ready=saveWritable&&state.level>=required&&canPay(cost);
const details=[
'供給能力 '+capacity+' → '+infrastructureCapacity(building,key,target),range,
'費用：コイン '+cost.coin+'（所持 '+resourceLabel('coin')+'）',
...(!saveWritable?['セーブを読み込めないため強化できないよ。']:state.level<required?['街Lv.'+required+'で強化できるよ。']:[])
].join('\n');
showActionConfirm(title,'次のレベル Lv.'+target,details,'アップグレード',
  ready?()=>upgradeInfrastructure(anchor,item,target):null,building.emoji,cost);
document.getElementById(ready?'confirmAction':'cancelAction').focus();
}
function upgradeInfrastructure(anchor,item,target){
if(!saveWritable||state.grid[anchor]!==item||target!==infrastructureLevel(item)+1||target>MAX_INFRASTRUCTURE_LEVEL)return false;
const building=BUILDINGS.find(b=>b.id===item.id);
if(!infrastructureCapacityKey(building)||state.level<requiredConstructionLevel(building))return false;
const previousCoin=state.coin,previousLevel=item.infrastructureLevel;
if(!pay(infrastructureUpgradeCost(building,target)))return false;
item.infrastructureLevel=target;
if(!save(false)){
state.coin=previousCoin;
if(previousLevel===undefined)delete item.infrastructureLevel;else item.infrastructureLevel=previousLevel;
update();
toast('保存できなかったので、施設レベルとコインは変更していないよ。');
return false;
}
sync();update();
toast(building.name+'がLv.'+target+'になったよ！');
return true;
}
function checkResidentialUpgrade(anchor,target,next,cost,b,supplies){
const applicable=UPGRADE_SERVICES.filter(service=>service.level<=target);
const required=applicable.filter(service=>infrastructureUnlocked(service.capacityKey));
const locked=applicable.filter(service=>!infrastructureUnlocked(service.capacityKey));
const missing=required.filter(({capacityKey,coverageType})=>{
// 全住宅で、昇級先の必須インフラが現在の需要を満たすか確認する。
const supply=supplies?.[capacityKey]??calculateDemandSupply(capacityKey,coverageType);
return !supply.servedAnchors.has(anchor);
});
const levelReady=state.level>=next.playerLevel;
const roadReady=target!==1||hasAdjacentRoad(anchor,b);
const resourcesReady=!!cost&&canPay(cost);
const canUpgrade=levelReady&&roadReady&&resourcesReady&&missing.length===0;
return {required,locked,missing,resourcesReady,roadReady,canUpgrade};
}
function showResidentialDetails(anchor){
const item=state.grid[anchor];
if(!item||!RESIDENTIAL_LEVELS[item.id])return;
const b=BUILDINGS.find(building=>building.id===item.id);
const level=residentialLevel(item),target=level+1;
const current=residentialStats(item,b),next=target===1?{...b,playerLevel:requiredConstructionLevel(b)}:RESIDENTIAL_LEVELS[item.id][level];
const catalog=homeCatalog(item.id);
const design=catalog?.byId.get(homeDesignId(item));
const name=design?.name??b.name;
const appearance=design&&catalog.resolve?.(design,homePattern(item));
const patternLine=appearance?.label?'外観 '+appearance.pattern+'　'+appearance.label:'';
const title=name+(level===0?'の建設予定地':'')+' Lv.'+level;
const stats='人口 '+current.pop+'人 ／ サービス需要 '+current.serviceDemand;
const home=leisure.byHome.get(anchor);
const bonusLine=home?'公園 ＋'+home.park+'点 ／ 娯楽 ＋'+home.entertainment+'点':'';
if(!next){
showActionConfirm(title,'最高レベルに到達しています。',[patternLine,stats,bonusLine].filter(Boolean).join('\n'),'',null,b.emoji);
document.getElementById('cancelAction').focus();
return;
}
const cost=residentialUpgradeCost(item,b,target,true);
const {required,locked,missing,resourcesReady,roadReady,canUpgrade}=checkResidentialUpgrade(anchor,target,next,cost,b);
const details=[
...(patternLine?[patternLine]:[]),
...(bonusLine?[bonusLine]:[]),
'人口 ＋'+(next.pop-current.pop)+'人 ／ 需要 ＋'+(next.serviceDemand-current.serviceDemand),
'必要な街レベル Lv.'+next.playerLevel+'（現在 Lv.'+state.level+'）',
cost?'必要な建材 '+Object.entries(cost).map(([k,n])=>MATERIALS[k].name+' '+resourceLabel(k)+'/'+n).join(' ／ ')+(resourcesReady?'':'（資源不足・未解放）'):'必要な建材は街Lv.'+next.playerLevel+'で決まるよ',
...(roadReady?[]:['敷地の外周に道路が必要']),
'必要なインフラ '+(required.map(service=>service.label).join('・')||'なし'),
...(locked.length?['未解放のため不要：'+locked.map(service=>service.label+'（街Lv.'+infrastructureUnlockLevel(service.capacityKey)+'）').join('・')]:[]),
'現在の需要を満たしていないインフラ '+(missing.map(service=>service.label).join('・')||'なし')
].join('\n');
showActionConfirm(title,stats+'　｜　次のレベル Lv.'+target,details,level===0?'建設する':'アップグレード',
canUpgrade?()=>upgradeResidential(anchor,item,target):null,b.emoji,cost);
document.getElementById(canUpgrade?'confirmAction':'cancelAction').focus();
}
function upgradeResidential(anchor,item,target){
if(state.grid[anchor]!==item||residentialLevel(item)+1!==target)return;
const b=BUILDINGS.find(building=>building.id===item.id);
const next=target===1?{...b,playerLevel:requiredConstructionLevel(b)}:RESIDENTIAL_LEVELS[item.id][target-1];
if(!next)return;
const cost=residentialUpgradeCost(item,b,target);
if(!checkResidentialUpgrade(anchor,target,next,cost,b).canUpgrade){
showResidentialDetails(anchor);
return;
}
if(!pay(cost))return;
if(target===1)item.constructionCost=infiniteResourcesEnabled()?{}:{...cost};
delete item.nextUpgradeCost;
delete item.upgradeCostVersion;
const previousLevel=state.level;
state.population+=next.pop-residentialStats(item,b).pop;
refreshTownLevel();
const newUnlocks=queueLevelUnlocks(previousLevel);
item.residentialLevel=target;
const oldMesh=meshes[anchor];
if(oldMesh){
scene.remove(oldMesh);
oldMesh.traverse(obj=>{
if(obj.geometry&&!obj.userData.sharedHome)obj.geometry.dispose();
if(obj.material)obj.material.dispose();
});
meshes[anchor]=null;
}
sync();update();save(false);
toast(b.name+'が Lv.'+target+' になったよ！');
const showedUnlocks=newUnlocks&&showInfraUnlockGuide();
if(target===1&&!showedUnlocks)showResidentialDetails(anchor);
}
function moveBuildingTo(source,destination,item,b){
const oldAnchor=source;
clearBuilding(oldAnchor);
state.grid[destination]={...item};
for(let dr=0;dr<b.rows;dr++)for(let dc=0;dc<b.cols;dc++){
if(dr===0&&dc===0)continue;
state.grid[(Math.floor(destination/MAP_COLS)+dr)*MAP_COLS+(destination%MAP_COLS+dc)]={id:'occupied',anchor:destination};
}
if(state.activeFactory===oldAnchor)state.activeFactory=destination;
state.moveSource=null;
updateMoveHighlight();
toast(b.name+'を移動したよ！');
sync();update();save(false);
}
function checkMoveDestination(source,i,b){
if(i===source)return {valid:false,reason:'移動先をタップするか、建物をドラッグしてね'};
if(!Number.isInteger(i)||i<0||i>=TOTAL)return {valid:false,reason:'マップ内を選んでね'};
const row=Math.floor(i/MAP_COLS),col=i%MAP_COLS;
if(row+b.rows>MAP_ROWS||col+b.cols>MAP_COLS)return {valid:false,reason:'建物がマップ内に収まる場所を選んでね'};
for(let dr=0;dr<b.rows;dr++)for(let dc=0;dc<b.cols;dc++){
  const index=(row+dr)*MAP_COLS+col+dc;
  if(state.entrance?.reserved.has(index))return {valid:false,reason:'街の入口には移転できないよ'};
  if(!landCellOpen(index))return {valid:false,reason:'先にこの区画を土地拡張で解放してね'};
  if(state.grid[index]&&resolveAnchor(index)!==source)return {valid:false,reason:'移動先が他の建物や道路と重なっているよ'};
}
if(!hasAdjacentRoad(i,b))return {valid:false,reason:'移動先の建物の外周にも道路をつなげてね'};
return {valid:true,reason:'✓でここに移動（無料・人口はそのまま）'};
}
function attemptMove(i){
const anchor=resolveAnchor(i);
if(anchor<0){toast('移動したい建物をタップしてね');return;}
const item=state.grid[anchor];
const b=BUILDINGS.find(x=>x.id===item.id);
if(!b){toast('道路は移動できないよ。建物を選んでね');return;}
state.moveSource=anchor;
updateMoveHighlight();
if(document.getElementById('gameMenu').classList.contains('open'))setMenuOpen(false);
startBuildingPlacement(b,anchor);
}
function place(i){
if(!state.selected){toast('まずツールを選んでね！');return;}
if(!starterGuideAllowsTool(state.selected))return;
if(state.selected==='move'){attemptMove(i);return;}
if(state.selected==='bulldozer'){
const anchor=resolveAnchor(i);
if(anchor<0){toast('ここには撤去するものがないよ');return;}
const item=state.grid[anchor];
if(item.id==='road'){
demolishAt(anchor);
}else{
const b=BUILDINGS.find(x=>x.id===item.id);
if(!b){toast('この場所は撤去できないよ');return;}
const refund=refundCost(item,b);
showActionConfirm(b.name+'を撤去しますか？','この建物を撤去してもいい？','返金：'+(Object.keys(refund).length?costLabel(refund):'なし'),'撤去する',()=>demolishAt(anchor));
}
return;
}
const b=BUILDINGS.find(x=>x.id===state.selected);if(!b)return;
updatePlacementPreview(i);
}
function buildBuildingAt(i,b,seedOverride,designId,pattern){
if(state.selected!==b.id){toast('建築ツールを選び直してね');return false;}
if(b.id==='eco_tower'&&!TownEcoTowers.byId.has(designId)){toast('先にエコタワーの種類を選んでね');return false;}
if(b.id==='mega_tower'&&!TownMegaTowers.byId.has(designId)){toast('先にメガタワーの種類を選んでね');return false;}
if(b.id==='future_home'&&!TownSmartHomes.byId.has(designId)){toast('先にスマートハウスの種類を選んでね');return false;}
if(b.id==='tower'&&!TownTowers.byId.has(designId)){toast('先にビルの種類を選んでね');return false;}
if(b.id==='house'&&!TownHouses.byId.has(designId)){toast('先に家のデザインを選んでね');return false;}
const check=checkBuildingPlacement(i,b);
if(!check.valid){toast(check.reason);return false;}
const row=Math.floor(i/MAP_COLS),col=i%MAP_COLS;
const footprint=[];
for(let dr=0;dr<b.rows;dr++)for(let dc=0;dc<b.cols;dc++)footprint.push((row+dr)*MAP_COLS+col+dc);
const cost=constructionCost(b);if(!pay(cost))return false;state.population+=RESIDENTIAL_LEVELS[b.id]?0:b.pop;
const seed=Number.isInteger(seedOverride)?seedOverride:Math.floor(Math.random()*2147483646)+1;
state.grid[i]={id:b.id,seed,constructionCost:infiniteResourcesEnabled()?{}:cost};
if(b.id==='future_home'){
  state.grid[i].smartHomeDesign=designId;
  state.grid[i].smartHomePattern=TownSmartHomes.patterns.includes(pattern)?pattern:TownSmartHomes.drawPattern();
}
if(b.id==='eco_tower')state.grid[i].ecoTowerDesign=designId;
if(b.id==='mega_tower')state.grid[i].megaTowerDesign=designId;
if(b.id==='tower'){
  state.grid[i].towerDesign=designId;
  state.grid[i].towerPattern=TownTowers.patterns.includes(pattern)?pattern:TownTowers.drawPattern();
}
if(b.id==='house'){
  state.grid[i].houseDesign=designId;
  state.grid[i].housePattern=TownHouses.patterns.includes(pattern)?pattern:TownHouses.drawPattern();
}
if(RESIDENTIAL_LEVELS[b.id])state.grid[i].residentialLevel=0;
footprint.slice(1).forEach(index=>{state.grid[index]={id:'occupied',anchor:i};});
const previousLevel=state.level,lv=refreshTownLevel();
if(lv>previousLevel){toast('🎉 街がレベル '+lv+' にアップ！');}
else toast(RESIDENTIAL_LEVELS[b.id]?b.name+'の建設予定地を置いたよ！':b.name+'を'+b.cols+'×'+b.rows+'マスで建てたよ！');
const newUnlocks=queueLevelUnlocks(previousLevel);
sync();update();save(false);
if(newUnlocks)showInfraUnlockGuide();
return true;
}
function demolishAt(anchor){
if(!Number.isInteger(anchor)||!state.grid[anchor]||state.grid[anchor].id==='occupied'){toast('撤去する建物が見つからないよ');return;}
const item=state.grid[anchor];
if(item.id==='road'){
state.grid[anchor]=null;toast('道路を撤去！');
}else{
const b=BUILDINGS.find(x=>x.id===item.id);
if(!b){toast('この建物は撤去できないよ');return;}
if(state.activeFactory===anchor)state.activeFactory=null;
state.population=Math.max(0,state.population-residentialStats(item,b).pop);
const refund=refundCost(item,b);credit(refund);
clearBuilding(anchor);toast('建物を撤去！ 返金：'+(Object.keys(refund).length?costLabel(refund):'なし'));
}
refreshTownLevel();
sync();update();save(false);
}
function showReadingProgress(k,level){
  state.current=null;state.answered=true;
  document.getElementById('factoryQuizContent').classList.add('reading-quiz');
  const heading=document.getElementById('quizHeading');
  heading.textContent='📖 英語の長文穴埋め ｜ '+level.label+'目安';
  document.getElementById('quizHint').textContent='生産：'+MATERIALS[k].name+' ｜ 正解で建材 ＋'+level.reward+'個';
  document.getElementById('quizPrompt').textContent='';
  document.getElementById('quizPassage').hidden=true;
  document.getElementById('question').hidden=true;
  document.getElementById('speak').disabled=true;
  document.getElementById('next').disabled=true;
  document.getElementById('answers').replaceChildren();
  document.getElementById('feedback').textContent='AIが長文問題を作っています…';
  heading.scrollIntoView({block:'start'});
}
async function nextQuiz(){
const facility=activeProductionFacility(),k=state.activeMaterial;
if(!quizBasedFactory(facility)||PRODUCTION_CATALOG[k]?.facility!==facility||!resourceUnlocked(k)||!starterGuideAllowsMaterial(k))return;
studyTimer.cancel();
cancelReadingRequest();
const long=facility===HIGH_TECH_FACTORY.id;
const level=long?READING_LEVELS[readingTier]:null;
const pending=state.reviews[level?.key??factoryTier]||[];
const due=pending.find(entry=>entry.left===0);
renderFactoryTiers(k);
renderReadingTiers(k,long);
let source='';
if(long){
const previous=state.current?.readingRow;
let generated=null;
if(!due&&readingAI){
  const request=readingRequest=new AbortController();
  showReadingProgress(k,level);
  try{generated=await readingAI.generate(readingTier,pending,request.signal,previous);}
  catch{ /* The existing graded deck remains playable if generation fails. */ }
  if(request!==readingRequest||request.signal.aborted)return;
  readingRequest=null;
  if(activeProductionFacility()!==facility||state.activeMaterial!==k||level!==READING_LEVELS[readingTier])return;
}
const readingRow=due?.reading??generated?.row??readingDecks.get(level.key).next(previous,pending);
if(!readingRow){
  document.getElementById('feedback').textContent='問題を作れませんでした。級を選び直してね。';
  return;
}
source=due?'復習':generated?generated.source+'で生成':'予備問題';
state.current=Object.assign([...readingRow],{readingRow,readingKey:level.key,material:k});
}else{
state.current=nextFactoryWord(factoryTier,pending,due);
state.current.material=k;
}
state.answered=false;
document.getElementById('speak').disabled=false;
document.getElementById('quizHint').textContent=long?'生産：'+MATERIALS[k].name+' ｜ 正解で建材 ＋'+level.reward+'個':'正解で'+MATERIALS[k].name+' ＋'+factoryYield(k,state.current.tier)+'個、コイン ＋'+FACTORY_COINS[state.current.tier]+'枚';
document.getElementById('factoryQuizContent').classList.toggle('reading-quiz',long);
document.getElementById('quizHeading').textContent=long?'📖 長文穴埋め ｜ '+level.label+'目安 ｜ '+source:'英単語 No.'+state.current.number+' ｜ 難易度 '+state.current.tier+'/5';
document.getElementById('quizPrompt').textContent=due?(long?'復習｜もう一度、空欄に入る語句を選ぼう。':'復習｜この英語の意味はどれ？'):long?'英文を読んで、空欄に入る語句を選ぼう。':'この英語の意味はどれ？';
const passage=document.getElementById('quizPassage');passage.hidden=!long;passage.replaceChildren();
const word=document.getElementById('question');word.hidden=long;word.textContent=long?'':state.current[0];
const speak=document.getElementById('speak');speak.setAttribute('aria-label',long?'本文を聞く':'発音を聞く');
if(long){
  const [before,after]=state.current[3].split('___');
  const blank=document.createElement('span');blank.className='cloze-blank';blank.textContent='___';
  passage.append(before,blank,after);
}
document.getElementById('feedback').textContent=long?'空欄の前後をヒントにしてね。':'正しい意味を選んでね！';
document.getElementById('next').disabled=true;
const root=document.getElementById('answers');root.replaceChildren();
const options=[...state.current[2]];
if(long)root.lang='en';else root.removeAttribute('lang');
root.dataset.count=String(options.length);
const question=state.current;
for(let i=options.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[options[i],options[j]]=[options[j],options[i]];}
for(const opt of options){const b=document.createElement('button');b.type='button';b.className='answer';b.textContent=opt;b.addEventListener('click',()=>{if(question===state.current)answer(opt,b)});root.appendChild(b);}
if(long)document.getElementById('quizHeading').scrollIntoView({block:'start'});
studyTimer.begin();
}
function answer(opt,btn){
const k=state.activeMaterial,facility=activeProductionFacility();
if(state.answered||!state.current||!quizBasedFactory(facility)||PRODUCTION_CATALOG[k]?.facility!==facility||!resourceUnlocked(k)||!starterGuideAllowsMaterial(k)||!state.current[2].includes(opt))return;
const long=facility===HIGH_TECH_FACTORY.id,tier=state.current.tier;
if(!long&&(state.current.material!==k||!Number.isInteger(tier)||tier<FACTORY_MIN[k]||tier>5||tier!==factoryTier))return;
const level=long?READING_LEVELS[readingTier]:null;
if(long&&(state.current.readingKey!==level.key||state.current.material!==k))return;
const amount=long?level.reward:factoryYield(k,tier);
state.answered=true;const ok=opt===state.current[1];
StudyHistory.record(state.studyHistory,long?'reading':'words',ok,studyTimer.finish());
if(long){
  const blank=document.querySelector('#quizPassage .cloze-blank');
  if(blank){blank.textContent=state.current[1];blank.classList.add('filled');}
}
const corrected=!long&&ok&&state.reviews[tier]?.some(q=>q.prompt===state.current[0]&&q.left===0);
recordQuizAnswer(long?level.key:tier,state.current[0],ok,state.current.readingRow);
MayorMissions.recordAnswer(state.missions,ok,level?.key);
if(!long&&ok)MayorMissions.measureWords(state.missions,state.mastery,WORDS_PER_TIER,corrected?[state.current.number]:[]);
document.querySelectorAll('#answers .answer').forEach(b=>{b.disabled=true;if(b.textContent===state.current[1])b.classList.add('correct');});
if(ok){
state.solved++;changeResource(k,amount);if(!long)changeResource('coin',FACTORY_COINS[tier]);
document.getElementById('feedback').textContent=long?'🎉 正解！ '+MATERIALS[k].name+' を'+amount+'個作ったよ。':'🎉 正解！ '+state.current[0]+' = '+state.current[1]+'　'+MATERIALS[k].name+' +'+amount+'、コイン +'+FACTORY_COINS[tier]+'枚をゲット！';
}else{btn.classList.add('wrong');document.getElementById('feedback').textContent='おしい！ 正解は「'+state.current[1]+'」だよ。'+(long?'同じ級で':'同じ難易度で')+'3問解いたあとに復習しよう！';}
if(!long){
const level=wordLevel(state.current.number);
document.getElementById('feedback').textContent+='　定着Lv.'+level+'（'+level*20+'%）';
}
document.getElementById('next').disabled=false;update();save(false);renderProductionChoices();
}
document.getElementById('speak').addEventListener('click',()=>{if(!state.current)return;if(!('speechSynthesis'in window)){toast('このブラウザでは発音機能を使えません');return}speechSynthesis.cancel();const reading=state.current[3];const spoken=reading?reading.replace('___',state.answered?state.current[1]:'blank'):state.current[0];const u=new SpeechSynthesisUtterance(spoken);u.lang='en-US';u.rate=.85;speechSynthesis.speak(u)});
document.getElementById('next').addEventListener('click',nextQuiz);document.getElementById('save').addEventListener('click',()=>save(true));
document.getElementById('menuToggle').addEventListener('click',()=>setMenuOpen(!document.getElementById('gameMenu').classList.contains('open')));
document.getElementById('changeHouseDesign').addEventListener('click',()=>openHousePicker(placementBuildingId));
const learningMenuToggle=document.getElementById('learningMenuToggle');
learningMenuToggle.addEventListener('click',()=>{
const open=learningMenuToggle.getAttribute('aria-expanded')==='false';
if(open&&document.getElementById('gameMenu').classList.contains('open'))setMenuOpen(false);
setLearningMenuOpen(open);
});
document.getElementById('closeLearningMenu').addEventListener('click',()=>{
setLearningMenuOpen(false);
learningMenuToggle.focus({preventScroll:true});
});
function bindStudy(){
const el=id=>document.getElementById(id);
const showHistory=StudyHistory.bind();
const dialog=el('studyDialog'),lookup=el('studyLookup'),query=el('studyQuery'),filter=el('studyFilter');
const percent=(n,total)=>(100*n/total).toFixed(1)+'%';
function add(parent,tag,text,cls){
const child=document.createElement(tag);
if(cls)child.className=cls;
if(text!==undefined)child.textContent=text;
parent.append(child);return child;
}
STUDY_LABELS.forEach((label,i)=>filter.add(new Option('Lv.'+i+' '+label,i)));
function listWords(){
if(!lookup.open)return;
const q=query.value.trim().toLowerCase(),fragment=document.createDocumentFragment();
FACTORY_WORDS.forEach(([word,meaning],i)=>{
const n=i+1,l=wordLevel(n);
if(filter.value!==''&&l!==Number(filter.value))return;
if(q&&!word.toLowerCase().includes(q)&&!meaning.includes(q)&&String(n)!==q)return;
const row=add(fragment,'div',undefined,'studyWord');
const title=add(row,'span','No.'+n+'　'+word);
add(title,'small',meaning);
add(row,'b','Lv.'+l+' ・ '+l*20+'%');
});
if(!fragment.childElementCount)add(fragment,'p','条件に合う単語がありません。');
el('studyWords').replaceChildren(fragment);el('studyWords').scrollTop=0;
}
lookup.addEventListener('toggle',listWords);
query.addEventListener('input',listWords);
filter.addEventListener('change',listWords);
dialog.addEventListener('close',()=>{if(!dialog.open)el('studyWords').replaceChildren();});
el('openStudy').addEventListener('click',()=>{
const total=FACTORY_WORDS.length,counts=Array(6).fill(0),tiers=Array(5).fill(0);
let sum=0;
for(let i=0;i<total;i++){
const l=wordLevel(i+1);counts[l]++;sum+=l;
if(l>=4)tiers[Math.floor(i/WORDS_PER_TIER)]++;
}
const mastered=counts[4]+counts[5];
el('studyRate').textContent=percent(mastered,total);
el('studyTotal').textContent=mastered.toLocaleString('ja-JP')+' / 1,900語';
el('studyProgress').value=mastered;
const stats=el('studyStats'),levels=el('studyLevels'),bands=el('studyTiers');
stats.replaceChildren();levels.replaceChildren();bands.replaceChildren();
add(add(stats,'div','学習済み'),'strong',(total-counts[0])+'語 ・ '+percent(total-counts[0],total));
add(add(stats,'div','平均定着度'),'strong',percent(sum,5*total));
counts.forEach((count,l)=>{
const row=add(levels,'div',undefined,'studyLevel');
row.style.setProperty('--mark',STUDY_COLORS[l]);
add(add(row,'span',STUDY_LABELS[l]),'small','Lv.'+l+' ・ '+l*20+'%');
add(row,'b',count+'語');
});
tiers.forEach((count,i)=>{
const row=add(bands,'div',undefined,'studyTier');
add(row,'span','★'+(i+1));
const bar=add(row,'progress');bar.max=WORDS_PER_TIER;bar.value=count;
bar.setAttribute('aria-label','難易度'+(i+1)+'の習得語数');
add(row,'span',count+' / '+WORDS_PER_TIER+'語');
add(row,'b',percent(count,WORDS_PER_TIER));
});
lookup.open=false;query.value='';filter.value='';
const pending=Object.values(state.reviews).flat().filter(q=>wordNumbers.has(q.prompt)).length;
showHistory(state.studyHistory,state.wordMistakes.length,pending,state.solved);
dialog.showModal();dialog.scrollTop=0;
});
}
bindStudy();
function bindWordBook(){
const book=document.getElementById('wordBook'),rows=document.getElementById('wordRows');
const search=document.getElementById('wordSearch'),tier=document.getElementById('wordTier'),waiting=document.getElementById('wordPending');
const note=document.getElementById('wordBookNote');
function add(parent,tag,value){
const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;
}

function render(){
const query=search.value.trim().toLowerCase();
const pending=new Set(Object.values(state.reviews).flat().map(item=>item.prompt));
const fragment=document.createDocumentFragment();
let count=0;
for(const [word,mistakes] of state.wordMistakes){
const number=wordNumbers.get(word),level=Math.ceil(number/WORDS_PER_TIER);
const meaning=FACTORY_WORDS[number-1][1],due=pending.has(word);
if(tier.value&&level!==Number(tier.value)||waiting.checked&&!due)continue;
if(query&&!word.toLowerCase().includes(query)&&!meaning.includes(query)&&String(number)!==query)continue;
const row=document.createElement('div');
row.className='bookEntry';
const info=document.createElement('div'),stats=document.createElement('div');
add(info,'small','No.'+number+'　★'+level);
add(info,'strong',word).lang='en';
add(info,'span',meaning);
const learned=wordLevel(number);
add(info,'div','定着Lv.'+learned+' ・ '+learned*20+'%').className='wordMastery';
add(stats,'small','誤答 '+mistakes+'回');
add(stats,'b',due?'復習待ち':'復習済み').classList.toggle('pending',due);
row.append(info,stats);
const audio=add(row,'button','🔊');
audio.type='button';audio.dataset.word=word;audio.setAttribute('aria-label',word+' の発音を聞く');
fragment.append(row);count++;
}
if(!count)add(fragment,'p',state.wordMistakes.length?'条件に合う単語がありません。':'通常工場で間違えた英単語がここに記録されます。');
document.getElementById('wordCount').textContent=count+' / '+state.wordMistakes.length+'語・誤答が新しい順';
rows.replaceChildren(fragment);rows.scrollTop=0;note.textContent='';
}
rows.addEventListener('click',e=>{
const word=e.target.closest('button')?.dataset.word;
if(!word)return;
if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){note.textContent='このブラウザでは発音を再生できません。';return;}
const utterance=new SpeechSynthesisUtterance(word);
utterance.lang='en-US';speechSynthesis.cancel();speechSynthesis.speak(utterance);
});
search.addEventListener('input',render);
tier.addEventListener('change',render);
waiting.addEventListener('change',render);
book.addEventListener('close',()=>{if(book.open)return;rows.replaceChildren();search.value='';});
for(const id of ['openWordBook','studyMistakes'])document.getElementById(id).addEventListener('click',()=>{
search.value='';tier.value='';waiting.checked=false;render();book.showModal();
});
}
bindWordBook();
document.getElementById('openStarterGuide').addEventListener('click',()=>{
setMenuOpen(false);
const open=restrictedStarterStep===null;
setStarterGuideOpen(open);
document.getElementById(open?'closeStarterGuide':'menuToggle').focus({preventScroll:true});
});
document.getElementById('closeStarterGuide').addEventListener('click',()=>{
setStarterGuideOpen(false);
document.getElementById('menuToggle').focus({preventScroll:true});
});
const townNameDialog=document.getElementById('townNameDialog');
const townNameInput=document.getElementById('townNameInput');
const townNameStatus=document.getElementById('townNameStatus');
const starterFinishAccount=document.getElementById('starterFinishAccount');
function openTownNameDialog(starterFinish=false){
if(townNameDialog.open)return;
const suggestAccount=starterFinish&&!!townCloud&&!townCloud.active();
document.getElementById('townNameTitle').textContent=starterFinish?'チュートリアル完了！街の名前を決めよう':'街の名前を変更';
document.getElementById('townNameHelp').textContent=starterFinish?'入力した名前を「〇〇の街」と表示します。':'入力した名前を「〇〇の街」と表示します。空欄で保存すると「English Town 3D」に戻ります。';
document.getElementById('starterFinishAccountHelp').hidden=!suggestAccount;
starterFinishAccount.hidden=!suggestAccount;
document.getElementById('cancelTownName').textContent=starterFinish?'あとで':'キャンセル';
document.getElementById('saveTownName').textContent=starterFinish?'名前を保存':'保存';
townNameStatus.hidden=true;
townNameInput.required=starterFinish;
townNameInput.setCustomValidity('');
townNameInput.value=state.townName;
townNameDialog.showModal();
townNameInput.select();
}
document.getElementById('openTownName').addEventListener('click',()=>openTownNameDialog());
townNameInput.addEventListener('input',()=>townNameInput.setCustomValidity(''));
document.getElementById('cancelTownName').addEventListener('click',()=>townNameDialog.close());
document.getElementById('townNameForm').addEventListener('submit',e=>{
e.preventDefault();
const name=townNameInput.value.trim();
if(townNameInput.required&&!name){
townNameInput.setCustomValidity('街の名前を入力してね。');
townNameInput.reportValidity();
return;
}
if(name!==state.townName){
const previousName=state.townName;
state.townName=name;
if(!save(false)){
state.townName=previousName;
townNameStatus.textContent='名前を保存できなかったよ。もう一度試してね。';
townNameStatus.hidden=false;
return;
}
updateTownNameDisplay();
}
townNameDialog.close();
if(e.submitter===starterFinishAccount&&!starterFinishAccount.hidden)townCloud.openAccount();
});
document.getElementById('openLevelProgress').addEventListener('click',openLevelProgress);
document.getElementById('openMaterials').addEventListener('click',openMaterialInventory);
const materialsDialog=document.getElementById('materialsDialog');
let materialsBlankPressed=false;
materialsDialog.addEventListener('pointerdown',e=>{materialsBlankPressed=e.target===materialsDialog;});
materialsDialog.addEventListener('click',e=>{
if(materialsBlankPressed&&e.target===materialsDialog)materialsDialog.close();
materialsBlankPressed=false;
});
document.getElementById('openSatisfactionDetails').addEventListener('click',openSatisfactionDetails);
document.getElementById('finishUnlockSummary').addEventListener('click',finishUnlockSummary);
document.getElementById('closeMenu').addEventListener('click',()=>setMenuOpen(false));
document.getElementById('coverageToggle').addEventListener('click',()=>{policeCoverageVisible=!policeCoverageVisible;refreshPoliceCoverage();update();});
document.getElementById('healthCoverageToggle').addEventListener('click',()=>{healthCoverageVisible=!healthCoverageVisible;refreshHealthCoverage();update();});
document.getElementById('fireCoverageToggle').addEventListener('click',()=>{fireCoverageVisible=!fireCoverageVisible;refreshFireCoverage();update();});

// タッチ操作を優先して拾い、キーボード操作のclickもサポートする。
document.addEventListener('pointerup',handleCancelToolInput,true);
// WebKit can send the follow-up click to the pan button as it moves under the finger.
document.getElementById('cancelTool').addEventListener('touchend',e=>{
  if(!state.selected&&e.cancelable)e.preventDefault();
},{passive:false});
document.addEventListener('click',e=>{if(e.detail===0)handleCancelToolInput(e)},true);
document.getElementById('closeLeisureDetails').addEventListener('click',closeLeisureDetails);
document.getElementById('cancelAction').addEventListener('click',closeActionConfirm);
document.getElementById('cancelPlacement').addEventListener('click',cancelSelectedTool);
document.getElementById('confirmPlacement').addEventListener('click',()=>{if(state.selected==='road')confirmRoadPlacement();else confirmBuildingPlacement();});
document.getElementById('confirmAction').addEventListener('click',runConfirmedAction);
document.getElementById('actionConfirm').addEventListener('click',e=>{if(e.target.id==='actionConfirm')closeActionConfirm()});
const productionConfirmDialog=document.getElementById('productionConfirm');
document.getElementById('cancelProduction')?.addEventListener('click',closeProductionConfirm);
document.getElementById('confirmProduction')?.addEventListener('click',confirmProduction);
productionConfirmDialog?.addEventListener('cancel',e=>{e.preventDefault();closeProductionConfirm();});
productionConfirmDialog?.addEventListener('close',()=>{if(!productionConfirmDialog.open)pendingProduction=null;});
document.getElementById('closeFactoryQuiz').addEventListener('click',()=>setFactoryQuizOpen(false));
document.getElementById('factoryQuizPanel').addEventListener('click',e=>{if(e.target.id==='factoryQuizPanel')setFactoryQuizOpen(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('.hud-dialog[open]')){if(facilityMove||supplyPreview)cancelSelectedTool();closeLeisureDetails();closeActionConfirm();setMenuOpen(false);setFactoryQuizOpen(false)}});
document.getElementById('reset').addEventListener('click',()=>{if(!confirm(townCloud?.active()?'アカウントの街を最初からにしますか？ クラウドにも反映されます。':'ゲストの街とセーブデータを最初からにする？'))return;saveWritable=true;applyTownSave(JSON.parse(blankTownSnapshot()));refreshSwitchedTown();save(false);toast('新しい街をスタート！')});
bindTradeCenter();bindLandExpansion();
rebuildLandMask();load();starterGuideOpen=state.starterGuide==='active';update();init3D();save(false);
// Viewers never switch the active town or call its save, sync or placement paths.
const visitMap=window.TownVisit?.create({buildings:BUILDINGS,industry:PRODUCTION_FACILITIES,residentialLevel,seededRandom});
function townVisitLayout(){
  if(!visitMap)throw Error('見学機能を読み込めなかったよ。ページを再読み込みしてね。');
  return visitMap.encode(state.grid);
}
function startTownVisit(data,surface,onError){
  const previousOverview=overview;
  function restore(){
    setMapOverview(previousOverview);
    categoryFocus.render();
  }
  const options={
    data,surface,renderer,scene,landscapeBatches,spacing:CELL_SPACING,buildings:BUILDINGS,
    detail:updateMapDetail,batch:rebuildRoadBatches,lighting:townLighting,
    shared:()=>new Set([...houseShapes.values(),...plantShapes.values(),...facilityShapes.values()]),
    facade(cell){
      const catalog=homeCatalog(cell.id),design=catalog?.byId.get(homeDesignId(cell));
      return design&&catalog.resolve?.(design,homePattern(cell));
    },
    model(i){
      const cell=data.grid[i];
      if(cell.id==='road')return makeRoad(i,data.grid);
      const mesh=makePlacedBuilding(cell,i);
      const spec=roadFacingBuildings.get(cell.id);
      if(spec&&residentialLevel(cell)>0)faceEntranceToRoad(mesh,i,spec,data.grid);
      return mesh;
    }
  };
  let view;
  try{view=window.TownVisitView.create(options);}
  catch(e){restore();throw e;}
  activeVisit={frame(seconds){
    try{view.frame(seconds);}catch(e){onError();}
  }};
  return {...view,close(){
    activeVisit=null;
    try{view.dispose();}finally{restore();}
  }};
}
document.getElementById('toggleGuestResources').addEventListener('click',()=>{
if(!guestModeAvailable)return;
guestUnlimited=!guestUnlimited;
renderGuestResources();
update();
toast(guestUnlimited?'∞ ゲスト無限モードをオンにしたよ。':'ゲスト無限モードをオフにしたよ。');
});
const friendTrade=window.TownFriendTrade?.create({
  materials:MATERIALS,land:TRADE_EXCHANGE.land,unlock:k=>acquisitionSource(k).level,
  center:TRADE_CENTER,maxQuantity:TRADE_MAX_QUANTITY,
  levelOf:town=>developerResourcesEnabled()?DEVELOPER_TOWN_LEVEL:town.highestTownLevel
});
function applyFriendTrade(change){
  friendTrade.apply(state,change);
  update();
  if(activeTradeCenter())renderTradeMode(tradeMode==='exchange'?exchangeItem.value:tradeItem.value);
}
if(typeof window.createTownCloud==='function'){
townCloud=window.createTownCloud({snapshot:()=>saveWritable?townSnapshot():null,blank:blankTownSnapshot,apply:applyCloudTown,guest:restoreGuestTown,refreshResources:update,guestAvailability:updateGuestAvailability,
  salesEnabled,showSales,market:friendTrade,canTrade:()=>saveWritable&&activeTradeCenter()&&!guestInfiniteResourcesEnabled(),applyTrade:applyFriendTrade});
townCloud.start();
}else updateGuestAvailability(true);
if(typeof window.setupTownFriends==='function')window.setupTownFriends(()=>townCloud?.friendSession(),townVisitLayout,window,
  {decode:visitMap?.decode,start:startTownVisit,exit:()=>setMenuOpen(false)});
if(friendTrade&&window.setupFriendTrade)marketUI=window.setupFriendTrade({
  market:friendTrade,town:()=>state,cloud:townCloud,active:activeTradeCenter,developer:developerResourcesEnabled
});
})();
