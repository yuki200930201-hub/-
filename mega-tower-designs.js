// Stable IDs are saved on the anchor, including the empty construction plot.
const TownMegaTowers=(()=>{
'use strict';
const designs=[
  {id:'crown',name:'スカイクラウン'},
  {id:'wave',name:'アクアウェーブ'},
  {id:'garden',name:'ガーデンテラス'},
  {id:'diamond',name:'ダイヤモンドエッジ'},
  {id:'gate',name:'ゴールデンゲート'}
];
const byId=new Map(designs.map(d=>[d.id,d]));
const floors=[[],[4],[7,8],[11,11],[13,15],[17,17]];
const sides=[-1,1],z=-.15,depth=.90,front=z+depth/2;
const base=.14,pitch=.243,at=f=>base+pitch*f;
const white=0xfff7e8,steel=0x94aec9,gold=0xffad29,lit=0xffcd62,blue=0x235b9c,
  teal=0x1a83aa,sky=0x69dfff,navy=0x142f57,leaf=0x67ac31;

function wings(level){
  return floors[level].map((count,j)=>{
    const side=level===1?0:j===0?-1:1;
    return {count,side,x:side*(level===2 ? .459:.54),w:level===1?1.31:level===2 ? .664:.564};
  });
}
// The surface and illuminated windows use the same level-dependent setbacks.
function width(id,level,wing,i){
  const step=id==='gate'?Math.floor(Math.max(0,i-wing.count+Math.min(6,level+1))/2):0;
  return wing.w-step*.064;
}
function roundSlab(height=0){
  const g=new THREE.CylinderGeometry(.5,.5,1,20).translate(0,.5,0);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),v=p.getZ(i);
    const soften=a=>Math.sign(a)*Math.pow(Math.abs(a*2),.68)*.5;
    p.setXYZ(i,soften(x),p.getY(i)+(height ? .042*Math.sin(7*x)/height:0),soften(v));
  }
  g.computeVertexNormals();
  return g;
}
function structure(id,level,towers,{part,block,cube,ball,tree,bush,flowers}){
  const wave=id==='wave',garden=id==='garden',diamond=id==='diamond',gate=id==='gate';
  const round=wave&&roundSlab(),ripple=wave&&roundSlab(.061),trim=wave&&roundSlab(.012);
  const drum=new THREE.CylinderGeometry(.5,.5,1,32);
  function disk(x,y,dz,w,h,d,c){part(drum,x,y,dz,w,h,d,c)}
  function beam(a,b,x,y,dz,t,c){
    part(cube,(a+x)/2,(b+y)/2,dz,t,Math.hypot(x-a,y-b)+.006,t,c,0,Math.atan2(a-x,y-b));
  }
  function arc(cx,cy,r,ry,dz,t,c){
    let x=cx+r,y=cy;
    for(let i=1;i<=16;i++){
      const a=i*Math.PI/16,nx=cx+r*Math.cos(a),ny=cy+ry*Math.sin(a);
      beam(x,y,nx,ny,dz,t,c);x=nx;y=ny;
    }
  }
  function fan(x,y,dz,r){
    arc(x,y,r,r,dz,.026,gold);
    for(let i=1;i<8;i++)beam(x,y,x+r*Math.cos(i*Math.PI/8),y+r*Math.sin(i*Math.PI/8),dz,.014,gold);
  }
  function gardenBed(x,y,dz,w,d){
    block(x,y,dz,w,.049,d,white);
    block(x,y+.048,dz,w*.94,.022,d*.94,leaf);
    tree(x,y+.067,dz,.29,0x73b432);
    bush(x-.092,y+.068,dz+.046,.095,0x358136);
    bush(x+.092,y+.068,dz,.084,0xff92ac);
  }
  function pinnacle(x,y,dz,scale){
    for(let i=0;i<3;i++){
      const w=(.43-i*.098)*scale;
      block(x,y+i*.086,dz,w,.086,w,white);
      block(x,y+.069+i*.086,dz,w+.012,.02,w+.012,gold);
    }
    part(new THREE.ConeGeometry(.046,.29*scale,8),x,y+.258+.145*scale,dz,1,1,1,gold);
  }

  // A shared landscaped 3×3 plot. The front door is always on local +Z.
  block(0,0,0,2,.093,2,steel);
  block(0,.093,0,1.98,.044,1.98,0x83af43);
  for(let i=0;i<4;i++)block(0,.137,.56+i*.125,.56,.018,.118,0xeddabe);
  for(const s of sides){
    tree(s*.832,.136,.401,.43);
    block(s*.59,.137,.642,.042,.24,.042,0x80503d);
    for(let j=-1;j<=1;j++)bush(s*.59+j*.092,.305+(j===0?.071:0),.642,.241,j===0?0xffb6ce:0xff7daa);
    flowers(s*.58,.137,.886,.43);
    block(s*.317,.14,.91,.039,.11,.039,gold);
    block(s*.317,.25,.91,.045,.044,.045,white);
  }
  block(0,base,0,.78,.41,.88,navy);
  block(0,.54,0,.8,.04,.9,white);
  block(0,.153,.465,.495,.333,.083,gold);
  block(0,.156,.513,.446,.298,.02,lit);
  for(let k=-1;k<=1;k++)block(k*.135,.156,.532,.014,.30,.016,navy);
  for(const s of sides)block(s*.274,.154,.595,.044,.318,.046,gold);
  if(wave){
    disk(0,.49,.493,.79,.077,.481,gold);
    disk(0,.502,.493,.8,.031,.49,sky);
  }else{
    block(0,.466,.491,.69,.065,.412,gold);
    block(0,.493,.493,.704,.022,.416,sky);
  }
  if(gate){
    block(0,.53,.37,.52,.212,.203,navy);
    fan(0,.543,.48,.231);
  }

  for(const wing of towers){
    const {x,w,side,count}=wing,roof=at(count),columns=side?5:10;
    const glass=wave?teal:diamond?0x1e447f:blue;
    for(let i=0;i<count;i++){
      const y=at(i),span=width(id,level,wing,i);
      if(wave){
        part(round,x,y,z,span,pitch,depth,glass);
        part(ripple,x,y+.014,z,span+.072,.061,depth+.089,white);
        part(trim,x,y+.016,z,span+.075,.012,depth+.092,gold);
      }else{
        block(x,y,z,span,pitch,depth,glass);
        block(x,y,z,span+.024,.028,depth+.021,gate?white:navy);
        block(x,y+.026,z,span+.026,.012,depth+.023,gate?gold:steel);
      }
      for(let j=1;j<columns;j++){
        const dx=(j/columns-.5)*span;
        if(!wave||Math.abs(dx)<span*.26)block(x+dx,y+.031,front+.002,.012,pitch-.031,.012,navy);
      }
      if(garden&&i%3===1){
        const dir=side||1;
        gardenBed(x+dir*((i%9-4)*.044),y+.021,.391,.343,.246);
      }
    }
    const cap=width(id,level,wing,count-1);
    if(wave){
      part(round,x,roof,z,cap+.044,.062,depth+.062,white);
      part(round,x,roof+.055,z,cap,.021,depth,gold);
    }else block(x,roof,z,cap+.048,.058,depth+.045,white);
    for(const s of sides){
      if(!wave&&!gate){
        for(let k=-2;k<=2;k++)block(x+s*w/2,base,z+k*.162,.012,roof-base,.016,navy);
      }
      if(id==='crown'){
        const flare=(roof-base)*.21;
        const path=[[w*.51,base],[w*.373,base+flare],[w*.373,roof-flare],[w*.51,roof+.051]];
        for(let i=1;i<path.length;i++){
          const [u,a]=path[i-1],[v,b]=path[i];
          beam(x+s*u,a,x+s*v,b,.339,.077,white);
          beam(x+s*u,a,x+s*v,b,.384,.016,sky);
        }
      }
      if(diamond){
        const bands=Math.ceil(count/4);
        for(let i=0;i<bands;i++){
          const low=at(i*count/bands),mid=at((i+.5)*count/bands),high=at((i+1)*count/bands);
          beam(x,low,x+s*w*.49,mid,.328,.042,white);
          beam(x+s*w*.49,mid,x,high,.328,.042,white);
          const dy=(high-low)/2,dz=.436;
          for(const k of [-1,1])part(cube,x+s*(w/2+.018),mid+k*dy/2,z+k*dz/2,.032,Math.hypot(dy,dz),.033,white,s*Math.atan2(dz,dy));
        }
        block(x+s*w*.5,base,.315,.038,roof-base,.05,white);
      }
      if(gate){
        block(x+s*.095,base,.328,.045,roof-base,.058,white);
        block(x+s*.055,base,.361,.024,roof-base+.072,.03,gold);
      }
      if(garden)block(x+s*w*.484,base,.308,.025,roof-base,.023,white);
    }
    if(gate)block(x,base,.333,.03,roof-base+.141,.044,gold);
    if(level<5){
      if(gate&&level>1)pinnacle(x,roof+.054,z,.58);
      else{
        block(x,roof+.055,z,.298,.116,.334,steel);
        block(x,roof+.171,z,.314,.017,.35,white);
        for(let i=-1;i<=1;i++)block(x,roof+.093+.021*i,z+.168,.235,.009,.012,navy);
      }
      if(garden)gardenBed(x-.062,roof+.055,.169,.345,.21);
    }
  }
  if(level===2){
    block(0,.565,z,.276,at(7)-.566,.523,teal);
    for(const s of sides)block(.111*s,.565,.123,.023,at(7)-.566,.029,sky);
  }
  for(const i of level===3?[8]:level===4?[7,11]:[]){
    const y=at(i);
    block(0,y,0,.56,.211,.349,0x58c4e7);
    for(const dy of [0,.19])block(0,y+dy,0,.59,.032,.396,gold);
    for(let j=-2;j<=2;j++)block(.098*j,y,.181,.015,.2,.01,navy);
    if(wave)arc(0,y+.187,.29,.082,.202,.036,white);
    if(garden)for(const s of sides)bush(s*.14,y+.22,0,.183,leaf);
    if(gate)fan(0,y+.033,.206,.145);
    if(diamond)for(let k=0;k<4;k++)beam(-.272+k*.136,y+.033+(k%2)*.15,-.136+k*.136,y+.183-(k%2)*.15,.204,.028,white);
  }
  if(level!==5)return;
  const y=at(17)+.055;
  if(garden){
    block(0,y,z,1.86,.103,1.15,white);
    block(0,y+.097,z,1.815,.038,1.10,leaf);
    for(const s of sides){
      for(const k of sides)gardenBed(s*.718,y+.133,z+k*.317,.382,.349);
      for(const k of sides)block(s*.438,y+.132,z+k*.211,.027,.321,.027,gold);
      for(let i=-2;i<=2;i++)block(s*.438+i*.066,y+.45,z,.045,.024,.521,gold);
    }
    disk(0,y+.294,z,.61,.33,.61,teal);
    part(new THREE.ConeGeometry(.35,.462,8),0,y+.687,z,1,1,1,sky);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      block(.301*Math.cos(a),y+.128,z+.301*Math.sin(a),.025,.34,.025,gold);
    }
  }else if(gate){
    for(const s of sides)pinnacle(s*.54,y,z,1);
    block(0,y-.259,z,.70,.241,.677,blue);
    for(const h of [-.287,-.024])block(0,y+h,z,.74,.042,.722,gold);
    for(let i=-3;i<=3;i++)block(i*.087,y-.245,.197,.015,.232,.017,gold);
    for(const dz of [-.43,.182])arc(0,y-.806,.316,.506,dz,.079,gold);
    fan(0,y+.024,.175,.235);
    part(new THREE.ConeGeometry(.056,.19,6),0,y-.326,.246,1,1,1,sky,Math.PI);
  }else if(diamond){
    const facet=new THREE.CylinderGeometry(.5,.396,1,8).rotateY(Math.PI/8);
    for(const s of sides)part(facet,0,y+.171+s*.096,z,1.998,.192,1.305,blue,s===1?Math.PI:0);
    for(const h of [-.025,.154,.35])block(0,y+h,.45,.774,.021,.021,gold);
    for(const s of sides){
      beam(0,y-.022,s*.384,y+.174,.458,.03,gold);
      beam(s*.384,y+.174,0,y+.368,.458,.03,gold);
    }
    part(new THREE.OctahedronGeometry(.5),0,y+.526,z,.849,1.19,.849,sky);
    for(const s of sides)beam(s*.417,y+.526,0,y+1.121,z,.024,gold);
  }else if(wave){
    disk(0,y+.156,z,1.84,.314,1.12,teal);
    for(const h of [0,.305]){
      part(ripple,0,y+h,z,1.916,.094,1.201,white);
      part(ripple,0,y+h+.039,z,1.92,.022,1.21,gold);
    }
    for(const s of sides){
      const sail=new THREE.Shape();
      sail.moveTo(0,0);sail.quadraticCurveTo(s*.21,.036,s*.467,.551);
      sail.quadraticCurveTo(s*.348,.152,s*.508,0);
      part(new THREE.ExtrudeGeometry(sail,{depth:.125,bevelEnabled:false,curveSegments:9}),
        s*.292,y+.339,z,1,1,1,white);
    }
    part(new THREE.ConeGeometry(.109,.76,10),0,y+.744,z,1,1,1,sky);
  }else{
    disk(0,y+.189,z,1.63,.381,1.204,blue);
    for(const h of [0,.368]){
      disk(0,y+h,z,1.745,.056,1.304,gold);
      disk(0,y+h+.038,z,1.695,.028,1.259,white);
    }
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      block(.812*Math.cos(a),y+.041,z+.604*Math.sin(a),.023,.31,.023,navy);
    }
    part(new THREE.ConeGeometry(.246,.617,8),0,y+.721,z,1,1,1,sky);
    block(0,y+1,z,.023,.212,.023,gold);
  }
}
function model({id},level,phase,unit,facilityPart){
  const group=new THREE.Group(),site=new THREE.Group();
  group.add(site);site.scale.set(unit/1.3,unit,unit/1.3);
  const towers=wings(level),key='mega-design:'+id+':'+level;
  function mesh(suffix,draw){
    const m=facilityPart(site,key+suffix,draw);
    m.userData.sharedHome=true;
    return m;
  }
  mesh('',parts=>structure(id,level,towers,parts));
  const windows=[0,1].map(index=>{
    const m=mesh(':windows'+index,({block})=>{
      for(const wing of towers){
        const {x,count,side}=wing,cols=side?5:10;
        for(let i=0;i<count;i++){
          const w=width(id,level,wing,i);
          for(let j=0;j<cols;j++){
            if((i*7+j*11+side*3+17)%13>3||(i+j)%2!==index)continue;
            const u=(j+.5)/cols-.5;
            if(id==='wave'&&Math.abs(u)>.32)continue;
            const dz=id==='wave'?depth*.5*(1-Math.pow(Math.abs(u*2),2/.68))**.34:depth*.5;
            block(x+u*w,at(i)+.077,z+dz,w/cols*.79,.117,.023,lit);
          }
          if((i+index*2)%5===0)for(const s of sides)
            block(x+s*w*.5,at(i)+.069,z,.024,.133,.137,lit);
        }
      }
    });
    m.material.emissive.setHex(0xff941a);
    return m;
  });
  // A panoramic lift runs along the rear facade, clear of the entrance and bridges.
  const wing=towers[0],travel=at(wing.count)-.53;
  mesh(':track',({block})=>{
    for(const s of sides)block(wing.x+s*.081,base,-.618,.018,travel+.242,.055,steel);
  });
  const lift=mesh(':lift',({block})=>{
    block(0,0,0,.167,.202,.128,gold);
    block(0,.032,-.042,.178,.139,.064,sky);
  });
  lift.position.set(wing.x,base,-.653);
  group.tickFacility=time=>{
    const t=time+phase;
    lift.position.y=base+.036+travel*(.5-.5*Math.cos(t*.85));
    windows[0].material.emissiveIntensity=.54+.43*Math.sin(t*.86);
    windows[1].material.emissiveIntensity=.49+.41*Math.cos(t*.71);
  };
  group.tickFacility(0);
  return group;
}
return {designs,byId,floors,model};
})();
