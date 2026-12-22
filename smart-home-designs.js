// These IDs are saved on the anchor of a 3×3 future_home lot. No random subtypes.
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

// All models are assembled in a two-unit square with the street at +Z.
// The game scales it to the lot and caches one vertex-coloured mesh per style / level.
function geometry({id},level,{cube,ball,part,block,bush,tree,flowers,finish}){
  const count=floors[level],step=.48,base=.083,top=base+step*count;
  const white=0xf7faff,ice=0xc9e5ef,ink=0x102f46,glass=0x145476,deep=0x0d405f;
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
  slab(0,0,0,1.967,base,1.967,0xead3ae);
  if(id==='solar-terrace')solarTerrace();
  if(id==='panorama')panorama();
  if(id==='garden')garden();
  if(id==='skybridge')skybridge();
  if(id==='ring')ringHouse();
  entry();
  if(!high)electricCar();
  return finish();
}
return {designs,byId,floors,geometry};
})();
