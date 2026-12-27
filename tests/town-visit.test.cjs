'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=file=>fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
const game=read('game.js');
const section=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
const {codec,specs,roads,catalog,seededRandom,turn,own}=vm.runInNewContext(
  ['production-data.js','trade-exchange.js','high-tech-data.js','land-expansion.js','leisure.js',
   'house-designs.js','tower-designs.js','smart-home-designs.js','eco-tower-designs.js',
   'mega-tower-designs.js','road-designs.js','town-visit.js'].map(read).join('\n')+
  section('const MAP_COLS=','const FACTORY_PREF=')+
  section('function residentialLevel(','function residentialStats(')+
  section('function homeCatalog(','function openHousePicker(')+
  section('function seededRandom(','function terrainNoise(')+
  section('function roadContacts(','function resolveAnchor(')+
  'const state={grid:Array(TOTAL).fill(null)};'+
  '({codec:TownVisit.create({buildings:BUILDINGS,industry:PRODUCTION_FACILITIES,residentialLevel,seededRandom}),'+
  'specs:BUILDINGS,roads:TownRoads,catalog:homeCatalog,seededRandom,turn:faceEntranceToRoad,own:state.grid})');
const count=288*144,blank=()=>Array(count).fill(null);
const at=(x,y)=>y*288+x;

test('public layout reconstructs every building footprint and road style, excluding all non-visual data',()=>{
  const grid=blank();
  const anchors=specs.map(({id},n)=>{
    const i=at((n%28)*10,10*Math.floor(n/28));
    grid[i]={id,seed:14937,residentialLevel:4,constructionCost:{coin:33},nextUpgradeCost:{wood:90},private:'secret'};
    return i;
  });
  roads.designs.forEach((r,n)=>grid[count-1-n]=roads.cell(r.id));
  const before=JSON.stringify(grid);
  const city=codec.encode(grid);
  assert.deepEqual(Object.keys(city).sort(),['cols','layout','rows']);
  assert.equal(city.layout.length,count);
  assert.equal(Buffer.byteLength(city.layout),count);
  assert.equal(JSON.stringify(grid),before);
  const visit=codec.decode({...city,updatedAt:1,coin:400,private:'secret'});
  assert.equal(visit.legacy,false);
  assert.equal(visit.anchors.length,specs.length+roads.designs.length);
  assert.equal(JSON.stringify(visit).includes('secret'),false);
  assert.equal(JSON.stringify(visit).includes('Cost'),false);
  assert.equal(visit.coin,undefined);
  specs.forEach(({id,cols,rows},n)=>{
    const i=anchors[n],item=visit.grid[i];
    assert.equal(item.id,id);
    if(catalog(id))assert.equal(item.residentialLevel,4);
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      const j=i+r*288+c;
      if(i!==j)assert.equal(visit.grid[j].anchor,i);
      assert.equal(visit.colors[j],visit.colors[i]);
    }
  });
  roads.designs.forEach((r,n)=>{
    assert.equal(visit.grid[count-1-n].roadStyle,r.id);
    assert.equal(visit.colors[count-1-n],1);
  });
  assert.equal(codec.encode(visit.grid).layout,city.layout);
  assert.equal(JSON.stringify(visit.bounds),JSON.stringify({left:0,right:288,top:0,bottom:144}));
});
test('all selected home facades, patterns and levels survive public visits, including plots',()=>{
  const grid=blank(),keys={house:'house',tower:'tower',future_home:'smartHome',eco_tower:'ecoTower',mega_tower:'megaTower'};
  let n=0;
  for(const [id,key] of Object.entries(keys)){
    const styles=catalog(id);
    for(const {id:design} of styles.designs)for(const pattern of styles.patterns||[null]){
      for(let level=0;level<=5;level++){
        const anchor=at(n%72*4,Math.floor(n/72)*4);
        grid[anchor]={id,residentialLevel:level,[key+'Design']:design};
        if(pattern)grid[anchor][key+'Pattern']=pattern;
        n++;
      }
    }
  }
  const visit=codec.decode(codec.encode(grid));
  assert.equal(visit.anchors.length,n);
  for(const i of visit.anchors){
    const {seed,...visual}=visit.grid[i];
    assert.deepEqual(visual,grid[i]);
    assert.equal(visit.colors[i],grid[i].residentialLevel===0?3:2);
  }
});
test('legacy home palettes and entrances use the published appearance and roads only',()=>{
  const grid=blank(),center=at(42,54);
  for(let i=0;i<15;i++)grid[center+i*3]={id:'house',seed:238719+i};
  own[center+2*288]={id:'road'};
  grid[center-1]={id:'road',roadStyle:'brick'};
  const visit=codec.decode(codec.encode(grid));
  for(let i=0;i<15;i++){
    const k=center+i*3;
    assert.notEqual(visit.grid[k].seed,grid[k].seed);
    const palette=seed=>Math.floor(seededRandom(seed)()*3);
    assert.equal(palette(visit.grid[k].seed),palette(grid[k].seed));
  }
  const group={rotation:{}},spec={cols:2,rows:2};
  turn(group,center,spec,visit.grid);
  assert.equal(group.rotation.y,Math.PI*1.5);
  turn(group,center,spec);
  assert.equal(group.rotation.y,0);
  assert.equal(own[center],null);
  own[center+2*288]=null;
});
test('category maps keep all colours including single cells, edges and an empty town',()=>{
  const layout=Array(count).fill('0');
  for(let c=1;c<=6;c++){
    layout[c*3]=String(c);
    for(let r=0;r<4;r++)layout.fill(String(c),at(4*c,r+4),at(4*c+4,r+4));
  }
  layout[count-1]='2';
  const view=codec.decode({cols:288,rows:144,layout:layout.join('')});
  assert.ok(view.legacy);
  assert.equal(view.colors.join(''),layout.join(''));
  assert.equal(view.grid[3].id,'road');
  assert.equal(view.grid[count-1].miniature,true);
  assert.equal(codec.decode(codec.encode(blank())).bounds,null);
  assert.equal(codec.decode({cols:288,rows:144,layout:'0'.repeat(count)}).bounds,null);
});
test('malformed or overlapping snapshots fail before creating a 3D scene',()=>{
  const grid=blank();grid[0]={id:'house',residentialLevel:3};
  const city=codec.encode(grid),s=city.layout;
  for(const layout of [null,{},s.slice(1),s+'x','~'.repeat(count),s[0].repeat(count),
    '.'.repeat(count-1)+s[0],s[0]+'9'+s.slice(2),s.slice(0,288)+'!'+s.slice(289)]){
    assert.throws(()=>codec.decode({...city,layout}),/地図/);
  }
  assert.throws(()=>codec.decode({...city,cols:144}),/地図/);
  assert.throws(()=>codec.decode({...city,rows:288}),/地図/);
});
