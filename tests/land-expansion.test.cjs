const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../land-expansion.js'),'utf8');
const {model}=vm.runInNewContext(source+'\n({model:LAND_EXPANSION.create(288,144)})');
const plain=o=>JSON.parse(JSON.stringify(o));
assert.equal(model.plots.length,648);
assert.equal(model.byCell.size,288*144);
assert.ok(model.plots.every(p=>p.cells.length===64));
const opened=new Set();
const first=model.available('north',opened)[0];
assert.deepEqual([first.row,first.col],[0,136]);
opened.add(first.id);
assert.notEqual(model.available('north',opened)[0].id,first.id);
assert.equal(model.available('constructor',opened).length,0);
const grid=Array(288*144).fill(null);
grid[7*288+143]={id:'house'};
grid[100*288+287]={id:'road'};
grid[20]={id:'occupied',anchor:3};
assert.deepEqual(plain(model.occupiedPlots(grid,item=>item.id==='house'?[2,2]:[1,1])),['north-17','north-18','block-1-17','block-1-18','east-12']);
const state=model.clean({bought:[first.id,'fake',first.id],existing:['south-1',first.id],starterGranted:true},false);
assert.deepEqual(plain(state),{mode:'legacy',bought:[first.id],existing:['south-1'],starterGranted:true});
assert.equal(model.nextCost(state,first),1);
assert.equal(model.nextCost(state),null);
const savedStarter=model.clean({mode:'starter',bought:['block-7-17'],starterGranted:true},false);
assert.deepEqual(plain(savedStarter),{mode:'starter',starterSize:16,bought:['block-7-17'],existing:[],starterGranted:true});
assert.equal(model.nextCost(savedStarter,model.plotAt(49*288+137)),1);
assert.deepEqual(plain(model.clean(savedStarter,false)),plain(savedStarter));
const base=model.baseIds(savedStarter);
assert.equal(base.length,4);
const keys=new Set(base);
const openedCells=model.plots.filter(p=>keys.has(p.id)).flatMap(p=>p.cells);
assert.equal(openedCells.length,16*16);
assert.equal(new Set(openedCells.map(i=>Math.floor(i/288))).size,16);
assert.equal(new Set(openedCells.map(i=>i%288)).size,16);
for(const dir of ['north','east','south','west'])assert.equal(model.available(dir,keys,'starter').length,2);
const north=model.available('north',keys,'starter')[0];
assert.deepEqual([north.row,north.col],[56,136]);
const hasEdge=(edges,row,col,horizontal)=>edges.some(edge=>edge.row===row&&edge.col===col&&edge.horizontal===horizontal);
const originalEdges=model.boundaryEdges(keys);
assert.equal(originalEdges.length,8);
assert.ok(hasEdge(originalEdges,64,136,true));
assert.ok(hasEdge(originalEdges,72,152,false));
assert.ok(!hasEdge(originalEdges,72,136,true));
keys.add(north.id);
const expandedEdges=model.boundaryEdges(keys);
assert.equal(expandedEdges.length,10);
assert.ok(!hasEdge(expandedEdges,64,136,true));
assert.ok(hasEdge(expandedEdges,56,136,true));
assert.ok(hasEdge(expandedEdges,56,144,false));
assert.equal(model.boundaryEdges(new Set(model.plots.map(plot=>plot.id))).length,0);
const coastEdges=model.boundaryEdges(new Set(['north-0']));
assert.equal(coastEdges.length,2);
assert.ok(hasEdge(coastEdges,8,0,true));
assert.ok(hasEdge(coastEdges,0,8,false));
assert.ok(model.available('north',keys,'starter').some(p=>p.col===136&&p.row===48));
assert.ok(!model.available('north',keys,'starter').some(p=>p.id===north.id));
assert.equal(model.clean(undefined,false).mode,'legacy');
const centered=model.clean({mode:'starter',starterSize:32},false);
assert.equal(centered.mode,'starter');
assert.equal(centered.starterSize,32);
assert.deepEqual(plain(model.clean(centered,false)),plain(centered));
const centeredOpen=new Set(model.baseIds(centered));
const centeredCells=new Set(model.plots.filter(p=>centeredOpen.has(p.id)).flatMap(p=>p.cells));
assert.equal(centeredCells.size,32*32);
for(let row=56;row<88;row++)for(let col=128;col<160;col++)assert.ok(centeredCells.has(row*288+col));
for(const dir of ['north','east','south','west'])assert.equal(model.available(dir,centeredOpen,centered.mode).length,4);
const centeredNorth=model.available('north',centeredOpen,centered.mode)[0];
assert.deepEqual([centeredNorth.row,centeredNorth.col],[48,136]);
assert.equal(model.plotAt(55*288+143),centeredNorth);
assert.equal(model.plotAt(48*288+136),centeredNorth);
assert.equal(model.plotAt(-1),undefined);
assert.equal(model.nextCost(centered,centeredNorth),1);
assert.equal(model.nextCost(centered,model.plotAt(47*288+143)),1);
assert.equal(model.nextCost(centered,model.plotAt(47*288+127)),1);
assert.equal(model.nextCost(centered,model.plotAt(0)),4);
assert.equal(model.boundaryEdges(centeredOpen).length,16);
centeredOpen.add(centeredNorth.id);
assert.ok(!model.available('north',centeredOpen,centered.mode).includes(centeredNorth));
assert.equal(model.nextCost({...centered,bought:[centeredNorth.id]},model.plotAt(47*288+143)),1);
assert.equal(model.boundaryEdges(centeredOpen).length,18);
assert.ok(!hasEdge(model.boundaryEdges(centeredOpen),56,136,true));
assert.ok(hasEdge(model.boundaryEdges(centeredOpen),48,136,true));
console.log('Land: preserved centered 32×32, 16×16 and legacy saves, adjacent plots and boundaries.');

