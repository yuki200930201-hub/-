// IDs are persisted on the plot. The order only controls the picker and preview atlas.
const TownTowers=(()=>{
'use strict';
const designs=[
  {id:'terracotta',name:'赤瓦のビル',     wall:0xffe0ac,trim:0xfff4dc,accent:0xcb421b,frame:0x733b25},
  {id:'marina',    name:'海風のビル',     wall:0xe5f7ff,trim:0xfffcf0,accent:0x118ab6,frame:0x104563},
  {id:'factory-loft',name:'赤レンガのビル',wall:0xaf4024,trim:0x48404a,accent:0xea8342,frame:0x252533},
  {id:'maple',     name:'和モダンのビル', wall:0xfad9a1,trim:0x303041,accent:0x9f5420,frame:0x4d291b},
  {id:'mansard',   name:'パリ風のビル',   wall:0xffeac1,trim:0xfff7df,accent:0x304060,frame:0x392e32},
  {id:'terrace',   name:'緑のテラスビル', wall:0x965122,trim:0xffefda,accent:0x6ea22f,frame:0x393128},
  {id:'deco',      name:'アールデコのビル',wall:0x075452,trim:0xffd372,accent:0xd48a28,frame:0x092d38},
  {id:'riviera',   name:'南欧のビル',     wall:0xf58862,trim:0xffefcc,accent:0xcf4321,frame:0x74332a},
  {id:'fjord',     name:'北欧のビル',     wall:0x30303a,trim:0x1e2531,accent:0xffaf19,frame:0x151e30},
  {id:'cube',      name:'キューブビル',   wall:0xdacfc0,trim:0xfffcf2,accent:0x1961b2,frame:0x1a3651}
];
const byId=new Map(designs.map(d=>[d.id,d]));
const floors=[0,3,4,6,8,10];

// All elevations fit inside a two-cell square. Front faces +Z before the road rotation.
function geometry(design,level,{part,cube,block,bush,tree,flowers,finish}){
  const {id,wall,trim,accent,frame}=design;
  const count=floors[level],step=.536,base=.1,lobby=.615,top=base+lobby+(count-1)*step;
  const sides=[-1,1],gold=0xffbc48,light=0xffdf85,sky=0x469bb6,iron=0x272a36;
  const loft=id==='factory-loft',coast=id==='marina',green=id==='terrace',deco=id==='deco';
  const paris=id==='mansard',south=id==='riviera',japan=id==='maple',north=id==='fjord';
  const modern=id==='cube',red=id==='terracotta';
  const drum=new THREE.CylinderGeometry(.5,.5,1,12);
  function round(x,y,z,w,h,d,c){part(drum,x,y+h/2,z,w,h,d,c)}
  function slope(x,y,z,w,h,d,c,angle){part(cube,x,y,z,w,h,d,c,0,angle)}
  function hip(x,y,z,w,d,h,c,inset){
    const shape=new THREE.CylinderGeometry(inset*.5,.5,1,4,1,false,Math.PI/4);
    part(shape,x,y+h/2,z,w*Math.SQRT2,h,d*Math.SQRT2,c);
  }
  function arch(x,y,z,w,h,c){
    // Round arch over a straight opening, both flush with the wall.
    part(drum,x,y+h-w/2,z,w,.04,w,c,Math.PI/2);
    block(x,y,z,w,h-w/2,.04,c);
  }
  function rail(x,y,z,w,c){
    block(x,y+.12,z,w,.023,.026,c);
    for(const n of [-2,-1,0,1,2])block(x+n*w*.235,y,z,.015,.13,.017,c);
  }
  function planter(x,y,z,w,flower){
    block(x,y,z,w,.063,.108,0x894326);
    block(x,y+.048,z,w+.014,.048,.115,0x4c8626);
    for(const n of [-1,0,1])bush(x+n*w*.32,y+.075,z,.085,n===0?0x90bc31:flower);
  }
  function windowPane(x,y,w,c,arched=false){
    if(arched){
      arch(x,y,.518,w+.08,.406,south?trim:frame);
      arch(x,y+.012,.533,w,.356,frame);
      arch(x,y+.025,.547,w-.05,.319,c);
    }else{
      block(x,y,.52,w,.35,.042,frame);
      block(x,y+.023,.544,w-.047,.302,.021,c);
    }
    block(x,y+.015,.567,.022,.29,.018,frame);
    block(x,y+.222,.566,w-.035,.018,.016,frame);
  }
  // The curved front is assembled from overlapping elliptical slabs and glazing.
  function wave(y){
    for(const s of sides){
      const x=s*.342;
      round(x,y,.413,.79,.077,.647,trim);
      round(x,y+.077,.392,.71,.445,.416,0x107396);
      round(x,y+.078,.42,.765,.13,.568,0x38b8cb);
      round(x,y+.205,.42,.78,.018,.579,0xd6f7fe);
      for(const n of [-1,0,1])block(x+n*.255,y+.213,n===0?.605:.545,.029,.309,.033,frame);
      block(x,y+.237,.598,.22,.25,.018,sky);
      bush(x+s*.13,y+.163,.651,.142,0x91c534);
    }
  }
  function fireEscape(y,f){
    const s=f%2?1:-1;
    block(.37,y,.699,.652,.046,.39,iron);
    rail(.37,y+.035,.87,.64,iron);
    slope(.37,y+step/2,.771,.757,.045,.105,iron,s*Math.atan2(step,.535));
    slope(.37,y+step/2+.143,.83,.757,.02,.024,iron,s*Math.atan2(step,.535));
    for(let i=-2;i<=2;i++)block(.37+s*i*.098,y+step/2+i*.098,.836,.016,.149,.017,iron);
  }
  function balcony(x,y,s,f){
    const offset=s===(f%2?1:-1);
    if(loft){
      if(s===-1)planter(x,y+.052,.59,.42,0x95bd35);
      return;
    }
    if(japan){
      part(cube,x,y+.464,.638,.772,.058,.35,trim,.22);
      if(s<0){
        for(let n=-3;n<=3;n++)block(x+n*.082,y+.02,.637,.041,.445,.045,accent);
        return;
      }
    }
    const wide=green||modern,w=wide?.69:paris?.49:.53;
    const depth=wide&&offset?.377:.237;
    block(x,y+.018,.505+depth/2,w,.055,depth,north?accent:trim);
    const z=.47+depth;
    if(modern&&offset){
      for(const t of sides)block(x+t*.31,y+.068,z-.125,.07,.485,.32,trim);
      block(x,y+.49,z-.111,w,.066,.355,trim);
      block(x,y+.072,z,.572,.133,.032,0x87c2da);
    }else if(green||japan||deco){
      block(x,y+.07,z,w,.104,.039,japan?0x516d69:frame);
      block(x,y+.17,z,w,.022,.044,deco?gold:trim);
    }else rail(x,y+.073,z,w,north?accent:iron);
    if(green){
      planter(x,y+.066,z,.574,0x69ab28);
      if(offset)for(let n=0;n<3;n++)bush(x+s*(.224-n*.047),y-.099*n,z+.033,.166,n===1?0x438527:0x8abf29);
    }else if(red||south||japan||modern||paris&&f%2){
      planter(x,y+.073,z-.035,.33,south?0xf51177:red?0xef4133:0x93bd2c);
    }
  }

  // Paved plot, recessed glass lobby and garden on either side of the path.
  block(0,0,0,1.943,.072,1.94,0xb9a28a);
  block(0,.072,0,1.897,.028,1.89,0xe5dac3);
  block(0,base,-.1,1.44,top-base,1.22,wall);
  block(0,base,.709,.74,.044,.477,0xfef2dc);
  block(0,base+.044,.639,.598,.043,.298,0xb19981);
  block(0,.15,.529,.535,.52,.062,frame);
  for(const s of sides){
    block(s*.116,.196,.568,.207,.394,.037,gold);
    block(s*.116,.216,.595,.158,.307,.023,light);
    block(s*.052,.29,.615,.018,.113,.024,frame);
    block(s*.289,.152,.591,.059,.495,.131,trim);
    block(s*.339,.422,.573,.037,.123,.056,light);
    block(s*.524,.213,.523,.262,.33,.034,frame);
    block(s*.524,.24,.544,.217,.253,.025,sky);
    block(s*.669,base,.779,.47,.077,.304,0x64902c);
    flowers(s*.608,.18,.858,.374);
    if(coast||japan||s<0)tree(s*.791,.173,.684,coast?.706:.631,japan?0xf34816:0x6ba62e);
    else bush(s*.749,.194,.724,.292,0x70a923);
  }
  if(level>=2){
    const w=level===2?.855:1.059;
    block(0,.654,.686,w,.068,.411,frame);
    block(0,.69,.695,w+.04,.038,.427,deco||north?gold:trim);
    if(red||south)hip(0,.728,.695,w+.064,.444,.142,accent,.32);
    if(level>=3)for(const s of sides)block(s*.436,.131,.82,.048,.536,.055,deco?gold:frame);
  }else block(0,.656,.618,.702,.063,.296,trim);

  for(let f=0;f<count;f++){
    const y=f===0?base:base+lobby+(f-1)*step;
    const lit=(f%3===2||north||deco)?light:sky;
    // Side bays and the back stay detailed in all four road orientations.
    for(const s of sides){
      for(const z of [-.464,.164]){
        block(s*.724,y+.092,z,.031,.329,.275,frame);
        block(s*.743,y+.122,z,.018,.269,.224,z>0?lit:sky);
        block(s*.749,y+.085,z,.06,.028,.316,trim);
      }
      block(s*.361,y+.103,-.72,.427,.31,.042,frame);
      block(s*.361,y+.128,-.748,.372,.256,.019,s<0?sky:lit);
      block(s*.361,y+.127,-.764,.022,.257,.018,frame);
    }
    if(!f)continue;
    if(coast){wave(y);continue;}
    if(paris||loft||south||green||modern)block(0,y,-.102,1.505,.044,1.28,trim);
    for(const s of sides){
      const x=s*.369;
      if(loft){
        for(const dx of [-.267,.267])for(const dy of [.153,.324])block(x+dx,y+dy,.519,.09,.052,.026,0xc95d36);
      }
      windowPane(x,y+.06,loft?.41:.39,s===1||f%2?lit:light,south||loft);
      balcony(x,y,s,f);
      if(south&&s===(f%2?1:-1))for(let i=0;i<3;i++)bush(s*.651,y+.102+i*.165,.59,.176,i===1?0x588926:0xea1571);
    }
    if(loft)fireEscape(y,f);
  }
  if(deco||modern||north||japan){
    const w=deco?.234:modern?.208:.086;
    block(0,.73,.553,w,top-.73,.086,modern?accent:frame);
    for(const s of sides){
      if(deco){
        block(s*.102,.734,.606,.044,top-.58,.072,gold);
        block(s*.682,base,.53,.049,top-base,.091,trim);
      }
      if(north||japan)for(const dx of [.063,.653])block(s*dx,.727,.545,.03,top-.727,.054,north?0x925332:accent);
      if(modern)block(s*.717,base,-.132,.059,top-base,.237,accent);
    }
  }

  // Roof silhouettes and upper-level landmarks.
  block(0,top,-.099,1.554,.066,1.34,trim);
  let deck=top+.066;
  if(red||japan){
    const roof=red?accent:trim;
    hip(0,deck,-.071,1.682,1.506,red?.287:.197,roof,.3);
    block(0,deck+(red?.278:.192),-.071,.567,.043,.466,roof);
    deck+=red?.321:.235;
  }else if(paris){
    hip(0,deck,-.092,1.554,1.358,.364,accent,.693);
    for(const s of sides){
      block(s*.376,deck,.512,.253,.237,.157,trim);
      block(s*.376,deck+.024,.595,.163,.169,.025,frame);
      hip(s*.376,deck+.222,.501,.322,.259,.105,trim,.12);
      block(s*.51,deck+.222,-.407,.119,.282,.149,0xc56c49);
      block(s*.51,deck+.48,-.407,.155,.048,.183,trim);
    }
    deck+=.364;
  }else if(north){
    for(const s of sides){
      const x=s*.367,extra=s>0?.116:0;
      block(x,deck+extra/2-.012,-.1,.707,.049+extra/2,1.223,wall);
      for(let i=0;i<6;i++)block(x,deck+extra+i*.045,-.1,.67-i*.113,.047,1.214,0xaf6128);
      for(const t of sides)slope(x+t*.197,deck+extra+.13,-.103,.502,.062,1.395,trim,-t*.639);
    }
    deck+=.428;
  }else if(deco){
    for(let i=0;i<3;i++){
      block(0,deck,-.075,1.31-i*.39,.123,1.16-i*.295,wall);
      block(0,deck+.094,-.075,1.334-i*.39,.033,1.183-i*.295,trim);
      deck+=.127;
    }
    block(0,deck-.38,.287,.098,level===5?.717:.407,.109,gold);
  }else{
    if(coast)for(const s of sides)round(s*.342,top,.413,.795,.081,.651,trim);
    if(loft){
      for(const s of sides)block(.371+s*.143,deck,-.205,.046,.206,.187,iron);
      round(.371,deck+.192,-.205,.429,.303,.429,0xab622e);
      for(const h of [.211,.415])round(.371,deck+h,-.205,.447,.035,.447,iron);
      part(new THREE.ConeGeometry(.274,.133,12),.371,deck+.553,-.205,1,1,1,iron);
    }else{
      block(.34,deck,-.312,.535,.194,.47,modern?accent:wall);
      block(.34,deck+.194,-.312,.583,.043,.519,trim);
    }
    if(level>=3||green){
      planter(-.33,deck,.346,.654,0x88c838);
      tree(-.453,deck,-.227,.68);
    }
  }
  if(level===4){
    const x=loft?-.337:0,z=loft?.142:-.042;
    const y=deck+(loft?.177:.133);
    if(north)block(0,deck-.23,0,.488,.23,.253,trim);
    block(x,y-.142,z,.08,.142,.118,iron);
    part(cube,x,y,z,.779,.041,.442,0x183e75,.225);
    for(let n=-2;n<=2;n++)part(cube,x+n*.184,y+.021,z,.014,.012,.444,0x80c7ee,.225);
  }
  if(level===5){
    if(north)block(0,deck-.427,-.115,1.06,.43,.758,wall);
    block(0,deck,-.103,1.195,.051,.936,trim);
    const x=loft?-.309:0,w=loft?.667:1.039;
    block(x,deck+.047,-.152,w,.338,.605,frame);
    for(const s of sides)block(x+s*w*.241,deck+.089,.155,w*.42,.247,.035,coast||modern?sky:light);
    block(x,deck+.376,-.146,w+.125,.057,.733,trim);
    if(red||japan)hip(0,deck+.433,-.146,1.228,.781,.23,red?accent:trim,.32);
    if(deco)block(0,deck+.433,-.164,.083,.316,.094,gold);
    if(south||green||loft||coast)planter(x,deck+.432,-.167,w*.864,south?0xf21279:0x72ae19);
    for(const s of sides)planter(s*.312,deck+.054,.287,.478,south?0xff1688:0x90bc31);
  }
  return finish();
}
return {designs,byId,geometry,floors};
})();
