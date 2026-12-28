// Design ID and A–E pattern are saved together on the 3×3 future_home anchor.
const TownSmartHomes=(()=>{
'use strict';
const designs=[
  {id:'solar-terrace',name:'ソーラーテラス'},
  {id:'panorama',name:'パノラマハウス'},
  {id:'garden',name:'ガーデンハウス'},
  {id:'skybridge',name:'スカイブリッジ'},
  {id:'ring',name:'リングハウス'}
];
const byId=new Map(designs.map(d=>[d.id,d]));
const floors=[0,2,3,5,7,8];

const patterns=['A','B','C','D','E'];
const labels={
  'solar-terrace':['バタフライ', '片流れの連続屋根', '切妻ソーラー', '段違いテラス', '三面ウイング'],
  'panorama':['ウェーブ', 'ツインカーブ', '円形ラウンジ', 'シフトフロア', 'ダブルウェーブ'],
  'garden':['段々ガーデン', '桜テラス', '庭園ピラミッド', 'つり庭', 'ツイン温室'],
  'skybridge':['ガラス回廊', 'アーチ回廊', '金色のトラス', '空中庭園', 'クロスブレース'],
  'ring':['シングルリング', '二重リング', 'ツインリング', '斜めリング', '交差リング']
};
function drawPattern(){return patterns[Math.floor(Math.random()*patterns.length)]}
function resolve(design,pattern){
  const i=patterns.indexOf(pattern);
  return i<0?design:{...design,pattern,label:labels[design.id][i]};
}

// All models are assembled in a two-unit square with the street at +Z.
// The game scales it to the lot and caches one vertex-coloured mesh per style / pattern / level.
function geometry({id},level,{cube,ball,part,block,bush,tree,flowers,finish,windowGlass},pattern){
  const count=floors[level],step=.48,base=.083,top=base+step*count;
  const white=0xf7faff,ice=0xc9e5ef,ink=0x102f46,glass=windowGlass(0x145476,0x61b9e6),deep=windowGlass(0x0d405f,0xf0aa60);
  const cyan=0x10faff,aqua=0x079fbc,rail=0x53ccde,pv=0x124795,wood=0xba6426;
  const gold=0xffc058,grass=0x73ad2a,rose=0xff639c,sides=[-1,1];
  const high=level>=3,last=level===5;

  function extrude(path,curveSegments=4){
    return new THREE.ExtrudeGeometry(path,{depth:1,bevelEnabled:false,curveSegments}).rotateX(-Math.PI/2);
  }
  function rounded(r){
    const path=new THREE.Shape(),a=.5-r;
    path.moveTo(-a,-.5);path.lineTo(a,-.5);path.quadraticCurveTo(.5,-.5,.5,-a);
    path.lineTo(.5,a);path.quadraticCurveTo(.5,.5,a,.5);
    path.lineTo(-a,.5);path.quadraticCurveTo(-.5,.5,-.5,a);
    path.lineTo(-.5,-a);path.quadraticCurveTo(-.5,-.5,-a,-.5);
    return extrude(path);
  }
  const soft=rounded(.16),curve=rounded(.38);
  function slab(x,y,z,w,h,d,color,shape=soft){part(shape,x,y,z,w,h,d,color)}
  function planter(x,y,z,w=.266){
    block(x,y,z,w,.061,.106,0xe7bb82);
    block(x,y+.048,z,w-.01,.044,.109,grass);
    for(const n of [-1,0,1])bush(x+n*w*.299,y+.084,z,.074,n?rose:gold);
  }
  function chair(x,y,z,w){
    block(x,y,z,w,.061,.139,wood);
    block(x,y+.051,z,w,.043,.14,0xffe3ba);
    block(x,y+.064,z-.063,w,.102,.034,0xfff5d9);
  }
  function pool(x,y,z,w,d){
    slab(x,y,z,w,.067,d,white,curve);
    slab(x,y+.065,z,w-.055,.016,d-.056,0x10e4ed,curve);
    for(const s of sides)block(x+s*w*.217,y+.082,z+s*d*.145,w*.197,.006,.014,0x99ffff);
  }
  function pergola(x,y,z,w,d){
    for(const s of sides){
      for(const t of sides)block(x+s*w*.441,y,z+t*d*.41,.031,.302,.032,wood);
      block(x+s*w*.441,y+.278,z,.051,.035,d,wood);
    }
    for(let i=-3;i<=3;i++)block(x,y+.31,z+i*d*.142,w,.032,d*.093,0xefaa5e);
    chair(x,y,z,w*.68);
  }
  function solarPanel(x,y,z,w,d,tilt=.16,bank=0){
    // Centre the panel rows and trim in the same tilted plane.
    function board(dx,dy,dz,width,h,depth,color){
      const offset=new THREE.Vector3(dx,dy,dz).applyEuler(new THREE.Euler(tilt,0,bank));
      part(cube,x+offset.x,y+offset.y,z+offset.z,width,h,depth,color,tilt,bank);
    }
    board(0,0,0,w,.045,d,white);
    const cols=w>1?6:3;
    for(let i=0;i<cols;i++)board(((i+.5)/cols-.5)*w,.031,0,w/cols-.018,.021,d-.052,pv);
    board(0,.043,0,w-.045,.006,.012,0x387cbb);
    if(last)board(0,-.006,d*.499,w-.048,.017,.012,cyan);
  }
  function posts(x,y,z,w,d,h){
    for(const s of sides)for(const t of sides)block(x+s*w/2,y,z+t*d/2,.03,h,.03,ink);
  }
  function entry(){
    slab(0,base,.52,.491,.628,.351,white);
    block(0,base,.698,.404,.562,.033,ink);
    for(const s of sides){
      block(s*.17,base+.028,.723,.014,.424,.02,cyan);
      block(s*.072,base+.021,.722,.138,.333,.022,wood);
      block(s*.024,base+.129,.743,.013,.094,.018,ice);
      block(s*.244,base,.847,.04,.14,.041,ink);
      block(s*.244,base+.14,.847,.045,.044,.045,gold);
      block(s*.896,base,-.139,.086,.054,1.28,grass);
      if(high||s<0){
        tree(s*.781,base,.628,.663,last&&s>0?rose:0x88bf28);
        flowers(s*.504,base,.844,.392);
      }
    }
    block(0,base,.835,.434,.025,.314,white);
    part(new THREE.TorusGeometry(.064,.014,6,20),0,base+.458,.724,1,1,1,cyan);
    part(ball,0,base+.458,.729,.057,.057,.026,cyan);
  }
  function electricCar(){
    const x=.555;
    block(x,base,.708,.466,.022,.531,0xaeb6b9);
    slab(x,.152,.72,.283,.13,.45,white);
    slab(x,.281,.666,.256,.105,.275,ink);
    slab(x,.38,.664,.243,.03,.263,white);
    for(const s of sides){
      block(x+s*.091,.225,.944,.066,.024,.015,cyan);
      for(const z of [.57,.853])block(x+s*.134,.111,z,.041,.108,.088,ink);
    }
    block(.825,base,.796,.085,.303,.088,ink);
    block(.825,.255,.847,.053,.084,.021,cyan);
    if((id==='solar-terrace'&&level===2)||id==='panorama'){
      for(const s of sides)block(x+s*.241,base,.648,.03,.451,.035,ink);
      if(id==='panorama'){
        slab(x,.521,.667,.576,.041,.619,white,curve);
        slab(x,.56,.667,.53,.024,.568,pv,curve);
      }else solarPanel(x,.567,.657,.568,.572,.108);
    }
  }

  // A glazed wing with visible structure on all four elevations.
  function wing(x,f,w,front=.429,shape=soft,balcony=false){
    const y=base+f*step,d=front+.719,z=front-d/2;
    slab(x,y,z,w,step-.047,d,f%2?glass:deep,shape);
    for(const s of sides){
      const dx=x+s*w*.184;
      block(dx,y,front,.022,step-.047,.021,ink);
      block(dx,y,-.719,.023,step-.047,.024,ink);
      for(const t of sides)block(x+s*w/2,y,z+t*d*.162,.021,step-.047,.023,ink);
    }
    block(x,y+.356,front+.008,w*.211,.022,.023,gold);
    slab(x,y+step-.057,z,w+.088,.06,d+.134,white,shape);
    if(balcony){
      block(x,y+.002,front+.059,w*.77,.115,.02,rail);
      block(x,y+.117,front+.059,w*.78,.012,.027,ice);
    }
    if(f&&!balcony)planter(x,y+.001,front+.042,Math.min(.265,w*.45));
  }
  function lift(z,wide=false){
    const y=base+.53,h=top-y+.065,w=wide?.367:.244;
    slab(0,y,z-.142,w,h,.291,aqua);
    for(let i=2;i<count;i++)block(0,base+i*step,z+.006,w,.018,.028,0x29ccda);
    for(const s of sides){
      block(s*w*.374,y,z+.015,.016,h,.018,cyan);
      if(!last)block(s*w*.505,y,z,.045,h,.074,white);
    }
    if(last){
      // Flare the two uprights towards the pool and entrance.
      const rib=new THREE.BoxGeometry(1,1,1,1,20,1);
      const pos=rib.attributes.position;
      for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)+Math.pow(2*pos.getY(i),4)*1.87);
      rib.computeVertexNormals();
      for(const s of sides)part(rib,s*w*.512,y+h/2,z,.061,h,.083,white,0,s===1?0:Math.PI);
    }
    slab(0,top+.012,z-.126,w+.083,.06,.331,white);
  }
  function solarTerrace(){
    for(let f=0;f<count;f++){
      wing(-.411,f,.796,.436,soft,!high&&f>0);
      const setback=f===count-1&&(level<3||level>=4);
      wing(.411,f,.796,setback?.142:.408,soft,!high&&f>0&&!setback);
      if(setback){
        const y=base+f*step;
        block(.424,y,.457,.665,.151,.027,rail);
        chair(.438,y,.27,.353);
        bush(.693,y+.022,.318,.174,grass);
        if(level>=2)tree(.687,y,.237,.365);
      }
    }
    if(!high){
      solarPanel(-.428,top+.098,-.183,.74,.881,.181);
      block(-.428,top,-.183,.342,.084,.398,ink);
      return;
    }
    lift(.526);
    tree(-.514,top,-.24,.467,last?rose:grass);
    chair(.492,top,-.249,.347);
    if(last)pool(.128,top,.138,.733,.368);
    else planter(-.397,top,.248,.441);
    if(level===3){
      posts(0,top,-.131,1.291,.485,.463);
      solarPanel(0,top+.42,-.131,1.641,.934,.116);
    }else for(const s of sides){
      const angle=last?.347:.177;
      const x=s*.429;
      for(const t of sides)for(const k of sides)
        block(x+s*t*.267,top,-.153+k*.268,.028,.448+t*.267*Math.tan(angle),.028,ink);
      solarPanel(x,top+.45,-.153,.823,1.042,0,s*angle);
    }
  }
  // Give every layer of the panorama the same S-curve in plan.
  function panorama(){
    const path=new THREE.Shape();
    path.moveTo(-.5,.051);
    path.bezierCurveTo(-.501,-.54,-.303,-.635,.017,-.39);
    path.bezierCurveTo(.256,-.217,.495,-.492,.5,.014);
    path.quadraticCurveTo(.507,.487,.32,.49);
    path.lineTo(-.21,.49);
    path.quadraticCurveTo(-.5,.49,-.5,.051);
    const wave=extrude(path,10);
    // Locate window posts on the same contour as the glass, including the curved prow.
    const contour=path.getPoints(10);
    const postsOnGlass=[];
    for(const dx of [-.714,-.543,-.292,-.062,.226,.531,.695]){
      const i=contour.findIndex(p=>p.x>=dx/1.606);
      const a=contour[i-1],b=contour[i];
      const u=(dx/1.606-a.x)/(b.x-a.x);
      postsOnGlass.push([dx,-.148-1.227*(a.y+u*(b.y-a.y))]);
    }
    for(let f=0;f<count;f++){
      const y=base+f*step,x=f%2&&level>=4?-.052:0;
      slab(x,y,-.148,1.606,step-.042,1.227,glass,wave);
      slab(x,y+step-.058,-.14,1.741,.061,1.333,white,wave);
      if(f){
        slab(x,y+.003,-.14,1.677,.104,1.285,aqua,wave);
        slab(x,y+.107,-.14,1.698,.015,1.299,rail,wave);
        planter(x+.5,y+.063,.321,.271);
      }
      for(const dx of [-.49,-.271,-.02,.198,.481]){
        block(x+dx,y,-.747,.021,.428,.028,ink);
      }
      for(const dx of [-.792,.792])block(x+dx,y,-.155,.033,.422,.027,ink);
      for(const [dx,z] of postsOnGlass){
        block(x+dx,y+.122,z,.019,.31,.022,ink);
      }
      block(x-.4,y+.348,.458,.136,.017,.02,gold);
      if(f%2)planter(x-.254,y+.006,.501,.233);
    }
    if(level<4){
      const w=level===1?.951:level===2?1.125:1.568;
      const x=level===2?-.211:0;
      const h=high?.391:.055;
      if(high)posts(x,top,-.182,1.088,.412,h);
      slab(x,top+h-.044,-.182,w,.054,.839,white,curve);
      slab(x,top+h+.007,-.182,w-.07,.023,.771,pv,curve);
      for(let i=-1;i<=1;i++)block(x+i*w*.173,top+h+.03,-.182,.014,.006,.74,0x082b60);
      if(level>=2)tree(.56,top,-.104,.405);
    }else{
      // Wave-shaped photovoltaic awning bending along its long axis.
      const awning=new THREE.BoxGeometry(1,1,1,24,1,1);
      const pos=awning.attributes.position;
      const bend=x=>(last?.124:.082)*Math.sin(2*Math.PI*x+Math.PI);
      for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+bend(pos.getX(i))/.048);
      awning.computeVertexNormals();
      for(const s of sides)for(const t of sides)
        block(s*.631,top,-.224+t*.287,.032,.486+bend(s*.37),.032,ink);
      part(awning,0,top+.482,-.224,1.714,.048,.974,white);
      part(awning,0,top+.507,-.224,1.662,.048,.924,pv);
      for(const s of sides)tree(s*.616,top,-.158,.376);
    }
    if(high){
      slab(0,top,-.147,1.585,.019,1.203,grass,wave);
      chair(.271,top+.019,-.042,.286);
      if(last)pool(-.338,top+.013,.223,.815,.436);
      else chair(-.307,top+.019,.098,.331);
    }
  }
  function garden(){
    const gaps=[0,1,1,2,3,3][level];
    const leftCount=count-gaps;
    for(let f=0;f<count;f++)wing(.416,f,.773);
    // The terraces recede towards the back in successive tiers.
    for(let f=0;f<leftCount;f++){
      const z=.438-.792*f/leftCount;
      wing(-.416,f,.786,z);
      const y=base+step*(f+1),roof=f===leftCount-1;
      const depth=roof?z+.726:.792/leftCount;
      slab(-.42,y,z-depth/2+.033,.811,.027,depth+.036,grass);
      planter(-.62,y+.024,z+.043,.282);
      for(let i=0;i<3;i++)bush(-.765+.056*i,y-.082*i,z+.077,.146,last&&i!==1?rose:0x5da52d);
      if(roof||level>=4&&f===1){
        pergola(-.376,y+.03,z-depth*.453,.517,Math.min(depth*.96,.511));
      }else if(last&&f===leftCount-2){
        pool(-.308,y+.03,z-depth*.44,.407,depth);
      }else if(depth>.172)chair(-.319,y+.027,z-depth*.416,.293);
      if(roof)tree(-.692,y+.021,z-.19,.387);
    }
    if(!last){
      solarPanel(.417,top+.104,-.146,.766,.972,.161);
      block(.417,top,-.146,.338,.094,.397,ink);
      return;
    }
    // Blue-glass conservatory with a segmented arched roof and white ribs.
    slab(.413,top,-.115,.762,.253,.941,aqua);
    const arch=new THREE.CylinderGeometry(.5,.5,1,12,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
    part(arch,.413,top+.249,-.119,.772,.608,.955,0x34c8e3);
    const rib=new THREE.CylinderGeometry(.5,.5,1,12,1,true,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
    for(const z of [-.587,-.27,.046,.355]){
      part(rib,.413,top+.25,z,.803,.644,.021,white);
      for(const s of sides)block(.413+s*.379,top,z,.031,.267,.036,white);
    }
    for(const dx of [-.252,0,.252])block(.413+dx,top+.548-Math.abs(dx)*.308,-.119,.027,.025,.966,ice);
    for(const x of [.168,.4,.652]){
      block(x,top,.365,.023,.487,.025,white);
      bush(x,top+.022,.383,.202,x===.4?rose:grass);
    }
  }
  function skybridge(){
    const deck=level===1?1:level===2?2:level===3?3:4;
    for(const s of sides){
      const x=s*.547;
      for(let f=0;f<count;f++)wing(x,f,.579,.381);
      if(!last){
        if(level>=2)tree(x,top,.175,.311);
        block(x,top,-.238,.191,.182,.186,ink);
        solarPanel(x,top+.194,-.245,.632,.77,.248);
      }
    }
    const y=base+deck*step;
    slab(0,y,.126,.648,.372,.515,0x20b9cf);
    for(const h of [0,.369])slab(0,y+h,.126,.689,.046,.587,white);
    for(const x of [-.195,0,.195])block(x,y+.037,.389,.016,.342,.022,cyan);
    bush(-.132,y+.077,.409,.125);
    if(level===4){
      const h=top-step;
      block(0,h,.014,.652,.053,.837,white);
      block(0,h+.053,.014,.627,.026,.82,grass);
      tree(.113,h+.079,-.164,.346);
      chair(-.086,h+.079,.121,.266);
    }
    if(last){
      slab(0,top,-.127,1.827,.077,1.286,white);
      slab(0,top+.077,-.127,1.764,.029,1.211,grass);
      pool(0,top+.1,.269,1.176,.438);
      for(const s of sides){
        chair(s*.432,top+.112,-.17,.261);
        tree(s*.191,top+.106,-.391,.437,s<0?grass:rose);
        block(s*.638,top+.106,-.373,.065,.329,.066,ink);
        solarPanel(s*.633,top+.433,-.384,.464,.681,.191,s*.247);
      }
    }
  }
  function ringHouse(){
    const taper=last?.018:.008;
    for(let f=0;f<count;f++){
      for(const s of sides)wing(s*(.458-f*taper*.5),f,.776-f*taper,.435,curve);
    }
    lift(.548,true);
    slab(0,top,-.145,1.492,.051,1.146,white,curve);
    slab(0,top+.05,-.13,1.447,.02,1.092,grass,curve);
    pool(0,top+.069,.101,last?.603:.491,.69);
    tree(-.419,top+.069,-.294,.455);
    if(high)tree(.417,top+.069,-.246,.512,last?rose:grass);
    if(level>=2)for(const s of sides)chair(s*.481,top+.07,.169,.247);
    const ringY=top+(last?.632:high?.543:.47);
    posts(0,top,-.134,1.228,.591,ringY-top);
    const orbit=new THREE.TorusGeometry(.767,.111,8,40).rotateX(Math.PI/2);
    part(orbit,0,ringY,-.129,1,.493,.809,white);
    part(orbit,0,ringY+.039,-.129,1,.31,.809,pv);
    part(orbit,0,ringY-.037,-.129,1,.274,.809,cyan);
  }

  // A retains the original shape. B–E share roof, entry and landscaping helpers.
  const p=Math.max(0,patterns.indexOf(pattern));
  const B=p===1,C=p===2,D=p===3,E=p===4;
  const edge=[white,0x03bbc4,0xdf8b39,0x354974,0x63b7ff][p];
  const foliage=[grass,0x33aa72,0xe5a536,0x73a82a,0xff7f9f][p];
  function line(x1,y1,x2,y2,z,w,col){
    part(cube,(x1+x2)/2,(y1+y2)/2,z,w,Math.hypot(x2-x1,y2-y1),w,col,0,Math.atan2(x1-x2,y2-y1));
  }
  function roundDeck(x,y,z,w,h,dep,col){
    part(new THREE.CylinderGeometry(.5,.5,1,32),x,y+h/2,z,w,h,dep,col);
  }
  function panelOnPosts(x,y,z,w,dep,tilt,bank,h){
    for(const a of sides)for(const q of sides){
      const u=a*w*.33,v=q*dep*.31;
      block(x+u,y,z+v,.032,h+u*Math.tan(bank)-v*Math.tan(tilt),.032,ink);
    }
    solarPanel(x,y+h,z,w,dep,tilt,bank);
  }
  function crown(x,y,z,w,h,dep){
    slab(x,y,z,w,h*.51,dep,aqua);
    const a=new THREE.CylinderGeometry(.5,.5,1,12,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
    part(a,x,y+h*.5,z,w,h,dep,0x36c7e2);
    const r=new THREE.CylinderGeometry(.5,.5,1,12,1,true,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
    for(const t of [-.49,-.16,.16,.49]){
      part(r,x,y+h*.51,z+t*dep,w+.026,h+.02,.025,white);
      for(const s of sides)block(x+s*w*.496,y,z+t*dep,.029,h*.52,.026,white);
    }
    for(const t of [-.28,0,.28])block(x+t*w,y+h*(t?.91:1),z,.022,.021,dep,ice);
    planter(x,y,z+dep/2+.01,w*.74);
  }
  function porch(){
    const y=base+.625;
    if(B){
      slab(0,y,.64,.75,.048,.33,white,curve);
      slab(0,y+.048,.64,.69,.02,.299,aqua,curve);
    }
    if(C){
      for(const s of sides)for(let k=0;k<3;k++)block(s*(.209+.036*k),base,.692,.022,.645,.083,wood);
      block(0,y,.631,.691,.045,.308,edge);
    }
    if(D){
      for(const s of sides)line(s*.275,base,s*.202,y,.742,.052,ink);
      block(0,y,.617,.523,.055,.319,ink);
      block(0,y+.012,.781,.513,.021,.014,cyan);
    }
    if(E){
      for(const s of sides)block(s*.229,base,.728,.039,.641,.063,white);
      roundDeck(0,y,.644,.611,.048,.432,white);
      roundDeck(0,y+.048,.644,.549,.02,.379,edge);
    }
  }
  function solarVariant(){
    const n=D?Math.max(1,count-2):count;
    for(let f=0;f<count;f++){
      const y=base+step*f,odd=f%2,bal=f>0;
      if(B){
        wing(-.43,f,.693,odd?.287:.449,curve,true);
        wing(.349,f,.848,.385,soft,bal);
        if(odd)planter(-.456,y,.398,.407);
        for(const x of [.541,.606,.671])block(x,y,.429,.028,.481,.04,wood);
      }else if(C){
        wing(0,f,1.53,.411,soft,bal);
        for(const s of sides){
          block(s*.706,y,.45,.103,.481,.104,wood);
          if(odd)planter(s*.389,y+.085,.499,.381);
        }
      }else if(D){
        wing(-.333,f,.91,.379,soft,bal);
        if(f<n)wing(.487,f,.665,.423,soft,false);
        for(const x of [-.742,-.632,-.522]){
          block(x,y,.429,.094,.427,.04,pv);
          block(x,y,.451,.094,.02,.01,cyan);
        }
      }else{
        for(const s of sides){
          const w=.705+.105*(s===(odd?-1:1));
          wing(s*(w/2+.025),f,w,.397,curve,bal);
          slab(s*.453,y+.401,.462,.583,.026,.068,aqua);
        }
      }
    }
    if(count>2&&!D)lift(.524,C);
    if(B){
      for(const s of sides){
        panelOnPosts(s*.415,top,-.185,.78,.995,.101,.265,.282+level*.033);
        if(high)tree(s*.55,top,.25,.415,foliage);
      }
    }else if(C){
      for(const s of sides)panelOnPosts(s*.427,top,-.175,.911,1.087,0,-s*.431,.277+level*.047);
      if(high&&!last)pergola(-.428,top,.211,.492,.296);
      for(const s of sides)block(s*.69,top,.356,.054,.178+.042*level,.049,wood);
    }else if(D){
      panelOnPosts(-.333,top,-.166,.952,1.116,.35,0,.357);
      const y=base+n*step;
      panelOnPosts(.504,y,-.266,.696,.768,.353,0,.315);
      tree(.564,y,.228,.552,grass);
      planter(.429,y,.41,.472);
    }else{
      for(const s of sides)panelOnPosts(s*.609,top,-.133,.512,1.035,.043,s*.453,.325+level*.043);
      panelOnPosts(0,top,-.172,.686,.903,.359,0,.239);
      for(const s of sides)tree(s*.682,top,.263,.37,foliage);
    }
    if(last&&!D){
      pool(.022,top,.197,.667,.296);
      for(const s of sides){
        for(const k of sides)block(s*.785,top-.468,.22+k*.204,.026,.464,.028,white);
        if(!B)tree(s*.49,top,.211,.413,rose);
      }
    }
    if(last&&D){
      pool(-.37,top,.166,.573,.32);
      for(const a of [-.656,-.294])tree(a,top,.291,.301,rose);
    }
  }
  function panoramaVariant(){
    for(let f=0;f<count;f++){
      const y=base+f*step,odd=f%2;
      const wings=B?[[-.35,.981,.271,.057],[.405,.808,.343,.011]]:
        C?[[0,1.622,.442,0]]:D?[[(odd?1:-1)*.133,1.403,odd?.428:.352,0]]:
        [[0,1.526,.298+.167*Math.sin(f*1.73+.32),.043]];
      for(const [x,w,front,off] of wings){
        const depth=front+.7,z=front-depth/2-off;
        const deck=(xx,yy,zz,ww,hh,dd,col)=>C?roundDeck(xx,yy,zz,ww,hh,dd,col):slab(xx,yy,zz,ww,hh,dd,col,curve);
        deck(x,y,z,w,.445,depth,glass);
        deck(x,y+.411,z,w+.131,.072,depth+.163,white);
        deck(x,y+.398,z,w+.091,.022,depth+.145,edge);
        if(f){
          deck(x,y,z,w+.079,.104,depth+.107,C?0x3398b0:aqua);
          deck(x,y+.097,z,w+.094,.019,depth+.13,ice);
        }
        if(C){
          for(let i=0;i<16;i++){
            let a=i*Math.PI/8;
            block(x+w*.5*Math.sin(a),y,z+depth*.5*Math.cos(a),.035,.419,.035,wood);
          }
        }else{
          for(const s of sides){
            for(const t of [-.112,0,.112])block(x+w*t,y,z+s*depth/2,.024,.423,.021,ink);
            block(x+s*w/2,y,z,.029,.426,.032,ink);
          }
        }
        if(f&&(odd||B))planter(x+(B?0:(f%4===1?-.155:.155)),y+.051,front-off+.067,.26);
      }
      if(E)for(const s of sides)block(s*.68,y,.315,.062,.485,.058,white);
    }

    if(B){
      for(const s of sides){
        const x=s*.389,h=s>0?.395:.24;
        posts(x,top,-.231,.485,.382,h);
        roundDeck(x,top+h,-.2,.857,.063,.954,white);
        roundDeck(x,top+h+.052,-.2,.796,.026,.895,pv);
      }
    }
    if(C){
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        block(.606*Math.cos(a),top,-.125+.436*Math.sin(a),.033,.376,.033,wood);
      }
      roundDeck(0,top+.377,-.125,1.56,.056,1.221,white);
      roundDeck(0,top+.428,-.125,1.461,.032,1.122,pv);
      roundDeck(0,top+.46,-.125,.78,.055,.64,edge);
      roundDeck(0,top+.514,-.125,.672,.019,.558,cyan);
    }
    if(D){
      const x=count%2?-.214:.214;
      panelOnPosts(x,top,-.18,1.254,.953,.22,.17,.36);
      tree(-Math.sign(x)*.426,top,-.153,.58);
      for(const s of sides)block(s*.481,base,.493,.048,top-base+.05,.076,ink);
    }
    if(E){
      for(const s of sides){
        const box=new THREE.BoxGeometry(1,1,1,20,1,1),pos=box.attributes.position;
        for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+.238*pos.getX(i)**2/.042*4);
        box.computeVertexNormals();
        part(box,s*.399,top+.243,-.162,.782,.042,.939,white);
        part(box,s*.399,top+.271,-.162,.746,.042,.875,pv);
        posts(s*.398,top,-.167,.357,.545,.296);
        if(high)tree(s*.66,top,.127,.41,rose);
      }
    }
    if(last){
      slab(0,top,.261,1.166,.061,.587,white,curve);
      pool(0,top+.061,.274,1.073,.494);
      for(const s of sides)planter(s*.503,top+.068,.368,.224);
    }
    else chair(0,top,.069,.377);
  }
  function gardenVariant(){
    const n=Math.ceil(count*.58);
    for(let f=0;f<count;f++){
      const y=base+step*(f+1);
      if(B){
        wing(-.415,f,.788,.388,curve,true);
        if(f<n){
          const front=.429-f*.68/n;
          wing(.415,f,.774,front);
          const dep=f===n-1?front+.754:.68/n;
          slab(.413,y,front-dep*.5+.036,.793,.031,dep+.027,grass);
          tree(f%2?.555:.267,y+.026,front-.039,.56,rose);
          if(f===n-1)pergola(.455,y+.029,front-.305,.528,.336);
          else planter(.604,y+.024,front+.01,.293);
        }
        if(f%2)planter(-.418,y-.379,.473,.497);
      }
      if(C){
        const j=Math.floor(f/2),w=1.658-.19*j,front=.429-j*.138;
        wing(0,f,w,front,soft,true);
        if((f%2||f===count-1)){
          slab(0,y,front-.015,w+.038,.035,.189,grass);
          for(const s of sides){
            tree(s*(w/2-.098),y+.013,front+.037,.473,f%4===1?foliage:grass);
            planter(s*w*.195,y+.023,front+.018,.367);
          }
        }
        for(const s of sides)block(s*w*.44,y-.48,front+.025,.046,.48,.067,wood);
      }
      if(D){
        const dir=f%2?-1:1;
        wing(dir*.099,f,1.321,.338,curve,false);
        slab(-dir*.134,y-.481,.429,1.472,.066,.32,white);
        slab(-dir*.134,y-.421,.429,1.438,.031,.293,grass);
        if(f){
          tree(-dir*.579,y-.39,.459,.51,f%3?grass:rose);
          for(let k=0;k<7;k++)bush(-dir*(.272+k*.082),y-.428-(k%3)*.073,.562,.174,k%3?0x438735:foliage);
        }
        block(dir*.688,y-.48,.398,.096,.48,.081,wood);
      }
      if(E){
        for(const s of sides){
          const front=.415-(f%2)*.091;
          wing(s*.409,f,.752,front,curve,true);
          if(f){
            tree(s*.595,y-.477,front+.076,.507,f%2?foliage:0x84bb38);
            planter(s*.308,y-.381,front+.09,.241);
          }
        }
        block(0,y-.48,.42,.089,.481,.079,white);
      }
    }
    if(B){
      if(high)crown(-.417,top,-.147,.756,.463,.911);
      else panelOnPosts(-.411,top,-.15,.811,.93,.212,0,.176);
    }
    if(C){
      if(last)crown(0,top,-.391,.859,.461,.518);
      else pergola(0,top,-.386,.854,.414);
      if(last)pool(0,top,-.097,.585,.227);
    }
    if(D){
      slab(0,top,-.118,1.277,.033,1.03,grass);
      if(last)crown(-.28,top+.031,-.319,.634,.45,.641);
      else pergola(-.28,top+.031,-.319,.634,.641);
      tree(.353,top+.03,-.191,.944,0x5aa928);
      if(high)pool(0,top+.03,.226,.756,.307);
    }
    if(E){
      slab(0,top,-.15,1.61,.047,1.103,grass);
      for(const s of sides)crown(s*.391,top+.041,-.164,.709,.409+.033*level,.916);
    }
  }
  function skybridgeVariant(){
    const deck=[0,1,2,3,4,4][level];
    for(const s of sides){
      const x=s*.568,m=D&&s===-1&&level>=2?count-1:count;
      for(let f=0;f<m;f++){
        wing(x,f,.557,.325,B?curve:soft,B||E);
        if(C)for(const q of sides)block(x+q*.222,base+f*step,.352,.032,step,.051,wood);
        if(E)block(x+s*.285,base+f*step,.235,.053,step,.126,edge);
        if(D&&f%2)tree(x,base+step*f,.388,.504,grass);
      }
      const y=base+m*step;
      if(D){
        slab(x,y,-.169,.613,.038,1.173,grass);
        tree(x,y+.035,-.195,.679,s===1?rose:grass);
      }else if(B){
        roundDeck(x,y+.023,-.174,.633,.099,1.023,white);
        roundDeck(x,y+.121,-.174,.574,.022,.969,pv);
      }else if(C){
        panelOnPosts(x,y,-.223,.621,.795,.337,0,.226);
        if(high)planter(x,y,.257,.425);
      }else{
        panelOnPosts(x,y,-.189,.657,1.018,.012,s*.57,.314);
      }
    }
    const y=base+step*deck;
    function walk(h,z){
      slab(0,h,z,.743,.053,.606,white);
      if(B){
        slab(0,h+.034,z,.691,.114,.493,aqua);
        const arch=new THREE.CylinderGeometry(.5,.5,1,14,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2).rotateY(Math.PI/2);
        part(arch,0,h+.129,z,.717,.496,.5,0x30c9df);
        for(const x of [-.232,0,.232])part(arch,x,h+.129,z,.032,.527,.525,white);
      }
      if(C||E){
        slab(0,h+.053,z,.717,.266,.47,glass);
        block(0,h+.315,z,.748,.041,.586,white);
        for(let i=0;i<4;i++)line(-.332+i*.166,h+(i%2?.327:.049),-.166+i*.166,h+(i%2?.049:.327),z+.249,.035,C?gold:cyan);
      }
      if(D){
        slab(0,h+.052,z,.725,.035,.581,grass);
        for(const s of sides)block(0,h+.083,z+s*.273,.718,.104,.028,rail);
        tree(-.147,h+.078,z,.42,grass);
        planter(.147,h+.079,z+.14,.277);
      }
    }
    walk(y,.144);
    if(count>=5&&(B||C||E))walk(base+step*(count-1),-.142);
    if(D&&high)walk(y-step*2,-.104);
    if(E&&level>1){
      const start=base+.693;
      for(const s of sides)line(s*.355,start,-s*.355,y+.05,.425,.045,white);
    }
    if(last){
      const h=top+.184;
      for(const s of sides)for(const k of sides)block(s*.426,top-(D&&s<0?step:0),.104+k*.17,.044,.191+(D&&s<0?step:0),.05,white);
      slab(0,h,.097,1.279,.068,.626,white,curve);
      pool(0,h+.067,.097,1.15,.566);
      for(const s of sides)tree(s*.527,h+.074,.087,.351,s>0?rose:grass);
    }
  }
  function ringVariant(){
    for(let f=0;f<count;f++){
      const dir=f%2?1:-1,y=base+f*step;
      if(B)wing(0,f,1.539,.395,curve,true);
      if(C)for(const s of sides)wing(s*.432,f,.776,.393,curve,true);
      if(D)wing(.094*dir,f,1.414,.381,curve,f%2);
      if(E){
        const w=1.38+.192*Math.cos(f*1.532);
        wing(0,f,w,.41,curve,true);
        slab(0,y+.402,-.143,w+.115,.035,1.29,edge,curve);
      }
      if(C)for(const s of sides)block(s*.433,y,.458,.073,.482,.058,wood);
      if(B&&f%2)for(const s of sides)planter(s*.42,y+.071,.488,.361);
    }
    lift(.526,B);
    if(last){
      for(const s of sides){
        for(const j of [count-1,count-3]){
          const ht=base+step*j;
          slab(s*.555,ht,.416,.571,.069,.415,white,curve);
          slab(s*.555,ht+.069,.431,.502,.034,.352,grass,curve);
          tree(s*.62,ht+.1,.522,.362,j===count-1?rose:grass);
          planter(s*.414,ht+.101,.583,.228);
        }
      }
    }
    slab(0,top,-.15,1.584,.069,1.181,white,curve);
    slab(0,top+.068,-.15,1.54,.023,1.138,grass,curve);
    pool(0,top+.09,.111,.703,.474);
    for(const s of sides)tree(s*.479,top+.09,-.254,.505,s===1?foliage:grass);
    const h=.416+level*.043,Y=top+h;
    function orbit(x,y,z,r,aspect,tilt,col,sz=.069){
      const torus=new THREE.TorusGeometry(r,sz,8,40).rotateX(Math.PI/2);
      part(torus,x,y,z,1,.684,aspect,white,0,tilt);
      part(torus,x,y+.031,z,1,.472,aspect,col,0,tilt);
      part(torus,x,y-.03,z,1,.403,aspect,cyan,0,tilt);
    }
    if(B){
      posts(0,top,-.137,1.331,.563,h);
      orbit(0,Y,-.137,.78,.827,0,pv);
      orbit(0,Y+.154,-.137,.557,.843,0,aqua,.045);
      for(const s of sides)line(s*.759,Y,s*.556,Y+.157,-.137,.037,white);
    }else if(C){
      for(const s of sides){
        posts(s*.423,top,-.114,.512,.522,h);
        orbit(s*.423,Y,-.114,.361,1.338,0,pv,.057);
      }
      block(0,Y,-.114,.219,.069,.089,gold);
    }else if(D){
      const tilt=.255;
      for(const s of sides)for(const q of sides)block(s*.663,top,-.154+q*.26,.04,h+s*.663*Math.tan(tilt),.04,ink);
      orbit(0,Y,-.154,.764,.761,tilt,pv,.102);
    }else{
      for(const s of sides)for(const q of sides)block(s*.637,top,-.133+q*.274,.035,h-.144,.035,ink);
      for(const s of sides)orbit(0,Y,-.133,.758,.745,s*.237,s>0?pv:0x10cbe8,.058);
      for(const q of sides)block(0,top,-.133+q*.556,.03,h,.034,white);
    }
  }

  slab(0,0,0,1.967,base,1.967,0xead3ae);
  const draw={
    'solar-terrace':p?solarVariant:solarTerrace,
    panorama:p?panoramaVariant:panorama,
    garden:p?gardenVariant:garden,
    skybridge:p?skybridgeVariant:skybridge,
    ring:p?ringVariant:ringHouse
  };
  draw[id]();
  entry();
  if(p)porch();
  if(!high)electricCar();
  return finish();
}
return {designs,byId,floors,geometry,patterns,drawPattern,resolve};
})();
