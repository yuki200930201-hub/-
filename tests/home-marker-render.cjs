// Same local Three.js r128 + Playwright setup as render-benchmark.cjs.
// Only a fresh browser context and a synthetic guest town are used.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),assets=process.argv[2]||'.';
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:820,height:600},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=path.basename(url.pathname)||'index.html';
      if(['three.min.js','OrbitControls.js'].includes(file))return route.fulfill({path:path.join(assets,file)});
      if(url.hostname!=='town.test')return route.abort();
      if(['cloud-save.js','friends.js'].includes(file))return route.fulfill({body:'',contentType:'text/javascript'});
      const local=path.join(root,file);
      if(file==='game.js'){
        const marker='rebuildLandMask();load();';
        const script=fs.readFileSync(local,'utf8').replace(marker,`
          const cell=71*MAP_COLS+143;
          if(!localStorage.getItem(KEY)){
            const d=JSON.parse(blankTownSnapshot());
            delete d.land.startEdge; // Existing centered town.
            d.starterGuide='paused';d.starterGuideRestrictions=false;d.materials.iron=1;
            d.grid[cell]={id:'house',seed:37,residentialLevel:0};
            d.grid[cell+2*MAP_COLS]={id:'road'};
            localStorage.setItem(KEY,JSON.stringify(d));
          }
          window.homeTest={
            read:()=>[state.grid[cell].residentialLevel,state.materials.iron,state.grid[cell].nextUpgradeCost??null],
            aim(distance,angle){
              const m=meshes[cell];
              m.scale.set(1.3,1,1.3);
              controls.target.copy(m.position);
              camera.position.setFromSphericalCoords(distance,.8,angle).add(controls.target);
              controls.update();
            },
            offset(){
              const m=meshes[cell],r=document.querySelector('#homeUpgradeMarkers button').getBoundingClientRect();
              const top=m.position.clone();
              top.y=new THREE.Box3().setFromObject(m).max.y;
              top.project(camera);
              return [r.x+r.width/2-(1+top.x)*innerWidth/2,r.y+r.height/2-(1-top.y)*innerHeight/2,r.width];
            },
            add(){changeResource('iron',1);update();save(false);},
            missingSupply(){
              state.highestTownLevel=2;
              state.grid[cell].nextUpgradeCost={wood:2};
              state.materials.wood=2;
              update();
            },
            supply(){
              state.grid[cell-5]={id:'water_tower',seed:1};
              state.grid[cell+5]={id:'wind_plant',seed:2};
              sync();update();
            },
            dense(n){
              state.grid.fill(null);
              state.highestTownLevel=70;
              state.materials=Object.fromEntries(Object.keys(MATERIALS).map(k=>[k,999]));
              state.land.bought=landMap.plots.map(p=>p.id);
              rebuildLandMask();
              for(let i=0;i<n;i++){
                const row=Math.floor(i/25),col=i%25;
                const anchor=(52+row*2)*MAP_COLS+119+col*2;
                state.grid[anchor]={id:'house',seed:i+1,residentialLevel:1};
                for(const d of [1,MAP_COLS,MAP_COLS+1])state.grid[anchor+d]={id:'occupied',anchor};
              }
              refreshSwitchedTown();
              for(const m of meshes)if(m)m.scale.set(1.3,1,1.3);
              controls.target.set(0,0,0);
              camera.position.setFromSphericalCoords(108,.6,.3);
              controls.update();
            }
          };
          `+marker);
        return route.fulfill({contentType:'text/javascript',body:script});
      }
      return fs.existsSync(local)?route.fulfill({path:local}):route.abort();
    });
    await page.goto('http://town.test/');
    page.setDefaultTimeout(30000);
    const mark=page.locator('#homeUpgradeMarkers button').first();
    const read=()=>page.evaluate(()=>homeTest.read());
    const tap=async()=>{
      const r=await mark.boundingBox();
      await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
      await page.waitForSelector('#actionConfirm.open');
    };
    assert.deepEqual(await read(),[0,1,null]);
    assert(await mark.isHidden());
    await page.evaluate(()=>homeTest.add());
    await mark.waitFor({state:'visible'});
    assert.deepEqual(await read(),[0,2,null]);
    const toggle=page.locator('#toggleHomeArrows');
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    await page.tap('#menuToggle');
    await toggle.tap();
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    assert(await mark.isHidden());
    assert(await page.isHidden('#fpsCounter'));
    await page.reload();
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    assert(await mark.isHidden());
    await page.tap('#menuToggle');
    await toggle.tap();
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    await page.tap('#closeMenu');
    assert.deepEqual(await read(),[0,2,null]);
    console.log('PASS menu toggle, disabled after reload, re-enabled without payment');
    await mark.waitFor({state:'visible'});
    for(const args of [[12,Math.PI],[60,0],[18,.65]]){
      const [dx,dy,width]=await page.evaluate(async args=>{
        homeTest.aim(...args);
        await new Promise(resolve=>requestAnimationFrame(resolve));
        return homeTest.offset();
      },args);
      assert.equal(width,44);assert(Math.abs(dx)<.51&&Math.abs(dy+11)<.51);
    }
    assert.equal(await mark.getAttribute('data-ready'),'true');
    await tap();
    assert.deepEqual(await read(),[0,2,{iron:2}]);
    await page.tap('#confirmAction');
    await mark.waitFor({state:'hidden'});
    assert.deepEqual(await read(),[1,0,null]);
    await page.tap('#finishUnlockSummary');
    await page.evaluate(()=>{homeTest.aim(18,.65);homeTest.missingSupply();});
    await mark.waitFor({state:'visible'});
    assert.equal(await mark.getAttribute('data-ready'),'false');
    await tap();
    assert(await page.isDisabled('#confirmAction'));
    assert.match(await page.innerText('#confirmDetails'),/現在の需要を満たしていないインフラ 水道・電気/);
    await page.tap('#cancelAction');
    await page.tap('#menuToggle');
    await toggle.tap();
    assert(await mark.isHidden());
    await page.evaluate(()=>homeTest.supply());
    assert(await mark.isHidden());
    await toggle.tap();
    await page.tap('#closeMenu');
    await page.waitForSelector('#homeUpgradeMarkers button[data-ready="true"]');
    await tap();
    assert(await page.isEnabled('#confirmAction'));
    await page.tap('#confirmAction');
    await mark.waitFor({state:'hidden'});
    assert.deepEqual(await read(),[2,0,null]);
    console.log('PASS earned stock, no premature roll, reload, camera, touch, payment, supply shortage');
    const visible=await page.evaluate(async()=>{
      homeTest.dense(500);
      await new Promise(resolve=>requestAnimationFrame(resolve));
      return Array.from(document.querySelectorAll('#homeUpgradeMarkers button:not([hidden])'),b=>{
        const {x,y}=b.getBoundingClientRect();
        return {x,y};
      });
    });
    assert(visible.length>10&&visible.length<500);
    for(const [i,a] of visible.entries())for(const b of visible.slice(i+1)){
      assert(Math.abs(a.x-b.x)>=44||Math.abs(a.y-b.y)>=44);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 500 houses,',visible.length,'non-overlapping visible arrows');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
