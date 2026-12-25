'use strict';
(function(root){
  const marker='___';
  const normalize=value=>value.trim().toLowerCase().replace(/[.!?]+$/,'');
  function isReading(row){
    if(!Array.isArray(row)||row.length!==4)return false;
    const [id,answer,choices,passage]=row;
    return typeof id==='string'&&/^ai-reading-[a-z0-9-]{1,48}$/.test(id)&&
      typeof answer==='string'&&Array.isArray(choices)&&choices.length===3&&
      choices.every(choice=>typeof choice==='string'&&/^[a-zA-Z][a-zA-Z ,'-]{1,55}$/.test(choice))&&
      new Set(choices.map(normalize)).size===3&&choices.includes(answer)&&
      typeof passage==='string'&&passage.length<=1000&&passage.split(marker).length===2&&
      passage.trim().split(/\s+/).length>=60&&passage.trim().split(/\s+/).length<=120&&
      !/[<>]/.test(passage)&&!passage.toLowerCase().includes(answer.toLowerCase());
  }
  function clean(rows){
    const ids=new Set(),passages=new Set();
    return (Array.isArray(rows)?rows:[]).filter(row=>{
      if(!isReading(row)||ids.has(row[0])||passages.has(normalize(row[3])))return false;
      ids.add(row[0]);passages.add(normalize(row[3]));return true;
    });
  }
  function create(generated,fallback,random=Math.random){
    const primary=clean(generated),all=[...primary,...fallback];
    const byId=new Map(all.map(row=>[row[0],row]));
    const seen=new Set();
    function next(current,pending){
      const due=pending.find(entry=>entry.left===0&&byId.has(entry.prompt));
      if(due)return byId.get(due.prompt);
      const blocked=new Set(pending.map(entry=>entry.prompt));
      const available=rows=>rows.filter(row=>row!==current&&!blocked.has(row[0]));
      const preferred=available(primary);
      let pool=preferred.filter(row=>!seen.has(row[0]));
      if(!pool.length&&preferred.length){seen.clear();pool=preferred;}
      if(!pool.length)pool=available(fallback);
      if(!pool.length)return all.find(row=>!blocked.has(row[0]))||all[0];
      const row=pool[Math.floor(random()*pool.length)];
      seen.add(row[0]);return row;
    }
    return {all,next};
  }
  // A live review carries its own question. Rebuild the grade-specific ID
  // from the text so reloads and interrupted requests cannot mix grades.
  function liveRow(key,{passage,answer,choices}){
    if(typeof passage!=='string'||passage.length>1000||!/^[A-Za-z0-9 _,.!?;:'"()-]+$/.test(passage)||
      !/^[^_]*___[^_]*$/.test(passage)||!/[.!?]$/.test(passage))return null;
    let code=0;
    for(const ch of passage)code=(Math.imul(code,31)+ch.charCodeAt(0))>>>0;
    const row=['ai-reading-live-'+key+'-'+code.toString(36),answer,choices,passage];
    return isReading(row)?row:null;
  }
  function isLive(key,row){
    if(!isReading(row))return false;
    const [id,answer,choices,passage]=row;
    return liveRow(key,{passage,answer,choices})?.[0]===id;
  }
  const api={isReading,clean,create,liveRow,isLive};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.READING_PACK=api;
})(globalThis);
