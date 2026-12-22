// Fixed save keys. The order is the card / preview atlas order, not the saved value.
const TownHouses=(()=>{
'use strict';
const designs=[
  {id:'red-roof',name:'赤屋根の家',  wall:0xffe0af,roof:0xd83916,trim:0xfff0cb,door:0x92411a,flower:0xf6435b},
  {id:'coast',name:'海風の家',       wall:0x79b6d8,roof:0x173769,trim:0xfffbef,door:0xffaf08,flower:0x6ba8ff},
  {id:'brick',name:'レンガの家',     wall:0xaf3920,roof:0x3a3a4d,trim:0xffe4c2,door:0x086539,flower:0xf12b22},
  {id:'log',name:'森のログハウス',   wall:0xba5c1b,roof:0x17613a,trim:0xe59532,door:0x8b4114,flower:0xff8e17},
  {id:'japanese',name:'和モダンの家',wall:0xf5dfb9,roof:0x28293b,trim:0x59321b,door:0xbd7328,flower:0xf05c36},
  {id:'south',name:'南欧の家',       wall:0xffcb88,roof:0xf36022,trim:0xffedc6,door:0x11786e,flower:0xf02f83},
  {id:'nordic',name:'北欧の家',      wall:0xb32417,roof:0x42414b,trim:0xfff8dc,door:0xeb992c,flower:0xb88bee},
  {id:'stone',name:'石造りの家',     wall:0xeec992,roof:0x263c5a,trim:0xffebbf,door:0x995b99,flower:0xa962e3},
  {id:'shed',name:'片流れの家',       wall:0xb86727,roof:0x20232b,trim:0x28262b,door:0xe68a2e,flower:0xe65424},
  {id:'garden',name:'屋上庭園の家',  wall:0xfff6da,roof:0x589221,trim:0xfff9e8,door:0xc87523,flower:0xff6e95}
];
const byId=new Map(designs.map(d=>[d.id,d]));

// One merged, vertex-coloured mesh. Local +Z is the street, the plot is [-1,1]².
function geometry(design,level,parts){
  const {id,wall,roof,trim,door,flower}=design;
  const {block,part,cube,bush,tree,finish}=parts;
  const red=id==='red-roof',coast=id==='coast',brick=id==='brick',log=id==='log',
    japan=id==='japanese',south=id==='south',nord=id==='nordic',stone=id==='stone',
    shed=id==='shed',garden=id==='garden',modern=shed||garden;
  const base=.10,storey=.70,floors=[0,1,1,2,2,3][level],top=base+floors*storey;
  const garage=level>=4,terrace=level===5;
  const w=[0,1.02,1.50,1.42,1.62,1.62][level],depth=level===1 ? .89 : 1.10;
  const front=level===1 ? .24 : .32,cz=front-depth/2,rear=front-depth;
  const entry=level===1 ? (japan||south||nord||stone ? .207 : -.207) :
    level===2 ? 0 : level===3&&(red||japan||south||nord) ? .36 : -.39;
  const oak=0x954819,timber=0x542c16,stonePath=0xf4d5a0,ink=0x26222a,gold=0xffbf23;
  const glass=japan ? 0xffb144 : modern ? 0x176276 : 0x246f9e;
  const frame=red||log||japan ? timber : modern ? ink : trim;
  const paver=new THREE.CylinderGeometry(.5,.5,1,10);
  const disk=new THREE.CircleGeometry(.5,12);
  function shade(c,n){
    const scale=v=>Math.min(255,Math.round(v*n));
    return scale(c>>16)<<16 | scale((c>>8)&255)<<8 | scale(c&255);
  }
  const darkRoof=shade(roof,.54),lightRoof=shade(roof,1.28),siding=shade(wall,.69);
  function flowers(x,y,z,width){
    const size=Math.min(width*.42,.161);
    for(const side of [-1,0,1]){
      const px=x+side*width*.314;
      bush(px,y,z,size,side ? 0x45811b : 0x519927);
      bush(px,y+size*.52,z+.017,Math.min(.104,size*.82),side ? flower : 0xfff2cb);
    }
  }
  function pole(x,y,z,h,c=trim){block(x,y,z,.038,h,.038,c)}
  function arch(x,y,z,width,h,c){
    const radius=width/2;
    part(disk,x,y+h-radius,z+.01,width,width,1,c);
    block(x,y,z,width,h-radius,.019,c);
  }
  // A small custom face for roof ends, hips and skewed gables.
  function face(points,c){
    const shape=new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
    shape.setIndex(points.length===4 ? [0,1,2,0,2,3] : [0,1,2]);
    shape.computeVertexNormals();
    part(shape,0,0,0,1,1,1,c);
  }
  function pane(x,y,z,width,h,shutters=false){
    block(x,y,z,width,h,.038,frame);
    block(x,y+.031,z+.025,width-.055,h-.062,.022,glass);
    if(modern){
      if(width>.48)block(x,y+.02,z+.042,.023,h-.04,.012,ink);
      block(x,y+h-.06,z+.039,width-.06,.021,.01,0x68b8c9);
    }else{
      block(x,y+.012,z+.042,.022,h-.024,.014,frame);
      block(x,y+.53*h,z+.042,width-.03,.02,.015,frame);
      block(x,y-.015,z+.028,width+.055,.036,.079,trim);
      if(shutters)for(const side of [-1,1]){
        block(x+side*(width/2+.048),y,z,.08,h,.051,stone ? 0x64835b : door);
      }
    }
  }
  function entrance(){
    const x=entry,y=base+.054;
    block(x,base,front+.088,.415,.063,.27,stonePath);
    const outer=japan||log||modern ? timber : trim;
    if(red||south||brick||stone){
      arch(x,y,front+.026,.362,.568,outer);
      arch(x,y,front+.047,.277,.514,door);
    }else{
      block(x,y,front+.02,.348,.542,.066,outer);
      block(x,y,front+.057,.273,.498,.031,door);
    }
    if(japan){
      for(let k=-3;k<=3;k++)block(x+.037*k,y,front+.08,.012,.49,.012,timber);
      block(x,y+.31,front+.082,.27,.019,.014,timber);
    }else{
      if(level>1&&!modern)block(x,y+.301,front+.079,.164,.086,.018,brick ? gold : glass);
      block(x+.092,y+.20,front+.085,.031,.046,.028,gold);
    }
    const lamp=x+(x>0 ? -.22 : .22);
    if(level>1||modern){
      block(lamp,y+.307,front+.052,.069,.158,.073,ink);
      block(lamp,y+.334,front+.07,.066,.097,.062,0xffd34c);
    }
  }
  function balcony(x,y,width){
    const rail=modern ? ink : brick||stone||south ? 0x412b22 : trim;
    block(x,y,front+.12,width,.055,.33,log||japan ? oak : trim);
    if(modern)block(x,y+.054,front+.262,width,.146,.019,0x72bbca);
    for(let k=-3;k<=3;k++)pole(x+k*width*.15,y+.041,front+.27,.174,rail);
    block(x,y+.207,front+.27,width,.03,.041,rail);
    for(const s of [-1,1])block(x+s*(width/2-.018),y+.207,front+.13,.035,.03,.30,rail);
    flowers(x,y+.064,front+.315,width*.62);
  }
  function wallFloor(row){
    const y=base+row*storey;
    if(garden){
      // Rounded, white stucco corners and wraparound glass.
      const round=new THREE.Shape(),a=w/2,b=depth/2,r=.125;
      round.moveTo(-a+r,-b);round.lineTo(a-r,-b);round.quadraticCurveTo(a,-b,a,-b+r);
      round.lineTo(a,b-r);round.quadraticCurveTo(a,b,a-r,b);round.lineTo(-a+r,b);
      round.quadraticCurveTo(-a,b,-a,b-r);round.lineTo(-a,-b+r);round.quadraticCurveTo(-a,-b,-a+r,-b);
      const shell=new THREE.ExtrudeGeometry(round,{depth:1,bevelEnabled:false,curveSegments:3}).rotateX(-Math.PI/2);
      part(shell,0,y,cz,1,storey,1,wall);
      part(shell,0,y+storey-.047,cz,1.06,.074,1.08,trim);
    }else block(0,y,cz,w,storey,depth,wall);
    if(log||coast||brick||stone||shed){
      const rows=log ? 6 : brick ? 8 : 5;
      for(let k=0;k<rows;k++){
        const yy=y+storey*k/rows;
        if(log){
          // Projecting log ends and deep seams.
          block(0,yy,cz,w+.069,.092,depth+.035,k%2 ? wall : 0xd78028);
          for(const side of [-1,1])part(disk,side*(w/2-.028),yy+.048,front+.04,.101,.101,1,trim);
        }else block(0,yy+.008,cz,w+.009,.012,depth+.012,brick ? 0xd88957 : siding);
        if(brick||stone)for(const side of [-1,1])
          block(side*(w/2-.032),yy,front,.091+(k%2)*.041,storey/rows-.008,.061,trim);
      }
    }
    if(nord||japan||coast)for(const side of [-1,1])block(side*(w/2-.021),y,cz,.048,storey,depth+.041,trim);
    if(nord)for(let k=-4;k<=4;k++)block(w*k*.10,y,front,.013,storey,.014,0x8a2017);
    if(japan||log)block(0,y+storey-.062,cz,w+.104,.066,depth+.118,trim);
    if(shed)block(-w*.357,y,front,.28*w,storey,.04,trim);
    // Windows and trim on the sides and back are visible when rotating the map.
    for(const s of [-1,1]){
      const z=cz+(japan ? .12 : 0),ww=modern ? .63 : .43;
      block(s*w/2,y+.185,z,.038,.368,ww,frame);
      block(s*(w/2+.021),y+.21,z,.024,.318,ww-.051,glass);
      block(s*(w/2+.035),y+.199,z,.015,.341,.023,frame);
      block(s*w*.232,y+.19,rear,.34,.345,.033,frame);
      block(s*w*.232,y+.216,rear-.02,.277,.293,.02,glass);
    }
  }
  function solar(x,y,z,width,length,rx,rz){
    // Offset the grid along the slope so even the thin seams stay above the roof.
    const a=new THREE.Euler(rx,0,rz);
    function surface(u,v,high,w,d,c){
      const p=new THREE.Vector3(u,high,v).applyEuler(a);
      part(cube,x+p.x,y+p.y,z+p.z,w,.025,d,c,rx,rz);
    }
    surface(0,0,0,width,length,0xd1dce7);
    for(const i of [-1,0,1])for(const j of [-1,1])
      surface(width*i/3,length*j/4,.02,width/3-.022,length/2-.023,0x173977);
  }
  function gable(x,y,z,width,d,rise,c,panels=false){
    const a=width/2,angle=Math.atan2(rise,a),span=a+.075;
    for(const side of [-1,1]){
      const end=z+side*d/2;
      face([[x-side*a,y,end],[x+side*a,y,end],[x,y+rise,end]],c);
      const rz=-side*angle;
      function board(t,off,zz,length,h,depth,color){
        part(cube,x+side*t,y+rise-t*rise/a+off,zz,length,h,depth,color,0,rz);
      }
      board(span/2,.025,z,span/Math.cos(angle)+.027,.089,d+.146,roof);
      board(span/2,.018,z+d/2+.082,span/Math.cos(angle)+.015,.067,.035,log ? trim : frame);
      for(let j=1;j<=(red||south ? 4 : 2);j++){
        board(span*j/(red||south ? 4 : 2),.075,z,.023,.023,d+.16,lightRoof);
      }
      if(panels&&side===1)solar(x+a*.53,y+rise*.47+.116,z,a*.83,.79,0,rz);
    }
    block(x,y+rise+.024,z,.092,.074,d+.18,lightRoof);
    if(log||coast||nord){
      block(x,y,z+d/2+.013,.045,rise,.04,trim);
      block(x,y+.028,z+d/2+.012,width*.93,.045,.038,trim);
    }
  }
  // Hipped, tiled and mansard roofs use different ridge lengths and eaves.
  function hip(x,y,z,width,d,rise,panels=false){
    const a=width/2+.08,b=d/2+.075,u=stone ? a*.80 : Math.max(.035,a-b),v=stone ? b*.62 : .022;
    for(const s of [-1,1]){
      face([[x-s*a,y,z+s*b],[x+s*a,y,z+s*b],[x+s*u,y+rise,z+s*v],[x-s*u,y+rise,z+s*v]],roof);
      face([[x+s*a,y,z+s*b],[x+s*a,y,z-s*b],[x+s*u,y+rise,z-s*v],[x+s*u,y+rise,z+s*v]],roof);
    }
    block(x,y-.05,z,a*2,.052,b*2,darkRoof);
    block(x,y+rise-.012,z,u*2+(japan ? .22 : .05),.052,v*2+.045,lightRoof);
    for(let k=1;k<=4;k++){
      const t=k/5,ax=a+(u-a)*t,bz=b+(v-b)*t;
      for(const s of [-1,1]){
        block(x,y+rise*t,z+s*bz,ax*2,.018,.023,lightRoof);
        block(x+s*ax,y+rise*t,z,.021,.018,bz*2,lightRoof);
      }
    }
    if(japan)for(const s of [-1,1])block(x+s*(u+.062),y+rise-.018,z,.076,.108,.114,roof);
    if(panels){
      const slope=Math.atan2(rise,b-v);
      if(stone)solar(x+.18,y+rise+.052,z,.77,.52,0,0);
      else solar(x+.065,y+rise*.40+.047,z+v+(b-v)*.60,.79,.437,slope,0);
    }
  }
  function sideGable(x,y,z,width,d,rise,panels){
    const a=d/2,angle=Math.atan2(rise,a),span=a+.082;
    for(const s of [-1,1]){
      const end=x+s*width/2;
      face([[end,y,z+s*a],[end,y,z-s*a],[end,y+rise,z]],wall);
      part(cube,x,y+rise*(1-span/(2*a))+.026,z+s*span/2,width+.143,.09,span/Math.cos(angle)+.045,roof,s*angle);
      for(let k=1;k<=4;k++)block(x,y+rise*(1-k/4)+.08,z+s*a*k/4,width+.148,.023,.032,lightRoof);
    }
    block(x,y+rise+.04,z,width+.166,.063,.068,lightRoof);
    if(panels)solar(.335,y+rise*.61+.113,z+a*.39,.72,.407,angle,0);
  }
  function dormer(x,z,width){
    block(x,top-.052,z,width,.278,.35,trim);
    pane(x,top-.024,z+.177,width-.054,.217);
    gable(x,top+.226,z,width,.35,.141,trim);
  }
  function roofGarden(x,y,width){
    block(x,y,cz,width,.073,depth+.08,trim);
    block(x,y+.073,cz,width-.066,.032,depth-.018,0x78a62c);
    const floor=y+.105;
    flowers(x,floor,front-.054,width*.70);
    tree(x+width*.291,floor,cz-.221,terrace ? .61 : .352);
    if(!terrace){
      flowers(x-width*.249,floor,cz-.19,width*.36);
      if(level===4)solar(x-.184,floor+.127,cz,.738,.524,.31,0);
      if(level!==3)return;
    }
    const arbor=x-width*.133;
    for(const a of [-1,1])for(const b of [-1,1])pole(arbor+a*.223,floor,cz+b*.19,.383,oak);
    for(let j=-3;j<=3;j++)block(arbor+j*.086,floor+.38,cz,.056,.052,.52,0xcd7936);
    for(const a of [-1,1]){
      block(arbor+a*.128,floor,cz+.05,.141,.092,.181,stonePath);
      block(arbor+a*.128,floor+.092,cz-.023,.141,.131,.041,stonePath);
    }
    block(x,floor+.107,front+.006,width,.032,.033,trim);
    for(const a of [-1,1])pole(x+a*width*.45,floor,front+.006,.125);
  }
  function buildRoof(){
    const width=terrace ? .802 : w,x=terrace ? -.405 : 0;
    const y=top;
    if(garden){roofGarden(0,y,w+.09);return;}
    if(shed){
      const rise=width*.337,a=width/2,angle=Math.atan(.337);
      for(const s of [-1,1]){
        const z=cz+s*depth/2;
        face([[x-s*a,y,z],[x+s*a,y,z],[x-a,y+rise,z]],wall);
      }
      block(x-a,y,cz,.044,rise,depth,trim);
      part(cube,x,y+rise/2+.035,cz,(width+.14)/Math.cos(angle),.102,depth+.174,roof,0,-angle);
      for(let j=0;j<=4;j++)block(x+(j/4-.5)*width,y+rise*(1-j/4)+.096,cz,.017,.024,depth+.175,lightRoof);
      if(level===4)solar(0,y+rise/2+.129,cz,1.16,.777,0,-angle);
    }else if(brick||japan||south||stone){
      hip(x,y,cz,width,depth,stone ? .345 : japan ? .27 : .34,level===4);
      if(stone&&level>=3){
        dormer(x-.139,front-.083,.255);
        if(level===3)dormer(.368,front-.083,.255);
      }
      if(japan&&level===3)hip(0,base+storey-.015,cz,w+.083,depth+.16,.117);
    }else if(coast&&!terrace){
      sideGable(x,y,cz,width,depth,.36,level===4);
      if(level>=3){
        dormer(-.35,front-.043,.389);
        if(!garage)dormer(.35,front-.043,.389);
      }
    }else{
      const rise=width*(nord ? .477 : log ? .38 : .332);
      gable(x,y,cz,width,depth,rise,wall,level===4);
      if(red&&level>=3){
        part(disk,x,top+rise*.384,front+.035,.188,.188,1,trim);
        part(disk,x,top+rise*.384,front+.042,.126,.126,1,glass);
      }
    }
    if(terrace)roofGarden(.455,top,.841);
    if((red||brick||nord||log||coast)&&level>=2&&!terrace){
      const cx=log||coast ? w*.365 : -w*.365;
      block(cx,top-.032,cz-.242,.178,.49,.188,brick ? wall : stonePath);
      block(cx,top+.453,cz-.242,.21,.058,.221,roof);
    }
  }
  function frontWall(){
    entrance();
    if(garage){
      const wood=log||japan||modern,paint=wood ? oak : south||level===5&&(stone||brick) ? door : trim;
      block(.364,base,front+.016,.786,.645,.078,frame);
      for(let j=0;j<6;j++)block(.364,base+.013+.096*j,front+.061,.699,.09,.025,paint);
      for(const k of [-1,0,1])block(.364+k*.191,base+.473,front+.076,.163,.091,.025,modern ? timber : glass);
      block(.364,base+.601,front+.088,.819,.032,.12,trim);
      if(terrace){
        for(const s of [-1,1])block(.364+s*.148,base+.108,front+.079,.218,.319,.013,shade(paint,.8));
      }
      block(.365,base,.675,.737,.018,.64,0xd2b996);
    }else{
      const windows=level===2 ? [-.467,.467] : [-entry];
      for(const x of windows){
        const width=level===1 ? (south||stone ? .238 : .303) : level===2 ? .364 : .511;
        pane(x,base+.212,front+.021,width,level===3 ? .398 : .319,(south||stone)&&level>1);
        if(level>1&&!modern)flowers(x,base+.137,front+.098,width);
      }
      if(level===2){
        block(0,base,front+.173,.729,.059,.4,oak);
        for(const s of [-1,1])pole(s*.318,base,front+.298,.681);
        if(modern||stone||south)block(0,base+.665,front+.157,.861,.076,.427,modern ? door : trim);
        else gable(0,base+.658,front+.132,.678,.389,.208,wall);
      }
    }
    for(let row=1;row<floors;row++){
      const y=base+storey*row,bay=brick&&level===3;
      if(nord||modern||log||japan){
        pane(0,y+.112,front+.016,w-.308,.487);
        if(japan||shed)for(let k=0;k<5;k++)block(-w*.39+.05*k,y+.018,front+.087,.022,.649,.044,japan ? oak : trim);
        if(level>=4||!nord)balcony(shed ? .122 : 0,y+.006,w*(shed ? .68 : .84));
      }else{
        for(const s of [-1,1]){
          const x=s*w*.241,z=front+(bay&&s>0 ? .135 : .01);
          if(bay&&s>0){
            block(x,base,front+.058,.555,storey*2,.129,wall);
            block(x,base+storey-.05,front+.07,.59,.059,.236,trim);
            pane(x,base+.196,z,.446,.382);
          }
          pane(x,y+.118,z,w*.329,.406,south&&level===3);
          if(level===3&&!(bay&&s>0))flowers(x,y+.052,z+.076,.441);
        }
        if(garage||south)balcony(garage ? -.339 : 0,y+.018,garage ? .89 : 1.125);
      }
    }
  }
  function yard(){
    block(0,0,0,2,.073,2,0xd6b986);
    block(0,.073,0,1.953,.027,1.953,0x80b434);
    for(let k=-4;k<=4;k++)block(k*.22,.074,.974,.213,.04,.048,stonePath);
    const pathStart=level===2 ? .749 : front+.312;
    for(let k=0;k<(level===2 ? 2 : 3);k++){
      const z=pathStart+(.93-pathStart)*k/(level===2 ? 1 : 2);
      if(modern)block(entry,base,z,.31,.024,.102,stonePath);
      else part(paver,entry,base+.011,z,.299,.027,.126,stonePath);
    }
    if(level===1){
      for(const s of [-1,1])bush(s*.748,base,-.523,.21,0x538c1c);
      flowers(entry>0 ? -.541 : .541,base,.67,.291);
      return;
    }
    const side=garage ? -1 : 1;
    if(log){
      pole(side*.788,base,.51,.315,timber);
      const pine=new THREE.ConeGeometry(.5,1,7);
      for(let i=0;i<3;i++)part(pine,side*.788,base+.28+i*.167,.51,.4-i*.073,.402,.4-i*.073,i===1 ? 0x468a2d : 0x20572c);
    }else tree(side*.752,base,.499,japan ? .833 : .752,japan ? 0xe53d18 : 0x79aa22);
    flowers(side*.662,base,.738,.404);
    if(!garage){
      flowers(-side*.641,base,.627,.432);
      for(const s of [-1,1]){
        const len=.904-entry*s-.222;
        if(len<.195)continue;
        const x=entry+s*(len/2+.222),c=japan||modern||log ? oak : trim;
        block(x,base+.073,.874,len,.049,.035,c);
        for(let k=-2;k<=2;k++)pole(x+k*(len-.038)/4,base,.874,.168,c);
      }
      pole(entry-.212,base,.81,.231,timber);
      block(entry-.212,base+.189,.81,.118,.096,.104,red ? roof : door);
    }else{
      flowers(-.103,base,.622,.197);
    }
  }
  yard();
  for(let row=0;row<floors;row++)wallFloor(row);
  frontWall();
  buildRoof();
  return finish();
}
return {designs,byId,geometry};
})();
