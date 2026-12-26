// Run with Node + Playwright and local Three.js r128 and OrbitControls.js.
// Uses a new offline browser context. Never loads cloud code or writes a real save.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const assets = process.argv[2] || '.';
const frames = Number(process.env.FRAMES || 10);
async function main(){
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM || undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-precise-memory-info']
  });
  try {
    for(const n of [100,300,500]){
      const page = await browser.newPage({viewport:{width:1024,height:768},deviceScaleFactor:1});
      const errors = [];
      page.on('pageerror', e=>{errors.push(e.message); console.error(e);});
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        const file=path.basename(url.pathname)||'index.html';
        if(['cloud-save.js','friends.js'].includes(file))return route.fulfill({body:'',contentType:'text/javascript'});
        if(['three.min.js','OrbitControls.js'].includes(file))return route.fulfill({path:path.join(assets,file)});
        if(url.hostname!=='town.test')return route.abort();
        if(file==='game.js'){
          const source=fs.readFileSync(path.join(root,file),'utf8');
          const marker='rebuildLandMask();load();';
          if(!source.includes(marker))throw Error('Benchmark injection point changed');
          return route.fulfill({contentType:'text/javascript',body:source.replace(marker,
            'window.bench={sync,refreshSwitchedTown,renderState:()=>({homeDetails,roadBatches,animatedBuildings,tintHome}),state,landMap,homeCatalog,BUILDINGS,COMPLETED_STARTER_GUIDE,setup(){rebuildLandMask();refreshLandOverlay();sync()},view(){return {renderer,scene,camera,controls,meshes}}};'+marker)});
        }
        const local=path.join(root,file);
        return fs.existsSync(local)?route.fulfill({path:local}):route.abort();
      });
      await page.goto('http://town.test/');
      if(errors.length)throw Error(errors[0]);
      await page.mouse.move(512,384);
      const result=await page.evaluate(async({n,frames})=>{
        if(THREE.REVISION!=='128')throw Error('Use Three r128');
        const {state,landMap,homeCatalog,BUILDINGS,COMPLETED_STARTER_GUIDE,setup,view}=window.bench;
        const {renderer,scene,camera,controls,meshes}=view();
        const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
        state.starterGuide=COMPLETED_STARTER_GUIDE;
        state.land.bought=landMap.plots.map(p=>p.id);
        const types=['house','tower','future_home','eco_tower','mega_tower'];
        const keys=['house','tower','smartHome','ecoTower','megaTower'];
        const rows=n/20, counts=types.map(()=>0);
        for(let i=0;i<n;i++){
          const r=Math.floor(i/20), c=i%20;
          const t=(7*c+3*r)%20;
          const kind=t<8?0:t<13?1:t<16?2:t<18?3:4;
          const id=types[kind], k=counts[kind]++, catalog=homeCatalog(id);
          const spec=BUILDINGS.find(b=>b.id===id);
          const road=72-7*Math.floor(rows/4)+Math.floor(r/2)*7;
          const col=114+c*3, row=road+(r%2?1:-spec.rows), anchor=row*288+col;
          for(let j=0;j<3;j++)state.grid[road*288+col+j]={id:'road'};
          const item={id,seed:i+1,residentialLevel:1+k%5};
          item[keys[kind]+'Design']=catalog.designs[Math.floor(k/5)%5].id;
          if(catalog.patterns)item[keys[kind]+'Pattern']=catalog.patterns[Math.floor(k/25)%5];
          for(let y=0;y<spec.rows;y++)for(let x=0;x<spec.cols;x++){
            const j=anchor+y*288+x;
            if(state.grid[j])throw Error('Invalid fixture');
            state.grid[j]=j===anchor?item:{id:'occupied',anchor};
          }
        }
        setup();
        let roads=0, homes=0;
        for(const m of meshes)if(m){
          if(m.userData.buildingId==='road')roads++;
          else {homes++;m.scale.set(1.3,1,1.3);}
        }
        if(homes!==n)throw Error('Building count mismatch');
        controls.target.set(0,0,0);
        camera.position.setFromSphericalCoords(88,Math.PI/6,.18);
        controls.update();
        // Include GPU completion. Without the readback, headless Chromium can queue
        // several frames and report display refresh rate while the GPU is behind.
        const pixel=new Uint8Array(4);
        const next=()=>new Promise(resolve=>requestAnimationFrame(()=>{
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          resolve(performance.now());
        }));
        for(let i=0;i<3;i++)await next();
        const unique=new Set();
        scene.traverseVisible(o=>{
          if(!o.geometry)return;
          unique.add(o.geometry);
        });
        let bytes=0;
        for(const g of unique)for(const a of [...Object.values(g.attributes),g.index])bytes+=a?.array.byteLength||0;
        const samples=[];
        let start=await next(),last=start;
        for(let i=0;i<frames;i++){
          const now=await next();
          samples.push(now-last);
          last=now;
        }
        if(controls.target.length()>.001||Math.abs(camera.position.length()-88)>.001)throw Error('Camera moved');
        const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        if(meshes.some(m=>m&&!frustum.containsPoint(m.position)))throw Error('Map outside view');
        samples.sort((a,b)=>a-b);
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL error');
        return {n,roads,counts,gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          size:[gl.drawingBufferWidth,gl.drawingBufferHeight],frames,
          fps:+(1000*frames/(last-start)).toFixed(2),medianMs:Math.round((samples[Math.floor(frames/2)]+samples[Math.floor((frames-1)/2)])/2),
          ...renderer.info.render,visibleGeometryMiB:+(bytes/1048576).toFixed(1),
          heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576)};
      },{n,frames});
      console.log(JSON.stringify(result));
      if(n===100&&process.env.CHECK_RENDER)await page.evaluate(async()=>{
        const {state,sync,view,refreshSwitchedTown}=window.bench;
        const {renderer,meshes,camera,controls}=view();
        const {roadBatches,homeDetails,animatedBuildings,tintHome}=window.bench.renderState();
        const gl=renderer.getContext();
        const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
        const check=(v,msg)=>{if(!v)throw Error(msg)};
        function checkRoads(){
          const direct=meshes.filter(m=>m?.userData.buildingId==='road');
          const hidden=direct.filter(m=>!m.children[0].visible);
          const keys=new Set();
          for(const b of roadBatches.values()){
            for(let i=0;i<b.count;i++){
              const mat=new THREE.Matrix4();
              b.getMatrixAt(i,mat);
              mat.premultiply(b.matrixWorld);
              keys.add(mat.elements.map(x=>x.toFixed(4)).join(','));
            }
          }
          check(keys.size===hidden.length,'batch count mismatch '+keys.size+' vs '+hidden.length);
          for(const m of hidden){
            check(keys.has(m.children[0].matrixWorld.elements.map(x=>x.toFixed(4)).join(',')),'batch transform mismatch');
          }
          check(direct.length===state.grid.filter(c=>c?.id==='road').length,'stale road');
        }
        await next();
        checkRoads();
        check(homeDetails.size>0&&Array.from(homeDetails).every(([g,count])=>g.drawRange.count===count&&count>0&&count<g.index.count),'far lod');
        const serialized=JSON.stringify(state.grid);
        const zoom=d=>{camera.position.setFromSphericalCoords(d,.92,.65);controls.update()};
        zoom(48);await next();
        check([...homeDetails.keys()].every(g=>isFinite(g.drawRange.count)),'hysteresis');
        zoom(12);await next();
        check([...homeDetails.keys()].every(g=>g.drawRange.count===Infinity),'detail missing');
        check(JSON.stringify(state.grid)===serialized,'changed save');
        check(animatedBuildings.every(m=>m.tickFacility),'stale animation');
        const a=meshes.find(m=>m?.userData.buildingId==='house');
        tintHome(a,new THREE.Color(0xff0000));
        check(a.children[0].material.color.g<.5,'tint');
        tintHome(a,null);
        check(a.children[0].material.color.g===1,'tint reset');
        state.grid.fill(null);
        for(let j=-10;j<=10;j++){
          state.grid[72*288+144+j]={id:'road',roadStyle:'avenue'};
          state.grid[(72+j)*288+144]={id:'road',roadStyle:'smart'};
        }
        sync();await next();checkRoads();
        check(meshes[72*288+144].children.length===2,'no signals');
        state.grid[72*288+144]=null;sync();await next();checkRoads();
        check(!meshes[72*288+144],'stale crossing');
        state.grid.fill(null);refreshSwitchedTown();await next();
        check(!roadBatches.size&&!animatedBuildings.length,'stale city');
        check(gl.getError()===gl.NO_ERROR,'WebGL error');
      });
      if(errors.length)throw Error(errors[0]);
      await page.close();
    }
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
