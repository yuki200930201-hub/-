'use strict';
const TownLeisure=(()=>{
// id, display, icon, width, depth, unlock, radius, points, coins, medals, materials
const parks=[
 ['park','公園','🌳',3,3,1,10,1,0,0,{wood:1}],
 ['flower_bed','花壇','🌷',1,1,3,6,0.5,0,0,{wood:1}],
 ['playground','児童公園','🛝',2,2,5,10,1.5,4],
 ['fountain','噴水広場','⛲',3,3,8,14,2,8],
 ['forest_park','森林公園','🌲',4,4,12,18,2.5,0,4,{wood:5}],
 ['japanese_garden','日本庭園','🍁',4,4,18,20,3,15,8],
 ['botanical','植物園','🌺',5,5,26,24,3.5,25,15],
 ['central_park','中央公園','🏞️',6,6,38,30,4,40,25],
];
const entertainment=[
 ['cafe','カフェ','☕',2,3,4,8,1,2,0,{wood:3}],
 ['library','図書館','📚',3,3,7,12,1.5,6],
 ['arcade','ゲームセンター','🕹️',3,3,10,14,2,10],
 ['soccer','サッカー場','⚽',4,4,14,16,2.5,12,0,{turf:3}],
 ['cinema','映画館','🎬',4,4,16,18,3,18],
 ['bowling','ボウリング場','🎳',4,4,20,20,3.5,20,5],
 ['pool','市民プール','🏊',4,5,24,22,4,25,8],
 ['stadium','スタジアム','🏟️',6,6,28,26,4.5,35,12],
 ['aquarium','水族館','🐠',5,5,32,26,5,45,18],
 ['zoo','動物園','🦒',6,6,36,30,5,55,25],
 ['funfair','遊園地','🎡',7,7,45,34,5.5,75,35],
 ['theme_park','大型テーマパーク','🎢',8,8,55,40,6,120,60]
];
const categories=[
 {name:'公園',emoji:'🌳',coverageType:'park',ids:parks.map(row=>row[0])},
 {name:'娯楽',emoji:'🎡',coverageType:'entertainment',ids:entertainment.map(row=>row[0])}
];
function defineSites(entries,coverageType){
 return entries.map(([id,name,emoji,cols,rows,unlockLevel,coverage,bonus,coin,medals,materials={}])=>({
   id,name,emoji,cols,rows,unlockLevel,coverage,coverageType,bonus,
   coverageRank:bonus<=2?1:bonus<=4?2:3,
   coin,wood:materials.wood||0,pop:id==='park'?2:id==='cafe'?12:0,
   leisureCost:{...materials,...(coin?{coin}:{}),...(medals?{park_coin:medals}:{})}
 }));
}
const sites=[...defineSites(parks,'park'),...defineSites(entertainment,'entertainment')];
const byId=new Map(sites.map(b=>[b.id,b]));
const ids=sites.map(b=>b.id);

// Use the same footprint centers as the police, health and fire services.
// Occupied cells, empty plots and buildings without residential demand do not vote.
function inRange(home,anchor,site,cols){
 const dr=home.row-(Math.floor(anchor/cols)+(site.rows-1)/2);
 const dc=home.col-(anchor%cols+(site.cols-1)/2);
 return dr*dr+dc*dc<=site.coverage*site.coverage;
}
function summarize(homes,grid,cols,excludeAnchor=null){
 const byHome=new Map();
 let demand=0,parkSum=0,entertainmentSum=0,covered=0;
 for(const home of homes){
   if(home.demand>0)byHome.set(home.anchor,{...home,park:0,entertainment:0});
 }
 if(byHome.size)grid.forEach((item,anchor)=>{
   if(anchor===excludeAnchor)return;
   const site=item&&byId.get(item.id);
   if(!site)return;
   const key=site.coverageType;
   for(const home of byHome.values()){
     if(home[key]<site.bonus&&inRange(home,anchor,site,cols))home[key]=site.bonus;
   }
 });
 for(const home of byHome.values()){
   demand+=home.demand;
   parkSum+=home.park*home.demand;
   entertainmentSum+=home.entertainment*home.demand;
   if(home.park||home.entertainment)covered++;
 }
 return {byHome,covered,park:demand?parkSum/demand:0,
   entertainment:demand?entertainmentSum/demand:0,total:demand?(parkSum+entertainmentSum)/demand:0};
}
// A category shows all its beneficiaries. An installed site can share first
// place, while a placement only improves a home if it beats its current best.
function coverageView(byHome,source,cols,{anchor=null,preview=false}={}){
 const applied=new Set(),other=new Set();
 let inside=0;
 for(const home of byHome.values()){
   const current=home[source.coverageType];
   if(anchor===null){
     if(current>0)applied.add(home.anchor);
     continue;
   }
   const hit=inRange(home,anchor,source,cols);
   if(hit)inside++;
   if(hit&&(preview?source.bonus>current:source.bonus>=current))applied.add(home.anchor);
   else if(current>0)other.add(home.anchor);
 }
 return {applied,other,inside};
}
function model(b,seed,spacing,{modelLights,windowGlass,lampLight}){
 const T=THREE,root=new T.Group(),site=new T.Group(),id=b.id;
 root.add(site);
 // All lots use local coordinates -5..5, with the entrance on +Z.
 root.fitCivic=side=>{
   const w=side?b.rows:b.cols,d=side?b.cols:b.rows;
   site.scale.set(w*spacing*.096/1.3,Math.sqrt(w*d)*spacing*.096,d*spacing*.096/1.3);
 };
 root.fitCivic(false);
 const {sin,cos,PI}=Math,tau=2*PI,updates=[];
 const cream=0xffebc6,white=0xfff9ed,stone=0xd9be99,oak=0xac602e,dark=0x453633,
 gold=0xffb624,red=0xe63e38,sky=0x55cee7,blue=0x2169a7,teal=0x127f79,
 green=0x448238,lime=0x96ca41,pink=0xff599a,grass=0x85be47;
 const both=[-1,1],each=(n,f)=>{for(let i=0;i<n;i++)f(i,i*tau/n)};
 // Pack each rigid assembly into one indexed mesh, including moving parts.
 const cube=new T.BoxGeometry(),sphere=new T.IcosahedronGeometry(.5,0);
 const tube=new T.CylinderGeometry(.5,.5,1,16),cone=new T.ConeGeometry(.5,1,12);
 const v=new T.Vector3(),color=new T.Color(),rot=new T.Euler();
 function batch(parent){
   const p=[],n=[],c=[],ix=[],lights=modelLights();
   return {part(geo,x,y,z,w,h,d,tint,rx,ry,rz){
     const start=p.length/3,{position,normal}=geo.attributes;
     rot.set(rx,ry,rz,'YXZ');color.setHex(lights.color(tint,start,position.count,x,y,z)).multiplyScalar(.72);
     for(let i=0;i<position.count;i++){
       v.fromBufferAttribute(position,i);v.set(v.x*w,v.y*h,v.z*d).applyEuler(rot);
       p.push(x+v.x,y+v.y,z+v.z);
       v.fromBufferAttribute(normal,i);v.set(v.x/w,v.y/h,v.z/d).normalize().applyEuler(rot);
       n.push(v.x,v.y,v.z);c.push(color.r,color.g,color.b);
       if(!geo.index)ix.push(start+i);
     }
     if(geo.index)for(const j of geo.index.array)ix.push(start+j);
   },finish(){
     const g=new T.BufferGeometry();
     for(const [k,a] of Object.entries({position:p,normal:n,color:c}))g.setAttribute(k,new T.Float32BufferAttribute(a,3));
     g.setIndex(ix);
     lights.bake(g);
     const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
     mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
   }};
 }
 let current=batch(site);
 function motion(x,y,z,draw,update){
   const saved=current;current=batch(site);draw();
   const m=current.finish();current=saved;m.position.set(x,y,z);
   updates.push(t=>update(m,t));return m;
 }
 const shape=g=>(x,y,z,w,h,d,c,rx=0,ry=0,rz=0)=>current.part(g,x,y,z,w,h,d,c,rx,ry,rz);
 const box=shape(cube),ball=shape(sphere),cyl=shape(tube),tip=shape(cone);
 function ring(x,y,z,r,s,c,vertical=false,depth=1){
   shape(new T.TorusGeometry(r,s,5,32))(x,y,z,1,vertical?1:depth,1,c,vertical?0:PI/2);
 }
 function line(a,b,w,c){
   const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z;
   box(x+dx/2,y+dy/2,z+dz/2,w,w,Math.hypot(dx,dy,dz)+.01,c,-Math.atan2(dy,Math.hypot(dx,dz)),Math.atan2(dx,dz));
 }
 function tree(x,z,s=1,col=green,pine=false){
   box(x,s,z,.27*s,2*s,.27*s,oak);
   if(pine)each(3,i=>tip(x,(1.4+i*.69)*s,z,(1.8-i*.3)*s,1.7*s,(1.8-i*.3)*s,i===1?green:0x236649));
   else{
     ball(x,2.2*s,z,1.95*s,2*s,1.85*s,col);
     each(5,(i,a)=>ball(x+.55*s*cos(a),(1.9+.2*sin(2*a))*s,z+.56*s*sin(a),1.07*s,1.15*s,1.07*s,i%2?col:col===green?0x75ac31:col));
   }
 }
 function bed(x,z,w,col){
   box(x,.15,z,w,.3,.55,green);
   each(7,i=>ball(x+w*(i-3)/8,.38+.07*sin(i),z+.11*cos(i*4),.27,.31,.28,i%3?col:white));
 }
 function bench(x,z){
   for(const k of both)box(x+k*.74,.28,z,.12,.56,.52,dark);
   box(x,.52,z,1.95,.16,.64,oak);box(x,.94,z-.3,1.95,.48,.12,oak);
 }
 function jet(x,z,r){
   cyl(x,.2,z,r*2,.4,r*2,cream);cyl(x,.42,z,r*1.8,.06,r*1.8,sky);
   motion(x,.44,z,()=>{
     each(7,(i,a)=>{let last=[0,0,0];each(6,j=>{
       const u=(j+1)/6,next=[r*.72*u*cos(a),r*2.35*u*(1-u),r*.72*u*sin(a)];
       line(last,next,.066,0xabf6ff);last=next;
     })});tip(0,.45,0,.31,1.4,.31,white);
   },(m,t)=>m.scale.y=1+.22*sin(t*3));
 }
 function gazebo(x,z,c){
   cyl(x,.16,z,3,.32,3,stone);
   each(6,(i,a)=>box(x+1.16*cos(a),1.36,z+1.16*sin(a),.16,2.3,.16,oak));
   tip(x,3,z,3.65,1.34,3.65,c);ball(x,3.76,z,.32,.4,.32,gold);
 }
 function pulse(x,y,z,w,h,d,c){
   motion(x,y,z,()=>box(0,0,0,w,h,d,c),(m,t)=>{
     if(!m.material.transparent&&!m.material.userData.moveTintOriginal)m.material.emissive.setHex(c).multiplyScalar(.33+.28*sin(3*t));
   });
 }
 const lawn=ids.indexOf(id)<8||['zoo','funfair','theme_park'].includes(id);
 box(0,-.04,0,10,.22,10,stone);box(0,.055,0,9.77,.07,9.77,lawn?grass:cream);
 if(!['flower_bed','soccer','stadium'].includes(id)){
   box(0,.105,3,1.65,.04,4,0xf4d7ad);
   for(const k of both)bed(k*3.1,4.4,3,k===1?gold:pink);
 }
 switch(id){
 case 'park':
   each(25,i=>box(1.2*sin(i*.29),.122,4.1-i*.33,1.55,.04,.43,stone,0,-.8*cos(i*.29)));
   tree(-3,-3,1.55);tree(.7,-3.45,1.33,lime);tree(3.6,-1,1.1);
   bench(-2.8,2);bench(2.8,2);
   box(2.25,1.6,.5,.13,3,.13,dark);pulse(2.25,3.15,.5,.48,.64,.48,gold);
   tip(2.25,3.68,.5,.9,.45,.9,dark);break;
 case 'flower_bed':
   box(0,.52,0,9,1,9,oak);box(0,.33,4.67,2,.59,.49,stone);box(0,1,0,8.6,.3,8.6,green);
   motion(0,1.1,0,()=>each(4,j=>each(8,i=>{
     const x=i-3.5,z=j*2-3;
     box(x,.52,z,.15,1,.15,green);
     each(5,(k,a)=>ball(x+.31*cos(a),1,z+.34*sin(a),.51,.52,.56,[gold,red,0xa371da,white][j]));
     ball(x,1.26,z,.42,.37,.42,gold);
   })),(m,t)=>m.rotation.z=.046*sin(t*2));break;
 case 'playground':
   box(0,.12,-.3,8.8,.09,7.6,0x6ec7aa);
   for(const k of both){
     for(const j of both)box(-2+k,2,-1+j,.18,4,.18,oak);
     line([2+k*1.3,3,-1],[2+k*1.3,0,-2.3],.18,oak);
     line([2+k*1.3,3,-1],[2+k*1.3,0,.3],.18,oak);
   }
   each(6,i=>box(-2,.29+i*.29,-3.6+i*.33,1.22,.27,.36,oak));
   for(const k of both)line([-2+.61*k,2.44,0],[-2+.61*k,.64,2.7],.14,gold);
   box(-2,2,-1,2.3,.2,2.3,blue);tip(-2,4.55,-1,3.5,1.7,3.5,red);
   line([-2,2,0],[-2,.3,2.7],1.08,gold);
   box(2,3,-1,3,.19,.2,blue);
   motion(2,3,-1,()=>{for(const k of both){
     for(const j of both)box(k*.62+j*.37,-1,0,.05,2,.05,dark);
     box(k*.62,-2,0,.88,.12,.53,red);
   }},(m,t)=>m.rotation.x=.47*sin(t*2.3));
   box(2,.29,2.5,2.6,.38,1.7,oak);box(2,.48,2.5,2.3,.1,1.4,cream);tree(-.3,-3.85,.86);break;
 case 'fountain':
   cyl(0,.12,.65,7,.09,7,stone);jet(0,.65,1.75);gazebo(-2.75,-2.73,teal);
   tree(.56,-3.3,1.45);tree(3.4,-2.9,1.14,lime);bench(-2,3);bench(2,3);break;
 case 'forest_park':
   each(24,i=>{
     const z=i*.4-4.6;
     box(1.3+.65*sin(z),.13,z,2,.07,.51,sky);
     box(-1+sin(z),.12,z,1.32,.06,.52,stone);
   });
   for(const k of both)each(5,i=>tree(k*3.66,-3.8+i*1.72,1.1+.18*sin(i),green,i%2===0));
   each(10,i=>box(-.1+i*.32,.38,1,.3,.25,1.2,oak));
   for(const k of both){
     box(1.35,.82,1+k*.54,3.3,.14,.12,oak);
     each(5,i=>box(-.14+i*.76,.61,1+k*.54,.095,.58,.1,oak));
   }
   motion(0,.18,0,()=>each(6,i=>box(1.3+.45*sin(i*1.4-4),0,i*1.4-4,.76,.03,.09,white)),(m,t)=>m.position.z=.42*sin(t*2));break;
 case 'japanese_garden':
   cyl(-1,.14,1,5.7,.12,6,teal);
   tree(-3.5,-2,1.28,0xda4024);tree(3.66,.44,.95);
   box(1.6,1.15,-2.86,4.35,2.14,2.6,oak);
   for(const k of both){
     box(1.6+k*.99,1.12,-1.51,1.66,1.62,.14,0xffdc89);
     box(1.6+k*1.08,2.72,-2.85,2.9,.28,3.55,0x374353,0,0,-k*.38);
   }
   each(11,i=>{
     const u=i-5,h=.32+.63*cos(u*.31);
     box(-1+u*.42,h,0,.46,.16,1.23,red);
     for(const k of both)box(-1+u*.42,h+.6,k*.58,.47,.13,.12,red,0,0,-.43*sin(u*.31));
     if(i%2===0)for(const k of both)box(-1+u*.42,h+.3,k*.58,.1,.64,.1,red);
   });
   box(3.18,.53,2.33,.29,1,.29,stone);box(3.18,1.11,2.33,.51,.52,.51,gold);tip(3.18,1.57,2.33,1.12,.49,1.12,dark);
   each(5,i=>cyl(.4+i*.46,.2,4-i*.85,.88,.18,.76,stone));
   motion(-1,.25,1.88,()=>{for(const k of both){ball(k,0,0,.34,.22,.8,white);ball(k,.08,.15*k,.3,.19,.32,red)}},(m,t)=>m.rotation.y=-t*.64);break;
 case 'botanical':
   box(0,1.2,-1.4,8.6,2.3,3.85,sky);
   for(const k of both){
     cyl(k*2.85,2.23,-1.4,3.65,2.8,3.65,0x5ebcaf,0,0,PI/2);
     each(4,i=>bed(k*2.77,1.46+i*.76,2.94,[pink,red,gold,0xb286dc][i]));
   }
   shape(new T.SphereGeometry(.5,24,12))(0,2.18,-1.4,5,5.6,5,0x72d6c9);
   each(6,i=>shape(new T.TorusGeometry(2.49,.05,4,28))(0,2.15,-1.4,1,1.14,1,cream,0,i*PI/6));
   each(6,i=>ring(0,2.1+i*.46,-1.4,2.54*Math.sqrt(1-(i*.46/2.84)**2),.05,cream));
   each(15,i=>box((i-7)*.59,1.25,.56,.085,2.45,.12,white));
   box(0,1,1,1.57,2,.32,teal);pulse(0,1,1.2,1.08,1.62,.12,gold);
   tip(0,5.21,-1.4,.78,.71,.78,gold);break;
 case 'central_park':
   ring(0,.12,0,3,.34,cream,false,1.16);
   gazebo(-3.16,-1.92,teal);jet(3.22,-1,1.27);
   for(const k of both){tree(k*3.75,-3.92,.9);tree(k*4,2.3,.83);bench(k*2,2.74)}
   box(0,1.02,-2.77,.8,1.74,.1,oak);
   each(12,(i,a)=>box(.51*sin(a),4.34+.51*cos(a),-2.65,.055,.09,.05,dark));
   box(0,2.62,-3.63,1.63,5.2,1.64,cream);
   for(const y of [.4,3.5,5.13])box(0,y,-3.63,2,.24,2,stone);
   tip(0,6.04,-3.63,2.56,1.86,2.56,teal);
   cyl(0,4.34,-2.77,1.32,.13,1.32,white,PI/2);ring(0,4.34,-2.67,.64,.065,gold,true);
   for(const k of [1,12])motion(0,4.34,-2.61,()=>box(0,k===1?.24:.17,0,.07,k===1?.51:.36,.08,dark),(m,t)=>m.rotation.z=-t*.47/k-k);break;
 case 'cafe':case 'library':case 'arcade':case 'cinema':case 'bowling':case 'aquarium':{
   const cafe=id==='cafe',lib=id==='library',arc=id==='arcade',cin=id==='cinema',bowl=id==='bowling';
   const wall=cafe?0xbb5130:arc?0x5837ae:cin?0xb12829:id==='aquarium'?blue:cream;
   const trim=cafe?0x155044:arc?pink:cin?gold:lib?oak:teal;
   const glow=arc?0x9772ff:id==='aquarium'?0x49daff:0xffbb65;
   box(0,2.3,-1.37,8.36,4.48,5.55,wall);
   box(0,4.62,-1.37,8.75,.29,5.89,trim);
   for(const k of both){
     tree(k*4.01,2.83,.73);
     each(3,i=>{
       const x=k*(1.58+.92*i);
       box(x,2.25,1.44,.78,3.64,.15,windowGlass(lib?0xe19941:arc?blue:sky,glow));
       box(x,2.25,1.55,.078,3.68,.1,trim);
       if(lib)each(5,j=>{
         box(x,.62+j*.68,1.6,.92,.12,.19,oak);
         each(4,l=>box(x+(l-1.5)*.18,.91+j*.68,1.6,.143,.37+.08*sin(i*l+j),.08,[red,teal,blue,gold][(l+i+j)%4]));
       });
     });
     box(k*.56,1.11,1.55,1.04,2.11,.19,windowGlass(0x38758a,glow));
     box(k*.13,1,1.7,.075,.5,.09,gold);
   }
   box(0,2.57,1.81,8.4,.32,1,trim);
   for(const k of both)each(4,i=>{
     box(k*4.2,2.21,-3.4+i*1.29,.09,2.94,.84,windowGlass(lib?teal:blue,glow));
     box(k*4.26,2.31,-3.4+i*1.29,.1,.13,.87,cream);
   });
   if(cafe||lib){
     for(const k of both)box(k*2.1,5.48,-1.35,4.75,.32,6,trim,0,0,-k*.37);
     if(cafe){
       each(11,i=>box((i-5)*.74,2.68,2,.74,.14,1.47,i%2?white:trim,.28));
       cyl(-2,1,3.21,1.96,.14,1.36,oak);cyl(-2,1.55,3.21,.14,3,.14,dark);
       tip(-2,3.14,3.21,2.74,.82,2.1,cream);
       cyl(0,3.78,1.7,1.13,1,1.1,white);ring(.61,3.83,1.71,.3,.1,white,true);
       motion(0,4.5,1.75,()=>each(3,i=>ball(i*.26-.26,i*.2,0,.19,.45,.22,cream)),(m,t)=>{m.position.y=4.56+.22*sin(2*t);m.position.x=.11*cos(t*2)});
     }else for(const k of both){
       box(k*.72,3.4,1.9,1.55,.19,1.22,oak,0,0,k*.3);
       motion(0,3.32,1.94,()=>box(k*.71,0,0,1.5,.13,1.19,white),(m,t)=>m.rotation.z=k*(.4+.22*sin(t*2)));
     }
   }else if(arc){
     for(const k of both){
       pulse(k*4.13,2.49,1.59,.12,4.4,.14,sky);
       box(2.62*k,1.14,1.72,1.54,2.11,.55,pink);
       box(2.62*k,1.39,2.04,1.31,1.24,.12,blue);
       each(4,i=>ball(2.62*k+(i-1.5)*.29,.96,2.14,.34,.39,.34,[gold,red,lime,white][i]));
     }
     for(const y of [2.56,4.69])pulse(0,y,2.34,8.5,.16,.12,pink);
     box(0,4.84,1.66,4.4,.41,1.6,0x352367);
     motion(-.94,4.99,1.78,()=>{cyl(0,.56,0,.23,1.1,.23,dark);ball(0,1.16,0,1.29,1.29,1.29,red)},(m,t)=>m.rotation.z=.33*sin(t*2));
     cyl(.48,5.16,1.83,.8,.29,.8,gold);cyl(1.55,5.16,1.83,.8,.29,.8,sky);
   }else if(cin){
     for(const k of both){
       box(k*2.81,1.25,1.7,1.68,2.12,.18,gold);
       box(k*2.81,1.25,1.82,1.43,1.87,.14,red);
       each(3,i=>box(k*(1.4+i*.16),.55,2.63+i*.97,.12,1,.12,gold));
     }
     box(0,.15,3.25,2.38,.08,3.4,red);
     box(0,4.5,1.55,3.58,3.72,.33,red);
     motion(0,4.64,1.83,()=>{
       cyl(0,0,0,2.74,.35,2.74,gold,PI/2);
       each(5,(i,a)=>cyl(.83*cos(a),.83*sin(a),.21,.63,.12,.63,dark,PI/2));
     },(m,t)=>m.rotation.z=t*.49);
     each(16,i=>ball(i*.5-3.75,2.6,2.35,.24,.24,.24,lampLight(white)));
   }else if(bowl){
     box(0,2.72,1.92,5,.44,1.2,0xf47724);
     each(3,i=>{
       const x=(i-1)*1.62;
       ball(x,5.65,0,1.55,2.09,1.55,white);cyl(x,6.65,0,.76,1.6,.76,white);
       cyl(x,6.92,0,.82,.28,.82,red);ball(x,7.58,0,1.08,1.18,1.08,white);
     });
     motion(0,5.73,1.35,()=>{ball(0,0,0,2.23,2.23,2.23,blue);each(3,(i,a)=>ball(.36*sin(a),.36*cos(a),1,.27,.27,.27,dark))},(m,t)=>{m.position.x=1.43*sin(t);m.rotation.z=-m.position.x});
   }else{
     each(24,i=>box((i-11.5)*.36,5.46+.62*sin(i*.33),-1.31,.4,.47,6.1,sky));
     box(0,3.61,1.67,7.7,1.79,.25,0x158cca);
     for(const k of both){
       cyl(k*2.35,.35,3.18,1.52,.55,1.52,stone);cyl(k*2.35,.65,3.18,1.42,.09,1.42,sky);
       ball(k*2.35,1.41,3.18,.59,1.55,.59,0x91adbc,0,0,k*.52);
       ball(k*1.93,1.99,3.18,.74,.26,.32,0x91adbc);
     }
     each(4,i=>motion(0,3.24+i*.32,1.92,()=>{
       ball(0,0,0,.99,.42,.25,i%2?gold:cream);tip(-.52,0,0,.48,.39,.19,red,0,0,-PI/2);
     },(m,t)=>{const a=t*.75+i*1.64;m.position.x=2.86*sin(a);m.rotation.y=cos(a)<0?PI:0}));
   }
   break;
 }
 case 'soccer':case 'stadium':{
   const big=id==='stadium',w=big?1.61:3.65,d=big?2.54:3.84;
   if(big){
     cyl(0,.21,0,8.93,.26,9.49,red);
     each(3,i=>ring(0,.35,0,2.89+.12*i,.026,white,false,1.09));
     for(const k of both)for(const j of both)each(5,i=>{
       const a=k*(.29+i*.28)+(j===1?PI:0),x=4.16*sin(a),z=4.36*cos(a);
       box(x,1.14,z,1.29,2.12,.86,cream,0,a);
       each(3,l=>box(x*.86+l*.21*sin(a),1+l*.48,z*.86+l*.21*cos(a),1.22,.32,.44,blue,0,a));
       box(x*.96,2.58,z*.96,1.32,.21,1.24,white,-.14,a);
     });
     for(const k of both)box(0,2.58,k*4.19,1.28,.21,1.24,white);
     box(0,1,4.34,1.67,1.8,.38,teal);box(0,2,4.34,2,.19,.87,white);
   }
   each(10,i=>box(0,.35,(i-4.5)*d/5,2*w+.32,.11,d/5+.01,i%2?0x529331:0x66ad39));
   for(const k of both){
     box(w*k,.42,0,.054,.028,2*d,white);box(0,.42,k*d,2*w,.028,.055,white);
     box(0,.42,k*d*.66,w,.028,.05,white);
     for(const j of both){
       box(j*w*.5,.42,k*d*.83,.05,.03,d*.34,white);
       box(j*.86,.85,d*k,.075,.92,.075,white);
       box(j*3.52,2.05,k*3.41,.11,4,.11,dark);
       box(j*3.52,4.09,k*3.41,1.13,.67,.19,dark);
       each(4,i=>box(j*3.52+(i-1.5)*.26,4.09,k*3.41+.11,.23,.51,.07,lampLight(cream,0xe1f7ff)));
     }
     box(0,1.31,k*d,1.79,.08,.08,white);
     each(11,i=>box((i-5)*.16,.84,k*(d+.23),.025,.89,.025,white));
     if(!big){
       each(15,i=>box(k*4.58,.71,-4.4+i*.63,.06,1.34,.06,teal));
       for(const y of [.35,.79,1.34])box(k*4.58,y,0,.08,.06,9,teal);
       for(const j of both)box(k*2.79,.7,j*4.52,3.6,.16,.12,teal);
       box(k*.96,.71,4.52,.14,1.38,.14,teal);
       box(k*4.19,1.69,0,.85,.19,2.6,sky);
       box(k*4.14,.49,0,.49,.32,2.3,oak);
     }
   }
   box(0,.43,0,w*2,.03,.05,white);ring(0,.43,0,w*.245,.032,white);
   motion(0,.64,0,()=>{ball(0,0,0,.44,.44,.44,white);ball(0,.17,0,.18,.14,.18,dark)},(m,t)=>{
     m.position.z=d*.81*sin(t);m.position.x=.74*sin(t*2);m.rotation.x=m.position.z*5;
   });break;
 }
 case 'pool':
   box(-.69,.23,1,6.69,.32,5.13,white);box(-.69,.41,1,6.41,.08,4.9,sky);
   each(5,i=>{
     box(-3.25+i*1.28,.48,1,.096,.09,4.88,gold);
     if(i<4)box(-2.61+i*1.28,.61,3.47,.72,.35,.49,blue);
   });
   motion(-.69,.466,1,()=>each(16,i=>box((i%4-1.5)*1.28,0,Math.floor(i/4)*1.1-1.65+.23*sin(i),.48,.02,.062,white)),(m,t)=>m.position.z=sin(3*t)*.31);
   box(-1.64,1,-3.04,5.45,1.92,2.05,cream);box(-1.64,2,-3.04,5.8,.3,2.44,teal);
   box(-1.64,.9,-1.98,4.7,1.5,.1,blue);jet(3,-2.21,1.52);
   line([4.01,2.2,-3],[3.78,.68,-1.68],.57,0xff7925);
   box(4,.98,-3,.18,2,.16,blue);
   cyl(3.68,1.07,1,.09,2,.09,oak);tip(3.68,2.1,1,2.07,.8,2.07,cream);break;
 case 'zoo':{
   cyl(-2.62,.16,-1.4,4.4,.16,5.76,lime);cyl(2.64,.16,-1.42,4.34,.16,5.46,sky);
   for(const k of both){
     tree(k*3.82,-3.69,.96);
     for(const y of [.44,.89])line([k*.56,y,-3.85],[k*2.18,y,2.27],.1,oak);
     each(13,i=>box(k*(.56+.135*i),.55,-3.85+i*.51,.15,1,.15,oak));
     box(k*1.72,1.31,3.41,.4,2.6,.43,oak);
   }
   box(0,2.68,3.41,4.38,.72,.56,oak);
   ball(0,2.77,3.71,.63,.51,.12,cream);each(3,i=>ball((i-1)*.28,3.13,3.71,.22,.25,.15,white));
   for(const k of both)for(const j of both){
     box(-2.6+.37*k,.98,-1+.56*j,.18,1.65,.18,gold);
     cyl(2.66+k*.59,.77,-1+j*.66,.52,1.26,.52,0x968f86);
   }
   ball(-2.6,1.89,-1,1.36,1.16,2.1,gold);
   motion(-2.6,2,-.32,()=>{
     cyl(0,1,0,.47,2.4,.47,gold);ball(0,2.26,.21,.9,.76,1.25,gold);
     each(5,i=>ball(.14*cos(i*3),i*.43,.19,.21,.24,.18,oak));
     for(const k of both){ball(k*.27,2.39,.55,.12,.12,.15,dark);cyl(k*.23,2.72,0,.094,.42,.094,oak)}
   },(m,t)=>m.rotation.x=.16+.15*sin(t));
   const gray=0x9c9997;
   ball(2.66,1.74,-1,2.47,2.27,2.78,gray);
   ball(2.66,1.89,.13,1.74,1.81,1.64,gray);
   for(const k of both){ball(2.66+k*.85,1.96,.12,1.29,1.83,.6,gray);ball(2.66+k*.36,2,.82,.13,.13,.13,dark)}
   motion(2.66,1.76,.83,()=>{cyl(0,-.56,0,.42,1.38,.42,gray);ball(0,-1.18,.18,.52,.45,.71,gray)},(m,t)=>m.rotation.z=.34*sin(t*1.6));break;
 }
 case 'funfair':case 'theme_park':{
   const fair=id==='funfair';
   for(const k of both){
     tree(k*4.1,2.34,.76);box(k*1.62,1.03,3.85,.75,2,.74,cream);
     tip(k*1.62,2.42,3.85,1.35,1.12,1.35,fair?red:teal);
   }
   box(0,1.8,3.85,3.66,.46,.5,gold);
   if(fair){
     for(const k of both)line([k*1.7,.11,-2.86],[0,3.51,-2.86],.28,gold);
     motion(0,3.5,-2.48,()=>{
       ring(0,0,0,2.75,.11,lampLight(gold,0xffaf37),true);
       each(12,(i,a)=>{
         line([0,0,0],[2.75*sin(a),2.75*cos(a),0],.073,gold);
         ball(2.75*sin(a),2.75*cos(a),.16,.81,.81,.81,[blue,red,gold,teal][i%4]);
       });cyl(0,0,.12,.97,.38,.97,red,PI/2);
     },(m,t)=>m.rotation.z=.31*t);
     motion(-2.39,.17,1.16,()=>{
       cyl(0,.15,0,3.8,.3,3.8,red);tip(0,2.74,0,4.13,1.69,4.13,red);
       each(8,(i,a)=>{
         cyl(1.46*cos(a),1.24,1.46*sin(a),.09,2.13,.09,gold);
         ball(1.46*cos(a),.92,1.46*sin(a),.48,.45,.81,cream);
         line([0,3.61,0],[2.08*cos(a),1.93,2.08*sin(a)],.16,white);
       });
     },(m,t)=>m.rotation.y=t*.78);
     motion(2.28,.13,1.19,()=>{
       cyl(0,.13,0,3.78,.2,3.78,gold);
       each(5,(i,a)=>cyl(1.21*sin(a),.59,1.21*cos(a),.99,.71,.99,[pink,teal,blue,red,cream][i]));
     },(m,t)=>m.rotation.y=-t); 
   }else{
     box(0,1.97,-1,4.48,3.74,3.86,cream);
     ball(0,3.88,-1,4.45,4.43,4.45,teal);
     ring(0,4.04,-1,2.18,.1,gold);tip(0,6.31,-1,.71,1.66,.71,gold);
     for(const k of both){
       cyl(k*2.08,2,.83,1.18,3.87,1.18,stone);
       tip(k*2.08,4.46,.83,1.55,1.98,1.55,teal);
       each(4,i=>box(k*(.39+.36*i),2.57,1,.23,1.17,.16,windowGlass(teal)));
     }
     box(0,1,1,1.61,2,.2,oak);
     ring(0,4.21,1.13,.89,.085,gold,true);ball(0,4.21,1.22,.49,.49,.49,gold);
     each(4,i=>box(-3.11+i*.38,4.7,-2.31,.07,.87,.09,oak));
     cyl(-3.15,2.1,-2.31,.22,4.2,.22,oak);
     motion(-3.15,5.37,-2.31,()=>{
       ball(0,0,0,2.93,1.46,1.43,cream);box(0,-1,0,1.32,.4,.64,oak);
       for(const k of both)box(k*.46,-.66,0,.08,.66,.07,gold);
     },(m,t)=>m.position.y=5.4+.27*sin(t));
     const track=a=>[4.04*cos(a),1.28+.77*sin(3*a)+3.25*Math.pow(Math.max(0,cos(a)),7),3.4*sin(a)-.54];
     each(80,(i,a)=>{
       const p=track(a);line(p,track(a+tau/80),.16,0xff7214);
       if(i%5===0&&Math.abs(p[0])>1)box(p[0],p[1]/2,p[2],.11,p[1],.11,oak);
     });
     each(3,i=>motion(0,0,0,()=>box(0,.23,0,.39,.36,.52,i===0?gold:red),(m,t)=>{
       const a=t*.92-i*.146,p=track(a);m.position.set(...p);
       const q=track(a+.01);m.rotation.order='YXZ';m.rotation.y=Math.atan2(q[0]-p[0],q[2]-p[2]);
       m.rotation.x=-Math.atan2(q[1]-p[1],Math.hypot(q[0]-p[0],q[2]-p[2]));m.rotation.z=0;
     }));
   }
   break;
 }
 }
 current.finish();
 root.tickFacility=t=>{for(const update of updates)update(t+(seed%41)*.15)};
 root.tickFacility(0);
 root.disposeLeisure=()=>site.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});
 return root;
}
return {sites,ids,categories,byId,summarize,coverageView,model};
})();
