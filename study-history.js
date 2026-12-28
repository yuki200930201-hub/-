'use strict';
const StudyHistory=(()=>{
  const subjects=['words','reading'];
  const two=n=>String(n).padStart(2,'0');
  const dayKey=date=>[date.getFullYear(),two(date.getMonth()+1),two(date.getDate())].join('-');
  const localDate=day=>new Date(day+'T12:00:00');
  const empty=()=>({answers:0,correct:0,ms:0});

  // Save one aggregate per local answer date and subject. Neither the old
  // solved count nor the review queue contains a complete answer history.
  function clean(raw){
    const days={};
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return days;
    for(const [day,row] of Object.entries(raw)){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||dayKey(localDate(day))!==day)continue;
      for(const key of subjects){
        const entry=row?.[key];
        if(!entry)continue;
        const {answers,correct,ms}=entry;
        if(![answers,correct,ms].every(Number.isSafeInteger)||answers<1||correct<0||correct>answers||ms<0)continue;
        (days[day]??={})[key]={answers,correct,ms};
      }
    }
    return days;
  }
  function record(days,subject,correct,ms,date=new Date()){
    const day=days[dayKey(date)]??={};
    const entry=day[subject]??=empty();
    entry.answers++;
    if(correct)entry.correct++;
    entry.ms+=Math.round(ms);
  }
  function sum(rows,subject){
    const total=empty();
    for(const row of rows)for(const key of subjects){
      if(subject!=='all'&&key!==subject)continue;
      const entry=row?.[key];
      if(!entry)continue;
      total.answers+=entry.answers;
      total.correct+=entry.correct;
      total.ms+=entry.ms;
    }
    return total;
  }
  function week(days,subject,end){
    return Array.from({length:7},(_,i)=>{
      const date=localDate(end);
      date.setDate(date.getDate()+i-6);
      const day=dayKey(date);
      return {day,...sum([days[day]],subject)};
    });
  }

  // Only a submitted question commits the visible intervals. The question
  // clock is transient, so it cannot leak into a save or another town.
  function clock(now=()=>performance.now()){
    let active=false,start=null,elapsed=0;
    function visible(show){
      if(!active)return;
      if(show){
        if(start===null)start=now();
      }else if(start!==null){
        elapsed+=Math.max(0,now()-start);
        start=null;
      }
    }
    function cancel(){active=false;start=null;elapsed=0;}
    function begin(show){cancel();active=true;visible(show);}
    function finish(){
      visible(false);
      const ms=elapsed;
      cancel();
      return ms;
    }
    return {begin,cancel,visible,finish};
  }
  function bindClock(){
    const timer=clock();
    const visible=()=>!document.hidden&&document.hasFocus()&&!document.querySelector('dialog[open]');
    const resume=()=>timer.visible(visible()),pause=()=>timer.visible(false);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('pagehide',pause);
    window.addEventListener('pageshow',resume);
    window.addEventListener('blur',pause);
    window.addEventListener('focus',resume);
    // The material exchange confirmation can cover a reading question.
    const observer=new MutationObserver(resume);
    for(const dialog of document.querySelectorAll('dialog'))observer.observe(dialog,{attributeFilter:['open']});
    return {begin:()=>timer.begin(visible()),cancel:timer.cancel,finish:timer.finish};
  }

  const number=n=>n.toLocaleString('ja-JP');
  const shortDate=day=>Number(day.slice(5,7))+'/'+Number(day.slice(8));
  const accuracy=entry=>entry.answers?entry.correct*100/entry.answers:null;
  const rate=entry=>entry.answers?Number(accuracy(entry).toFixed(1))+'%':'—';
  function duration(ms){
    if(ms>0&&ms<1000)return '1秒未満';
    const seconds=Math.floor(ms/1000),minutes=Math.floor(seconds/60);
    if(minutes>=60)return number(Math.floor(minutes/60))+'時間'+minutes%60+'分';
    return (minutes?minutes+'分':'')+seconds%60+'秒';
  }
  function scale(entries,metric){
    const values=entries.map(row=>metric==='accuracy'?accuracy(row):row[metric]);
    const peak=Math.max(...values);
    const [step,unit]=metric==='ms'?(peak>=3600000?[3600000,'時間']:peak>=60000?[60000,'分']:[1000,'秒']):[1,'問'];
    const max=metric==='accuracy'?100:Math.max(2,Math.ceil(peak/step/2)*2);
    return {
      ticks:[max,max/2,0].map(n=>n+(metric==='accuracy'?'%':unit)),
      heights:values.map(n=>n===null?null:100*n/(max*step))
    };
  }
  function bind(){
    const el=id=>document.getElementById(id);
    const dialog=el('studyDialog'),subject=el('studySubject'),plot=el('studyPlot');
    const previous=el('studyPrevious'),next=el('studyNext'),detail=el('studyDay');
    const views=el('studyViews').querySelectorAll('button'),metrics=el('studyMetrics').querySelectorAll('button');
    const columns=el('studyDays'),lines=el('studyLines');
    let days,today,first,end,entries,selected,metric;
    function changeView(view){
      for(const button of views){
        const panel=el(button.getAttribute('aria-controls'));
        panel.hidden=button!==view;
        button.setAttribute('aria-pressed',String(!panel.hidden));
      }
      dialog.scrollTop=0;
    }
    function inspect(i){
      selected=i;
      const entry=entries[i];
      for(const [index,button] of [...columns.children].entries()){
        button.setAttribute('aria-pressed',String(index===i));
      }
      detail.replaceChildren();
      const label=document.createElement('strong');
      label.textContent=entry.day.slice(0,4)===today.slice(0,4)
        ?shortDate(entry.day)+(entry.day===today?'（今日）':''):entry.day.replaceAll('-','/');
      detail.append(label);
      if(!entry.answers){
        detail.append('解答なし');
        return;
      }
      const counts=number(entry.answers)+'問中'+number(entry.correct)+'問正解';
      const info=document.createElement('span');
      info.append(counts+'（'+rate(entry)+'）',document.createElement('br'),'学習時間　'+duration(entry.ms));
      detail.append(info);
    }
    function draw(){
      for(const button of metrics)button.setAttribute('aria-pressed',String(button.dataset.metric===metric));
      const {ticks,heights}=scale(entries,metric);
      el('studyAxis').replaceChildren(...ticks.map(value=>{
        const label=document.createElement('span');label.textContent=value;return label;
      }));
      lines.replaceChildren();
      entries.forEach((row,i)=>{
        const button=columns.children[i],height=heights[i];
        const label=shortDate(row.day);
        const summary=row.answers?row.answers+'問中'+row.correct+'問正解、正答率'+rate(row)+'、学習時間'+duration(row.ms):'解答なし';
        button.setAttribute('aria-label',row.day.replaceAll('-','/')+'　'+summary);
        button.title=summary;
        button.className=!row.answers?'':metric==='accuracy'?'studyPoint':'studyBar';
        button.style.setProperty('--amount',(height??0)+'%');
        button.lastElementChild.textContent=label;
        // Leave real gaps on days without answers. A zero score gets a dot.
        if(metric==='accuracy'&&i&&height!==null&&heights[i-1]!==null){
          const line=document.createElementNS('http://www.w3.org/2000/svg','line');
          line.setAttribute('x1',i*100-50);line.setAttribute('y1',100-heights[i-1]);
          line.setAttribute('x2',i*100+50);line.setAttribute('y2',100-height);
          lines.append(line);
        }
      });
      inspect(selected);
    }
    function showWeek(last){
      end=last;
      entries=week(days,subject.value,end);
      const start=entries[0].day;
      previous.disabled=!first||first>=start;
      next.disabled=end>=today;
      el('studyDates').textContent=shortDate(start)+' 〜 '+shortDate(end);
      const empty=el('studyEmpty');
      const populated=entries.some(row=>row.answers);
      plot.hidden=detail.hidden=el('studyMetrics').hidden=!populated;
      empty.hidden=populated;
      if(!populated){
        const prompt=subject.value==='reading'?'ハイテク工場で長文':subject.value==='words'?'通常工場で英単語':'工場で問題';
        empty.textContent=first?'この7日間は解答がありません。':prompt+'に答えると、ここに記録が表示されます。';
      }
      selected=6;
      while(selected>0&&!entries[selected].answers)selected--;
      draw();
    }
    function summarize(){
      const key=subject.value;
      const total=sum(Object.values(days),key);
      first=Object.keys(days).filter(day=>key==='all'||days[day][key]).sort()[0];
      el('studySince').textContent=first?first.replaceAll('-','/')+' から':'次の解答から記録';
      el('studyAccuracy').textContent=rate(total);
      el('studyCorrect').textContent=number(total.correct)+'問正解';
      el('studyAnswers').textContent=number(total.answers)+'問';
      el('studyTime').textContent=duration(total.ms);
      showWeek(end);
    }
    for(let i=0;i<7;i++){
      const button=document.createElement('button');
      button.type='button';
      button.append(document.createElement('i'),document.createElement('span'));
      button.addEventListener('click',()=>inspect(i));
      columns.append(button);
    }
    for(const button of views)button.addEventListener('click',()=>changeView(button));
    for(const button of metrics)button.addEventListener('click',()=>{metric=button.dataset.metric;draw();});
    subject.addEventListener('change',summarize);
    function shift(delta){
      const date=localDate(end);
      date.setDate(date.getDate()+delta);
      showWeek(dayKey(date));
    }
    previous.addEventListener('click',()=>shift(-7));
    next.addEventListener('click',()=>shift(7));
    return (history,mistakes,pending,solved)=>{
      days=history;
      today=end=dayKey(new Date());
      subject.value='all';
      metric='accuracy';
      el('studyLegacy').hidden=solved<=sum(Object.values(days),'all').correct;
      el('studyMistakeCount').textContent=number(mistakes)+'語 ・ 復習待ち '+number(pending)+'語';
      changeView(views[0]);
      summarize();
    };
  }
  return {clean,record,sum,week,clock,bindClock,rate,duration,scale,bind};
})();
