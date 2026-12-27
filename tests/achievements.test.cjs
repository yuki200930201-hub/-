'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>readFileSync(path.join(__dirname,'..',name),'utf8');
const game=read('game.js');
const {A,M}=vm.runInNewContext(read('mayor-missions.js')+'\n'+read('achievements.js')+
  '\n({A:TownAchievements,M:MayorMissions})');

test('24 medals use reachable records, require every condition, and have no economic effect',()=>{
  const limits=Object.fromEntries(M.themes.map(t=>[t.key,t.stages.at(-1).target]));
  assert.equal(new Set(A.badges.map(b=>b.name)).size,24);
  for(const category of ['study','town','combo'])
    assert.equal(A.badges.filter(b=>b.category===category).length,8);
  assert.equal(A.earned(M.clean().best).length,0);
  assert.equal(A.earned(M.clean({best:limits}).best).length,24);
  for(const b of A.badges){
    const records=Object.fromEntries(b.goals.map(g=>[g.key,g.target]));
    assert.ok(A.earned(Object.freeze(records)).includes(b));
    for(const g of b.goals){
      assert.ok(g.label&&g.target>0&&g.target<=limits[g.key]);
      assert.ok(!A.earned({...records,[g.key]:g.target-1}).includes(b));
    }
    if(b.category==='combo'){
      const sources=new Set(b.goals.map(g=>M.themes.find(t=>t.key===g.key).category));
      assert.equal(sources.size,2);
    }
  }
});

test('existing town history unlocks medals without the residence and survives demolition and reload',()=>{
  const state={missions:M.clean({claimed:['solved-2'],best:{population:5}}),solved:0,population:0,
    highestTownLevel:1,land:{bought:[]},grid:[]};
  const before=JSON.stringify(state.missions);
  const names=()=>Array.from(A.earned(state.missions.best),b=>b.name);
  assert.deepEqual(names(),['はじまりの一問','新米市長']);
  assert.equal(JSON.stringify(state.missions),before);
  for(const grid of [[{id:'mayor_residence'}],[],[{id:'town_office'}]]){
    state.grid=grid;
    M.measureTown(state,new Map(),{score:100,totalDemand:0},{total:0,byHome:new Map()});
    state.missions=M.clean(JSON.parse(JSON.stringify(state.missions)));
    assert.deepEqual(names(),['はじまりの一問','新米市長']);
    assert.deepEqual([...state.missions.claimed],['solved-2']);
  }
});

test('announcements skip load, tutorial and repeated updates, and group simultaneous unlocks',()=>{
  const announcements=[],ctx={TownAchievements:A,state:{missions:M.clean({best:{solved:1}})},
    starterGuideOpen:false,starterFinishPending:false,
    mayorDialog:{notifyAchievements:badges=>announcements.push(Array.from(badges,b=>b.name))}};
  const update=vm.runInNewContext(game.slice(game.indexOf('let achievements=null;'),game.indexOf('const missionTypes='))+'updateAchievements',ctx);
  update();
  ctx.starterGuideOpen=true;
  ctx.state.missions.best.streak=15;
  update();ctx.starterGuideOpen=false;update();
  assert.equal(announcements.length,0);
  Object.assign(ctx.state.missions.best,{population:5,solved:10,homes:1,roads:1});
  update();update();
  assert.deepEqual(announcements,[['わが家のある街','新米市長']]);
});

test('the residence catalogue filters by category and status, resetting on reopen',()=>{
  function element(){
    return {children:[],dataset:{},setAttribute(k,v){this[k]=v;},addEventListener(k,f){this[k]=f;},
      append(e){this.children.push(e);},replaceChildren(...nodes){this.children=nodes;},showModal(){this.open=true;}};
  }
  const nodes={},tabs=['all','study','town','combo'].map(category=>({...element(),dataset:{category}}));
  const document={getElementById:id=>nodes[id]??=element(),querySelectorAll:()=>tabs,createElement:element};
  const open=vm.runInNewContext(read('achievements.js')+'\nTownAchievements.createDialog()',{document});
  open({solved:10,population:5});
  const {achievementDialog:dialog,achievementList:list,achievementStatus:status}=nodes;
  assert.equal(dialog.open,true);assert.equal(list.children.length,24);
  assert.equal(nodes.achievementCount.textContent,'2 / 24');
  tabs[3].click();assert.equal(list.children.length,8);
  status.value='earned';status.change();
  assert.equal(list.children.length,1);
  assert.match(list.children[0].className,/combo earned/);
  tabs[2].click();assert.equal(list.children[0].className,'badge-empty');
  status.value='locked';status.change();assert.equal(list.children.length,8);
  dialog.open=false;open({});
  assert.equal(status.value,'all');assert.equal(list.children.length,24);
  assert.equal(nodes.achievementCount.textContent,'0 / 24');
});

