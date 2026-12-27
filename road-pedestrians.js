// Sidewalks use the same tile coordinates and road masks as TownRoads.
const TownPedestrians=(()=>{
'use strict';
const quarter=Math.PI/2,walk=.38,edge=.5-walk,limit=48;
const routes=new Map(),crossSpeed=.34;
const hairColors=[0x352634,0x20283a,0x974526,0xffbf57,0x674336];
const shirts=[0xff472e,0x23c9aa,0xffb51b,0x5094ff,0xed5d9c,0xaa7fff,0xfff9e7];
const skin=[0xffcb91,0xbd774c,0xffdab5,0x8c4a31];

function sample(segment,d,out){
  const {x,z,yaw,radius}=segment;
  out.yaw=radius?yaw+d/radius:yaw;
  out.x=x+(radius?radius*(Math.cos(yaw)-Math.cos(out.yaw)):d*Math.sin(yaw));
  out.z=z+(radius?radius*(Math.sin(out.yaw)-Math.sin(yaw)):d*Math.cos(yaw));
  // The zebra stripes and lowered curb are slightly above the sidewalk.
  out.y=.126+(segment.crossing ? .017*Math.min(1,d/.055,(segment.length-d)/.055):0);
  return out;
}

// Start on the right-hand sidewalk looking into the tile. Following the
// pavement edge gives continuous paths on both sides, even on tight curves.
function route(mask,from,cross,entranceEnd=false){
  const key=mask*8+from*2+Number(cross)+(entranceEnd?128:0);
  if(routes.has(key))return routes.get(key);
  const segments=[],a=from*quarter;
  const p={x:walk*Math.cos(a)+.5*Math.sin(a),z:.5*Math.cos(a)-walk*Math.sin(a),yaw:a+Math.PI};
  const connected=d=>!!(mask&(1<<((from+d)%4)));
  function add(length,radius=0,crossing=false){
    const part={x:p.x,z:p.z,yaw:p.yaw,length,radius,crossing};
    segments.push(part);
    sample(part,length,p);
  }
  function bend(r){add(Math.abs(r)*quarter,r)}
  let exit=0;
  const pattern=TownRoads.forms[mask].pattern;
  if(pattern===1){
    // Wrap around the end curb at z=-.34 without setting foot on asphalt.
    add(.85);bend(.06);add(2*(walk-.06),0,entranceEnd);bend(.06);add(.85);
  }else if(pattern===5){
    exit=2;add(1);
  }else if(pattern===3){
    exit=connected(1)?1:3;
    bend(exit===1?-edge:.5+walk);
  }else{
    // Take the nearest open arm, or cross it to reach the next one.
    const arms=[1,2,3].filter(connected);
    exit=arms[cross?1:0];
    // Stand a little back from the corner to let other people pass.
    const back=cross&&connected(1) ? .09 : 0;
    if(exit===1){
      add(edge-.032);bend(-.032);add(edge-.032);
    }else if(exit===2){
      add(edge-back);add(2*walk+back,0,connected(1));add(edge);
    }else{
      // A T junction with a missing side needs just one crossing.
      const span=2*walk-.018;
      add(edge-back);add(span+back,0,connected(1));bend(.018);add(span,0,connected(2));add(edge);
    }
  }
  const result={segments,exit:(from+exit)%4};
  routes.set(key,result);
  return result;
}

function simulation(traffic,cols,random=Math.random){
  const walkers=[],step=[cols,1,-cols,-1],{nodes}=traffic;
  // Keep a gap behind anyone waiting, including across tile seams.
  const nextPoint={};
  function locate(w){
    const p=pose(w,nextPoint);
    w.x=w.node.i%cols+p.x;
    w.z=Math.floor(w.node.i/cols)+p.z;
  }
  function clearAhead(w,part,delta){
    const p=sample(part,w.distance+delta,nextPoint);
    const x=w.node.i%cols+p.x,z=Math.floor(w.node.i/cols)+p.z;
    for(const other of walkers){
      if(other===w)continue;
      const dx=x-other.x,dz=z-other.z;
      if(other.crossing&&(x-other.endX)**2+(z-other.endZ)**2<.085**2)return false;
      const gap=dx*dx+dz*dz;
      if(gap<.095*.095&&gap<(w.x-other.x)**2+(w.z-other.z)**2)return false;
    }
    return true;
  }
  function enter(w,node,from){
    w.node=node;
    const cross=node.junction&&random()<.48;
    // The north arm has no sidewalk. Turn back at the last curb, or
    // follow a different arm of the junction across a marked crossing.
    if(node.gate&&!node.junction)w.path=route(node.mask&~4,from,false,true);
    else{
      w.path=route(node.mask,from,cross);
      if(node.gate&&w.path.exit===2)w.path=route(node.mask,from,!cross);
    }
    w.part=0;
    w.distance=0;
    w.crossing=false;
  }
  function rebuild(population){
    const demand=population>0?Math.round(Math.sqrt(population)):0;
    const target=Math.min(limit,Math.ceil(nodes.size/2),demand);
    let keep=0;
    const used=new Set();
    for(const w of walkers){
      const node=nodes.get(w.node.i);
      if(keep>=target||node?.mask!==w.node.mask)continue;
      if(w.crossing&&!traffic.claimCrossing(node))continue;
      w.node=node;
      used.add(node.i);
      walkers[keep++]=w;
    }
    walkers.length=keep;
    if(target===keep)return;
    const starts=[];
    for(const n of nodes.values())if(!used.has(n.i))starts.push(n);
    const count=target-keep;
    const offset=keep?random():.5;
    for(let i=0;i<count;i++){
      const node=starts[Math.floor((i+offset)*starts.length/count)];
      const w={stride:random()*Math.PI*2,scale:.90+random()*.14,
        hair:hairColors[Math.floor(random()*hairColors.length)],
        shirt:shirts[Math.floor(random()*shirts.length)],skin:skin[Math.floor(random()*skin.length)]};
      enter(w,node,node.exits[Math.floor(random()*node.exits.length)]);
      w.distance=w.path.segments[0].length*(.15+.65*random());
      locate(w);
      walkers.push(w);
    }
  }
  function advance(dt,seconds){
    const lights=TownRoads.phases[TownRoads.phase(seconds)];
    for(const w of walkers){
      const parts=w.path.segments,part=parts[w.part];
      w.moving=false;
      if(part.crossing&&!w.crossing){
        // Match the signal parallel to our walking direction. Leave time
        // to clear the street, and hold the junction even on a slow frame.
        const axis=Math.abs(Math.sin(part.yaw))>.5?1:0;
        if(w.node.junction&&(lights[axis]!==0||seconds%7+part.length/crossSpeed>5))continue;
        const end=sample(part,part.length,nextPoint);
        w.endX=w.node.i%cols+end.x;
        w.endZ=Math.floor(w.node.i/cols)+end.z;
        if(walkers.some(other=>(w.endX-other.x)**2+(w.endZ-other.z)**2<.085**2)||
            !traffic.claimCrossing(w.node))continue;
        w.crossing=true;
      }
      const speed=part.crossing?crossSpeed:.26;
      const delta=Math.min(speed*Math.min(dt,.1),part.length-w.distance);
      if(!w.crossing&&!clearAhead(w,part,delta))continue;
      w.moving=true;
      w.distance+=delta;
      locate(w);
      w.stride+=delta*2*Math.PI/(.154*w.scale);
      if(w.distance<part.length-1e-8)continue;
      if(w.crossing){
        traffic.releaseCrossing(w.node);
        w.crossing=false;
      }
      w.distance=0;
      if(++w.part===parts.length){
        const d=w.path.exit;
        enter(w,nodes.get(w.node.i+step[d]),(d+2)%4);
      }
    }
  }
  return {walkers,rebuild,advance};
}

function pose(w,out){return sample(w.path.segments[w.part],w.distance,out)}

function create(traffic,scene,tiles,cols,size,modelParts,focus){
  const sim=simulation(traffic,cols),batches=[];
  // One shared model for each moving part. The two legs and the two
  // arms each share their batch across all walkers.
  function batch(name,build,copies=1){
    const parts=modelParts(0);
    build(parts);
    const mesh=new THREE.InstancedMesh(parts.finish(),
      new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9}),limit*copies);
    mesh.name='walkers-'+name;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    focus.track(mesh,'road');
    scene.add(mesh);
    batches.push({mesh,copies});
    return mesh;
  }
  const white=0xffffff;
  const face=batch('face',({block})=>{
    block(0,.105,0,.025,.022,.023,white);
    block(0,.118,0,.051,.043,.046,white);
    for(const s of [-1,1])block(s*.026,.128,0,.006,.011,.011,white);
  });
  const head=batch('hair',({block})=>{
    block(0,.151,-.002,.056,.018,.054,white);
    block(0,.13,-.022,.055,.026,.012,white);
    block(-.014,.146,.023,.026,.011,.007,white);
    for(const s of [-1,1])block(s*.011,.134,.023,.005,.007,.003,0x20192b);
  });
  const shirt=batch('shirt',({block})=>{
    block(0,.06,0,.046,.053,.033,white);
    block(0,.109,0,.032,.006,.025,white);
  });
  const legs=batch('legs',({block})=>{
    block(0,-.054,0,.018,.057,.021,0x242e53);
    block(0,-.063,.005,.02,.013,.031,0xfdf6dd);
  },2);
  const arms=batch('arms',({block})=>{
    block(0,-.047,0,.013,.052,.017,white);
  },2);
  // In r128 setColorAt allocates from the current count, which can grow
  // when roads are added. Use the full capacity of each tinted batch.
  for(const mesh of [face,head,shirt,arms]){
    mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*3),3);
  }
  function rebuild(population){
    sim.rebuild(population);
    for(const {mesh,copies} of batches){
      mesh.count=sim.walkers.length*copies;
      mesh.visible=mesh.count>0;
    }
    sim.walkers.forEach((w,i)=>{
      face.setColorAt(i,new THREE.Color(w.skin));
      head.setColorAt(i,new THREE.Color(w.hair));
      const color=new THREE.Color(w.shirt);
      shirt.setColorAt(i,color);
      arms.setColorAt(i*2,color);arms.setColorAt(i*2+1,color);
    });
    for(const {mesh} of batches)if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  const base=new THREE.Matrix4(),joint=new THREE.Matrix4(),scale=new THREE.Vector3(),point={};
  function tick(dt,seconds){
    if(!sim.walkers.length)return;
    sim.advance(dt,seconds);
    for(let i=0;i<sim.walkers.length;i++){
      const w=sim.walkers[i],tile=tiles[w.node.i];
      pose(w,point);
      const swing=w.moving?Math.sin(w.stride):0;
      const y=point.y+(.063*Math.cos(.51*swing)-.063)*w.scale;
      base.makeRotationY(point.yaw).scale(scale.setScalar(w.scale*size));
      base.setPosition(tile.x+size*point.x,.08+size*y,tile.z+size*point.z);
      face.setMatrixAt(i,base);head.setMatrixAt(i,base);shirt.setMatrixAt(i,base);
      for(let j=0;j<2;j++){
        const s=2*j-1;
        const lift=w.moving ? .008*Math.max(0,-s*Math.cos(w.stride)):0;
        joint.makeRotationX(s*.51*swing).setPosition(s*.012,.063+lift,0).premultiply(base);
        legs.setMatrixAt(2*i+j,joint);
        joint.makeRotationX(-s*.59*swing).setPosition(s*.03,.103,0).premultiply(base);
        arms.setMatrixAt(2*i+j,joint);
      }
    }
    for(const {mesh} of batches)mesh.instanceMatrix.needsUpdate=true;
  }
  return {rebuild,tick};
}
return {create,simulation,pose,route,sample};
})();
