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

// Letters are stable save keys within a family. Parts are shared across levels.
const patterns=['A','B','C','D','E'];
const styles={
  'red-roof':[
    ['白壁の三角屋根','gable','oculus shutters',0xfff7e6,0xe53415,0xffebc7,0xad5618,0xff8790],
    ['煙突のある家','gable','chimney shutters',0xffe1a5,0xe93f19,0xffefc7,0x65833b,0xffcb13],
    ['赤瓦とレンガの家','hip','brick bay',0xb84826,0xdf3715,0xffe6ba,0x07573b,0xe52d23],
    ['木の玄関と花壇の家','gable','timber arbor',0xffdda2,0xc93212,0x743b12,0xa75519,0xff6396],
    ['大窓とデッキの家','shed','deck glass',0xffeed0,0xe73714,0xfff6e2,0xc6772c,0xff7d99]
  ],
  coast:[
    ['ハチミツ色の扉','side','dormers',0x87c7e6,0x1a3e70,0xffffff,0xffb800,0x589ffa],
    ['船の丸窓','gable','oculus cross',0x3aabab,0x174875,0xffffff,0xfff0cf,0x60b4e9],
    ['珊瑚色の玄関','hip','arches shutters',0xfff7e6,0x569ccd,0xffedcc,0xff725a,0xff7aa0],
    ['潮風のベランダ','gable','awning cross',0x193861,0x112849,0xffffff,0xffedd1,0x68a6fd],
    ['ガラスの海辺の家','shed','glass deck',0xc7f7e9,0x24476b,0xf6fffa,0xda8831,0x7ca9ff]
  ],
  brick:[
    ['英国の出窓','hip','bay chimney',0xb34523,0x414454,0xffe6bd,0x09572e,0xea3428],
    ['淡いレンガと紺の扉','gable','shutters',0xf1d5ad,0x2d3442,0xfff3d9,0x162c48,0xffffff],
    ['工房の大窓','flat','loft',0xad4826,0x402d26,0x282326,0x2c201a,0xe2a139],
    ['階段状の破風','steps','bands',0xca5228,0x754130,0xffecc7,0x137774,0xffbe20],
    ['ツタのアーチ','gable','ivy chimney',0x844127,0x333241,0xffdda3,0xb46122,0xedffb8]
  ],
  log:[
    ['森の山小屋','gable','pine cross',0xc3681a,0x155e31,0xffb749,0x215637,0xff4821],
    ['白樺のロッジ','gable','birch',0xffd899,0x516782,0xfff5da,0x4e8aa3,0x408bea],
    ['石の煙突','gable','chimney logs',0x823610,0xb0441f,0xd67b2f,0x245436,0xffbd20],
    ['三角の大屋根','alpine','pine',0xb5611a,0x155532,0xe69a43,0x274830,0xfffabe],
    ['湖畔のデッキ','shed','deck glass',0xbd5b18,0x413c48,0xe29341,0x804015,0xc765ed]
  ],
  japanese:[
    ['格子戸と紅葉','hip','maple',0xffdfb1,0x31303e,0x663711,0xbd7029,0x7e95de],
    ['白壁の町家','gable','noren timber',0xffefda,0x353239,0x502813,0xb76a22,0xffacc5],
    ['黒杉の家','reverse','slats bamboo',0x292324,0x24242e,0x5e361a,0xd89245,0xfe7a9a],
    ['円窓と石庭','gable','moon gravel',0xf3d49e,0x34323f,0x623519,0xbd7529,0xfd778f],
    ['縁側のある家','hip','deck broad',0xf2be72,0x39333a,0x753a1a,0xc17326,0x709de8]
  ],
  south:[
    ['ブーゲンビリアの家','gable','vine shutters',0xffcb8f,0xf35923,0xffebc8,0x137d82,0xfa168c],
    ['白壁と青い扉','flat','shutters vine',0xfffbef,0xfff0e2,0xfff9ed,0x135eb0,0xec208c],
    ['トスカーナの石壁','hip','stone shutters pine',0xe3a762,0xe24b18,0xffcf8e,0x82431c,0xff381b],
    ['レモンの木','gable','lemon',0xffcf59,0xf86522,0xfff3df,0xffe7b8,0x9873f0],
    ['アーチの回廊','hip','arches',0xff9476,0xec5317,0xffedbe,0x995521,0xffecbb]
  ],
  nordic:[
    ['赤い板壁の家','gable','loftGlass',0xb22415,0x373746,0xfff9ee,0xed9a33,0xb264e1],
    ['雪色の木の家','gable','birch',0xfff9e9,0x7a93ab,0xffffff,0x8faec8,0x76a1ff],
    ['黒い森の家','gable','loftGlass deck',0x25222a,0x20202b,0x373238,0xffac43,0xfffdbd],
    ['からし色の家','gable','porch',0xe49619,0x606170,0xfff8e6,0xb52114,0xffdd17],
    ['ミントの家','shed','deck glass',0x89aa7d,0xa6b2bf,0xffedd4,0xce7735,0xbd7dd3]
  ],
  stone:[
    ['ラベンダーの玄関','mansard','dormers',0xf4d6a2,0x394763,0xffedc9,0xa562a8,0xa951e7],
    ['灰石のコテージ','gable','chimney vine',0x958475,0x484852,0xf0ddbe,0xb92718,0xe64868],
    ['砂岩のアーチ','hip','olive',0xe6af67,0x924225,0xffdfac,0x9b561b,0xad71e5],
    ['白石の柱廊','hip','columns',0xffebca,0x38455e,0xfff6e1,0x283e62,0x91acfc],
    ['丸い塔の家','gable','turret vine',0xc9a777,0x393d59,0xffe5b7,0x47652b,0xbf79ef]
  ],
  shed:[
    ['炭色と木の家','shed','glass slats',0xb86727,0x262833,0x242329,0xdb852e,0xff7881],
    ['白いひさし','reverse','glass',0xfff8e5,0xf2ece4,0xfffffa,0xbf6927,0xb58bf2],
    ['銅板屋根の家','shed','slats maple',0xd5ae81,0xc4522d,0x59321a,0x9f541b,0xfff2d4],
    ['森のガラス窓','shed','glass',0x66341b,0x1e573a,0x2d241f,0x9d5a1e,0x749cff],
    ['重なる屋根','split','slats',0xe4af66,0x636576,0xfff1d4,0xffc308,0xffdf1b]
  ],
  garden:[
    ['白い空中庭園','garden','maple',0xfff5e4,0x519224,0xfff8ef,0xcf6a13,0xff8794],
    ['屋上の花畑','garden','bloom arches',0xff9b84,0x568934,0xffe5c8,0xab5416,0xff447d],
    ['屋根の上の森','garden','grove slats',0x302e2d,0x2a5d18,0x292828,0xbc6c25,0xfaba46],
    ['菜園のある家','garden','farm',0xefbb7c,0x69a423,0xffdfb5,0x175137,0xfffaf2],
    ['曲線のテラス','garden','palm',0xfff8de,0x68b530,0xffffff,0xcd7828,0xffd61e]
  ]
};
function drawPattern(){return patterns[Math.floor(Math.random()*patterns.length)]}
function resolve(design,pattern){
  const row=styles[design.id][patterns.indexOf(pattern)];
  if(!row)return design; // Unmodified pre-pattern geometry for existing homes.
  const [label,shape,features,wall,roof,trim,door,flower]=row;
  return {id:design.id,name:design.name,pattern,label,shape,features:features.split(' '),wall,roof,trim,door,flower};
}

