'use strict';

function createMayorDialog({getProgress,claim,blocked,materialName}) {
  const dialog=document.getElementById('mayorDialog');
  const list=document.getElementById('missionList');
  const status=document.getElementById('missionStatus');
  const filters=document.querySelectorAll('#missionFilters button');
  const all=document.getElementById('claimMissions');
  const meter=document.getElementById('missionMeter');
  const notice=document.getElementById('missionNotice');
  const expanded=new Set();
  const format=n=>n.toLocaleString('ja-JP',{maximumFractionDigits:2});
  let filter='all',timer,order=[],waitingFor=null,queued=0,hasOffice=false;
  const newBadges=[];
  const tips={
    solved:'通常工場の英単語とハイテク工場の長文を合わせた正解数。',
    streak:'両方の工場での最高連続正解数。間違えると連続記録は最初から。',
    review:'間違えた単語の復習正解、または時間を置いた定着Lv.3以上への昇格で、1語につき1回だけ数えるよ。',
    days:'端末の日付で、英単語か長文に正解した日を1日ずつ数えるよ。',
    happy:'完成した住宅がある街で、施設ボーナスを除いた満足度が100%のときの最高人口。',
    future:'スマートハウス・エコタワー・メガタワーが対象だよ。',
    bonus:'満足度の詳細にある、公園と娯楽を合わせた街のボーナス。',
    trade:'土地・住宅用アイテムやグリーンメダルへの交換が対象だよ。',
    plots:'アイテムで解放した区画を数えるよ。最初から使える土地は含まないよ。'
  };
  function element(parent,tag,cls,text) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text!==undefined) el.textContent=text;
    parent.append(el);
    return el;
  }
  function describe(reward) {
    const parts=[];
    for (const [k,n] of Object.entries(reward)) {
      if (k==='land_deed'||k==='development_permit') continue;
      if (k==='coin') parts.push(format(n)+'コイン');
      else if (k==='survey_map') parts.push('土地拡張3種 各'+n+'個');
      else if (k==='park_coin') parts.push('グリーンメダル '+n+'枚');
      else parts.push(materialName(k)+' '+n+'個');
    }
    return parts.join(' ＋ ');
  }
  function progress(parent,theme,value,target) {
    const line=element(parent,'div','mission-progress');
    const bar=element(line,'progress');
    bar.max=target;bar.value=value;
    bar.setAttribute('aria-label',theme.title+'の進捗');
    element(line,'span','',format(Math.floor(value*100)/100)+' / '+format(target)+theme.unit);
  }
  function showStage(parent,row,stage,detail,disabled) {
    const {theme,value,ready}=row;
    const reached=value>=stage.target,available=ready.includes(stage);
    const part=element(parent,'div','mission-stage'+(available?' available':''));
    const goal=element(part,'div','mission-goal');
    if (detail) element(goal,'span','mission-number',theme.stages.indexOf(stage)+1);
    element(goal,'span','',theme.goal.replace('{}',format(stage.target)));
    if (!reached) progress(part,theme,value,stage.target);
    const footer=element(part,'div','mission-prize');
    const reward=element(footer,'span','mission-reward');
    const stars=element(reward,'b','', '★'+stage.stars);
    stars.setAttribute('aria-label','難易度'+stage.stars);
    element(reward,'span','',describe(stage.reward));
    if (stage.reward.survey_map && detail) element(part,'small','mission-set','測量図・土地の権利書・開発許可証が各1個');
    if (available) {
      const button=element(footer,'button','mission-claim','受け取る');
      button.type='button';button.dataset.claim=stage.id;
      button.setAttribute('aria-label',theme.title+' 第'+(theme.stages.indexOf(stage)+1)+'段階を受け取る');
      button.disabled=disabled;
    } else if (reached) element(footer,'span','mission-claimed','✓ 受取済み');
  }
  function cardFor(row,disabled) {
    const {theme,count,ready}=row,key=theme.key;
    const card=document.createElement('article');
    card.className='mission-card '+theme.category;
    card.dataset.topic=key;
    const open=expanded.has(key);
    const toggle=element(card,'button','mission-toggle');
    toggle.type='button';toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-controls','goal-'+key);
    element(toggle,'span','mission-icon',theme.icon).setAttribute('aria-hidden','true');
    element(toggle,'span','mission-name',theme.title);
    element(toggle,'span','mission-stages',count+' / '+theme.stages.length);
    element(toggle,'span','mission-arrow').setAttribute('aria-hidden','true');
    const body=element(card,'div','mission-body');body.id='goal-'+key;
    const next=theme.stages[count];
    if (open) {
      const hint=tips[key]||(key.startsWith('reading')?'街Lv.30で解放されるハイテク工場の長文問題に挑戦しよう。':'');
      if (hint) element(body,'p','mission-tip',hint);
      for (const stage of theme.stages) showStage(body,row,stage,true,disabled);
    } else {
      const preview=ready[0] || (filter==='done' ? theme.stages[count-1] : next) || theme.stages.at(-1);
      showStage(body,row,preview,false,disabled);
      if (next && next!==preview && filter!=='done') {
        element(body,'div','mission-next','次の目標　'+theme.goal.replace('{}',format(next.target)));
        progress(body,theme,row.value,next.target);
      }
    }
    return card;
  }
  function render(reset=false) {
    const {rows,done,total,pending}=MayorMissions.summary(getProgress());
    const reason=blocked();
    document.getElementById('missionCount').textContent=done+' / '+total;
    document.getElementById('missionPercent').textContent=(done*100/total)+'%';
    meter.max=total;meter.value=done;
    document.getElementById('missionReady').textContent='受取可能　'+pending.length+'件';
    all.disabled=!pending.length||!!reason;
    status.textContent=reason;
    for (const button of filters) button.setAttribute('aria-pressed',String(button.dataset.filter===filter));
    const visible=rows.filter(({theme,count})=>filter==='all'||filter===theme.category||(filter==='done'&&count>0));
    if (reset) {
      const group=row=>row.ready.length ? 0 : row.count<row.theme.stages.length ? 1 : 2;
      order=visible.sort((a,b)=>group(a)-group(b)).map(r=>r.theme.key);
    }
    const fragment=document.createDocumentFragment();
    for (const key of order) {
      const row=visible.find(r=>r.theme.key===key);
      if (row) fragment.append(cardFor(row,!!reason));
    }
    if (!visible.length) element(fragment,'p','mission-empty','最初のミッションを達成すると、ここに記録されるよ。');
    const scroll=reset?0:list.scrollTop;
    list.replaceChildren(fragment);list.scrollTop=scroll;
  }
  dialog.addEventListener('click',e=>{
    if (e.target===dialog) {
      const r=dialog.getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
      return;
    }
    const button=e.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.filter) {
      filter=button.dataset.filter;expanded.clear();render(true);return;
    }
    const card=button.closest('.mission-card');
    if (button.classList.contains('mission-toggle')) {
      const key=card.dataset.topic;
      if (expanded.has(key)) expanded.delete(key); else expanded.add(key);
      const row=MayorMissions.summary(getProgress()).rows.find(r=>r.theme.key===key);
      const replacement=cardFor(row,!!blocked());
      card.replaceWith(replacement);
      replacement.querySelector('button').focus({preventScroll:true});
      if (expanded.has(key)) list.scrollTop+=replacement.getBoundingClientRect().top-list.getBoundingClientRect().top-8;
      return;
    }
    if (button.dataset.claim) {
      const result=claim(button.dataset.claim);
      if (result.error) {status.textContent=result.error;return;}
      render();
      status.textContent=result.count+'件受け取りました　'+describe(result.gain);
      const target=card ? list.querySelector('[data-topic="'+card.dataset.topic+'"] .mission-toggle') : dialog.querySelector('[aria-pressed="true"]');
      target?.focus({preventScroll:true});
    }
  });
  function dismissNotice() {
    waitingFor?.removeEventListener('close',showNotice);
    waitingFor=null;queued=0;newBadges.length=0;clearTimeout(timer);notice.hidden=true;
  }
  function open() {
    dismissNotice();expanded.clear();filter='all';render(true);dialog.showModal();list.scrollTop=0;
  }
  function showNotice() {
    // A native modal would cover the notice. Combine any unlocks until it closes.
    waitingFor=document.querySelector('dialog[open]');
    if (waitingFor) {waitingFor.addEventListener('close',showNotice,{once:true});return;}
    if (!queued&&!newBadges.length) return;
    notice.replaceChildren();
    if (newBadges.length) {
      const first=newBadges[0];
      const others=newBadges.length>1?' ほか'+(newBadges.length-1)+'件':'';
      element(notice,'div','badge-notice',first.icon+' 実績獲得「'+first.name+'」'+others);
      newBadges.length=0;
    }
    if (queued) {
      element(notice,'span','','🏆 ミッション'+queued+'件達成！');
      element(notice,'span','',hasOffice?'町役場で受け取ろう':'町役場を建てよう');
      queued=0;
    }
    notice.hidden=false;timer=setTimeout(dismissNotice,3000);
  }
  function queueNotice() {
    if (waitingFor) return;
    clearTimeout(timer);
    timer=setTimeout(showNotice,0);
  }
  function notify(n,officeBuilt) {
    queued+=n;hasOffice=officeBuilt;
    queueNotice();
  }
  function notifyAchievements(badges) {
    newBadges.push(...badges);
    queueNotice();
  }
  return {open,notify,notifyAchievements,dismissNotice,isOpen:()=>dialog.open};
}
