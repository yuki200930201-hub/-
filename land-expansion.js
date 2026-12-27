'use strict';
// Coordinates and save dimensions are unchanged; progression opens existing tiles.
const LAND_EXPANSION=(()=>{
const SIZE=8;
const STARTER_SIZE=32;
const PREVIOUS_STARTER_SIZE=16;
const DIRECTIONS=Object.freeze({north:'北',east:'東',south:'南',west:'西'});
const STEPS={north:[-1,0],east:[0,1],south:[1,0],west:[0,-1]};
function create(cols,rows){
  const plots=[],byId=new Map(),byCell=new Map(),byPosition=new Map();
  const paths=Object.fromEntries(Object.keys(DIRECTIONS).map(dir=>[dir,[]]));
  const position=(r,c)=>r+':'+c;
  const wide=cols/SIZE,high=rows/SIZE;
  for(let r=0;r<high;r++)for(let c=0;c<wide;c++){
    const dir=r===0?'north':r===high-1?'south':c===0?'west':c===wide-1?'east':null;
    const id=dir?(dir==='north'||dir==='south'?dir+'-'+c:dir+'-'+r):'block-'+r+'-'+c;
    const row=r*SIZE,col=c*SIZE,cells=[];
    for(let dr=0;dr<SIZE;dr++)for(let dc=0;dc<SIZE;dc++)cells.push((row+dr)*cols+col+dc);
    const plot={id,dir,row,col,r,c,cells};
    plots.push(plot);byId.set(id,plot);byPosition.set(position(r,c),plot);
    cells.forEach(i=>byCell.set(i,id));
    if(dir)paths[dir].push(plot);
  }
  // Cell coordinates, with exclusive bottom and right edges. Preserve the original
  // rectangle of each town for ownership, distance pricing and the opening view.
  function startBounds({mode,starterSize,startEdge}){
    if(mode!=='starter')return {top:SIZE,left:SIZE,bottom:rows-SIZE,right:cols-SIZE};
    const top=startEdge==='north'?0:(rows-starterSize)/2,left=(cols-starterSize)/2;
    return {top,left,bottom:top+starterSize,right:left+starterSize};
  }
  function baseIds(land){
    const {top,left,bottom,right}=startBounds(land);
    return plots.filter(p=>p.row>=top&&p.row<bottom&&p.col>=left&&p.col<right).map(p=>p.id);
  }
  // Distance from the original rectangle, including corners in the same ring.
  function nextCost(land,plot){
    if(!plot)return null;
    const {top,left,bottom,right}=startBounds(land);
    const distance=Math.max(0,top-plot.row,plot.row+SIZE-bottom,left-plot.col,plot.col+SIZE-right)/SIZE;
    return Math.min(4,Math.ceil(distance/2));
  }
  const centerDistance=p=>Math.abs(p.r+.5-high/2)+Math.abs(p.c+.5-wide/2);
  for(const path of Object.values(paths))path.sort((a,b)=>centerDistance(a)-centerDistance(b));
  return {
    plots,byCell,
    plotAt(index){return byId.get(byCell.get(index));},
    baseIds,startBounds,
    clean(saved,newTown=true){
      const known=list=>Array.isArray(list)?[...new Set(list.filter(id=>byId.has(id)))]:[];
      const mode=saved?.mode==='starter'||(!saved?.mode&&newTown)?'starter':'legacy';
      const land={mode};
      if(mode==='starter'){
        // Starter saves written before the size was recorded used 16×16.
        land.starterSize=saved?.mode==='starter'&&saved.starterSize!==STARTER_SIZE?PREVIOUS_STARTER_SIZE:STARTER_SIZE;
        // Absence on an existing save means a centered town, even with an empty grid.
        if(land.starterSize===STARTER_SIZE&&((newTown&&!saved)||saved?.startEdge==='north'))land.startEdge='north';
      }
      const base=new Set(baseIds(land));
      const bought=known(saved?.bought).filter(id=>!base.has(id)),boughtSet=new Set(bought);
      return {...land,bought,existing:known(saved?.existing).filter(id=>!base.has(id)&&!boughtSet.has(id)),starterGranted:saved?.starterGranted===true};
    },
    occupiedPlots(grid,footprint){
      const result=new Set();
      grid.forEach((item,i)=>{
        if(!item||item.id==='occupied')return;
        const [colsWide,rowsHigh]=footprint(item);
        const r=Math.floor(i/cols),c=i%cols;
        if(r+rowsHigh>rows||c+colsWide>cols)return;
        for(let dr=0;dr<rowsHigh;dr++)for(let dc=0;dc<colsWide;dc++){
          const id=byCell.get((r+dr)*cols+c+dc);if(id)result.add(id);
        }
      });
      return [...result];
    },
    available(dir,open,mode='legacy'){
      if(!Object.hasOwn(paths,dir))return [];
      if(mode!=='starter')return paths[dir].filter(p=>!open.has(p.id));
      const [dr,dc]=STEPS[dir];
      const frontier=new Map();
      for(const id of open){
        const p=byId.get(id);
        if(!p)continue;
        const next=byPosition.get(position(p.r+dr,p.c+dc));
        if(next&&!open.has(next.id))frontier.set(next.id,next);
      }
      return [...frontier.values()].sort((a,b)=>centerDistance(a)-centerDistance(b)||a.r-b.r||a.c-b.c);
    },
    boundaryEdges(open){
      const edges=[];
      for(const plot of plots){
        if(!open.has(plot.id))continue;
        for(const [dr,dc] of Object.values(STEPS)){
          const neighbor=byPosition.get(position(plot.r+dr,plot.c+dc));
          if(!neighbor||open.has(neighbor.id))continue;
          edges.push({
            row:plot.row+(dr>0?SIZE:0),
            col:plot.col+(dc>0?SIZE:0),
            horizontal:dr!==0
          });
        }
      }
      return edges;
    },
    nextCost
  };
}
return {SIZE,DIRECTIONS,create};
})();
