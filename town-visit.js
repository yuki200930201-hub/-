// The visit document contains only public visual information. Keep one ASCII
// character per tile, including the tiles covered by a building. The positions
// in these tables are permanent, independent of the order of the build menu.
(function(root){
'use strict';
const symbols='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz789!#$%&()*+,-/:;=?@[]^{}|';
const roads=['standard','avenue','brick','sakura','smart'];
const types=[
  'park','flower_bed','playground','fountain','forest_park','japanese_garden','botanical','central_park',
  'cafe','library','arcade','soccer','cinema','bowling','pool','stadium','aquarium','zoo','funfair','theme_park',
  'house','tower','future_home','eco_tower','mega_tower','factory','high_tech_factory','workshop',
  'hardware_store','farm_shop','furniture_store','garden_store','donut_shop','apparel_store','fast_food_store',
  'electronics_store','police_hq','police_station','koban','clinic','hospital','university_hospital',
  'water_tower','water_tank','pumping_station','garbage_site','incinerator','recycling_plant','small_sewer_pipe',
  'sewer_pipe','large_sewage_plant','small_fire_station','fire_station','central_fire_station','wind_plant',
  'coal_plant','large_wind_plant','solar_plant','oil_plant','nuclear_plant','fusion_plant','town_office',
  'city_hall','mayor_residence','storage_center','bank','trade_center'
];
const styles={
  house:['house','red-roof','coast','brick','log','japanese','south','nordic','stone','shed','garden'],
  tower:['tower','terracotta','marina','factory-loft','maple','mansard','terrace','deco','riviera','fjord','cube'],
  future_home:['smartHome','solar-terrace','panorama','garden','skybridge','ring'],
  eco_tower:['ecoTower','forest','leaf','water','wind','sakura'],
  mega_tower:['megaTower','crown','wave','garden','diamond','gate']
};
const cols=288,rows=144,count=cols*rows;
const invalid=()=>{throw Error('この街の地図を読み込めなかったよ。見学用の街を更新してもらってね。');};
function create({buildings,industry,residentialLevel,seededRandom}){
  const specs=new Map(buildings.map(b=>[b.id,b]));
  // Pre-picker houses have one of three colours. Share only the colour,
  // never the original save's seed, costs, inventory or quiz data.
  const palette=[7,1,2];
  function homeCodes(item,i){
    const style=styles[item.id],key=style[0],index=style.indexOf(item[key+'Design']);
    const pattern=item[key+'Pattern'];
    const variant=Math.floor(seededRandom(item.seed||i+1)()*3);
    return [String(residentialLevel(item)),index>0?symbols[index-1]:'.',
      index>0?(/^[A-E]$/.test(pattern)?pattern:'.'):String(variant)];
  }
  function encode(grid){
    const layout=Array(count).fill('.');
    for(let i=0;i<count;i++){
      const item=grid[i];
      if(!item||item.id==='occupied')continue;
      if(item.id==='road'){
        layout[i]=symbols[Math.max(0,roads.indexOf(item.roadStyle))];
        continue;
      }
      const b=specs.get(item.id),type=types.indexOf(item.id);
      if(!b||type<0||!symbols[roads.length+type])throw Error('未対応の建物があるため公開できないよ。');
      const meta=styles[item.id]?homeCodes(item,i):[];
      for(let r=0;r<b.rows;r++)for(let c=0;c<b.cols;c++){
        const n=r*b.cols+c;
        layout[i+r*cols+c]=n===0?symbols[roads.length+type]:(meta[n-1]??'_');
      }
    }
    return {cols,rows,layout:layout.join('')};
  }
  function readHome(item,level,design,pattern){
    const style=styles[item.id],key=style[0];
    if(!/^[0-5]$/.test(level))invalid();
    item.residentialLevel=Number(level);
    if(design==='.'){
      if(!/^[0-2]$/.test(pattern))invalid();
      item.seed=palette[Number(pattern)];
      return;
    }
    const k=symbols.indexOf(design);
    if(k<0||!style[k+1])invalid();
    item[key+'Design']=style[k+1];
    if(pattern!=='.'){
      if(!/^[A-E]$/.test(pattern)||item.id==='eco_tower'||item.id==='mega_tower')invalid();
      item[key+'Pattern']=pattern;
    }
  }
  function decode(data){
    const layout=data?.layout;
    if(data?.cols!==cols||data.rows!==rows||typeof layout!=='string'||layout.length!==count)invalid();
    const legacy=/^[0-6]+$/.test(layout);
    const grid=Array(count).fill(null),colors=new Uint8Array(count);
    const anchors=[];
    let left=cols,right=0,top=rows,bottom=0;
    function place(i,item,b,color){
      const x=i%cols,y=Math.floor(i/cols);
      if(x+b.cols>cols||y+b.rows>rows)invalid();
      for(let r=0;r<b.rows;r++)for(let c=0;c<b.cols;c++){
        const j=i+r*cols+c,n=r*b.cols+c;
        if(grid[j]||(!legacy&&n>(styles[item.id]?3:0)&&layout[j]!=='_'))invalid();
        grid[j]=n?{id:'occupied',anchor:i}:item;
        colors[j]=color;
      }
      left=Math.min(left,x);right=Math.max(right,x+b.cols);
      top=Math.min(top,y);bottom=Math.max(bottom,y+b.rows);
      anchors.push(i);
    }
    // Older maps contain only colours. Represent contiguous lots by examples
    // within their coloured footprint. Never attribute a specific design to them.
    const examples={2:['house'],3:['house'],4:['high_tech_factory','factory'],
      5:['university_hospital','town_office','water_tower','koban'],6:['park','playground','flower_bed']};
    function legacyLot(i,color){
      const b=examples[color].map(id=>specs.get(id)).find(b=>{
        if(i%cols+b.cols>cols)return false;
        for(let r=0;r<b.rows;r++)for(let c=0;c<b.cols;c++){
          const j=i+r*cols+c;
          if(grid[j]||layout[j]!==layout[i])return false;
        }
        return true;
      });
      const item={id:b?.id||(color===4?'factory':'house'),seed:i+1};
      if(color===3)item.residentialLevel=0;
      if(!b)item.miniature=true;
      place(i,item,b||{cols:1,rows:1},color);
    }
    for(let i=0;i<count;i++){
      if(grid[i])continue;
      const ch=layout[i];
      if(ch===(legacy?'0':'.'))continue;
      const token=legacy?0:symbols.indexOf(ch);
      if(token<0)invalid();
      if(legacy&&ch!=='1'){legacyLot(i,Number(ch));continue;}
      if(token<roads.length){
        place(i,{id:'road',roadStyle:roads[token]},{cols:1,rows:1},1);
        continue;
      }
      const id=types[token-roads.length],b=specs.get(id);
      if(!b)invalid();
      const item={id,seed:i+1};
      if(styles[id]){
        const meta=n=>layout[i+Math.floor(n/b.cols)*cols+n%b.cols];
        readHome(item,meta(1),meta(2),meta(3));
      }
      const color=styles[id]?(item.residentialLevel===0?3:2):b.leisureCost?6:industry.has(id)?4:5;
      place(i,item,b,color);
    }
    return {cols,rows,colors,grid,anchors,legacy,bounds:anchors.length?{left,right,top,bottom}:null};
  }
  return {encode,decode};
}
root.TownVisit={create};
})(globalThis);
