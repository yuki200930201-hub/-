// Offline WebGL regression check. Same dependencies as render-benchmark.cjs.
// No connection to Firebase or a player's browser profile.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),assets=process.argv[2]||'.';

async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:720},hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=path.basename(url.pathname)||'index.html';
      if(['three.min.js','OrbitControls.js'].includes(file))return route.fulfill({path:path.join(assets,file)});
      if(url.hostname!=='town.test')return route.abort();
      if(file==='cloud-save.js')return route.fulfill({body:'',contentType:'text/javascript'});
      const local=path.join(root,file);
      if(file!=='game.js')return fs.existsSync(local)?route.fulfill({path:local}):route.abort();
      const source=fs.readFileSync(local,'utf8');
      const marker='if(typeof window.setupTownFriends';
      assert.ok(source.includes(marker));
      // Use the production codec, scene, camera, controls and dialog. Supply
      // only an in-memory, read-only friend session and inspect this test tab.
      const fixture=`
        const grid=Array(TOTAL).fill(null);
        grid[20*MAP_COLS+234]={id:'house',houseDesign:'coast',housePattern:'B',residentialLevel:4};
        grid[20*MAP_COLS+238]={id:'town_office'};
        for(let c=230;c<245;c++)grid[24*MAP_COLS+c]={id:'road',roadStyle:'sakura'};
        const publicMap=visitMap.encode(grid);
        const friend={
          uid:'me',register:async()=>({code:'0123456789ABCDEF0123',name:'私'}),
          rows:async()=>[{from:'me',to:'peer',toName:'桜の街',status:'accepted'}],
          town:async uid=>uid==='peer'?publicMap:null
        };
        window.inspectTown=()=>({saved:townSnapshot(),camera:camera.position.toArray(),
          target:controls.target.toArray(),overview,objects:scene.children.length});
        window.graphics=()=>({...renderer.info.memory});
        const render=renderer.render.bind(renderer);
        renderer.render=(world,eye)=>{
          if(world!==scene)window.inspectVisit={distance:eye.position.y,
            ids:world.children.map(m=>m.userData.buildingId).filter(Boolean)};
          return render(world,eye);
        };
      `;
      const body=source.replace(marker,fixture+marker)
        .replace('()=>townCloud?.friendSession(),townVisitLayout','()=>friend,townVisitLayout');
      return route.fulfill({body,contentType:'text/javascript'});
    });
    await page.addInitScript(()=>{
      const grid=Array(288*144).fill(null);
      grid[70*288+142]={id:'town_office',seed:231};
      grid[70*288+146]={id:'bank',seed:570};
      for(let c=139;c<=149;c++)grid[73*288+c]={id:'road'};
      localStorage.setItem('english-town-3d-save-v7',JSON.stringify({grid,highestTownLevel:15,
        land:{mode:'starter',starterSize:32},starterGuide:'complete-with-infrastructure',
        starterGuideRestrictions:false,materials:{iron:7},coin:80}));
    });
    await page.goto('http://town.test/');
    const tap=sel=>page.locator(sel).tap();
    await tap('#menuToggle');
    await tap('#toggleFps');
    await tap('#openFriends');
    const before=await page.evaluate(()=>inspectTown());
    const open=async selector=>{
      await tap(selector);
      await page.waitForFunction(()=>document.body.classList.contains('touring')&&
        document.querySelector('#tourLoading').hidden&&window.inspectVisit);
    };
    await open('.friend-view');
    assert.equal(await page.textContent('#tourName'),'桜の街');
    const view=await page.evaluate(()=>inspectVisit);
    assert.equal(view.ids.filter(id=>id==='road').length,15);
    assert.deepEqual(view.ids.filter(id=>id!=='road').sort(),['house','town_office']);
    await page.waitForFunction(()=>/\d+ FPS/.test(document.querySelector('#fpsCounter').textContent));
    assert.equal(await page.locator('#fpsCounter').evaluate(e=>getComputedStyle(e).opacity),'1');
    assert.equal(await page.locator('#mayorGift').evaluate(e=>getComputedStyle(e).opacity),'0');
    assert.equal(await page.locator('#bankGift').evaluate(e=>getComputedStyle(e).opacity),'0');
    await tap('#tourIn');
    await page.waitForFunction(y=>inspectVisit.distance<y*.9,view.distance);
    await tap('#tourFit');
    await page.waitForFunction(y=>Math.abs(inspectVisit.distance-y)<.001,view.distance);
    await tap('#tourMap');
    await page.locator('#friendZoom').fill('4');
    assert.ok(await page.locator('.friend-map').evaluate(el=>el.scrollLeft>600));
    const memory=await page.evaluate(()=>graphics());
    await open('#enterVisit3D');
    await page.keyboard.press('Escape');
    await page.locator('#friendPanel').waitFor({state:'visible'});
    await open('.friend-view');
    await tap('#tourExit');
    await page.locator('#friendsDialog').waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>inspectTown()),before);
    assert.deepEqual(await page.evaluate(()=>graphics()),memory);
    assert.equal(await page.locator('#fpsCounter').isVisible(),true);
    assert.equal(await page.locator('#gameMenu').getAttribute('aria-hidden'),'true');
    assert.deepEqual(errors,[]);
    console.log('3D scene, FPS, zoom, 2D focus, repeated visits, graphics cleanup and private town restoration passed.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
