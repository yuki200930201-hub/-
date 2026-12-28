// The permanent approach is outside the buildable grid.
const TownEntrance=(()=>{
'use strict';
function plan(cols,{top,left,right},grid,open,savedAnchor){
  function route(anchor){
    if(!Number.isSafeInteger(anchor))return null;
    const row=Math.floor(anchor/cols),col=anchor%cols;
    if(row<0||row>top||col<left||col>=right||!open[anchor])return null;
    const reserved=new Set();
    for(let i=col;i<anchor;i+=cols){
      if(grid[i])return null; // Includes every occupied part of a multi-cell building.
      reserved.add(i);
    }
    return {anchor,row,reserved};
  }
  // A previously selected road stays put as its surroundings are unlocked.
  const saved=route(savedAnchor);
  if(saved)return saved;
  // Stop at the first owned tile. In an older town keep all previously open
  // land usable, preferring a free join or an existing road near the start.
  // Keep the end of the bridge beside the tutorial card in portrait view.
  const preferred=cols/2-4;
  const choices=[];
  for(let col=left;col<right;col++){
    let row=0;
    while(row<top&&!open[row*cols+col])row++;
    const anchor=row*cols+col;
    const blocked=!!grid[anchor]&&grid[anchor].id!=='road';
    choices.push({anchor,row,blocked,distance:Math.abs(col-preferred)});
  }
  choices.sort((a,b)=>a.blocked-b.blocked||b.row-a.row||a.distance-b.distance);
  for(const choice of choices){
    const entry=route(choice.anchor);
    if(entry)return entry;
  }
  return null;
}

// North (n) points out to sea, so local Z = -n. The interchange always
// starts at the coast, outside the grid. Old inland towns retain their link.
const street=.134,grade=.34,deckHeight=1.32,axis=5.9,median=.66,asphalt=0x343f50;
const white=0xfaf6df,amber=0xffc351,steel=0x476178,concrete=0xb3c3cc;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const rise=n=>street+(deckHeight-street)*smooth((n-1.86)/3.56);
const split=8.92;

// Distance along the highway increases towards the east. Two circular bends
// carry the ends back out to sea. The straight section passes below the ramps.
function highway(s){
  const side=Math.sign(s),d=Math.max(0,Math.abs(s)-(s<0?10:13));
  const radius=8,angle=Math.min(d/radius,.92),tail=d-angle*radius;
  const sin=Math.sin(angle),cos=Math.cos(angle),slope=Math.min(1,d/7);
  return {
    x:s+side*(radius*sin+tail*cos-d),n:axis+radius*(1-cos)+tail*sin,
    dx:cos,dn:side*sin,h:grade+.28*smooth(slope),gradient:side*.24*slope*(1-slope)
  };
}

// Sample cubic ramps by arc length so stripe spacing is independent of turn radius.
function ramp(start,legs,height){
  const path=new THREE.CurvePath();
  let p=new THREE.Vector2(...start);
  for(const [x1,n1,x2,n2,x,n] of legs){
    const q=new THREE.Vector2(x,n);
    path.add(new THREE.CubicBezierCurve(p,new THREE.Vector2(x1,n1),new THREE.Vector2(x2,n2),q));
    p=q;
  }
  const length=path.getLength();
  function at(s){
    const t=Math.max(0,Math.min(1,s/length));
    const pt=path.getPoint(t),v=path.getTangent(t);
    return {x:pt.x,n:pt.y,dx:v.x,dn:v.y,h:height(t)};
  }
  return {at,length};
}

// Painting and driving share the same centre lines, including the grades.
function slipRoads(){
  function direct(side){
    return ramp([side*.21,.56],[
      [side*.23,2.8,side*2.4,4.07,side*4.45,4.36],
      [side*6.12,4.60,side*7.8,5.05,side*9.4,5.05]
    ],t=>street+.005+(grade-street)*smooth((t-.15)/.34));
  }
  const loop=ramp([-.12,6.75],[
    [1.09,6.75,2.43,6.8,3.4,7.43],
    [5.5,8.79,4.44,11.35,2.38,11.35],
    [1.03,11.35,.225,10.42,.225,split]
  ],t=>grade+.005+(deckHeight-grade-.005)*smooth((t-.24)/.69));
  const bypass=ramp([-.225,split],[
    [-.225,11.2,.66,12.42,2.45,12.42],
    [5.6,12.42,5.95,8.61,8.79,7.47],
    [10,6.98,11.3,6.75,12.7,6.75]
  ],t=>deckHeight-(deckHeight-grade-.005)*smooth((t-.08)/.73));
  return {east:direct(1),west:direct(-1),loop,bypass};
}

function interchange(modelParts,roads){
  const {part,block,finish,lampLight}=modelParts(0),shadows=modelParts(0);
  // Sweep a strip across the road's local right vector. A vertical strip
  // with coincident lateral offsets forms the fascia of a bridge or rail.
  function strip(at,from,to,left,right,up,color,down=up,step=.18,parts=null){
    const count=Math.max(1,Math.ceil((to-from)/step)),vertices=[],indices=[];
    for(let i=0;i<=count;i++){
      const {x,n,dx,dn,h}=at(from+(to-from)*i/count);
      vertices.push(x+dn*left,h+up,-n+dx*left,x+dn*right,h+down,-n+dx*right);
      if(i){
        const j=i*2;
        indices.push(j-2,j-1,j,j,j-1,j+1);
      }
    }
    const shape=new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    shape.setIndex(indices);
    shape.computeVertexNormals();
    (parts||part)(shape,0,0,0,1,1,1,color);
  }
  function rail(at,from,to,edge,side,step){
    const k=edge+side*.052;
    strip(at,from,to,Math.min(edge,k),Math.max(edge,k),.08,concrete,.08,step);
    strip(at,from,to,k,k,side>0?.08:-.11,steel,side>0?-.11:.08,step);
    strip(at,from,to,edge,edge,side>0?0:.08,concrete,side>0?.08:0,step);
  }
  function slab(at,from,to,center,half,step){
    const a=center-half,b=center+half;
    strip(at,from,to,a,b,0,asphalt,0,step);
    strip(at,from,to,a,a,-.16,steel,0,step);
    strip(at,from,to,b,b,0,steel,-.16,step);
    strip(at,from,to,b,a,-.16,steel,-.16,step);
  }
  function line(at,from,to,offset,width,color=white,step){
    strip(at,from,to,offset-width/2,offset+width/2,.012,color,.012,step);
  }
  function dashes(at,from,to,offset){
    for(let s=from;s<to;s+=.67)line(at,s,Math.min(s+.38,to),offset,.032);
  }
  function arrow(at,s,dir=1,offset=0){
    const vertices=[];
    for(const [x,y] of [[-.027,-.31],[.027,-.31],[.027,.055],[.106,.055],[0,.285],[-.106,.055],[-.027,.055]]){
      const p=at(s+y*dir),t=offset+x*dir;
      vertices.push(p.x+p.dn*t,p.h+.019,-p.n+p.dx*t);
    }
    const shape=new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    shape.setIndex([0,1,2,0,2,6,3,4,5]);
    shape.computeVertexNormals();
    part(shape,0,0,0,1,1,1,white);
  }
  function barrier(at,from,to,offset,side,step){
    line(at,from,to,offset-.054*side,.025,white,step);
    rail(at,from,to,offset,side,step);
  }
  function lamp(x,h,n){
    block(x,h,-n,.096,.19,.096,steel);
    block(x,h+.16,-n,.046,.71,.046,steel);
    block(x,h+.86,-n,.052,.04,.83,steel);
    for(const side of [-1,1]){
      block(x,h+.818,-n+side*.4,.112,.063,.23,lampLight(amber,0xffd581,.833));
      block(x,h+.88,-n+side*.4,.122,.028,.24,steel);
    }
  }

  // Local shadows fall on the original beach and water. The upper deck
  // casts a second, shorter shadow across the lower pair of carriageways.
  function shadow(at,from,to,width,level=-.023,step=.22){
    const project=s=>{
      const p=at(s),height=p.h-level;
      return {...p,x:p.x-height*.43,n:p.n+height*.55,h:level};
    };
    strip(project,from,to,-width,width,0,white,0,step,shadows.part);
  }
  // Two lanes each way with a concrete median. All four openings are
  // outside the through lanes so guardrails never cross a vehicle path.
  for(const [from,to,step] of [[-650,-70,600],[-70,-18,1],[-18,21,.16],[21,70,1],[70,650,600]]){
    strip(highway,from,to,-.22,.22,-.02,steel,-.02,step);
    shadow(highway,from,to,1.17,-.023,step);
    for(const side of [-1,1]){
      const center=side*median;
      slab(highway,from,to,center,.45,step);
      line(highway,from,to,center-side*.376,.026,amber,step);
      rail(highway,from,to,center-side*.45,-side,step);
      if(to<=-18||from>=21)barrier(highway,from,to,center+side*.45,side,step);
    }
  }
  for(const offset of [-median,median])dashes(highway,-70,70,offset);
  for(const side of [-1,1]){
    for(const x of [-11.3,10.8])arrow(highway,x,-side,side*.47);
    arrow(highway,-side*3.26,-side,side*.85);
  }
  // End each outside rail where the corresponding curved ramp edge meets it.
  for(const [from,to] of [[-18,-8.59],[-5.67,5.67],[8.59,21]])barrier(highway,from,to,1.11,1);
  for(const [from,to] of [[-18,1.10],[3.09,9.41],[11.77,21]])barrier(highway,from,to,-1.11,-1);
  for(const x of [-9,-5.5,-2.2,2.2,5.5,9,12.3])lamp(x,grade,axis);

  // Merge the two slip roads on the town side into a one-cell approach.
  const trunk=n=>({x:0,n,h:rise(n),dx:0,dn:.70+.30*smooth(n/.73)});
  block(0,-.05,-.37,1,.174,.74,0xb7c3cd);
  slab(trunk,0,split,0,.45);
  shadow(trunk,0,split,.5);
  shadow(trunk,4.13,6.57,.51,grade+.027);
  for(const side of [-1,1]){
    rail(trunk,0,.73,side*.45,side);
    barrier(trunk,2.2,split,side*.45,side);
    const {at,length}=side>0?roads.east:roads.west;
    slab(at,0,length,0,.225);
    shadow(at,0,length,.26);
    arrow(at,3.12,-side);
    barrier(at,.17,length-.82,side*.225,side);
    barrier(at,1.66,length-3.73,-side*.225,-side);
    const p=at(5.6);
    block(p.x,-.17,-p.n,.31,p.h+.01,.32,steel);
  }
  line(trunk,0,split,0,.033,amber);
  for(const side of [-1,1])arrow(trunk,5.94,-side,side*.207);
  // The far lane leaves the main line after passing underneath, wraps
  // through 270 degrees and joins the right half of the elevated deck.
  const {loop,bypass}=roads;
  for(const {at,length} of [loop,bypass]){
    slab(at,0,length,0,.225);
    shadow(at,0,length,.275);
  }
  barrier(loop.at,1.22,loop.length,-.225,-1);
  barrier(loop.at,3.18,loop.length-.97,.225,1);
  barrier(bypass.at,0,bypass.length-.93,-.225,-1);
  barrier(bypass.at,.94,bypass.length-3.27,.225,1);
  arrow(loop.at,loop.length*.60);
  arrow(bypass.at,bypass.length*.38);

  // Support the flyover on both shoulders, clear of the traffic lanes.
  function pier(x,n,h){
    block(x,-.22,-n,.47,.39,.49,concrete);
    block(x,.16,-n,.265,h-.35,.28,0x909fa9);
    block(x,h-.32,-n,.53,.16,.47,steel);
  }
  for(const n of [3.95,7.66])pier(0,n,rise(n));
  for(const path of [loop,bypass])for(let s=1.4;s<path.length-1;s+=2.08){
    const p=path.at(s);
    if(p.h>.53&&p.n>7.58)pier(p.x,p.n,p.h);
  }

  // Cable-stayed seaward span. The towers straddle both carriageways.
  for(const s of [-34,-24]){
    const p=highway(s);
    for(const side of [-1,1]){
      const x=p.x+side*1.34*p.dn,n=p.n-side*1.34*p.dx;
      block(x,-.26,-n,.61,p.h+.39,.61,steel);
      block(x,p.h+.13,-n,.26,3.5,.26,white);
      block(x,p.h+3.63,-n,.26,.13,.26,0xff8e31);
      for(const d of [-4,-2.5,-1.2,1.2,2.5,4]){
        const h=2.54+.19*Math.abs(d),cable=new THREE.CylinderGeometry(.024,.024,Math.hypot(d,h),5);
        cable.rotateZ(Math.atan2(d,h)).rotateY(Math.atan2(p.dn,p.dx));
        part(cable,x+p.dx*d/2,p.h+.12+h/2,-n-p.dn*d/2,1,1,1,white);
      }
    }
    const crossbar=new THREE.BoxGeometry(.25,.22,2.69).rotateY(Math.atan2(p.dn,p.dx));
    part(crossbar,p.x,p.h+2.87,-p.n,1,1,1,white);
  }
  for(let s=-110;s<=110;s+=4){
    const p=highway(s);
    block(p.x,-.34,-p.n,.45,p.h+.16,.45,steel);
    const beam=new THREE.BoxGeometry(.44,.145,1.9).rotateY(Math.atan2(p.dn,p.dx));
    part(beam,p.x,p.h-.23,-p.n,1,1,1,concrete);
  }
  return {structure:finish(),shadows:shadows.finish()};
}

// Distances run outwards from the coast. Inbound cars read the same road
// backwards. Bake the cubic curves once rather than evaluating them per car.
function drivingPath(curve,lane,inbound,join){
  const far=lane===1,start=far?split:.56,side=inbound?1:-1;
  const length=start+curve.length,steps=Math.ceil(length*20);
  const points=[];
  for(let i=0;i<=steps;i++){
    const d=length*i/steps;
    if(d<start){
      const x=side*(.145+((far?.225:.21)-.145)*smooth((d-.21)/((far?1.8:start)-.21)));
      points.push({x,n:d,h:rise(d)});
    }else{
      const s=d-start;
      const p=curve.at(far&&inbound?curve.length-s:s);
      points.push(p);
    }
  }
  function pose(d,out){
    if(d<0){
      out.x=side*.145;out.n=d;out.h=street;
      out.yaw=inbound?0:Math.PI;out.pitch=0;
      return;
    }
    const u=Math.min(steps,d*steps/length),i=Math.min(steps-1,Math.floor(u)),t=u-i;
    const a=points[i],b=points[i+1],dx=b.x-a.x,dn=b.n-a.n;
    out.x=a.x+dx*t;out.n=a.n+dn*t;out.h=a.h+(b.h-a.h)*t;
    out.yaw=Math.atan2(-side*dx,side*dn);
    out.pitch=side*Math.atan2(b.h-a.h,Math.hypot(dx,dn));
  }
  return {lane,inbound,join,length,pose};
}

// A vehicle changes ownership at the north edge of the player's road.
// Main-line traffic, both ramps and any long inland approach share one batch.
function motorwayTraffic(junction,modelParts,categoryFocus,roads){
  // Use signed distance along each carriageway. Both outer lanes travel
  // towards increasing u, even though their world directions are opposite.
  const incoming=[null,drivingPath(roads.loop,1,true,-.12),null,drivingPath(roads.east,3,true,-9.4)];
  const outgoing=[null,drivingPath(roads.bypass,1,false,12.7),null,drivingPath(roads.west,3,false,9.4)];
  const thresholds=[5,25,100,300,1000,3000];
  const colors=[0xffcf35,0x39ace5,0xfff7e2,0xe24e36,0x49ccb4,0x8998b6,0xfd9250];
  const perLane=10*TownTraffic.multiplier,capacity=perLane*4,span=96,speed=1.65,stop=.21;
  const {paint,details}=TownTraffic.createFleet(junction,modelParts,categoryFocus,capacity+TownTraffic.limit,'highway');
  const matrix=new THREE.Matrix4(),rotation=new THREE.Euler(),scale=new THREE.Vector3(),point={};
  const fleet=[];
  let anchor=null,row=0,total=0,connected=false,elapsed=0,changed=false,waiting=false;
  function mainCar(i){
    const lane=i%4;
    // Stride 11 is coprime to the 30 slots. Spread the first arrivals out
    // and fill the gaps at higher populations without moving existing cars.
    const position=(Math.floor(i/4)*11%perLane)*span/perLane;
    return {lane,u:(position+lane*23+(lane%2?speed:2.21)*elapsed)%span-span/2,
      color:colors[i%colors.length],path:null};
  }
  function reset(){
    fleet.length=0;
    for(let i=0;i<total;i++)fleet.push(mainCar(i));
    connected=waiting=false;
    changed=true;
  }
  function update(entry,population){
    const count=capacity-4*TownTraffic.multiplier*thresholds.filter(min=>population<min).length;
    if(anchor!==entry?.anchor||row!==entry?.row||!connected&&total!==count){
      anchor=entry?.anchor;row=entry?.row??0;total=count;
      reset();
      draw();
      return;
    }
    // Keep journeys in progress when homes are upgraded or demolished.
    while(total<count){
      const car=mainCar(total++);
      car.u=gap(car.lane);
      fleet.push(car);
      changed=true;
    }
    while(total>count){
      const lane=--total%4;
      const index=fleet.findIndex(c=>!c.path&&c.lane===lane);
      fleet.splice(index<0?fleet.findIndex(c=>c.lane%2&&!c.path):index,1);
      changed=true;
    }
  }
  function connect(active,away){
    if(!active){
      if(connected)reset();
      return;
    }
    if(!connected){
      // Seed a trip already on its way, even on the 56-tile inland approach.
      const first=fleet.find(c=>c.lane===3);
      first.path=incoming[3];
      first.d=4.8;
      connected=true;
    }
    while(fleet.length>total+away){
      const i=fleet.findIndex(c=>c.path&&!c.path.inbound);
      fleet.splice(i<0?fleet.findIndex(c=>c.lane%2):i,1);
      changed=true;
    }
  }
  function gap(lane){
    const us=fleet.filter(c=>c.lane===lane&&(!c.path||!c.path.inbound&&c.d>=row+c.path.length-4))
      .map(c=>c.path?c.path.join+c.d-row-c.path.length:c.u).sort((a,b)=>a-b);
    let best=0,u=0;
    for(let i=0;i<us.length;i++){
      const width=(us[i+1]??us[0]+span)-us[i];
      if(width>best){best=width;u=us[i]+width/2;}
    }
    return u>=span/2?u-span:u;
  }
  function laneCount(lane){
    let n=0;
    for(const c of fleet)if(c.lane===lane&&!c.path?.inbound)n++;
    return n;
  }
  function clear(){
    return !fleet.some(c=>c.path&&!c.path.inbound&&c.d<.8);
  }
  function depart(color,d){
    const lane=laneCount(1)<laneCount(3)?1:3;
    fleet.push({lane,path:outgoing[lane],d,color,departing:true});
    changed=true;
  }
  function arrive(){
    if(!waiting)return null;
    const i=fleet.findIndex(c=>c.path?.inbound&&c.d<=stop);
    if(i<0)return null;
    changed=true;
    const car=fleet.splice(i,1)[0];
    waiting=false;
    return {color:car.color,distance:-stop};
  }
  function advance(dt){
    const step=speed*dt;
    // Compute the merge gap before moving any vehicles. In the last four
    // tiles a merging car travels parallel to the outer lane at its speed.
    for(const car of fleet){
      const {path,lane}=car;
      if(!path)continue;
      if(car.departing){car.departing=false;continue;}
      const end=row+path.length;
      const delta=(1+(speed-1)*smooth(car.d/3))*dt;
      if(path.inbound){
        let d=Math.max(stop,car.d-delta);
        for(const other of fleet)if(other.path?.inbound&&other.d<car.d)d=Math.max(d,other.d+.85);
        car.d=Math.min(car.d,d);
      }else{
        let d=car.d+delta;
        for(const other of fleet)if(other.path&&!other.path.inbound&&other.d>car.d)d=Math.min(d,other.d-.85);
        if(car.d<=end-4&&d>end-4&&fleet.some(c=>!c.path&&c.lane===lane&&Math.abs(c.u-(path.join+car.d-end))<1)){
          d=end-4;
        }
        car.d=Math.max(car.d,d);
      }
    }
    let approaching=0;
    waiting=false;
    for(const c of fleet)if(c.path?.inbound){
      approaching++;
      if(c.d<=stop)waiting=true;
    }
    for(const car of fleet){
      if(car.path){
        if(!car.path.inbound&&car.d>=row+car.path.length){
          car.u=car.path.join+car.d-row-car.path.length;
          car.path=null;
        }
        continue;
      }
      const path=incoming[car.lane],before=car.u;
      car.u+=path?step:2.21*dt;
      if(car.u>=span/2)car.u-=span;
      // Anticipate one departure. Further arrivals replace cars already
      // outside the town, keeping the combined population budget constant.
      if(!connected||!path||before>path.join||car.u<=path.join||approaching>fleet.length-total)continue;
      const d=row+path.length-(car.u-path.join);
      if(laneCount(car.lane)<=2||fleet.some(c=>c.path?.inbound&&Math.abs(c.d-d)<1.5))continue;
      car.path=path;car.d=d;approaching++;
    }
  }
  function draw(){
    if(changed){
      paint.count=details.count=fleet.length;
      fleet.forEach((c,i)=>paint.setColorAt(i,new THREE.Color(c.color)));
      paint.instanceColor.needsUpdate=true;
      changed=false;
    }
    for(let i=0;i<fleet.length;i++){
      const {lane,u,path,d}=fleet[i];
      if(path){
        path.pose(d-row,point);
        rotation.set(point.pitch,point.yaw,0,'YXZ');
        matrix.makeRotationFromEuler(rotation).scale(scale.setScalar(1+.22*smooth((d-row)/4)));
        matrix.setPosition(point.x,point.h+.008,-point.n);
      }else{
        const dir=lane<2?1:-1,offset=-dir*(lane%2?.85:.47);
        const p=highway(dir*u);
        rotation.set(-Math.atan(p.gradient*dir),Math.atan2(dir*p.dx,-dir*p.dn),0,'YXZ');
        const size=1.22*smooth((span/2-Math.abs(u))/5);
        matrix.makeRotationFromEuler(rotation).scale(scale.setScalar(size));
        matrix.setPosition(p.x+p.dn*offset,p.h+.008,-p.n+p.dx*offset);
      }
      paint.setMatrixAt(i,matrix);
      details.setMatrixAt(i,matrix);
    }
    paint.instanceMatrix.needsUpdate=details.instanceMatrix.needsUpdate=true;
  }
  function tick(dt){
    dt=Math.min(dt,.1);
    elapsed+=dt;
    advance(dt);
    draw();
  }
  update(null,0);
  return {tick,update,link:{get anchor(){return anchor},get waiting(){return waiting},connect,clear,depart,arrive}};
}

// Coordinates are in tiles, with z=0 at the seam with the first buildable road.
// Match the pavement, asphalt and curb heights in road-designs.js.
function approach(length,modelParts){
  const {part,block,finish,lampLight}=modelParts(0);
  const steel=0x415368,white=0xf5f3df;
  const flat=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const end=length;
  block(0,-.05,-end/2,1,.174,end,0xb7c3cd);
  block(0,.124,-end/2,.63,.01,end,0x414e60);
  for(const s of [-1,1]){
    block(s*.328,.124,-end/2,.026,.026,end,white);
    part(flat,s*.274,.138,-end/2,.018,1,end,white);
    block(s*.478,.124,-end/2,.044,.045,end,steel);
    for(let n=1;n<end;n+=4){
      const x=s*.42,z=-n;
      block(x,.124,z,.078,.15,.078,steel);
      block(x,.274,z,.039,.52,.039,0x72899c);
      block(x-s*.074,.775,z,.19,.035,.042,steel);
      block(s*.245,.747,z,.15,.044,.082,lampLight(0xffda6a,0xffdc90,.624));
      block(s*.245,.792,z,.155,.024,.084,steel);
    }
  }
  for(let n=0;n<end*2;n++)part(flat,0,.138,-.25-n/2,.029,1,.29,0xffc74d);
  // Inbound and outbound arrows, painted at the town end.
  for(const s of [-1,1]){
    const x=.151*s,z=-1.34;
    part(flat,x,.139,z,.039,1,.34,white);
    const head=new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-.09,0,0),new THREE.Vector3(0,0,.19),new THREE.Vector3(.09,0,0)
    ]);
    head.computeVertexNormals();
    if(s<0)head.rotateY(Math.PI);
    part(head,x,.139,z+s*.16,1,1,1,white);
  }
  return finish(true);
}