test('a shared notice preserves simultaneous achievements and missions, and clears queued town data',()=>{
  const notice={hidden:true,parts:[],append(el){this.parts.push(el.textContent);},replaceChildren(){this.parts=[];}};
  const document={getElementById:id=>id==='missionNotice'?notice:{addEventListener(){}},
    querySelectorAll:()=>[],querySelector:()=>null,createElement:()=>({})};
  let callback=null;
  const dialog=vm.runInNewContext(read('mayor-dialog.js')+'\ncreateMayorDialog({})',{
    document,setTimeout(fn){callback=fn;return 1;},clearTimeout(){callback=null;}
  });
  dialog.notify(1,true);
  dialog.notifyAchievements(A.badges.slice(0,2));
  callback();
  assert.equal(notice.hidden,false);
  assert.match(notice.parts.join(''),/はじまりの一問.*ほか1件.*ミッション1件達成.*町役場/);
  dialog.notifyAchievements(A.badges.slice(2,3));
  dialog.dismissNotice();assert.equal(callback,null);assert.equal(notice.hidden,true);
  dialog.notify(2,false);callback();
  assert.doesNotMatch(notice.parts.join(''),/実績獲得/);
  assert.match(notice.parts.join(''),/町役場を建てよう/);
});

test('only unseen medals trigger a marker, even if earned before the residence is built',()=>{
  const state={missions:M.clean({best:{solved:1}}),grid:[]};
  let saves=0,opened=false;
  const marker={hidden:true};
  const ctx={state,TownAchievements:A,starterGuideOpen:false,starterFinishPending:false,
    residenceGift:marker,residenceAnchor:-1,closeLeisureDetails(){},setMenuOpen(){},
    mayorDialog:{notifyAchievements(){},dismissNotice(){}},showAchievementDialog:()=>opened,
    save(){saves++;return true;}};
  const src=game.slice(game.indexOf('let achievements=null;'),game.indexOf('const missionTypes='));
  const refresh=game.slice(game.indexOf('updateAchievements();'),game.indexOf('currentSupply=satisfaction;'));
  const api=vm.runInNewContext(src+'({openAchievements,refresh(){'+refresh+
    'return Array.from(newAchievements,b=>b.name)}})',ctx);
  const fresh=()=>[...api.refresh()];
  assert.deepEqual(fresh(),[],'do not replay old records');
  Object.assign(state.missions.best,{solved:10,population:5,streak:15});
  assert.deepEqual(fresh(),['集中の達人','新米市長']);
  assert.equal(ctx.residenceAnchor,-1);
  state.grid.push({id:'mayor_residence'});fresh();assert.equal(ctx.residenceAnchor,0);
  state.grid.unshift(null);fresh();assert.equal(ctx.residenceAnchor,1);
  state.grid.fill(null);fresh();assert.equal(ctx.residenceAnchor,-1);
  state.grid[0]={id:'mayor_residence'};fresh();
  api.openAchievements(state.missions.best);
  assert.equal(saves,0,'a dialog that failed to open leaves medals unread');
  assert.equal(fresh().length,2);
  opened=true;api.openAchievements(state.missions.best);
  assert.equal(saves,1);assert.deepEqual(fresh(),[]);
  api.openAchievements(state.missions.best);assert.equal(saves,1);
  state.missions.best.days=14;state.missions.best.solved=70;
  assert.deepEqual(fresh(),['学びの習慣']);
});
