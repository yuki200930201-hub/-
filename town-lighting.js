'use strict';
// Display only. No simulation time, rewards or save data depend on this clock.
const TownLighting=(()=>{
  const key='english-town-3d-time-of-day';
  const labels={morning:'朝',day:'昼',evening:'夕方',night:'夜'};
  const rgb=hex=>[(hex>>16)/255,(hex>>8&255)/255,(hex&255)/255];

  // Hemisphere, sunlight, atmospheric perspective and the sea change together.
  // Light from the sky stays strong enough to read the building plots at night.
  const day={
    sky:rgb(0xffffff),ground:rgb(0x8bbd82),ambient:1.05,
    sun:rgb(0xfff2d6),direct:.9,x:8,y:16,
    top:rgb(0xa9e0fb),horizon:rgb(0xe7f8ff),fog:rgb(0xcceeff),
    water:rgb(0xffffff),reflection:rgb(0),lamps:0
  };
  const morning={
    sky:rgb(0xffe3d8),ground:rgb(0xb09d87),ambient:.96,
    sun:rgb(0xffd293),direct:1.02,x:20,y:8,
    top:rgb(0x94cbeb),horizon:rgb(0xffe6c4),fog:rgb(0xffdfbd),
    water:rgb(0xffd4c5),reflection:rgb(0xffc273),lamps:.08
  };
  const evening={
    sky:rgb(0xe5b3cb),ground:rgb(0xc57b68),ambient:.92,
    sun:rgb(0xff994c),direct:1.1,x:-18,y:6,
    top:rgb(0x897fb9),horizon:rgb(0xffb17b),fog:rgb(0xfab287),
    water:rgb(0xd68aaa),reflection:rgb(0xff8338),lamps:.52
  };
  const twilight={
    sky:rgb(0xa2abf8),ground:rgb(0x886696),ambient:.87,
    sun:rgb(0xff9786),direct:.6,x:-14,y:5,
    top:rgb(0x575b9b),horizon:rgb(0xff99a0),fog:rgb(0xc58cb2),
    water:rgb(0x8b71ad),reflection:rgb(0xde6276),lamps:.88
  };
  const night={
    sky:rgb(0x85abf9),ground:rgb(0x546996),ambient:.78,
    sun:rgb(0x7baaff),direct:.52,x:-8,y:14,
    top:rgb(0x142448),horizon:rgb(0x496099),fog:rgb(0x374f84),
    water:rgb(0x425f9f),reflection:rgb(0x587abb),lamps:1
  };
  const fixed={morning,day,evening,night};
  const dawn={...twilight,x:15,reflection:rgb(0xf59295),lamps:.76};
  const stops=[[0,night],[4.5,night],[5.5,dawn],[6.75,morning],[9,day],
    [16,day],[17.5,evening],[18.5,twilight],[19.5,night],[24,night]];

  function period(hour){
    return hour<5||hour>=19?'night':hour<9?'morning':hour<16?'day':'evening';
  }
  function mix(a,b,t){
    if(a===b||t<=0)return a;
    if(t>=1)return b;
    const k=t*t*(3-2*t),value=(x,y)=>x+(y-x)*k;
    const result={};
    for(const name in a){
      const x=a[name],y=b[name];
      result[name]=Array.isArray(x)?x.map((v,i)=>value(v,y[i])):value(x,y);
    }
    return result;
  }
  function atHour(hour){
    for(let i=1;i<stops.length;i++){
      const [end,b]=stops[i];
      if(hour>end)continue;
      const [start,a]=stops[i-1];
      return mix(a,b,(hour-start)/(end-start));
    }
    return night;
  }
  function modeOrAuto(mode){
    return Object.prototype.hasOwnProperty.call(fixed,mode)?mode:'auto';
  }

  // Two small quads per street lamp: a camera-facing glow and light on the
  // pavement. Vehicle lights reuse the car transforms, including ramp slopes.
  function glowGeometry(spots){
    const positions=[],uv=[],radiance=[],indices=[];
    function quad(x,y,z,w,d,radius,color,power){
      const first=positions.length/3;
      const [r,g,b]=rgb(color);
      for(const u of [-1,1])for(const v of [-1,1]){
        positions.push(x+w*u,y,z+d*v);
        uv.push(u,v);
        radiance.push(r*power,g*power,b*power,radius);
      }
      indices.push(first,first+1,first+2,first+1,first+3,first+2);
    }
    for(const {x,y,z,color,spill} of spots){
      if(spill==='head'||spill==='tail'){
        quad(x,y,z,0,0,spill==='head'?.092:.075,color,.94);
        if(spill==='head')quad(x,.011,z+.14,.13,.201,0,color,.21);
      }else{
        const size=Math.min(.72,spill*1.17);
        quad(x,y,z,0,0,.08+size*.44,color,.67);
        quad(x,y-spill,z,size,size,0,color,.31);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setAttribute('radiance',new THREE.Float32BufferAttribute(radiance,4));
    geo.setIndex(indices);
    return geo;
  }
  function glowMaterial(lamps){
    return new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
      uniforms:{brightness:lamps},
      vertexShader:`
        attribute vec4 radiance;
        varying vec3 tint;
        varying vec2 offset;
        void main(){
          vec4 p=vec4(position,1.0);
          float radius=radiance.a*length(modelViewMatrix[0].xyz);
          #ifdef USE_INSTANCING
            p=instanceMatrix*p;
            radius*=length(instanceMatrix[0].xyz);
          #endif
          vec4 eye=modelViewMatrix*p;
          eye.xyz+=vec3(uv,0.24)*radius;
          gl_Position=projectionMatrix*eye;
          tint=radiance.rgb;
          offset=uv;
        }`,
      fragmentShader:`
        uniform float brightness;
        varying vec3 tint;
        varying vec2 offset;
        void main(){
          float falloff=max(0.0,1.0-length(offset));
          gl_FragColor=vec4(tint,brightness*falloff*falloff);
        }`
    });
  }

  // Keep a single uniform for lit windows and lamps across both scenes.
  // The category filter and coastal ground shaders can still wrap this hook.
  function create(world,panel,ocean,lockedLand){
    const lit=new WeakSet(),lamps={value:0};
    const glows=new WeakMap(),glowing=new WeakSet(),glow=glowMaterial(lamps);
    const water=ocean.material.uniforms;
    let mode='auto',stamp=-1,current,from,target,start;
    try{mode=modeOrAuto(localStorage.getItem(key));}catch{/* Storage disabled. */}
    const status=panel.querySelector('#townTimeStatus');
    panel.querySelector('input[value="'+mode+'"]').checked=true;
    function choose(){
      let label;
      if(mode==='auto'){
        const date=new Date();
        const hour=date.getHours()+date.getMinutes()/60+date.getSeconds()/3600;
        target=atHour(hour);
        label='端末時刻 '+date.toTimeString().slice(0,5)+' ・ '+labels[period(hour)];
      }else{
        target=fixed[mode];
        label=labels[mode]+'に固定中';
      }
      if(status.textContent!==label)status.textContent=label;
    }
    panel.addEventListener('change',event=>{
      mode=modeOrAuto(event.target.value);
      try{localStorage.setItem(key,mode);}catch{/* Keep the session preference. */}
      choose();
      start=performance.now();
      from=window.matchMedia('(prefers-reduced-motion: reduce)').matches?null:current;
    });
    function refresh(){stamp=-1;}
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('pageshow',refresh);
    choose();
    function update(now){
      if(mode==='auto'){
        const second=Math.floor(Date.now()/1000);
        if(second!==stamp){stamp=second;choose();}
      }
      if(from&&now-start>=800)from=null;
      const frame=from?mix(from,target,(now-start)/800):target;
      if(frame===current)return;
      current=frame;
      lamps.value=frame.lamps;
      glow.visible=frame.lamps>.08;
      water.seaTint.value.fromArray(frame.water);
      water.glint.value.fromArray(frame.reflection);
      water.sunSide.value=frame.x/20;
      lockedLand.material.color.setRGB(frame.sky[0],frame.sky[1],frame.sky[2]);
      const css=c=>'rgb('+c.map(n=>Math.round(n*255)).join(',')+')';
      world.style.setProperty('--sky-top',css(frame.top));
      world.style.setProperty('--sky-bottom',css(frame.horizon));
    }
    function apply(sky,sun,fog,target,distance){
      sky.color.fromArray(current.sky);
      sky.groundColor.fromArray(current.ground);
      sky.intensity=current.ambient;
      sun.color.fromArray(current.sun);
      sun.intensity=current.direct;
      sun.target.position.copy(target);
      sun.position.set(current.x,current.y,10).add(target);
      fog.color.fromArray(current.fog);
      // Follow the view, including the coastal starting plots and friend tours.
      const span=THREE.MathUtils.clamp(Math.ceil(distance*.6),6,24),shadow=sun.shadow.camera;
      if(shadow.right!==span){
        shadow.left=shadow.bottom=-span;shadow.top=shadow.right=span;shadow.updateProjectionMatrix();
      }
    }
    function addGlows(source){
      const geometry=source.geometry,spots=geometry.userData.lampSpots;
      if(!spots||glowing.has(source))return;
      glowing.add(source);
      let shape=glows.get(geometry);
      if(!shape){
        shape=glowGeometry(spots);
        glows.set(geometry,shape);
        geometry.addEventListener('dispose',()=>shape.dispose());
      }
      const light=source.isInstancedMesh?new THREE.InstancedMesh(shape,glow,0):new THREE.Mesh(shape,glow);
      if(source.isInstancedMesh){
        light.instanceMatrix=source.instanceMatrix;
        light.onBeforeRender=()=>{light.count=source.count;};
      }
      light.name='lamp-glow';
      light.frustumCulled=false;
      light.layers.set(1);
      source.add(light);
    }
    function attach(material,part){
      if(lit.has(material))return;
      const windows=!!part.geometry?.attributes.townLight;
      const outdoor=part.name.startsWith('landscape-')&&!material.isShaderMaterial;
      if(!windows&&!outdoor)return;
      lit.add(material);
      const compile=material.onBeforeCompile,cache=material.customProgramCacheKey();
      material.customProgramCacheKey=()=>cache+(windows?':town-lights':':moonlight');
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer);
        shader.uniforms.townNight=lamps;
        shader.fragmentShader='uniform float townNight;\n'+shader.fragmentShader;
        if(windows){
          shader.vertexShader='attribute vec3 townLight; varying vec3 vTownLight;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nvTownLight = townLight;');
          shader.fragmentShader='varying vec3 vTownLight;\n'+shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
              float lamp = max(vTownLight.r, max(vTownLight.g, vTownLight.b));
              diffuseColor.rgb *= 1.0 - 0.85 * lamp * townNight;
              totalEmissiveRadiance += vTownLight * townNight;`);
        }else{
          // A little blue skylight also reaches very green grass and leaves.
          shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',
            'gl_FragColor.rgb += vec3(0.01,0.042,0.17)*townNight*townNight;\n#include <fog_fragment>');
        }
      };
      material.needsUpdate=true;
    }
    update(performance.now());
    return {update,apply,attach,addGlows,get frame(){return current;}};
  }
  return {create,period,atHour,modeOrAuto};
})();
