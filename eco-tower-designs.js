// Saved on a 3×3 eco_tower anchor. These are direct choices, like smart homes.
const TownEcoTowers=(()=>{
'use strict';
const designs=[
  {id:'forest',name:'森のタワー'},
  {id:'leaf',name:'若葉のタワー'},
  {id:'water',name:'水庭のタワー'},
  {id:'wind',name:'風のタワー'},
  {id:'sakura',name:'桜のタワー'}
];
const byId=new Map(designs.map(d=>[d.id,d]));
const floors=[0,3,5,7,9,11];
const base=.11,pitch=.365,at=f=>base+pitch*f;
const ivory=0xfff4d9,glass=0x167575,shade=0x115e64,frame=0x103e42,wood=0xbd6728,gold=0xf5ad44;
const lawn=0x80b42b,leaf=0x5c9d26,dark=0x357c27,pink=0xff7897,blush=0xffbbbf,water=0x18cbd6;
const sides=[-1,1];

// All dimensions are in a 2×2 local square, with ground at 0 and entrance at +Z.
function structure(id,level,{block,part,cube,ball,bush,tree,flowers,windowGlass}){
  const count=floors[level],top=at(count),last=level===5;
  function extrude(path){
    return new THREE.ExtrudeGeometry(path,{depth:1,bevelEnabled:false,curveSegments:3}).rotateX(-Math.PI/2);
  }
  function round(r){
    const path=new THREE.Shape(),a=.5-r;
    path.moveTo(-a,-.5);path.lineTo(a,-.5);path.quadraticCurveTo(.5,-.5,.5,-a);
    path.lineTo(.5,a);path.quadraticCurveTo(.5,.5,a,.5);
    path.lineTo(-a,.5);path.quadraticCurveTo(-.5,.5,-.5,a);
    path.lineTo(-.5,-a);path.quadraticCurveTo(-.5,-.5,-a,-.5);
    return extrude(path);
  }
  const soft=round(.085),arc=round(.32);
  function slab(x,y,z,w,h,d,c,shape=soft){part(shape,x,y,z,w,h,d,c)}
  function brace(x1,y1,x2,y2,z,w,c=wood){
    part(cube,(x1+x2)/2,(y1+y2)/2,z,w,Math.hypot(x2-x1,y2-y1),w,c,0,Math.atan2(x1-x2,y2-y1));
  }
  function bench(x,y,z,w=.28){
    block(x,y,z,w,.055,.145,wood);
    block(x,y+.048,z,w,.049,.152,ivory);
    block(x,y+.093,z-.057,w,.066,.036,ivory);
  }
  function pergola(x,y,z,w,d){
    for(const s of sides){
      for(const t of sides)block(x+s*w*.424,y,z+t*d*.42,.031,.325,.031,wood);
      block(x,y+.316,z+s*d*.42,w,.032,.048,wood);
    }
    for(let j=-3;j<=3;j++)block(x+j*w*.145,y+.347,z,w*.087,.034,d,0xe39035);
    bench(x,y,z,w*.59);
  }
  function cherry(x,y,z,h){
    block(x,y,z,.101*h,h*.515,.101*h,wood);
    for(const s of sides){
      brace(x,y+.25*h,x+s*.236*h,y+.539*h,z,.054*h);
      bush(x+s*.243*h,y+h*.483,z,.422*h,pink);
      bush(x+s*.146*h,y+h*.596,z-.102*h,.437*h,blush);
    }
    bush(x,y+h*.492,z+.194*h,h*.413,blush);
    bush(x,y+h*.704,z,h*.43,0xff93ac);
  }
  function hedge(x,y,z,w,sakura=false){
    block(x,y,z,w,.054,.089,dark);
    if(sakura){
      for(let j=-2;j<=2;j++)bush(x+j*w*.208,y+.015-Math.abs(j)*.023,z+.022,.117,j%2?pink:blush);
    }else{
      for(const s of sides)bush(x+s*.27*w,y+.036,z,.076,s===1?ivory:pink);
    }
  }
  function pool(x,y,z,w,d){
    slab(x,y,z,w,.052,d,ivory,arc);
    slab(x,y+.051,z,w-.052,.016,d-.057,water,arc);
    for(const s of sides)block(x+s*w*.188,y+.067,z+s*d*.151,w*.176,.006,.012,0x96ffff);
  }
  function lobby(){
    slab(0,0,0,1.987,.078,1.987,ivory,soft);
    slab(0,.078,0,1.954,.032,1.954,lawn,soft);
    block(0,base,.773,.45,.021,.42,ivory);
    block(0,base,.485,.511,.317,.254,frame);
    block(0,base+.311,.565,.62,.045,.328,wood);
    for(const s of sides){
      block(s*.252,base,.659,.049,.321,.045,wood);
      block(s*.094,base+.02,.616,.168,.273,.023,windowGlass(0xffbe4e));
      block(s*.031,base+.087,.631,.011,.094,.018,ivory);
      flowers(s*.544,base,.839,.491);
      if(id==='sakura'&&last)cherry(s*.773,base,.667,.509);
      else tree(s*.803,base,.632,.559);
      block(s*.907,base,-.085,.093,.056,1.086,dark);
    }
  }

  // One storey. A recessed facade leaves an open patio on the floor below it.
  function wing(f,x,w,front=.425,shape=soft,balcony=true){
    const y=at(f),d=front+.739,z=front-d/2;
    slab(x,y,z,w,pitch-.035,d,f%3===0?windowGlass(shade,0x4cbdb3):windowGlass(glass,0xf5b964),shape);
    for(const s of sides){
      block(x+s*w*.235,y,front,.019,pitch-.036,.023,frame);
      block(x+s*w*.214,y,-.739,.022,pitch-.036,.024,frame);
      for(const t of sides)block(x+s*w/2,y,z+t*d*.155,.019,pitch-.036,.018,frame);
    }
    if(f%3===1)block(x,y+.076,front+.009,w*.212,.174,.009,0x449e91);
    slab(x,at(f+1)-.046,z+.016,w+.09,.047,d+.134,ivory,shape);
    if(f&&balcony){
      const zRail=front+.066;
      for(const s of sides)block(x+s*w*.415,y,zRail,.014,.092,.017,frame);
      block(x,y+.084,zRail,w*.871,.013,.021,frame);
      hedge(x+(f%2?1:-1)*w*.128,y,zRail+.01,w*.405);
    }
  }
  function gardenRoof(x,y,w,shape=soft){
    slab(x,y,-.143,w,.028,1.17,lawn,shape);
  }
  function forest(){
    const right=count-(level>1?1:0);
    block(0,base,-.163,.338,top-base-.025,1.137,level===4?dark:shade);
    for(const s of sides){
      const n=s>0?right:count,x=s*.442;
      for(let f=0;f<n;f++){
        const patio=s===1&&((level===3&&f===2)||(last&&f===6));
        wing(f,x,.664,patio?-.163:.438,soft,!patio);
        if(patio){
          if(last)pool(x,at(f),.306,.552,.423);
          else {cherry(x+.083,at(f),.231,.358);bench(x-.134,at(f),.331,.204)}
          block(x+.313,at(f),.431,.028,pitch,.028,wood);
        }
      }
      gardenRoof(x,at(n),.678);
      for(const k of [.098,.159])block(s*k,base+.319,.471,.032,top-base-.32,.048,wood);
    }
    for(let f=1;f<count;f++)block(0,at(f),.414,.23,.019,.018,frame);
    block(0,top-.04,-.15,.185,.04,1.283,ivory);
    block(0,top,-.15,.178,.028,1.158,lawn);
    if(level===1||level===3){
      const x=level===1?.385:-.282,w=level===1?.62:.859;
      for(const s of sides)block(x+s*w*.375,top,-.183,.03,.174,.034,frame);
      part(cube,x,top+.177,-.167,w,.038,.676,ivory,.31);
      for(let j=-1;j<=1;j++)for(const s of sides)
        part(cube,x+j*w*.324,top+.202-s*.049,-.159+s*.152,w*.306,.018,.307,0x1f519f,.31);
    }
    if(level===2)pergola(-.387,top+.028,-.132,.749,.787);
    if(level===2||level===3)tree(.516,at(right)+.028,-.379,.506);
    if(level===4){
      block(0,base+.416,.467,.169,top-base-.416,.065,dark);
      for(let i=0;i<23;i++)bush(.044*Math.sin(i*2.1),base+.458+.116*i,.515,.193,i%3?leaf:dark);
    }
    if(last){
      const ringY=top+.553,z=-.129;
      part(new THREE.CylinderGeometry(.646,.646,.06,28),0,top+.031,z,1,1,1,ivory);
      part(new THREE.CylinderGeometry(.604,.604,.026,28),0,top+.073,z,1,1,1,lawn);
      for(const s of sides)for(const t of sides)block(s*.413,top+.065,z+t*.413,.03,.494,.03,wood);
      part(new THREE.RingGeometry(.469,.728,48).rotateX(-Math.PI/2),0,ringY,z,1,1,1,ivory);
      for(const r of [.481,.722])part(new THREE.TorusGeometry(r,.017,5,36),0,ringY,z,1,1,1,ivory,Math.PI/2);
      for(let j=0;j<22;j++)part(new THREE.RingGeometry(.494,.708,3,1,j*Math.PI/11,.27).rotateX(-Math.PI/2),0,ringY+.009,z,1,1,1,0x174e9c);
    }
  }
  function leaves(){
    const gardens=[[],[],[],[2],[1,5],[1,4,7]][level];
    // Both lobes of the curved facade wrap around a two-storey inset garden.
    for(let f=0;f<count;f++){
      const y=at(f),patio=gardens.some(k=>k===f||k+1===f);
      for(const s of sides){
        const x=s*.436;
        wing(f,x,.793,.447,arc,false);
        if(f){
          hedge(x+s*.04,y,.489,.41);
          bush(x+s*.161,y+.028,.469,.119,leaf);
          bush(x-s*.062,y+.044,.499,.104,f%3?lawn:pink);
        }
      }
      const z=patio?-.163:.306,d=z+.717;
      block(0,y,z-d/2,.507,pitch,d,shade);
      if(!patio){
        block(0,y,z,.02,pitch,.032,frame);
        block(0,y+pitch-.045,z+.037,.417,.045,.103,ivory);
      }
      if(gardens.includes(f)){
        slab(0,y,.36,.629,.039,.474,wood,arc);
        tree(0,y+.035,.413,.839);
        for(const s of sides)hedge(s*.201,y+.033,.526,.174);
      }
    }
    for(const s of sides){
      block(s*.322,at(1),.536,.05,top-at(1),.051,wood);
      for(const t of sides)brace(s*.322,top-.413,s*.322+t*.292,top-.044,.535,.05);
      gardenRoof(s*.436,top,.805,arc);
      for(const t of sides){
        hedge(s*.503,top+.027,-.152+t*.385,.313);
        bush(s*.392,top+.068,-.152+t*.356,.147,leaf);
      }
    }
    slab(0,top-.051,-.153,.519,.051,1.17,ivory,arc);
    slab(0,top,-.153,.448,.025,1.13,lawn,arc);
  }
  function waterfall(){
    // Each fall spans exactly two floors. Let sunlight through the gaps in the right wing.
    for(let f=0;f<count;f++){
      const y=at(f);
      wing(f,-.395,.794,.417);
      const front=.19-.035*Math.floor(f/2);
      wing(f,.426,.726-.014*f,front,soft,false);
      if(f%2===0)continue;
      const z=fallEdge(f);
      slab(.439,y-.05,(z-.178)/2,.81,.052,z+.178,ivory,arc);
      pool(.252,y,z-.134,.386,.365);
      if(f===count-4&&level>=3){
        slab(.62,y+.005,z-.229,.384,.037,.417,wood);
        cherry(.671,y+.028,z-.332,.51);
        bench(.619,y+.047,z-.116,.289);
      }else{
        hedge(.612,y+.001,z-.142,.262);
        bush(.532,y+.03,z-.292,.219,leaf);
      }
      for(const s of sides)bush(.262+s*.106,y+.056,z-.034,.057,s>0?pink:lawn);
    }
    slab(0,top-.048,-.134,1.666,.05,1.296,ivory,last?arc:soft);
    slab(0,top,-.134,1.596,.024,1.221,lawn,last?arc:soft);
    const x=last?.371:.292,z=fallEdge(count);
    pool(x,top+.002,z-.476,last?.816:.541,1.074);
    if(level<4){
      tree(-.481,top+.026,-.287,.741);
      hedge(-.351,top+.027,.215,.448);
    }else{
      pergola(-.442,top+.023,-.182,.656,.761);
      for(let i=0;i<5;i++)bush(-.685+i*.111,top+.366,.138,.129,i%2?leaf:dark);
      if(last)cherry(-.147,top+.023,-.497,.542);
    }
    for(const s of sides)block(.028+s*.033,base+.342,.461,.031,top-base-.371,.037,wood);
    for(let f=1;f<count;f+=2){
      const bottom=at(f)+.064,edge=fallEdge(f+2);
      block(.248,bottom,edge,.157,pitch*2,.033,water);
      for(const s of sides)block(.248+s*.068,bottom,edge+.017,.017,pitch*2,.012,0x68efec);
      part(ball,.252,bottom+.009,edge+.023,.209,.046,.078,0xaaffff);
    }
  }
  function wind(){
    const split=level>=4,right=count-(level===1?0:1);
    const leftX=split?-.539:-.422,rightX=split?.539:.422,w=split?.524:.746;
    for(const s of sides){
      const x=s<0?leftX:rightX,n=s<0?count:right;
      for(let f=0;f<n;f++)wing(f,x,w,.39,soft,s<0);
      gardenRoof(x,at(n),w);
      hedge(x,at(n)+.029,.245,w*.644);
      if(s<0)continue;
      // Continuous timber X bracing, including the side seen from the street.
      for(let f=0;f<n;f+=2){
        const y=at(f),h=at(Math.min(n,f+2))-y;
        for(const t of sides){
          brace(x-t*w*.49,y,x+t*w*.49,y+h,.501,.052);
          part(cube,x+w*.5+.043,y+h/2,-.169,.053,Math.hypot(h,1.062),.054,wood,t*Math.atan2(1.062,h));
        }
        if(level>=2)for(let j=0;j<4;j++)bush(x+w*.41-j*.068,y+.071+j*.076,.53,.109,j%2?leaf:dark);
      }
    }
    if(!split)block(0,base,-.146,.241,at(right)-base,1.091,glass);
    else block(0,base,-.04,.635,pitch,.968,shade);
    const decks=[[],[],[],[2],[2,6],[3,7]][level];
    for(const f of decks){
      const y=at(f),x=split?0:.339,z=split?.271:.618;
      slab(x,y-.053,z,1.053,.076,split?.88:.343,wood,arc);
      slab(x,y+.022,z,.956,.019,split?.779:.295,lawn,arc);
      tree(x-.238,y+.038,z,.694);
      bench(x+.108,y+.044,z+.078);
      hedge(x+.336,y+.038,z-.044,.212);
      if(!split){
        for(const s of sides)block(x+s*.462,y,.721,.041,.766,.049,wood);
        block(x,y+.751,.721,.97,.049,.057,wood);
      }
      if(last)for(let j=0;j<6;j++)bush(.285-.022*Math.sin(j),y-.046-j*.059,.695,.091,j%2?leaf:dark);
    }
    if(last){
      hedge(0,at(1),.393,.498);
      block(.67,at(right),.217,.025,.417,.025,frame);
    }
  }
  function blossom(){
    const decks=[[],[],[3],[2,5],[2,5,7],[2,5,8]][level];
    for(let f=0;f<count;f++){
      const y=at(f),open=decks.some(k=>k===f||k+1===f);
      wing(f,-.327,.931,.434,arc,false);
      if(f)for(const x of [-.645,-.05])hedge(x,y,.482,.261,true);
      wing(f,.475,.591,open?-.182:.376,arc,false);
      if(decks.includes(f)){
        slab(.47,y,-.047,.707,.05,1.181,ivory,arc);
        slab(.47,y+.047,.155,.631,.028,.694,wood,arc);
        cherry(.577,y+.065,.159,.634);bench(.359,y+.074,.352,.25);
      }
    }
    for(const x of [-.759,.144,.194])block(x,base,.407,.032,top-base-.04,.048,wood);
    slab(0,top-.049,-.118,1.683,.052,1.348,ivory,arc);
    slab(0,top,-.118,1.605,.024,1.261,lawn,arc);
    if(level<=3){
      cherry(-.472,top+.024,-.121,.746);
      const w=.564+level*.102,h=.153+level*.032,x=.295;
      for(let j=-2;j<=2;j++){
        const z=-.131+j*.233;
        for(const s of sides)block(x+s*w/2,top+.023,z,.023,h,.025,wood);
        part(new THREE.TorusGeometry(w/2,.014,4,14,Math.PI),x,top+h+.023,z,1,.721,1,wood);
      }
      for(const s of sides)block(x+s*w/2,top+h,-.133,.029,.029,.971,wood);
      block(x,top+h+w*.361,-.133,.024,.022,.969,wood);
      for(const j of [-1,0,1]){
        hedge(x,top+.026,-.13+j*.248,w*.693);
        for(const s of sides)bush(x+s*.133,top+.091,-.131+j*.248,.182,j?leaf:dark);
      }
    }else{
      const r=last?.624:.536,z=-.106;
      cherry(0,top+.026,z,last?.676:.57);
      for(const s of sides){
        bush(s*r*.461,top+r*.354,z+.091,r*.574,s>0?pink:blush);
        hedge(s*.263,top+.029,z+.333,.24,true);
      }
      for(let j=0;j<7;j++){
        const rib=new THREE.TorusGeometry(r,.012,4,16,Math.PI).rotateY(j*Math.PI/7);
        part(rib,0,top+.024,z,1,1.045,1,wood);
      }
      for(const u of [.014,.49,.84]){
        const ring=new THREE.TorusGeometry(r*Math.sqrt(1-u*u),.013,4,26);
        part(ring,0,top+.024+u*r*1.045,z,1,1,1,wood,Math.PI/2);
      }
      for(const s of sides)for(let j=-2;j<=2;j++)
        bush(s*.652,top+.029,z+j*.182,.224,last?(j%2?pink:blush):leaf);
      for(const z of [.448,.749])part(new THREE.TorusGeometry(.299,.019,4,16,Math.PI),0,.457,z,1,.537,1,wood);
      for(const x of [-.188,0,.188])block(x,.602-Math.abs(x)*.184,.595,.023,.024,.31,gold);
    }
  }
  lobby();
  ({forest,leaf:leaves,water:waterfall,wind,sakura:blossom})[id]();
}

// Each upper cascade pours into the basin below, further forward at every step.
function fallEdge(f){return .646-.017*f}

function canopy(level,{part,block,cube}){
  // A folded leaf faces the street. Ribs and green panes rotate about the same stem.
  const fans=[[],[-.91],[.77,-.85],[.87,-.78],[1.03,.084,-1.037],[1.178,.616,0,-.616,-1.178]][level];
  block(0,0,0,.058,.126,.06,wood);
  for(const a of fans){
    const h=level===1?1.037:level===2&&a>0?.606:level===5?.764:.791;
    const w=level===1?.419:level===5?.244:.324,tilt=-.45;
    const p=new THREE.Shape();
    p.moveTo(0,0);p.quadraticCurveTo(-w,.5*h,0,h);
    p.quadraticCurveTo(w,.5*h,0,0);
    const pane=new THREE.ExtrudeGeometry(p,{depth:.042,bevelEnabled:false,curveSegments:6});
    part(pane,0,.097,0,1,1,1,0x289947,tilt,a);
    function rib(x1,y1,x2,y2,r){
      const mid=new THREE.Vector3((x1+x2)/2,(y1+y2)/2,.044).applyEuler(new THREE.Euler(tilt,0,a));
      part(cube,mid.x,.097+mid.y,mid.z,r,Math.hypot(x2-x1,y2-y1),.021,gold,tilt,a+Math.atan2(x1-x2,y2-y1));
    }
    rib(0,0,0,h,.023);
    for(const s of sides){
      for(let j=0;j<6;j++){
        const t=j/6,u=(j+1)/6;
        rib(2*s*w*t*(1-t),t*h,2*s*w*u*(1-u),u*h,.014);
      }
      for(const t of [.42,.674])rib(0,(t-.14)*h,2*s*w*t*(1-t),t*h,.012);
    }
  }
}
function turbine({part,block,ball}){
  block(0,0,0,.027,.745,.027,wood);
  part(ball,0,.751,0,.063,.059,.063,gold);
  for(let j=0;j<3;j++){
    const path=[];
    for(let i=0;i<=12;i++){
      const a=j*2*Math.PI/3+i*.197,r=.137*Math.sin(i*Math.PI/12);
      path.push(new THREE.Vector3(r*Math.cos(a),.19+i*.046,r*Math.sin(a)));
    }
    part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),12,.032,5,false),0,0,0,1,1,1,ivory);
  }
}

