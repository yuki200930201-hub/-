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
          const residenceTestCell=71*MAP_COLS+143;
          if(!localStorage.getItem(KEY)){
            const old=JSON.parse(blankTownSnapshot());
            delete old.land.startEdge; // Existing centered town.
            delete old.seenAchievements;
            old.solved=1;old.starterGuide='paused';old.starterGuideRestrictions=false;
            old.grid[residenceTestCell]={id:'mayor_residence',seed:1};
            old.grid[residenceTestCell+3*MAP_COLS+1]={id:'road'};
            localStorage.setItem(KEY,JSON.stringify(old));
          }
          window.residenceTest={
            earn(){state.missions.best.streak=15;update();save(false);},
            aim(distance,angle){
              const m=meshes[residenceTestCell];
              m.scale.set(1.3,1,1.3);
              controls.target.copy(m.position);
              camera.position.setFromSphericalCoords(distance,.8,angle).add(controls.target);
              controls.update();
            },
            offset(){
              const m=meshes[residenceTestCell],r=residenceGift.getBoundingClientRect();
              const top=new THREE.Vector3(0,1.377,.051).applyMatrix4(m.children[0].matrixWorld).project(camera);
              return [r.x+r.width/2-(1+top.x)*innerWidth/2,r.y+r.height/2-(1-top.y)*innerHeight/2,r.width];
            },
            read:()=>JSON.parse(localStorage.getItem(KEY)).seenAchievements
          };
          `+marker);
        return route.fulfill({contentType:'text/javascript',body:script});
      }
      return fs.existsSync(local)?route.fulfill({path:local}):route.abort();
    });
    await page.goto('http://town.test/');
    const mark=page.locator('#residenceGift');
    assert(await mark.isHidden());
    assert.deepEqual(await page.evaluate(()=>residenceTest.read()),['はじまりの一問']);
    await page.evaluate(()=>residenceTest.earn());
    await mark.waitFor({state:'visible'});
    await page.reload();
    await mark.waitFor({state:'visible'});
    for(const [distance,angle] of [[12,Math.PI],[60,0],[18,.65]]){
      const [dx,dy,width]=await page.evaluate(async args=>{
        residenceTest.aim(...args);
        await new Promise(resolve=>requestAnimationFrame(resolve));
        return residenceTest.offset();
      },[distance,angle]);
      assert.equal(width,44);assert(Math.abs(dx)<.51&&Math.abs(dy+11)<.51);
    }
    await mark.tap();
    await page.waitForSelector('#achievementDialog[open]');
    assert.equal(await page.locator('#achievementList article').first().locator('h3').innerText(),'集中の達人');
    assert.equal(await page.locator('.badge-new').count(),1);
    assert(await mark.isHidden());
    assert.deepEqual(await page.evaluate(()=>residenceTest.read()),['はじまりの一問','集中の達人']);
    await page.tap('#achievementDialog .close-menu');
    await page.setViewportSize({width:600,height:820});
    await page.reload();
    await page.evaluate(()=>residenceTest.earn());
    assert(await mark.isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS legacy baseline, new medal, reload, camera tracking, tap, read state');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
