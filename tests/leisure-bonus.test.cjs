'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const read=name=>readFileSync(join(__dirname,'..',name),'utf8');
const game=read('game.js');
const section=(start,end)=>game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)));
const {L,tax}=vm.runInNewContext(read('leisure.js')+'\n'+read('town-tax.js')+'\n({L:TownLeisure,tax:TOWN_TAX})');
const cols=96,at=(x,y)=>y*cols+x;
const house=(x,y,demand=10)=>({anchor:at(x,y),row:y+.5,col:x+.5,demand});

test('every facility has its own radius and points in the correct category',()=>{
  const expected={
    park:[['park',5,1],['flower_bed',3,.5],['playground',5,1.5],['fountain',7,2],
      ['forest_park',9,2.5],['japanese_garden',10,3],['botanical',12,3.5],['central_park',15,4]],
    entertainment:[['cafe',4,1],['library',6,1.5],['arcade',7,2],['soccer',8,2.5],['cinema',9,3],
      ['bowling',10,3.5],['pool',11,4],['stadium',13,4.5],['aquarium',13,5],['zoo',15,5],
      ['funfair',17,5.5],['theme_park',20,6]]
  };
  assert.equal(L.byId.size,20);
  for(const [key,values] of Object.entries(expected)){
    assert.deepEqual(Array.from(L.sites.filter(site=>site.coverageType===key),s=>[s.id,s.coverage,s.bonus]),values);
    for(const [id,radius,points] of values){
      const site=L.byId.get(id),grid=[];
      grid[at(11,11)]={id};
      const center={anchor:0,demand:10,row:11+(site.rows-1)/2,col:11+(site.cols-1)/2};
      const edge={...center,col:center.col+radius};
      assert.equal(L.summarize([edge],grid,cols)[key],points,id);
      assert.equal(L.summarize([{...edge,row:edge.row+.5}],grid,cols).total,0,id);
    }
  }
});

test('maximum within each category, additive across categories, demand weighting, placement and removal',()=>{
  const homes=[house(30,30),house(80,80,30),house(30,33,0)];
  const grid=[];
  grid[at(25,30)]={id:'park'};
  grid[at(33,30)]={id:'japanese_garden'};
  grid[at(27,25)]={id:'soccer'};
  grid[at(30,36)]={id:'aquarium'};
  grid[at(33,31)]={id:'occupied',anchor:at(33,30)};
  const sum=()=>L.summarize(homes,grid,cols);
  const s=sum();
  assert.equal(s.byHome.size,2);
  assert.equal(s.covered,1);
  assert.equal(s.park,.75);
  assert.equal(s.entertainment,1.25);
  assert.equal(s.total,2);
  assert.equal(tax.cap(1000,100,s.total),101);
  assert.equal(L.countInRange(s.byHome,at(29,32),L.byId.get('park'),cols,true),0);
  assert.equal(L.countInRange(s.byHome,at(29,32),L.byId.get('central_park'),cols,true),1);
  grid[at(33,30)]=null;
  grid[at(84,80)]={id:'japanese_garden'};
  assert.equal(sum().total,3.75);
  grid[at(30,36)]=null;
  assert.equal(sum().entertainment,.625);
  assert.equal(L.summarize([],grid,cols).total,0);
});

test('game uses actual residential levels and keeps the infrastructure score and the bonus separate',()=>{
  const state={grid:[],level:60};
  const api=vm.runInNewContext([
    read('production-data.js'),read('high-tech-data.js'),read('leisure.js'),read('town-tax.js'),
    'const INDUSTRY_BUILD_LIMIT=1,PRODUCTION_FACILITIES=new Set();',
    section('const INFRA_UNLOCK_LEVELS=','const FACTORY_MIN='),
    section('function residentialLevel(','function validInfraGuideIds('),
    section('function calculateDemandSupply(','function updateSatisfactionDisplay('),
    `function snapshot(){
       const water=calculateWaterSupply(),s=calculateResidentSatisfaction({water,power:calculatePowerSupply(),
         police:calculatePoliceSupply(),health:calculateHealthSupply(),fire:calculateFireSupply(),
         sewage:calculateSewageSupply(),garbage:calculateGarbageSupply()});
       return {s,bonus:TownLeisure.summarize(water.homes,state.grid,MAP_COLS)};
     }
     snapshot`
  ].join('\n'),{state,MAP_COLS:cols});
  state.grid[at(24,30)]={id:'central_park'};
  state.grid[at(32,28)]={id:'theme_park'};
  state.grid[at(30,30)]={id:'house',residentialLevel:0};
  assert.equal(api().bonus.total,0);
  assert.equal(api().s.score,100);
  state.grid[at(30,30)].residentialLevel=5;
  assert.equal(api().bonus.total,10);
  assert.equal(api().s.score,0);
  state.grid[at(72,76)]={id:'tower',residentialLevel:5};
  assert.equal(api().s.totalDemand,100);
  assert.equal(api().bonus.total,2);
  state.grid[at(72,76)]={id:'mega_tower',residentialLevel:5};
  assert.equal(api().bonus.total,200/420);
});