for(const [d,price] of [0,1,1,2,2,3,3,4,4,4,4,4,4,4,4,4,4].entries()){
  for(const col of [128-d*8,159+d*8]){
    const plot=model.plotAt(72*288+col);
    assert.equal(model.nextCost(centered,plot),price);
    assert.equal(model.nextCost({...centered,bought:[centeredNorth.id]},plot),price);
  }
}

// A new town touches the northern coastline, without taking any starting tiles away.
const fresh=model.clean();
assert.equal(fresh.mode,'starter');
assert.equal(fresh.starterSize,32);
assert.equal(fresh.startEdge,'north');
assert.deepEqual(plain(model.clean(fresh,false)),plain(fresh));
const active=new Set(model.baseIds(fresh));
const tiles=new Set(model.plots.filter(p=>active.has(p.id)).flatMap(p=>p.cells));
assert.equal(tiles.size,1024);
for(let r=0;r<32;r++)for(let c=128;c<160;c++)assert.ok(tiles.has(r*288+c));
assert.equal(model.available('north',active,'starter').length,0);
for(const dir of ['south','east','west']){
  const candidates=model.available(dir,active,'starter');
  assert.equal(candidates.length,4);
  assert.ok(candidates.every(p=>model.nextCost(fresh,p)===1));
}
assert.equal(model.boundaryEdges(active).length,12);
assert.ok(!hasEdge(model.boundaryEdges(active),0,136,true));
const south=model.plotAt(32*288+136);
active.add(south.id);
const bought=model.clean({...fresh,bought:[south.id,'north-17']},false);
assert.deepEqual(plain(bought.bought),[south.id]);
assert.ok(!hasEdge(model.boundaryEdges(active),32,136,true));
assert.ok(hasEdge(model.boundaryEdges(active),40,136,true));
for(const [d,price] of [0,1,1,2,2,3,3,4,4,4,4,4,4,4,4].entries()){
  for(const col of [128,128-8*d,159+8*d]){
    const plot=model.plotAt((24+d*8)*288+col);
    assert.equal(model.nextCost(fresh,plot),price);
    assert.equal(model.nextCost(bought,plot),price);
  }
}
console.log('Land: new coastal town uses all 1,024 cells and prices every ring from its actual edges.');