function create(scene,spacing,modelParts,categoryFocus){
  const group=new THREE.Group();
  group.name='town-entrance';
  group.scale.setScalar(spacing);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84});
  function add(geometry){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  const roads=slipRoads();
  const {structure,shadows}=interchange(modelParts,roads);
  const junction=add(structure);
  const shade=new THREE.Mesh(shadows,new THREE.MeshBasicMaterial({
    color:0x13283b,transparent:true,opacity:.31,depthWrite:false
  }));
  junction.add(shade);
  junction.name='coastal-interchange';
  let road=null,length=null;
  scene.add(group);
  categoryFocus.track(group,'road');
  const traffic=motorwayTraffic(junction,modelParts,categoryFocus,roads);
  return {
    tick:traffic.tick,link:traffic.link,
    update(entry,tiles,population=0){
      group.visible=!!entry;
      traffic.update(entry,population);
      if(!entry)return;
      const join=tiles[entry.anchor];
      group.position.set(join.x,.08,join.z-spacing/2);
      if(entry.row===length)return;
      length=entry.row;
      if(road){group.remove(road);road.geometry.dispose();}
      road=length?add(approach(length,modelParts)):null;
      if(road)categoryFocus.track(road,'road');
      junction.position.z=-length;
    }
  };
}

return {plan,create};
})();