// One merged, vertex-coloured mesh. Local +Z is the street, the plot is [-1,1]².
function geometry(family,level,parts,pattern){
  const design=resolve(family,pattern);
  const shape=design.shape,has=key=>design.features?.includes(key);
  const {id,wall,roof,trim,door,flower}=design;
  const {block,part,cube,bush,tree,finish,windowGlass,lampLight}=parts;
  const red=id==='red-roof',coast=id==='coast',brick=id==='brick',log=id==='log',
    japan=id==='japanese',south=id==='south',nord=id==='nordic',stone=id==='stone',
    shed=id==='shed',garden=id==='garden',modern=shed||garden||has('glass');
  const base=.10,storey=.70,floors=[0,1,1,2,2,3][level],top=base+floors*storey;
  const garage=level>=4,terrace=level===5;
  const w=[0,1.02,1.50,1.42,1.62,1.62][level],depth=level===1 ? .89 : 1.10;
  const front=level===1 ? .24 : .32,cz=front-depth/2,rear=front-depth;
  const entry=level===1 ? (japan||south||nord||stone ? .207 : -.207) :
    level===2 ? 0 : level===3&&(red||japan||south||nord) ? .36 : -.39;
  const oak=0x954819,timber=0x542c16,stonePath=0xf4d5a0,ink=0x26222a,gold=0xffbf23;
  const glass=windowGlass(japan||shape&&nord ? 0xffb144 : modern ? (shape?0x298098:0x176276) : 0x246f9e);
  const frame=red||log||japan ? timber : modern ? ink : trim;
  const mansard=shape?shape==='mansard':stone;
  const masonry=brick||stone||has('brick')||has('stone');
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
    const surface=new THREE.BufferGeometry();
    surface.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
    surface.setIndex(points.length===4 ? [0,1,2,0,2,3] : [0,1,2]);
    surface.computeVertexNormals();
    part(surface,0,0,0,1,1,1,c);
  }
  function pane(x,y,z,width,h,shutters=false){
    if(has('moon')&&y<base+storey&&z>front){
      const r=Math.min(.446,width+.066);
      part(disk,x,y+.16,z+.03,r,r,1,timber);
      part(disk,x,y+.16,z+.04,r*.87,r*.87,1,glass);
      for(let j=-1;j<=1;j++){
        const span=r*(j ? .65:.84);
        block(x+j*r*.21,y+.16-span/2,z+.052,.016,span,.015,frame);
        block(x,y+.15+j*r*.21,z+.052,span,.016,.015,frame);
      }
      return;
    }
    if(has('loft')){
      arch(x,y,z+.028,width,h+.05,ink);
      arch(x,y+.024,z+.045,width-.066,h-.01,glass);
      for(const s of [-1,1])block(x+s*width*.146,y+.02,z+.061,.018,h-.043,.015,ink);
      block(x,y+h*.55,z+.061,width,.021,.017,ink);
      return;
    }
    block(x,y,z,width,h,.038,frame);
    block(x,y+.031,z+.025,width-.055,h-.062,.022,glass);
    if(modern){
      if(width>.48)block(x,y+.02,z+.042,.023,h-.04,.012,ink);
      block(x,y+h-.06,z+.039,width-.06,.021,.01,0x68b8c9);
    }else{
      block(x,y+.012,z+.042,.022,h-.024,.014,frame);
      block(x,y+.53*h,z+.042,width-.03,.02,.015,frame);
      block(x,y-.015,z+.028,width+.055,.036,.079,trim);
      if(shutters||has('shutters')&&level>1&&width<.48)for(const side of [-1,1]){
        block(x+side*(width/2+.048),y,z,.08,h,.051,stone ? 0x64835b : door);
      }
    }
  }
  function entrance(){
    const x=entry,y=base+.054;
    block(x,base,front+.088,.415,.063,.27,stonePath);
    const outer=japan||log||modern ? timber : trim;
    if((red||south||brick||stone||has('arches'))&&!modern&&!has('arbor')&&!has('columns')){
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
      block(lamp,y+.334,front+.07,.066,.097,.062,lampLight(0xffd34c));
    }
  }
  function balcony(x,y,width){
    const rail=modern ? ink : brick||stone||south ? 0x412b22 : trim;
    block(x,y,front+.12,width,.055,.33,log||japan ? oak : trim);
    if(modern)block(x,y+.054,front+.262,width,.146,.019,0x72bbca);
    for(let k=-3;k<=3;k++)pole(x+k*width*.15,y+.041,front+.27,.174,rail);
    block(x,y+.207,front+.27,width,.03,.041,rail);
    for(const s of [-1,1])block(x+s*(width/2-.018),y+.207,front+.13,.035,.03,.30,rail);
    if(has('cross'))for(const s of [-1,1])for(const d of [-1,1])
      part(cube,x+s*width*.24,y+.126,front+.301,Math.hypot(width*.45,.16),.025,.022,trim,0,d*Math.atan2(.16,width*.45));
    flowers(x,y+.064,front+.315,width*.62);
  }
  function wallFloor(row){
    const y=base+row*storey;
    if(garden){
      // Rounded, white stucco corners and wraparound glass.
      const round=new THREE.Shape(),a=w/2,b=depth/2,r=has('palm') ? .238:.125;
      round.moveTo(-a+r,-b);round.lineTo(a-r,-b);round.quadraticCurveTo(a,-b,a,-b+r);
      round.lineTo(a,b-r);round.quadraticCurveTo(a,b,a-r,b);round.lineTo(-a+r,b);
      round.quadraticCurveTo(-a,b,-a,b-r);round.lineTo(-a,-b+r);round.quadraticCurveTo(-a,-b,-a+r,-b);
      const shell=new THREE.ExtrudeGeometry(round,{depth:1,bevelEnabled:false,curveSegments:3}).rotateX(-Math.PI/2);
      part(shell,0,y,cz,1,storey,1,wall);
      part(shell,0,y+storey-.047,cz,1.06,.074,1.08,trim);
    }else block(0,y,cz,w,storey,depth,wall);
    if(log||coast||masonry||shed){
      const rows=log ? 6 : brick ? 8 : 5;
      for(let k=0;k<rows;k++){
        const yy=y+storey*k/rows;
        if(log){
          // Projecting log ends and deep seams.
          block(0,yy,cz,w+.069,.092,depth+.035,k%2 ? wall : shape ? shade(wall,1.18) : 0xd78028);
          for(const side of [-1,1])part(disk,side*(w/2-.028),yy+.048,front+.04,.101,.101,1,trim);
        }else block(0,yy+.008,cz,w+.009,.012,depth+.012,shape&&masonry ? shade(wall,.77) : brick ? 0xd88957 : siding);
        if(shape&&masonry){
          for(let j=-2;j<2;j++)block((j+.25+.5*(k%2))*w/4,yy+.005,front+.007,.009,storey/rows,.009,siding);
          if(has('bands')&&k%3===0)block(0,yy,cz,w+.012,.028,depth+.018,trim);
        }
        if(masonry)for(const side of [-1,1])
          block(side*(w/2-.032),yy,front,.091+(k%2)*.041,storey/rows-.008,.061,trim);
      }
    }
    if(nord||japan||coast)for(const side of [-1,1])block(side*(w/2-.021),y,cz,.048,storey,depth+.041,trim);
    if(nord)for(let k=-4;k<=4;k++)block(w*k*.10,y,front,.013,storey,.014,shape?siding:0x8a2017);
    if(japan||log)block(0,y+storey-.062,cz,w+.104,.066,depth+.118,trim);
    if(shed&&(!shape||has('slats')))block(-w*.357,y,front,.28*w,storey,.04,trim);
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
    const a=width/2+.08,b=d/2+.075,u=mansard ? a*.80 : Math.max(.035,a-b),v=mansard ? b*.62 : .022;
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
      if(mansard)solar(x+.18,y+rise+.052,z,.77,.52,0,0);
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
    if(garden&&shape&&!has('maple')){
      plantRoof(x,floor,width);
      if(terrace&&!has('palm')){
        for(const side of [-1,1])pole(x+width*.32+side*.154,floor,cz-.31,.39,oak);
        for(let k=-2;k<=2;k++)block(x+width*.32+k*.082,floor+.39,cz-.24,.061,.049,.34,0xcf7836);
      }
      return;
    }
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
  function slopeRoof(x,width,direction,panels){
    const a=width/2,rise=width*.337,angle=Math.atan(.337)*direction;
    for(const s of [-1,1]){
      const z=cz+s*depth/2;
      face([[x-s*a,top,z],[x+s*a,top,z],[x-direction*a,top+rise,z]],wall);
    }
    block(x-direction*a,top,cz,.044,rise,depth,trim);
    if(has('glass')){
      const high=x-direction*a*.88,low=x+direction*a*.67;
      const p=[high,top+.025,front+.023],q=[low,top+.025,front+.023];
      face([direction>0?p:q,direction>0?q:p,[high,top+rise*.87,front+.023]],glass);
      block(x-direction*a*.44,top,front+.033,.024,rise*.69,.025,ink);
    }
    part(cube,x,top+rise/2+.035,cz,(width+.14)/Math.cos(angle),.102,depth+.174,roof,0,-angle);
    for(let j=0;j<=4;j++)block(x+(j/4-.5)*width,top+rise*(direction===1?1-j/4:j/4)+.096,cz,.017,.024,depth+.175,lightRoof);
    if(panels)solar(x,top+rise/2+.129,cz,1.16,.777,0,-angle);
    if(shape==='split'){
      const xx=x-width*.22;
      part(cube,xx,top+rise*.31,front+.075,width*.61,.077,.23,roof,0,-angle);
      block(xx,top-.105,front+.07,width*.54,.155,.126,trim);
    }
  }
  function patternRoof(x,width){
    const panels=level===4;
    if(shape==='garden'){roofGarden(0,top,w+.09);return;}
    if(shape==='flat'||shape==='steps'){
      block(x,top,cz,width+.075,.085,depth+.075,roof);
      for(const s of [-1,1]){
        block(x,top+.08,cz+s*depth/2,width+.069,.084,.06,wall);
        block(x+s*width/2,top+.08,cz,.061,.084,depth,wall);
      }
      if(shape==='steps'){
        for(let j=0;j<4;j++){
          const size=width*(.78-j*.19);
          block(x,top+.15+j*.11,front,size,.113,.099,wall);
          block(x,top+.24+j*.11,front,size+.047,.028,.119,trim);
        }
        part(disk,x,top+.31,front+.062,.14,.14,1,trim);
        part(disk,x,top+.31,front+.066,.092,.092,1,glass);
      }
      if(panels)solar(.18,top+.243,cz-.1,.88,.56,.3,0);
    }else if(['shed','reverse','split'].includes(shape)){
      slopeRoof(x,width,shape==='reverse'?-1:1,panels);
    }else if(shape==='hip'||shape==='mansard'){
      hip(x,top,cz,width,depth,shape==='mansard' ? .345:japan ? .25:.34,panels);
      if(has('dormers')&&level>=3){
        if(!terrace)dormer(.36,front-.083,.255);
        dormer(terrace?x:-.36,front-.083,.255);
      }
    }else if(shape==='side'&&!terrace){
      sideGable(x,top,cz,width,depth,.36,panels);
      if(level>=3){
        dormer(-.35,front-.043,.389);
        if(!garage)dormer(.35,front-.043,.389);
      }
    }else{
      const alpine=shape==='alpine';
      const rise=width*(alpine ? .61:nord ? .477:log ? .38:.345);
      gable(x,top,cz,width,depth,rise,wall,panels);
      if(alpine){
        // Continue the steep verge down each side of the timber facade.
        for(const s of [-1,1]){
          const drop=level===1 ? .51:.60;
          part(cube,x+s*(width*.5-.04),top-drop*.45,front+.104,.087,drop+.19,.1,roof,0,-s*.22);
        }
      }
      if(has('oculus')){
        const y=top+rise*.42,r=Math.min(.225,rise*.61);
        part(disk,x,y,front+.041,r,r,1,trim);
        part(disk,x,y,front+.052,r*.77,r*.77,1,glass);
        for(const vertical of [true,false])block(x,y-(vertical?r*.39:.009),front+.061,vertical ? .018:r*.76,vertical?r*.78:.018,.018,trim);
      }else if(has('loftGlass')||alpine){
        face([[x-width*.36,top+.047,front+.04],[x+width*.36,top+.047,front+.04],[x,top+rise*.86,front+.04]],glass);
        block(x,top,front+.048,.036,rise*.86,.046,trim);
      }
    }
    if(terrace)roofGarden(.455,top,.841);
    if(has('chimney')||(level>1&&!terrace&&(has('bay')||has('dormers')&&coast||nord&&shape==='gable'))){
      const cx=x+width*(log&&!terrace ? .33:-.34),z=cz-.18;
      const c=brick?wall:log||stone?0x998675:stonePath;
      block(cx,top-.05,z,.194,.637,.194,c);
      for(let j=1;j<5;j++)block(cx,top+j*.11,z,.201,.018,.201,shade(c,.76));
      block(cx,top+.575,z,.242,.052,.24,roof);
    }
    if(has('turret')){
      const r=level===1 ? .18:.216,tx=level===1?-.28:-.46;
      const tower=new THREE.CylinderGeometry(r,r,1,12);
      const cone=new THREE.ConeGeometry(r+.048,1,12);
      part(tower,tx,top+.048,front-.031,1,.47,1,wall);
      part(cone,tx,top+.51,front-.031,1,.48,1,roof);
      bush(tx,top+.72,front-.031,.075,gold);
      pane(tx,top+.028,front+r-.029,.148,.204);
    }
    if(japan&&floors>1)hip(0,base+storey-.015,cz,w+.083,depth+.16,.117);
  }
  function details(){
    if(has('deck')){
      block(0,base,front+.162,w+.024,.064,.32,oak);
      for(let j=0;j<4;j++)block(0,base+.065,front+.05+j*.078,w+.028,.017,.066,0xd89148);
    }
    if(has('columns')||has('arbor')||has('porch')){
      const c=has('columns')?trim:has('arbor')?timber:trim;
      for(const s of [-1,1]){
        const x=entry+s*.204;
        block(x,base,front+.152,.044,.581,.053,c);
        block(x,base,front+.152,.069,.096,.076,c);
      }
      block(entry,base+.573,front+.094,.515,.048,.284,c);
      if(level!==2)gable(entry,base+.612,front+.094,.445,.266,.114,c);
      if(has('columns')&&floors>1){
        for(const s of [-1,1]){
          const x=entry+s*.297;
          block(x,base,front+.214,.067,1.33,.072,trim);
          block(x,base+1.28,front+.214,.112,.069,.116,trim);
        }
        gable(entry,base+1.35,front+.117,.7,.31,.192,trim);
      }
    }
    if(has('timber')){
      for(const s of [-1,1])block(s*(w/2-.035),base,front+.021,.062,top-base,.05,trim);
      for(let j=1;j<=floors;j++)block(0,base+storey*j-.047,front+.025,w,.049,.044,trim);
      const x=terrace?-.405:0,a=terrace ? .802:w;
      block(x,top,front+.022,.045,a*.32,.04,trim);
      for(const s of [-1,1])part(cube,x+s*a*.116,top+a*.096,front+.03,.034,a*.28,.041,trim,0,s*.91);
    }
    if(has('noren')){
      for(const s of [-1,1])block(entry+s*.092,base+.38,front+.132,.176,.213,.019,0x1d2b5b);
      part(disk,entry,base+.491,front+.145,.105,.105,1,0xfff5d6);
      part(disk,entry,base+.491,front+.15,.062,.062,1,0x1d2b5b);
    }
    if(has('slats')){
      const sx=garage?-.67:entry>0?-.4:w*.39;
      for(let j=-2;j<=2;j++)block(sx+j*.037,base,front+.03,.021,top-base,.042,oak);
    }
    if(has('awning')){
      const y=base+.587;
      for(let k=-4;k<=4;k++)part(cube,k*w*.106,y,front+.145,w*.107,.045,.308,k%2?0xfaf7e6:0x2992d7,.33);
    }
    if(has('arches')&&level>1){
      const y=garage?base+storey:base;
      const z=front+.125;
      for(let k=-1;k<=1;k++){
        const x=k*w*.325,r=w*.1625;
        for(let j=-3;j<=3;j++){
          const a=j*Math.PI/7;
          part(cube,x+Math.sin(a)*r,y+.39+r*Math.cos(a),z,r*.52,.051,.076,trim,0,-a);
        }
        block(x-r,y,z,.051,.43,.076,trim);
      }
      block(w*.4875,y,z,.051,.43,.076,trim);
    }
    if(has('vine')||has('ivy')||has('arbor')){
      for(let k=0;k<8;k++){
        const a=k*.38,px=entry+.242*Math.cos(a),py=base+.41+.243*Math.sin(a);
        bush(px,py,front+.179,.119,0x438420);
        if(!has('ivy'))bush(px,py+.022,front+.226,.078,flower);
      }
    }
    if(has('maple')||has('lemon')||has('birch')||has('bamboo')||has('olive')){
      const x=garage?-.78:.76,z=.573;
      if(has('bamboo')){
        for(let j=-1;j<=1;j++){
          const h=.56+j*.139;
          pole(x+j*.073,base,z,h,0x619233);
          bush(x+j*.073,base+h*.8,z,.172,0x7aab22);
        }
      }else{
        tree(x,base,z,.79,has('maple')?0xe13817:has('olive')?0x748544:0x679828);
        if(has('birch'))block(x,base,z,.066,.31,.066,0xfff2dc);
        if(has('lemon'))for(const s of [-1,0,1])bush(x+s*.111,.48+.06*s,z+.14,.101,0xffd200);
      }
    }
    if(has('logs')&&!garage){
      const end=new THREE.CylinderGeometry(.056,.056,.24,8);
      for(const [x,y] of [[.56,.16],[.68,.16],[.62,.26]])
        part(end,x,y,.661,1,1,1,oak,Math.PI/2);
    }
    if(has('gravel')){
      block(-.56,base,.721,.69,.019,.411,0xe8d6ba);
      for(let k=0;k<3;k++)bush(-.77+k*.127,base+.035,.601+.066*k,.164-k*.022,0x736f68);
    }
    if(has('arbor'))for(const s of [-1,1])flowers(entry+s*.29,base+.021,front+.261,.226);
  }
  function plantRoof(x,y,width){
    if(has('farm')){
      for(const s of [-1,1]){
        const px=x+s*width*.224;
        block(px,y,cz,width*.405,.082,.554,oak);
        for(let j=-1;j<=1;j++){
          bush(px,y+.095,cz+j*.167,.211,0x4c9022);
          if(s>0)bush(px+.057,y+.172,cz+j*.167,.104,0xee3415);
        }
      }
    }else if(has('bloom')){
      for(let j=-1;j<=1;j++)for(const s of [-1,1])flowers(x+s*width*.214,y+.039,cz+j*.242,width*.46);
    }else if(has('palm')){
      const px=x-width*.231;
      pole(px,y,cz,.31,oak);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        bush(px+.134*Math.cos(a),y+.248,cz+.134*Math.sin(a),.198,0x388531);
      }
      if(level>=2&&level!==4){
        pole(x+.242,y,cz,.308,oak);
        part(new THREE.ConeGeometry(.202,.113,10),x+.242,y+.313,cz,1,1,1,0xffb600);
      }
    }else if(has('grove')){
      for(let j=-1;j<=(level===4?0:1);j++)tree(x+j*width*.269,y,cz+.11*j,j===0 ? .59:.428);
      for(const s of [-1,1])bush(x+s*width*.32,y-.05,front,.214,0x549320);
    }
    if(level===4){
      // Leave planted beds visible alongside the panel on the right.
      for(const s of [-1,1])pole(x+.37+s*.19,y,cz,.35,ink);
      solar(x+.37,y+.364,cz,.64,.47,.23,0);
    }
  }
  function buildRoof(){
    const width=terrace ? .802 : w,x=terrace ? -.405 : 0;
    if(shape)return patternRoof(x,width);
    const y=top;
    if(garden){roofGarden(0,y,w+.09);return;}
    if(shed){
      slopeRoof(x,width,1,level===4);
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
        if(has('glass')||has('broad'))pane(x,base+.097,front+.021,width+.035,.519);
        else pane(x,base+.212,front+.021,width,level===3 ? .398 : .319,(south||stone)&&level>1);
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
      const y=base+storey*row,bay=(shape?has('bay'):brick)&&level===3;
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
      if(has('pine'))part(new THREE.ConeGeometry(.163,.603,7),-.752,.415,-.238,1,1,1,0x255626);
      for(const s of [-1,1])bush(s*.748,base,-.523,.21,0x538c1c);
      flowers(entry>0 ? -.541 : .541,base,.67,.291);
      return;
    }
    const side=garage ? -1 : 1;
    const customTree=has('maple')||has('lemon')||has('birch')||has('bamboo')||has('olive')||has('logs');
    if(!customTree&&(log||has('pine'))){
      pole(side*.788,base,.51,.315,timber);
      const pine=new THREE.ConeGeometry(.5,1,7);
      for(let i=0;i<3;i++)part(pine,side*.788,base+.28+i*.167,.51,.4-i*.073,.402,.4-i*.073,i===1 ? 0x468a2d : 0x20572c);
    }else if(!customTree)tree(side*.752,base,.499,japan ? .833 : .752,japan ? 0xe53d18 : 0x79aa22);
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
  if(shape)details();
  return finish();
}
return {designs,byId,patterns,drawPattern,resolve,geometry};
})();
