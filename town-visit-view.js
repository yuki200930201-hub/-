// Render an isolated, read-only scene in the game's existing WebGL context.
// The transparent, modal tour surface owns all camera input, never the map canvas.
(function(root){
'use strict';
function create({data,surface,renderer,scene,landscapeBatches,spacing,buildings,model,facade,shared,batch,detail}){
  const T=root.THREE,{cols,rows,grid,anchors,bounds}=data;
  const world=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.1,1500);
  const halfX=cols*spacing/2,halfZ=rows*spacing/2;
  const specs=new Map(buildings.map(b=>[b.id,b]));
  const clamp=T.MathUtils.clamp;
  const controls=new T.OrbitControls(camera,surface);
  controls.enableDamping=true;controls.dampingFactor=.14;controls.screenSpacePanning=false;
  controls.minDistance=6;
  controls.minPolarAngle=T.MathUtils.degToRad(10);
  controls.maxPolarAngle=T.MathUtils.degToRad(60);
  controls.rotateSpeed=.75;
  const sun=new T.DirectionalLight(0xfff2d6,.9);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias=-.00035;
  world.add(new T.HemisphereLight(0xffffff,0x8bbd82,1.05),sun,sun.target);
  world.fog=new T.Fog(0xcceeff,125,340);
  const trees=[],roadBatches=new Map(),active=new Map(),animated=new Set();
  const lots=[],regions=new Map();
  let ocean,proxies,lastRegion='',width=0,height=0,fitted=true,closed=false;
  const target=controls.target;
  function terrain(){
    // Share only the static geometry and textures. The instance buffers hide
    // trees under the visited buildings, independently of the player's town.
    ocean=scene.getObjectByName('landscape-ocean').clone();
    world.add(ocean,scene.getObjectByName('landscape-ground').clone());
    for(const {mesh,instances,near,far} of landscapeBatches){
      const visible=instances.filter(item=>!grid[item.index]);
      if(!visible.length)continue;
      const copy=new T.InstancedMesh(near,mesh.material,visible.length);
      copy.frustumCulled=true;
      visible.forEach((item,n)=>{
        copy.setMatrixAt(n,item.matrix);copy.setColorAt(n,item.color);
      });
      trees.push({copy,near,far});world.add(copy);
    }
  }
  function pan(value){
    controls.mouseButtons.LEFT=value?T.MOUSE.PAN:T.MOUSE.ROTATE;
    controls.mouseButtons.RIGHT=value?T.MOUSE.ROTATE:T.MOUSE.PAN;
    controls.touches.ONE=value?T.TOUCH.PAN:T.TOUCH.ROTATE;
    surface.style.cursor=value?'grab':'move';
  }
  function zoom(factor){
    fitted=false;
    camera.position.sub(target).multiplyScalar(factor).add(target);
    controls.update();
  }
  function limit(){
    const dx=clamp(target.x,-halfX,halfX)-target.x,dz=clamp(target.z,-halfZ,halfZ)-target.z;
    target.x+=dx;target.z+=dz;camera.position.x+=dx;camera.position.z+=dz;
  }
  function keys(e){
    const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
    const y=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
    if(x||y){
      fitted=false;
      if(e.shiftKey){
        const pose=new T.Spherical().setFromVector3(camera.position.sub(target));
        pose.theta+=x*.15;pose.phi+=y*.1;
        camera.position.setFromSpherical(pose).add(target);
      }else{
        const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0);
        const offset=new T.Vector3(x*right.x-y*right.z,0,x*right.z+y*right.x);
        offset.multiplyScalar(target.distanceTo(camera.position)*.065);
        target.add(offset);camera.position.add(offset);
      }
      controls.update();
    }else if(e.key==='+'||e.key==='=')zoom(.75);
    else if(e.key==='-')zoom(1/.75);
    else if(e.key==='Home')fit();
    else return;
    e.preventDefault();
  }
  function fit(){
    // Fit all four sides of the actual settlement even if it is off-centre,
    // accounting for the perspective and the space occupied by the controls.
    controls.enableDamping=false;controls.update();controls.enableDamping=true;
    const eye=new T.Vector3().setFromSphericalCoords(1,.77,.52);
    const right=new T.Vector3(eye.z,0,-eye.x).normalize();
    const up=new T.Vector3().crossVectors(eye,right);
    const slope=Math.tan(T.MathUtils.degToRad(camera.fov/2));
    const sx=slope*camera.aspect*.88,sy=slope*clamp(1-(height<=440?155:225)/height,.45,.8);
    target.set(0,0,0);
    let distance=16;
    if(bounds){
      const {left,right:r,top,bottom}=bounds;
      target.set((left+r)*spacing/2-halfX,0,(top+bottom)*spacing/2-halfZ);
      if(!proxies)populate();
      // Project each lot onto each frustum side. A single tall tower should
      // not leave an entire skyline's worth of empty space around the town.
      function extent(axis,scale){
        const n=eye.clone().addScaledVector(axis,1/scale);
        let far=-Infinity;
        for(const lot of lots){
          const x=lot.x+Math.sign(n.x)*lot.w*spacing/2;
          const z=lot.z+Math.sign(n.z)*lot.d*spacing/2;
          const y=n.y>0?lot.height+.08:0;
          far=Math.max(far,x*n.x+y*n.y+z*n.z);
        }
        return far-n.dot(target);
      }
      const east=extent(right,sx),west=extent(right,-sx);
      const high=extent(up,sy),low=extent(up,-sy);
      distance=Math.max(7,(east+west)/2,(high+low)/2);
      target.addScaledVector(right,(east-west)*sx/2).addScaledVector(up,(high-low)*sy/2);
      // Keep the focus near the ground when zooming in on a distant view.
      const shift=(clamp(target.y,0,1.6)-target.y)/eye.y;
      target.addScaledVector(eye,shift);distance-=shift;
    }
    controls.maxDistance=Math.max(220,distance*1.1);
    camera.position.copy(eye).multiplyScalar(distance).add(target);
    controls.update();fitted=true;
  }
  function resize(){
    width=surface.clientWidth;height=surface.clientHeight;
    camera.aspect=Math.max(1,width)/Math.max(1,height);
    camera.updateProjectionMatrix();
    if(fitted)fit();
  }
  // Keep large or extremely dense public snapshots bounded. Nearby regions use
  // the original animated models. Distant regions retain their 3D silhouettes.
  const budget=4000,regionSize=8;
  const heights={
    house:[.3,.61,.66,.92,.96,1.23],tower:[.3,1,1.25,1.7,2.2,2.72],
    future_home:[.3,.87,1.2,1.84,2.5,2.85],eco_tower:[.3,1.23,1.8,2.35,2.96,3.55],
    mega_tower:[.3,1.23,2,2.64,3.43,3.95]
  };
  function indexLots(){
    let total=0,parts=0;
    for(const i of anchors){
      const cell=grid[i],spec=specs.get(cell.id),road=cell.id==='road';
      const w=cell.miniature?1:spec?.cols||1,d=cell.miniature?1:spec?.rows||1;
      const x=(i%cols+w/2)*spacing-halfX,z=(Math.floor(i/cols)+d/2)*spacing-halfZ;
      const home=heights[cell.id];
      const h=road? .05:home?home[cell.residentialLevel??1]:spec.leisureCost? .18*w:.61*w;
      const cost=road?1:home?5:spec.leisureCost?48:18;
      parts+=data.colors[i]===2?5:1;
      const rx=Math.floor(i%cols/regionSize),rz=Math.floor(i/cols/regionSize);
      const key=rx+':'+rz;
      if(!regions.has(key))regions.set(key,{rx,rz,lots:[],cost:0});
      const region=regions.get(key),lot={i,x,z,height:h,w,d,road};
      region.cost+=cost;total+=cost;region.lots.push(lot);lots.push(lot);
    }
    if(total>budget){
      const geometry=new T.BoxGeometry().translate(0,.5,0);
      proxies=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({roughness:.86}),parts);
      proxies.frustumCulled=false;world.add(proxies);
    }
  }
  function remove(mesh,cache){
    world.remove(mesh);animated.delete(mesh);
    if(mesh.userData.buildingId==='road')return; // Shared road meshes and signals.
    mesh.traverse(part=>{
      if(part.geometry&&!cache.has(part.geometry))part.geometry.dispose();
      part.material?.dispose();
    });
  }
  function populate(){
    if(lastRegion&&!proxies)return;
    const size=spacing*regionSize;
    const rx=Math.floor((target.x+halfX)/size),rz=Math.floor((target.z+halfZ)/size);
    const distance=target.distanceTo(camera.position);
    const distant=proxies&&distance>(lastRegion==='far'?90:100);
    const key=distant?'far':[rx,rz,Math.round(controls.getAzimuthalAngle()*3),
      Math.round(controls.getPolarAngle()*3),Math.floor(distance/10),width,height].join(':');
    if(lastRegion===key)return;
    lastRegion=key;
    const desired=new Set();
    let remaining=budget;
    const sorted=distant?[]:[...regions.values()];
    if(proxies&&!distant){
      // Give priority to blocks in front of the camera, even at a low angle.
      camera.updateMatrixWorld();
      const view=new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const sphere=new T.Sphere(new T.Vector3(),size);
      for(const r of sorted){
        sphere.center.set((r.rx+.5)*size-halfX,1,(r.rz+.5)*size-halfZ);
        r.score=(r.rx-rx)**2+(r.rz-rz)**2+(view.intersectsSphere(sphere)?0:10000);
      }
      sorted.sort((a,b)=>a.score-b.score);
    }
    for(const region of sorted){
      if(region.cost>remaining)continue;
      remaining-=region.cost;
      for(const lot of region.lots)desired.add(lot);
    }
    const cache=shared();
    for(const [lot,mesh] of active)if(!desired.has(lot)){
      remove(mesh,cache);active.delete(lot);
    }
    for(const lot of desired){
      if(active.has(lot))continue;
      const {i,x,z,road}=lot,mesh=model(i),s=grid[i].miniature? .5:1;
      mesh.position.set(x,.08,z);
      if(!road){
        mesh.scale.set(1.3*s,s,1.3*s);
        if(!proxies)lot.height=new T.Box3().setFromObject(mesh).max.y-.08;
      }
      mesh.userData.buildingId=grid[i].id;mesh.userData.cellIndex=i;
      active.set(lot,mesh);world.add(mesh);
      if(mesh.tickFacility)animated.add(mesh);
    }
    batch(active.values(),roadBatches,world);
    if(proxies)drawDistantLots(desired);
  }
  function drawDistantLots(desired){
    const palette=[0,0x424950,0,0xb38a57,0x6998ad,0xa7a3c1,0x68a15b];
    const matrix=new T.Matrix4(),color=new T.Color();
    let n=0;
    function part(lot,y,height,ratio,tint){
      const {w,d,x,z}=lot,unit=spacing*ratio;
      proxies.setMatrixAt(n,matrix.makeScale(w*unit,height,d*unit).setPosition(x,.06+y,z));
      proxies.setColorAt(n++,color.setHex(tint));
    }
    for(const lot of lots)if(!desired.has(lot)){
      const {i,height,road}=lot,category=data.colors[i];
      if(category===2){
        const style=facade(grid[i]),house=grid[i].id==='house';
        const eaves=height*(house? .74:.94);
        const width=house&&grid[i].residentialLevel===1? .48:.64;
        const roof=style?.roof??style?.trim??(house?0xbf3925:0xe2f5fe);
        part(lot,0,.04,.97,0x89af39);
        part(lot,.04,eaves-.04,width,style?.wall??(house?0xf7dfbc:0x26708b));
        part(lot,eaves*.58,eaves*.24,width+.012,0x426480);
        part(lot,eaves*.45,.055,width+.025,style?.trim??0xffedc8);
        part(lot,eaves,height-eaves,width+.08,roof);
      }else part(lot,0,height,road?1:.9,palette[category]);
    }
    proxies.count=n;proxies.instanceMatrix.needsUpdate=true;proxies.instanceColor.needsUpdate=true;
  }
  function frame(seconds){
    if(closed)return;
    if(width!==surface.clientWidth||height!==surface.clientHeight)resize();
    controls.update();populate();
    const distance=target.distanceTo(camera.position);
    // Keep the grass, shoreline and road markings separated in the depth
    // buffer even when a portrait view must fit the entire island.
    const near=Math.max(.1,distance*.035);
    if(Math.abs(camera.near-near)>.01){
      camera.near=near;camera.updateProjectionMatrix();
    }
    const far=distance>=52;
    detail(distance);
    for(const tree of trees)if(tree.far)tree.copy.geometry=far?tree.far:tree.near;
    world.fog.near=Math.max(125,distance+90);world.fog.far=world.fog.near+215;
    sun.target.position.copy(target);
    sun.position.set(target.x+10,24,target.z+13);
    const span=clamp(Math.ceil(distance*.6),6,24),shadow=sun.shadow.camera;
    if(shadow.right!==span){
      shadow.left=shadow.bottom=-span;shadow.top=shadow.right=span;shadow.updateProjectionMatrix();
    }
    ocean.material.uniforms.time.value=seconds;
    TownRoads.tick(seconds);
    for(const mesh of animated)mesh.tickFacility(seconds);
    renderer.render(world,camera);
  }
  function dispose(){
    if(closed)return;
    closed=true;
    controls.dispose();surface.removeEventListener('keydown',keys);
    const cache=shared();
    for(const mesh of active.values())remove(mesh,cache);
    for(const {copy} of trees)copy.dispose();
    for(const mesh of roadBatches.values())mesh.dispose();
    if(proxies){proxies.dispose();proxies.material.dispose();proxies.geometry.dispose();}
    sun.shadow.map?.dispose();
    world.clear();
  }
  try{
    controls.addEventListener('change',limit);
    controls.addEventListener('start',()=>{fitted=false;});
    surface.addEventListener('keydown',keys);
    pan(true);indexLots();resize();terrain();
    frame(performance.now()*.001);
  }catch(e){dispose();throw e;}
  return {pan,fit,zoom,frame,dispose};
}
root.TownVisitView={create};
})(globalThis);
