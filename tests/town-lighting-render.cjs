// Run with the same local Playwright and Three.js r128 files as category-focus-render.cjs.
// A fresh guest town in Tokyo. No requests to Firebase or changes to a real town.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),assets=process.argv[2]||'.';

function fixture(){
  // Advance the real game loop on demand. This avoids saturating software
  // WebGL while Playwright is waiting for a touch target to settle.
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>{
    if(callback.name!=='animate')return raf(callback);
    window.drawTownFrame=callback;
    return 0;
  };
  if(!localStorage.getItem(KEY)){
    const town=JSON.parse(blankTownSnapshot());
    town.starterGuide=COMPLETED_STARTER_GUIDE;
    town.starterGuideRestrictions=false;
    town.highestTownLevel=20;
    town.population=25;
    town.grid[11*MAP_COLS+143]={id:'house',houseDesign:'brick',housePattern:'B',residentialLevel:2,seed:6};
    for(let x=137;x<152;x++)town.grid[13*MAP_COLS+x]={id:'road',roadStyle:'avenue'};
    localStorage.setItem(KEY,JSON.stringify(town));
  }
  window.lightingSample=()=>{
    const get=name=>scene.getObjectByName(name);
    const house=meshes[11*MAP_COLS+143],ocean=get('landscape-ocean');
    let windows=false;
    house.traverse(m=>{
      if(m.geometry?.attributes.townLight?.array.some(x=>x>0))windows=true;
    });
    const car=get('traffic-trim'),paving=get('road-paving');
    const follows=mesh=>mesh.children.some(m=>m.name==='lamp-glow'&&m.instanceMatrix===mesh.instanceMatrix);
    return {
      sky:scene.children.find(m=>m.isHemisphereLight).color.getHex(),
      sea:ocean.material.uniforms.seaTint.value.getHex(),
      windows,headlights:follows(car),streetlights:follows(paving),
      glow:get('lamp-glow').material.visible,
      save:localStorage.getItem(KEY),error:renderer.getContext().getError()
    };
  };
}

async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,
      hasTouch:true,timezoneId:'Asia/Tokyo',reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/WebGL|shader/i.test(m.text()))errors.push(m.text());});
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=path.basename(url.pathname)||'index.html';
      if(['three.min.js','OrbitControls.js'].includes(file))return route.fulfill({path:path.join(assets,file)});
      if(url.hostname!=='town.test')return route.abort();
      if(['cloud-save.js','friends.js'].includes(file))return route.fulfill({body:'',contentType:'text/javascript'});
      const local=path.join(root,file);
      if(file!=='game.js')return fs.existsSync(local)?route.fulfill({path:local}):route.abort();
      const source=fs.readFileSync(local,'utf8'),marker='rebuildLandMask();load();';
      assert.ok(source.includes(marker));
      return route.fulfill({body:source.replace(marker,'('+fixture+')();'+marker),contentType:'text/javascript'});
    });
    const time=hour=>page.clock.setFixedTime(new Date('2026-12-28T'+hour+':00+09:00'));
    const status=text=>page.waitForFunction(t=>document.getElementById('townTimeStatus').textContent===t,text);
    const sample=()=>page.evaluate(()=>lightingSample());
    const tap=selector=>page.locator(selector).tap();
    const draw=()=>page.evaluate(()=>drawTownFrame());
    await time('12:30');
    await page.goto('http://town.test/');
    await status('端末時刻 12:30 ・ 昼');
    const day=await sample();
    assert.equal(day.glow,false);
    assert.equal(day.sea,0xffffff);
    assert.ok(day.windows&&day.streetlights&&day.headlights);
    await time('21:00');
    await draw();
    await status('端末時刻 21:00 ・ 夜');
    const night=await sample();
    assert.equal(night.glow,true);
    assert.notEqual(night.sky,day.sky);
    assert.notEqual(night.sea,day.sea);
    assert.equal(night.save,day.save);
    await tap('#menuToggle');
    await page.locator('#townTime').evaluate(el=>Promise.all(el.closest('aside').getAnimations().map(a=>a.finished)));
    const colours=new Set();
    for(const [mode,title] of [['morning','朝'],['day','昼'],['evening','夕方'],['night','夜']]){
      const input=page.locator('#townTime input[value='+mode+']');
      const rect=await input.boundingBox();
      assert.ok(rect.width>=44&&rect.height>=44&&rect.x>=0&&rect.x+rect.width<=390);
      await input.tap();
      await status(title+'に固定中');
      await draw();
      const data=await sample();
      assert.equal(data.error,0);
      assert.equal(data.save,day.save);
      colours.add(data.sky);
    }
    assert.equal(colours.size,4);
    await time('12:30');
    await page.reload();
    await status('夜に固定中');
    assert.equal((await sample()).sky,night.sky);
    await tap('#menuToggle');
    await tap('#townTime input[value=auto]');
    await draw();
    await status('端末時刻 12:30 ・ 昼');
    await page.waitForFunction(()=>lightingSample().sky===0xffffff);
    assert.deepEqual(errors,[]);
    console.log('Device time, all five choices, saved display, streetlights, cars, windows and unchanged guest save passed.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