function model({id},level,phase,unit,facilityPart){
  const group=new THREE.Group(),site=new THREE.Group(),steps=[];
  group.add(site);
  site.scale.set(unit/1.3,unit,unit/1.3);
  const count=floors[level],top=at(count),last=level===5;
  const key='eco-design:'+id+':'+level;
  // Cache geometry only. Tints, preview opacity and moving parts belong to each instance.
  function mesh(name,draw,x=0,y=0,z=0){
    const m=facilityPart(site,name,draw);
    m.userData.sharedHome=true;
    m.position.set(x,y,z);
    return m;
  }
  mesh(key,parts=>structure(id,level,parts));
  if(id==='forest'&&level!==4){
    const x=level===1?-.421:last?0:.433,y=level===1?top+.028:last?top+.086:top-pitch+.028;
    const crown=mesh('eco-design:tree',({tree})=>tree(0,0,0,1),x,y,level===1||last?-.113:.156);
    crown.scale.setScalar(last?1.083:level===1?.77:.552);
    steps.push(t=>crown.rotation.z=.059*Math.sin(1.68*t));
  }
  if(id==='wind'||(id==='forest'&&level===4)){
    for(const s of sides){
      if(level===1&&s<0)continue;
      const x=s*(id==='forest'?.436:level>=4?.544:.422);
      const y=top+.026-(s>0&&level>1?pitch:0);
      const rotor=mesh('eco-design:rotor',turbine,x,y,-.211);
      rotor.scale.setScalar(id==='forest'?.762:level>=4?1.163:.918);
      steps.push(t=>rotor.rotation.y=t*(2.53+s*.28)+s);
    }
    if(last){
      const fan=mesh('eco-design:fan',({part,cube})=>{
        for(let j=0;j<3;j++){
          const a=j*2*Math.PI/3;
          part(cube,-.072*Math.sin(a),.072*Math.cos(a),0,.035,.163,.023,ivory,0,a);
        }
      },.67,at(count-1)+.415,.249);
      steps.push(t=>fan.rotation.z=3.56*t);
    }
  }
  if(id==='leaf'){
    const leaves=mesh(key+':canopy',p=>canopy(level,p),level===1?-.297:0,top+.023,.164);
    steps.push(t=>leaves.rotation.z=.044*Math.sin(1.36*t));
  }
  if(id==='water'){
    // Highlights from every drop travel together, fading into the pools before repeating.
    const spray=mesh(key+':flow',({block})=>{
      for(let f=1;f<count;f+=2)for(const s of sides)
        block(.243+s*.03,at(f)+.088+(s>0?.083:0),fallEdge(f+2)+.028,.019,.141,.013,0xcfffff);
    });
    spray.material.emissive.setHex(0xbaffff);
    steps.push(t=>{
      const u=(t*1.31)%1;
      spray.position.y=.458*(1-u);
      spray.material.emissiveIntensity=.37*Math.sin(Math.PI*u);
    });
  }
  if(id==='sakura'){
    // Keep the pale greenhouse glass separate from the opaque ribs and trees.
    const panes=mesh(key+':glass',({part,block})=>{
      if(level<4){
        const w=.564+level*.102,h=.153+level*.032;
        const arch=new THREE.CylinderGeometry(.5,.5,1,16,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
        part(arch,.295,top+.023+h,-.131,w,w*.721,.93,0x66cfcb);
        block(.295,top+.023,-.131,w,h,.93,0x66cfcb);
      }else{
        const dome=new THREE.SphereGeometry(last?.622:.534,24,10,0,Math.PI*2,0,Math.PI/2);
        part(dome,0,top+.024,-.106,1,1.045,1,0x8dd8d4);
        const arch=new THREE.CylinderGeometry(.5,.5,1,10,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
        part(arch,0,.457,.595,.588,.313,.304,0x6acdcc);
      }
    });
    panes.material.transparent=true;panes.material.opacity=.34;panes.material.depthWrite=false;
    panes.castShadow=false;
    const petals=mesh(key+':petals',({part,ball})=>{
      for(let f=1;f<count;f++)for(const s of sides)
        part(ball,-.336+s*.288+.068*Math.sin(7*f),at(f)+s*.044,.563+.023*Math.cos(f),.041,.029,.034,s<0?pink:blush);
    });
    steps.push(t=>{
      const u=(t*.46)%1;
      petals.position.set(.075*Math.sin(t*2.9),.077-u*.302,.035*Math.cos(t*2.9));
    });
  }
  group.tickFacility=time=>{for(const step of steps)step(time+phase)};
  group.tickFacility(0);
  return group;
}
return {designs,byId,floors,model};
})();
