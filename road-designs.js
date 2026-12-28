// Road styles are cosmetic. All connections use the same one-cell road network.
const TownRoads=(()=>{
'use strict';
const designs=[
  {id:'standard',name:'標準道路',surface:0x555f69,walk:0xc7cfd0,edge:0xf2efe0,line:0xffcc58,preview:0x91b9cb},
  {id:'avenue',name:'並木道',surface:0x58616a,walk:0xe0c9a7,edge:0xfff0cd,line:0xfffdf4,preview:0x89d17a},
  {id:'brick',name:'レンガ通り',surface:0x914735,walk:0xe4c39a,edge:0xffebc5,preview:0xe58a57},
  {id:'sakura',name:'桜並木',surface:0x60616a,walk:0xf1d0c5,edge:0xffeee4,line:0xfffdfb,preview:0xff94c2},
  {id:'smart',name:'スマート道路',surface:0x263a51,walk:0x617a8b,edge:0x48faff,line:0x66ffff,preview:0x23ecff}
];
const byId=new Map(designs.map(d=>[d.id,d]));
function cell(id){
  return id!==designs[0].id&&byId.has(id)?{id:'road',roadStyle:id}:{id:'road'};
}
// Positive Y rotations take +Z to +X, -Z, then -X. Never wrap between rows.
function mask(grid,i,cols){
  const col=i%cols;
  return (grid[i+cols]?.id==='road'?1:0) |
    (col+1<cols&&grid[i+1]?.id==='road'?2:0) |
    (grid[i-cols]?.id==='road'?4:0) |
    (col>0&&grid[i-1]?.id==='road'?8:0);
}
const forms=[];
for(const pattern of [0,1,3,5,7,15]){
  let bits=pattern;
  for(let turn=0;turn<4;turn++){
    forms[bits]??={pattern,turn};
    bits=((bits<<1)&15)|(bits>>3);
  }
}
function orient(x,z,turn){
  return [[x,z],[z,-x],[-x,-z],[-z,x]][turn];
}
const quarter=Math.PI/2,half=.315,roadY=.134,walkY=.124;
const pole=0x364857,ink=0x182939,white=0xfffcf0;
const headX=.236,headY=.51,headZ=-.452,spacing=.075;
function paving(style,pattern,modelParts){
  const {ball,block,part,tree,bush,finish,lampLight}=modelParts(0);
  const {id,surface,walk,edge,line}=style;
  const brick=id==='brick',smart=id==='smart';
  const junction=pattern===7||pattern===15;
  const slab=new THREE.PlaneGeometry(1,1).rotateX(-quarter);
  const bricks=[0xd96d48,0xc95939,0xe28355,0xc66043,0xd9734c];
  function flat(x,y,z,w,d,c){part(slab,x,y,z,w,1,d,c)}
  function strip(x,y,z,w,h,d,c,turn){
    const [u,v]=orient(x,z,turn);
    block(u,y,v,turn%2?d:w,h,turn%2?w:d,c);
  }
  function arc(r,width,y,color,start=0,end=quarter){
    const ring=new THREE.RingGeometry(r-width/2,r+width/2,Math.ceil((end-start)*12),1,quarter+start,end-start);
    part(ring,.5,y,.5,1,1,1,color,-quarter);
  }
  function curb(x,z,w,d){
    block(x,walkY,z,w,.026,d,edge);
  }
  // A staggered running bond, clipped at each approach to leave the walk clear.
  function courses(z0,z1,width,turn=0){
    const count=Math.round((z1-z0)/.07),step=(z1-z0)/count;
    for(let j=0;j<count;j++){
      for(let i=-3;i<=2;i++){
        const left=(i+(j%2)/2)*.1575,lo=Math.max(-width,left),hi=Math.min(width,left+.1575);
        if(hi-lo<.01)continue;
        const [x,z]=orient((lo+hi)/2,z0+step*(j+.5),turn);
        const w=hi-lo-.007,h=step-.007;
        flat(x,roadY+.002,z,turn%2?h:w,turn%2?w:h,bricks[(i+3+j*3)%5]);
      }
    }
  }
  block(0,0,0,1,walkY,1,walk);
  if(pattern===3){
    arc(.5,half*2,roadY,surface);
    for(const s of [-1,1])arc(.5+s*(half+.013),.026,.15,edge);
    if(brick){
      for(let row=0;row<9;row++){
        const r=.22+row*.07,count=Math.round(r*quarter/.145),step=quarter/count,offset=(row%2)/2;
        for(let i=0;i<count+offset;i++){
          const a=Math.max(0,(i-offset)*step),b=Math.min(quarter,(i+1-offset)*step);
          arc(r,.063,roadY+.002,bricks[(i+row*3)%5],a+.003/r,b-.003/r);
        }
      }
    }else for(let j=0;j<3;j++)arc(.5,.028,roadY+.004,line,(j+.19)*quarter/3,(j+.81)*quarter/3);
  }else if(junction){
    block(0,walkY,0,half*2,roadY-walkY,half*2,surface);
    if(brick)courses(-half,half,half);
    for(let dir=0;dir<4;dir++){
      if(!(pattern&(1<<dir))){
        strip(0,walkY,half+.013,1,.026,.026,edge,dir);
        continue;
      }
      const z=(half+.5)/2,depth=.5-half;
      strip(0,walkY,z,half*2,roadY-walkY,depth,surface,dir);
      if(brick)courses(half,.5,half,dir);
      for(const s of [-1,1])strip(s*(half+.013),walkY,z,.026,.012,depth,edge,dir);
      for(let j=0;j<7;j++)strip((j-3)*.081,roadY+.003,z,.045,.005,.111,white,dir);
      // One horizontal Japanese signal faces each incoming lane from its far corner.
      strip(.452,walkY,headZ,.058,.057,.058,pole,dir);
      strip(.452,walkY,headZ,.032,.457,.032,pole,dir);
      strip(.376,headY-.014,headZ,.165,.028,.029,pole,dir);
      strip(headX,headY-.054,headZ,.236,.108,.074,ink,dir);
      strip(headX,headY+.047,headZ+.011,.25,.017,.081,pole,dir);
    }
  }else{
    const z0=pattern===5?-.5:-.34,z1=pattern===0?.34:.5;
    block(0,walkY,(z0+z1)/2,half*2,roadY-walkY,z1-z0,surface);
    for(const s of [-1,1])curb(s*(half+.013),(z0+z1)/2,.026,z1-z0);
    if(z0>-.5)curb(0,z0-.013,half*2+.052,.026);
    if(z1<.5)curb(0,z1+.013,half*2+.052,.026);
    if(brick)courses(z0,z1,half);
    else for(const z of [-.333,0,.333])if(z>z0+.075&&z<z1-.075)flat(0,roadY+.004,z,.028,.183,line);
  }
  function lamp(x,z){
    const iron=brick?0x27353b:pole;
    block(x,walkY,z,.052,.051,.052,iron);
    block(x,walkY+.04,z,.021,.26,.021,iron);
    if(brick){
      block(x,.403,z,.077,.02,.077,iron);
      block(x,.423,z,.062,.081,.062,lampLight(0xffca53,0xffdc74,.318));
      block(x,.504,z,.09,.021,.09,iron);
      block(x,.525,z,.044,.027,.044,iron);
    }else part(ball,x,.45,z,.095,.109,.095,lampLight(0xfff5bd,0xffebaa,.305));
  }
  // Keep the walking line at 0.38 clear even at signal poles and planters.
  function streetTree(x,z,color=0x6fb438){
    block(x,walkY,z,.022,.205,.022,0x89533e);
    bush(x,.31,z,.127,color);
    bush(x-.012,.36,z,.086,0x91c953);
  }
  function planter(x,z,side){
    block(x,walkY,z,.066,.066,.234,0x9d5a3c);
    block(x,.18,z,.070,.022,.242,0xe8b576);
    block(x,.20,z,.066,.038,.23,0x589239);
    for(let i=-1;i<=1;i++)bush(x+side*i*.004,.222,z+i*.075,.06,[0xff4262,0xffda4c,0xff8cbc][i+1]);
  }
  function blossom(x,z){
    block(x,walkY,z,.032,.235,.032,0x89533e);
    bush(x,.312,z,.168,0xff8cb0);
    bush(x-.034,.362,z+.03,.123,0xffc0d1);
    bush(x+.038,.33,z-.035,.113,0xffadc6);
  }
  function bollard(x,z,width=.069){
    block(x,walkY,z,width-.008,.15,width-.008,0xdceaf3);
    block(x,.243,z,width-.004,.04,width-.004,lampLight(0x27ffff,0x38ebff,.118));
    block(x,.283,z,width,.014,width,white);
  }
  if(junction){
    for(const x of [-.452,.452])for(const z of [-.452,.452]){
      if(smart)block(x,walkY,z,.09,.012,.09,edge);
      if(id==='avenue')block(x,walkY,z*1.052,.062,.055,.038,0x7bb63e);
      if(id==='sakura'){
        bush(x,.13,z*1.048,.048,0xff87ae);
        bush(x*.97,.13,z*1.04,.032,0xffc4cf);
        flat(x*.62,.142,z*.55,.033,.024,0xffaac7);
        flat(x*.54,.142,z*.63,.024,.031,0xffd7e3);
      }
    }
    if(pattern===7&&id==='avenue')streetTree(-.455,0);
    if(pattern===7&&id==='sakura')blossom(-.455,0);
    if(pattern===7&&brick)planter(-.455,0,1);
  }else if(pattern===3){
    if(id==='avenue'){tree(-.337,walkY,-.23,.33);lamp(.062,-.409);bush(-.435,walkY,.17,.116);}
    if(brick){lamp(-.37,-.329);planter(-.455,.14,1);lamp(.469,.469);}
    if(id==='sakura'){blossom(-.34,-.214);blossom(.066,-.395);}
    if(smart){
      for(const [x,z] of [[-.45,.27],[.27,-.45],[-.198,-.198]])bollard(x,z);
      bollard(.474,.474,.049);
    }
  }else{
    for(const s of [-1,1]){
      const x=s*.455;
      for(let j=-2;j<=2;j++)flat(s*.42,walkY+.001,j*.2,.155,.008,smart?0x42596a:0xacaaa0);
      if(id==='avenue'){
        streetTree(x,s*.25,s===1?0x6fb438:0x97c636);
        block(x,walkY,-s*.26,.068,.08,.31,0x589731);
        lamp(x,-s*.265);
      }
      if(brick){planter(x,s*.23,s);lamp(x,-s*.245);}
      if(id==='sakura'){
        blossom(x,s*.223);
        for(const z of [-.39,-.12])block(s*.475,walkY,s*z,.026,.137,.026,0x815035);
        for(const y of [.157,.211])block(s*.475,y,-s*.255,.022,.026,.312,0xb67649);
        for(let i=0;i<6;i++)flat(s*(.212+i*.043),.14,s*(.31-(i*7%5)*.112),.024,.018,i%2?0xffa1c4:0xffdfe7);
      }
      if(smart)for(const z of [-.28,.28])bollard(x,z);
    }
  }
  return finish(true);
}

// Lamp indices are green, amber, red. Allow a short all-red clearance at both changes.
const phases=[[0,2],[1,2],[2,2],[2,0],[2,1]];
function phase(seconds){
  const t=seconds%14;
  return t<5?0:t<6.4?1:t<7?2:t<12?3:t<13.4?4:2;
}
const signalCache=new Map(),pavingCache=new Map();
let currentPhase=0,roadMaterial,signalMaterial;
function setLights({geometry,lights}){
  const colors=geometry.attributes.color;
  for(const {start,end,axis,lamp} of lights){
    const on=phases[currentPhase][axis]===lamp;
    const color=on?[0x17ff9a,0xffc600,0xff3029][lamp]:0x394353;
    const rgb=new THREE.Color(color);
    for(let i=start;i<end;i++)colors.setXYZ(i,rgb.r,rgb.g,rgb.b);
  }
  colors.needsUpdate=true;
}
function tick(seconds){
  const next=phase(seconds);
  if(next===currentPhase)return;
  currentPhase=next;
  signalCache.forEach(setLights);
}
// All junctions with the same connections share one light mesh's vertex data.
// Work in map axes, independent of the rotation of the underlying T junction.
function signals(bits,modelParts){
  if(!signalCache.has(bits)){
    const {part,finish}=modelParts(0),lights=[];
    const lens=new THREE.CircleGeometry(.035,12).rotateX(-.43);
    let start=0;
    for(let dir=0;dir<4;dir++){
      if(bits&(1<<dir))for(let lamp=0;lamp<3;lamp++){
        const [x,z]=orient(headX+(lamp-1)*spacing,headZ+.054,dir);
        part(lens,x,headY,z,1,1,1,white);
        const end=start+lens.attributes.position.count;
        lights.push({axis:dir%2,lamp,start,end});
        start=end;
      }
      lens.rotateY(quarter);
    }
    const record={geometry:finish(),lights};
    setLights(record);
    signalCache.set(bits,record);
  }
  signalMaterial??=new THREE.MeshBasicMaterial({vertexColors:true});
  return new THREE.Mesh(signalCache.get(bits).geometry,signalMaterial);
}
function model(styleId,bits,size,modelParts){
  const style=byId.get(styleId)||designs[0],{pattern,turn}=forms[bits];
  const key=style.id+':'+pattern;
  if(!pavingCache.has(key))pavingCache.set(key,paving(style,pattern,modelParts));
  roadMaterial??=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91});
  const group=new THREE.Group(),surface=new THREE.Mesh(pavingCache.get(key),roadMaterial);
  surface.rotation.y=turn*quarter;
  surface.scale.setScalar(size);
  surface.receiveShadow=surface.castShadow=true;
  group.add(surface);
  if(pattern===7||pattern===15){
    const lights=signals(bits,modelParts);
    lights.scale.setScalar(size);
    group.add(lights);
  }
  group.userData.roadMask=bits;
  group.userData.roadStyle=styleId;
  return group;
}
return {designs,byId,cell,mask,forms,phase,phases,model,tick};
})();
