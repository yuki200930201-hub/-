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
const patterns=['A','B','C','D','E'];
const labels={
  'terracotta':['中央の切妻', '白いアーチ', '角の円塔', '木の回廊', '屋根窓と花壇'],
  'marina':['波形テラス', '船首の出窓', '二つの曲面棟', '帆のひさし', '屋上プール'],
  'factory-loft':['ジグザグ階段', '時計の破風', '角の出窓', 'ガラスの階段室', '屋上の温室'],
  'maple':['縦格子', '重ねたひさし', '白壁の蔵', '吹き抜けの庭', '切妻と木の梁'],
  'mansard':['三つの屋根窓', 'ドームの角部屋', '青い日よけ', '中央の大窓', 'バラの回廊'],
  'terrace':['段々の庭', 'つるのカーテン', '中央の大樹', '交互の花壇', '屋上の藤棚'],
  'deco':['階段状の頂部', '扇形の玄関', '丸いコーナー', '八角の塔', '時計の塔'],
  'riviera':['連続アーチ', '花の塔', '青緑のよろい戸', '外階段', '屋上のパーゴラ'],
  'fjord':['二つの切妻', '片流れの屋根', '木枠の大窓', '白木のバルコニー', '三連の屋根'],
  'cube':['交互の白い箱', '青い額縁', '空中ブリッジ', '階段テラス', '木枠の出窓']
};
function drawPattern(){return patterns[Math.floor(Math.random()*patterns.length)]}
function resolve(design,pattern){
  const i=patterns.indexOf(pattern);
  return i<0?design:{...design,pattern,label:labels[design.id][i]};
}

