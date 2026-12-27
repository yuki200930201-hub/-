// A permanent scenic approach. Only the player's road at the join belongs to the road graph.
const TownEntrance=(()=>{
'use strict';
const beachLength=8;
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

// Coordinates are in tiles, with z=0 at the seam with the first buildable road.
// Match the pavement, asphalt and curb heights in road-designs.js.
function approach(length,modelParts){
  const {part,block,finish}=modelParts(0);
  const steel=0x415368,white=0xf5f3df;
  const flat=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const end=length+beachLength;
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
      block(s*.245,.747,z,.15,.044,.082,0xffda6a);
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
  return finish();
}

// Beyond the beach the same road continues out of view, outside playable land.
function offshore(modelParts){
  const {part,block,finish}=modelParts(0);
  const rail=0xe2e5d7,steel=0x315575;
  const length=660;
  block(0,-.065,-length/2,1,.189,length,steel);
  block(0,.124,-length/2,.63,.01,length,0x414e60);
  block(0,.134,-length/2,.029,.004,length,0xffc74d);
  for(const s of [-1,1]){
    block(s*.408,.124,-length/2,.184,.026,length,rail);
    block(s*.46,.15,-length/2,.081,.135,length,steel);
    block(s*.46,.285,-length/2,.091,.04,length,rail);
    for(const z of [-5,-15]){
      block(s*.58,-.35,z,.48,.66,.81,steel);
      block(s*.58,.31,z,.19,2.74,.28,rail);
      block(s*.58,3.05,z,.19,.11,.28,0xff9250);
      for(const d of [-4,-2,2,4]){
        const height=2.24+.095*Math.abs(d);
        const cable=new THREE.CylinderGeometry(.021,.021,Math.hypot(d,height),5);
        part(cable,s*.54,.31+height/2,z+d/2,1,1,1,rail,-Math.atan2(d,height));
      }
    }
  }
  for(const z of [-5,-15])block(0,2.34,z,1.22,.15,.25,steel);
  return finish();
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
  const bridge=add(offshore(modelParts));
  let road=null,length=null;
  scene.add(group);
  categoryFocus.track(group,'road');
  return {
    update(entry,tiles){
      group.visible=!!entry;
      if(!entry)return;
      const join=tiles[entry.anchor];
      group.position.set(join.x,.08,join.z-spacing/2);
      if(entry.row===length)return;
      length=entry.row;
      if(road){group.remove(road);road.geometry.dispose();}
      road=add(approach(length,modelParts));
      bridge.position.z=-length-beachLength;
    }
  };
}

return {plan,create};
})();