// All elevations fit inside a two-cell square. Front faces +Z before the road rotation.
function geometry(design,level,{part,cube,block,bush,tree,flowers,finish,windowGlass=c=>c},pattern){
  const {id,wall,trim,accent,frame}=design;
  const count=floors[level],step=.536,base=.1,lobby=.615,top=base+lobby+(count-1)*step;
  const sides=[-1,1],gold=0xffbc48,light=windowGlass(0xffdf85,0xffcc72),sky=windowGlass(0x469bb6,0xffac4e),iron=0x272a36;
  const loft=id==='factory-loft',coast=id==='marina',green=id==='terrace',deco=id==='deco';
  const paris=id==='mansard',south=id==='riviera',japan=id==='maple',north=id==='fjord';
  const modern=id==='cube',red=id==='terracotta';
  // Missing letters keep the original picked towers unchanged.
  const variant=patterns.includes(pattern);
  const A=pattern==='A',B=pattern==='B',C=pattern==='C',D=pattern==='D',E=pattern==='E';
  const stepped=green&&A||modern&&D;
  const split=modern&&C||japan&&D;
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

  // Pattern parts share the same front (+Z), lobby height and storey pitch.
  const wood=0x974b22,teal=0x138f8b,blue=0x145db8,pink=0xf52b86,lime=0x8fc53e;
  const bays=[-.36,.36],thirds=[-.463,0,.463];
  function disc(x,y,z,d,c){part(drum,x,y,z,d,.036,d,c,Math.PI/2)}
  function clock(x,y,z,d){
    disc(x,y,z,d,gold);
    disc(x,y,z+.022,d*.85,0xfff4d2);
    slope(x-d*.076,y+d*.065,z+.049,d*.23,.026,.025,iron,-.71);
    slope(x+d*.1,y+d*.1,z+.049,d*.32,.026,.025,iron,.81);
  }
  function gable(x,y,z,w,h,d,c,edge){
    const prism=new THREE.CylinderGeometry(.5,.5,1,3,1,false,0);
    // A triangular prism, ridge running from the front to the back.
    part(prism,x,y+h/3,z,w*2/Math.sqrt(3),d,h*4/3,c,-Math.PI/2);
    for(const s of sides)slope(x+s*w*.25,y+h/2,z,Math.hypot(w/2,h)+.087,.057,d+.061,edge,-s*Math.atan2(h,w/2));
  }
  function pergola(x,y,z,w,flower){
    for(const s of sides){
      for(const t of sides)block(x+s*w*.44,y,z+t*.213,.048,.35,.045,wood);
      block(x,y+.33,z+s*.21,w,.043,.06,wood);
    }
    for(let i=-3;i<=3;i++){
      block(x+i*w*.15,y+.37,z,.062,.038,.58,wood);
      if(flower)bush(x+i*w*.15,y+.34,z+.239,.189,i%3?flower:lime);
    }
  }
  function fan(y,z){
    disc(0,y,z,.68,gold);
    block(0,y-.356,z+.026,.71,.357,.041,wall);
    for(let i=-3;i<=3;i++){
      const a=i*.393;
      slope(.2*Math.sin(a),y+.2*Math.cos(a),z+.037,.032,.325,.027,trim,-a);
    }
  }
  function boxBay(x,y,w,c,glass,depth=.348){
    const z=.51+depth;
    block(x,y,.51+depth/2,w,step,depth,c);
    block(x,y+.065,z,w-.113,.394,.022,frame);
    block(x,y+.092,z+.016,w-.17,.328,.018,glass);
    block(x,y+.086,z+.032,.024,.35,.014,c);
    block(x,y+.085,z+.039,w-.148,.066,.043,frame);
  }
  function glassCurve(x,y,w,c,edge){
    round(x,y,.477,w,.055,.78,edge);
    round(x,y+.055,.462,w-.06,.465,.712,c);
    round(x,y+.124,.462,w-.02,.035,.735,edge);
    for(const i of [-1,0,1])block(x+i*w*.31,y+.055,i?.723:.818,.025,.48,.035,edge);
    round(x,y+.492,.471,w,.044,.77,edge);
  }
  function gardenStep(y,f){
    // Recede along X as floors rise, keeping a continuous core at the right.
    const n=Math.min(count-1,4),tier=Math.floor((f-1)*n/(count-1));
    const inset=.872*tier/n,w=1.44-inset,x=inset/2;
    const terraceTop=f===count-1||Math.floor(f*n/(count-1))>tier;
    block(x,y,-.1,w,step,1.22,green?wood:trim);
    block(x,y,-.076,w+.046,.053,1.34,trim);
    block(x,y+.081,.521,w-.14,.384,.042,frame);
    block(x,y+.107,.546,w-.19,.31,.025,green?light:sky);
    for(const s of sides){
      block(x+s*w*.152,y+.081,.565,.034,.39,.023,frame);
      block(x+s*w*.32,y+.098,-.722,w*.245,.32,.031,sky);
      block(x+s*w*.5,y+.09,-.12,.031,.34,.78,frame);
      block(x+s*(w*.5+.015),y+.112,-.12,.02,.287,.68,sky);
    }
    if(modern)block(.62,y,.02,.225,step,.96,accent);
    if(terraceTop){
      block(x,y+step-.052,-.059,w+.064,.062,1.343,trim);
      tree(inset-.654,y+step,.009,green?.64:.55);
      planter(inset-.641,y+step,.431,.279,lime);
    }
    if(green)planter(x,y+.041,.61,w-.063,0x84ba26);
  }
  function facade(y,f,lit){
    const sign=f%2?1:-1;
    if(coast){
      if(A){wave(y);return;}
      if(B){
        glassCurve(-.178,y,1.15,windowGlass(0x159ab7,0x75d4ee),trim);
        block(.547,y,.534,.346,step,.17,frame);
        disc(.552,y+.28,.632,.225,trim);
        disc(.552,y+.28,.653,.166,sky);
      }else if(C){
        block(0,y,.536,.277,step,.145,wood);
        for(const s of sides)glassCurve(s*.436,y,.731,sky,trim);
      }else{
        block(0,y+.04,.571,1.34,.454,.176,frame);
        block(0,y+.084,.674,1.24,.352,.026,0x16a4bd);
        for(const x of thirds)block(x,y,.696,.034,step,.033,trim);
        block(0,y,.664,1.536,.07,.424,trim);
        block(0,y+.07,.822,1.37,.128,.04,0x74d8dd);
        if(D){
          part(cube,sign*.26,y+.412,.741,.684,.052,.393,blue,.38);
          planter(-sign*.485,y+.067,.844,.354,lime);
        }else{
          for(const s of sides)block(s*.713,y,.499,.123,step,.682,wood);
          planter(.38,y+.05,.839,.45,lime);
        }
      }
      return;
    }
    if(modern){
      if(C){
        for(const s of sides)boxBay(s*.473,y,.511,accent,lit,.214);
        if(f%2){
          block(0,y,-.072,.474,step,1.182,trim);
          boxBay(0,y,.531,trim,light);
        }
      }else{
        for(const s of sides){
          const featured=s===sign;
          boxBay(s*.356,y,.707,B?trim:featured?(E?0xbf6622:trim):accent,lit,B?.163:featured?.354:.087);
          if(featured)planter(s*.37,y+.075,B?.742:.907,.296,lime);
        }
        if(B)for(const s of sides)block(s*.695,y,.306,.131,step,.915,accent);
        if(E)block(0,y,.571,.166,step,.158,accent);
      }
      return;
    }
    if(deco){
      for(const s of sides){
        if(C)glassCurve(s*.492,y,.547,frame,trim);
        else{
          windowPane(s*.492,y+.076,.296,light);
          block(s*.49,y+.05,.568,.346,.042,.151,gold);
          block(s*.684,y,.524,.052,step,.097,trim);
          if(B)for(const t of sides)slope(s*.49+t*.092,y+.447,.568,.225,.026,.032,gold,-t*.56);
        }
      }
      if(D){
        part(new THREE.CylinderGeometry(.5,.5,1,8,1,false,Math.PI/8),0,y+step/2,.488,.773,step,.857,0x975422);
        block(0,y+.073,.889,.279,.382,.019,light);
        for(const s of sides)block(s*.15,y,.89,.032,step,.032,gold);
      }else if(A||E){
        block(0,y,.576,.489,step,.167,frame);
        if(A)for(let i=-2;i<=2;i++)block(i*.096,y,.683,.052,step,.11,i%2?gold:trim);
        else if(f===count-1)clock(0,y+.237,.683,.459);
        else for(const s of sides)slope(s*.098,y+.243,.692,.308,.052,.055,gold,s*.837);
      }else windowPane(0,y+.063,.409,light);
      return;
    }
    if(japan&&D){
      for(const s of sides)windowPane(s*.468,y+.087,.345,light);
      block(0,y,-.046,.477,.076,1.234,wood);
      tree(0,y+.053,.246,.54);
      planter(0,y+.052,.55,.46,lime);
      return;
    }
    if(japan&&C){
      block(0,y,.514,1.43,step,.054,0xfff8e4);
      for(const s of sides)block(s*.431,y+.092,.552,.29,.34,.036,frame);
      disc(0,y+.266,.554,.331,wood);
      disc(0,y+.266,.579,.252,light);
      block(0,y+.255,.603,.245,.022,.015,frame);
      return;
    }
    if(loft&&D||north&&C||paris&&D){
      const glass=paris?teal:north?light:sky;
      for(const s of sides)windowPane(s*.544,y+.084,.223,lit);
      boxBay(0,y,.731,north?wood:trim,glass,.228);
      if(loft)slope(0,y+.26,.797,.74,.045,.063,iron,sign*.739);
      return;
    }
    if(japan&&A||north&&B){
      windowPane(.356,y+.069,.513,light);
      block(.36,y+.018,.617,.72,.055,.31,trim);
      rail(.36,y+.073,.747,.661,north?accent:wood);
      block(-.366,y,.539,.698,step,.094,frame);
      if(japan)for(let n=-4;n<=4;n++)block(-.366+n*.076,y,.606,.04,step,.046,accent);
      else{
        block(-.353,y+.026,.598,.447,.483,.035,light);
        slope(-.351,y+.267,.634,.68,.051,.038,wood,sign*.827);
      }
      return;
    }
    if(green&&C){
      for(const s of sides)windowPane(s*.484,y+.081,.324,light);
      block(0,y,.577,.087,step,.092,wood);
      tree(0,y,.621,.769);
      block(0,y,.543,1.48,.064,.141,trim);
      return;
    }
    const threeAcross=red&&(A||E)||paris&&(A||E)||south&&A||north&&E;
    const width=threeAcross?.33:.45;
    block(0,y,-.087,1.477,.034,1.252,loft||north?frame:trim);
    for(const x of threeAcross?thirds:bays){
      const s=Math.sign(x);
      if(((red&&C||paris&&B)&&s>0)||(south&&B&&s<0)){
        glassCurve(s*.468,y,.691,wall,trim);
        block(s*.466,y+.154,.824,.205,.268,.046,frame);
        block(s*.466,y+.18,.852,.15,.207,.021,light);
        continue;
      }
      if(loft&&C){
        boxBay(x,y,.589,0x22403b,light,.29);
        block(x,y+.258,.834,.493,.023,.022,iron);
        continue;
      }
      const arcade=south&&(A||C)||red&&B||paris&&E||loft;
      windowPane(x,y+.071,width,lit,arcade);
      if(loft&&A&&s>0||south&&D&&s>0)continue;
      if(north&&E||loft&&B)continue;
      if(red&&B)for(const t of sides)block(x+t*.244,y+.046,.554,.041,.321,.024,trim);
      if(south&&C||red&&B){
        for(const t of sides)block(x+t*.279,y+.105,.581,.083,.298,.05,south?teal:blue);
      }
      if(paris&&C){
        for(let i=-3;i<=3;i++)part(cube,x+i*.078,y+.387,.683,.078,.046,.293,i%2?blue:trim,.373);
      }
      if(north&&D&&s!==sign)continue;
      const w=threeAcross?.414:.623;
      const timber=red&&D||japan||north;
      const edge=north&&D?0xffcc86:timber?wood:loft?iron:trim;
      block(x,y+.017,.626,w,.054,.258,edge);
      if(north&&D)block(x,y+.064,.75,w,.159,.075,edge);
      else rail(x,y+.071,.744,w-.023,red&&E&&s?blue:timber?wood:iron);
      if(green||red&&(A||E)||south||paris&&E||north&&D)
        planter(x,y+.083,.78,w-.078,green?D&&s===sign?0xff8d16:lime:south||E?pink:0xf03c25);
      if(red&&E&&s)for(const t of sides)block(x+t*.181,y+.104,.573,.043,.331,.056,blue);
      if(timber||loft&&E)block(s*.663,y,.726,.052,step,.054,edge);
    }
    if(japan&&B)hip(0,y+.404,-.018,1.696,1.65,.131,trim,.817);
    if(red&&D||loft&&E)block(0,y+.417,.711,1.446,.067,.135,red?wood:iron);
    if(loft&&A)fireEscape(y,f);
    if(south&&E||red&&E)for(const x of bays)part(cube,x,y+.427,.643,.554,.045,.245,south?gold:blue,.332);
    if(south&&D){
      block(.382,y,.745,.707,.062,.324,trim);
      for(let i=0;i<7;i++)block(.362+sign*(i-3)*.098,y+i*step/7,.825,.106,step/7,.165,trim);
      slope(.364,y+.368,.899,.861,.061,.038,trim,sign*.673);
    }
    if(green&&B){
      for(let i=0;i<6;i++){
        const x=-.64+i*.138;
        block(x,y,.833,.034,step,.036,0x619426);
        for(let j=0;j<3;j++)bush(x+.031*((j+f)%2),y+j*.173,.844,.143,(j+i)%3?lime:0x397829);
      }
    }
    if(green&&D){
      block(sign*.365,y+.048,.8,.621,.224,.107,0xb56936);
      planter(sign*.365,y+.26,.852,.572,0xff9924);
    }
    if(paris&&E||south&&(B||E)||loft&&E||green&&E){
      for(let i=0;i<4;i++)bush((south&&B?-.723:.699)+.056*(i%2),y+i*.134,.763,.185,i%3?loft?lime:green?0xac56eb:pink:0x479025);
    }
  }
  function crown(){
    const y=top+.066;
    if(stepped){
      if(level>=4)pergola(.47,y-.056,-.329,.467,lime);
      return;
    }
    if(split){
      for(const s of sides){
        block(s*.469,top,-.08,.586,.073,1.342,trim);
        if(level===5)pergola(s*.469,y,-.157,.458,lime);
        else if(level===4)part(cube,s*.469,y+.034,-.078,.452,.035,.455,0x174676,.148);
      }
      return;
    }
    block(0,top,-.084,1.552,.066,1.376,trim);
    if(red||paris){
      const mansard=paris&&!E;
      hip(0,y,-.117,1.592,1.408,mansard?.359:.285,accent,mansard?.711:.39);
      if(red&&A||paris&&D){
        gable(0,y,.514,.854,.348,.362,wall,red?accent:trim);
        disc(0,y+.124,.709,.167,frame);
        disc(0,y+.124,.731,.105,light);
      }
      if(red&&E||paris&&A||paris&&C||paris&&B){
        for(const x of thirds){
          if(paris&&B&&x>=0)continue;
          block(x,y,.492,.246,.213,.247,trim);
          block(x,y+.025,.621,.154,.167,.021,frame);
          gable(x,y+.207,.491,.261,.104,.254,trim,trim);
        }
      }
      if(red&&C||paris&&B){
        round(.468,top,.427,.744,.286,.764,wall);
        if(paris){
          part(new THREE.SphereGeometry(.5,12,6,0,Math.PI*2,0,Math.PI/2),.468,top+.285,.427,.836,.916,.833,accent);
          round(.468,top+.723,.427,.062,.14,.062,gold);
          disc(.468,top+.432,.826,.153,gold);
        }else part(new THREE.ConeGeometry(.435,.488,12),.468,top+.53,.427,1,1,1,accent);
      }
      if(red&&D||paris&&A||paris&&C)for(const x of bays){
        block(x,y+.066,-.291,.133,.391,.172,wall);
        block(x,y+.432,-.291,.193,.047,.217,accent);
      }
    }else if(japan||north){
      if(japan&&(A||B))hip(0,y,-.062,1.695,1.591,.24,trim,.29);
      else if(north&&B){
        slope(0,y+.254,-.105,1.736,.078,1.46,trim,.326);
        for(let i=0;i<10;i++)block(-.654+i*.145,y,-.112,.146,.055+i*.048,1.214,wood);
        block(-.599,y,-.364,.144,.644,.178,iron);
      }else if(north&&D){
        hip(0,y,-.089,1.562,1.414,.244,trim,.69);
        for(const x of bays)part(cube,x,y+.142,.525,.236,.039,.198,light,.773);
      }else{
        const peaks=north&&E?thirds:japan&&E||north&&A?bays:[0];
        const w=peaks.length===1?1.502:peaks.length===2?.735:.482;
        for(const x of peaks){
          const h=peaks.length===1?.437:north&&A&&x>0?.211:.308;
          gable(x,y,-.043,w,h,1.412,japan&&C?0xfff7df:wood,trim);
          if(japan&&E||north&&C)block(x,y,.676,.047,h,.052,frame);
        }
        if(north&&C)for(const s of sides)slope(s*.217,y+.242,.693,.657,.057,.083,accent,-s*.81);
      }
    }else if(loft){
      if(B){
        for(let i=0;i<4;i++){
          const w=1.333-i*.337;
          block(0,y+i*.121,.471,w,.121,.227,wall);
          block(0,y+i*.121+.099,.477,w+.041,.034,.25,0xffd18b);
        }
        clock(0,y+.146,.634,.336);
      }
      if(C)for(const x of bays)hip(x,y,.452,.674,.729,.289,0xc87c45,.074);
      if(D)hip(0,y,.413,.832,.797,.247,iron,.044);
      if(E){
        gable(0,y,-.014,1.365,.371,1.256,0x469bb6,iron);
        for(let i=-2;i<=2;i++)block(i*.203,y,.631,.032,.358-Math.abs(i)*.099,.045,iron);
      }
      for(const s of sides)block(.481+s*.115,y,-.401,.044,.274,.161,iron);
      round(.481,y+.231,-.401,.357,.269,.357,wood);
      for(const h of [.245,.453])round(.481,y+h,-.401,.375,.03,.375,iron);
      part(new THREE.ConeGeometry(.223,.126,12),.481,y+.563,-.401,1,1,1,iron);
    }else if(coast){
      if(A||C)for(const s of sides)round(s*(A?.342:.436),top,.449,.775,.083,.76,trim);
      if(B){
        round(-.178,top,.477,1.17,.079,.799,trim);
        round(-.157,y,.25,.041,.561,.041,wood);
        block(-.157,y+.417,.25,.442,.024,.045,wood);
      }
      if(D){
        round(-.404,y,.24,.047,.702,.047,wood);
        // Triangular tension sail and its two stays.
        const sail=new THREE.CylinderGeometry(.5,.5,1,3,1,false,-.537);
        part(sail,.022,y+.386,-.049,1.525,.045,1.083,trim,.236,-.376);
        for(const x of [-.633,.615])block(x,y,-.259,.033,x<0?.612:.268,.034,wood);
      }
      if(E){
        block(0,y,.124,1.245,.083,.726,trim);
        block(0,y+.083,.124,1.14,.024,.622,0x14dfea);
        for(const x of bays){
          round(x,y,-.392,.032,.307,.032,wood);
          part(new THREE.ConeGeometry(.212,.104,10),x,y+.359,-.392,1,1,1,blue);
        }
      }else tree(.539,y,.267,.513,lime);
    }else if(deco){
      if(A||E){
        for(let i=0;i<3;i++){
          const w=(A?1.281:.585)-i*(A?.342:.132);
          block(0,y+i*.142,.014,w,.142,1.116-i*.171,wall);
          block(0,y+i*.142+.118,.014,w+.027,.025,1.128-i*.171,trim);
        }
        if(A)block(0,y,.536,.072,.616,.095,gold);
      }
      if(B){
        fan(y+.012,.557);
        for(let i=-3;i<=3;i++)slope(i*.056,.77+.126*Math.cos(i*.402),.883,.033,.255,.045,gold,-i*.402);
      }
      if(C)round(0,y,.018,.983,.145,.86,gold);
      if(D)part(new THREE.ConeGeometry(.488,.389,8,1,false,Math.PI/8),0,y+.194,.44,1,1,1,gold);
    }else if(south){
      if(B)part(new THREE.ConeGeometry(.431,.316,12),-.468,y+.16,.438,1,1,1,accent);
      if(E)pergola(0,y,.072,1.315,pink);
      else planter(.434,y,.291,.46,pink);
    }else if(green){
      if(E)pergola(0,y,.057,1.314,0xaa58e7);
      else tree(-.466,y,.184,.593,lime);
      planter(.382,y,.425,.614,0x90b429);
    }else if(modern){
      block(0,top,.339,1.531,.103,.858,B?accent:trim);
      block(.328,y,-.328,.521,.171,.448,frame);
    }
    // Set equipment behind the roof ornament so the primary silhouette survives.
    if(level>=4&&!(coast&&(D||E))&&!(E&&(south||green))){
      const h=north?.455:japan?.315:red||paris?.364:loft&&E?.342:0;
      const x=loft?-.284:0,z=-.306;
      const w=loft?.702:.944;
      if(h>0)block(x,y,z,w*.726,h,.557,wall);
      if(level===4){
        block(x,y+h,z,.143,.107,.125,iron);
        part(cube,x,y+h+.116,z,w,.043,.474,0x154b87,.216);
        for(let i=-2;i<=2;i++)part(cube,x+i*w*.19,y+h+.14,z,.016,.016,.477,0x80c7ee,.216);
      }else{
        block(x,y+h,z,w,.299,.544,frame);
        for(const s of sides)block(x+s*w*.24,y+h+.048,z+.28,w*.418,.213,.028,light);
        block(x,y+h+.294,z,w+.09,.059,.663,trim);
        planter(x,y+h+.352,z,w*.86,south?pink:lime);
      }
    }
  }

  // Paved plot, recessed glass lobby and garden on either side of the path.
  block(0,0,0,1.943,.072,1.94,0xb9a28a);
  block(0,.072,0,1.897,.028,1.89,0xe5dac3);
  if(stepped||split){
    block(0,base,-.1,1.44,lobby,1.22,wall);
    if(split)for(const s of sides)block(s*.47,base+lobby,-.1,.5,top-base-lobby,1.22,modern?accent:s>0?0x975127:0xfff5de);
  }else block(0,base,-.1,1.44,top-base,1.22,wall);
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
    if(f&&stepped){
      gardenStep(y,f);
      continue;
    }
    // Side bays and the back stay detailed in all four road orientations.
    for(const s of sides){
      for(const z of [-.464,.164]){
        block(s*.724,y+.092,z,.031,.329,.275,frame);
        block(s*.743,y+.122,z,.018,.269,.224,z>0?lit:sky);
        block(s*.749,y+.085,z,.06,.028,.316,trim);
      }
      if(f&&split){
        block(s*.466,y+.118,-.724,.328,.31,.042,frame);
        block(s*.466,y+.142,-.751,.277,.256,.019,lit);
        continue;
      }
      block(s*.361,y+.103,-.72,.427,.31,.042,frame);
      block(s*.361,y+.128,-.748,.372,.256,.019,s<0?sky:lit);
      block(s*.361,y+.127,-.764,.022,.257,.018,frame);
    }
    if(!f)continue;
    if(variant){facade(y,f,lit);continue;}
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
  if(variant){
    crown();
    return finish();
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
return {designs,byId,geometry,floors,patterns,drawPattern,resolve};
})();
