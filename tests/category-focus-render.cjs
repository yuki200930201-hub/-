// Offline Playwright + Three.js r128 (same assets as render-benchmark.cjs).
// Compare actual WebGL pixels in a disposable guest town, without Firebase.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),assets=process.argv[2]||'.';

function fixture(){
  const home=70*MAP_COLS+140,near=home+3,tower=home+6,plot=home+6*MAP_COLS+5;
  const data=JSON.parse(blankTownSnapshot());
  delete data.land.startEdge; // Existing centered town.
  data.starterGuide=COMPLETED_STARTER_GUIDE;
  data.starterGuideRestrictions=false;
  data.highestTownLevel=53;
  data.coin=100;
  data.grid[home]={id:'house',residentialLevel:2,seed:4,houseDesign:'coast',housePattern:'B'};
  // The same facade must support two different results. The water tower
  // serves the closest 80 + 12 demand, leaving 8 for the farther 12.
  data.grid[near]={...data.grid[home]};
  data.grid[tower-3*MAP_COLS]={id:'tower',residentialLevel:5,seed:1};
  data.grid[plot]={id:'house',residentialLevel:0,seed:7};
  data.grid[tower]={id:'water_tower',seed:2};
  data.grid[home+6*MAP_COLS]={id:'park',seed:3};
  data.grid[home-7]={id:'small_fire_station',seed:5};
  data.grid[home+7*MAP_COLS-2]={id:'cafe',seed:6};
  for(let i=0;i<8;i++)data.grid[home+3*MAP_COLS+i]={id:'road',roadStyle:'brick'};
  localStorage.setItem(KEY,JSON.stringify(data));
  // Draw manually to keep lighting, camera and model scale fixed across samples.
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn);
  window.checkFocus={
    setup(){
      for(const m of meshes)if(m&&m.userData.buildingId!=='road')m.scale.set(1.3,1,1.3);
      controls.target.set(0,0,0);
      camera.position.setFromSphericalCoords(14,.32,0);
      controls.update();
    },
    read(coast=false){
      const x=coast?MAP_EDGE_X:0;
      controls.target.x=x;
      camera.position.setFromSphericalCoords(coast?32:14,.32,0).add(controls.target);
      controls.update();
      categoryFocus.render();
      const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const pixels=new Uint8Array(4*w*h);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      function sample(point,r){
        const v=point.clone().project(camera);
        const cx=Math.round((1+v.x)*w/2),cy=Math.round((1+v.y)*h/2);
        let colour=0,white=0,green=0,red=0,rgb=0;
        for(let y=cy-r;y<cy+r;y++)for(let x=cx-r;x<cx+r;x++){
          const i=(y*w+x)*4,a=pixels[i],b=pixels[i+1],c=pixels[i+2];
          const spread=Math.max(a,b,c)-Math.min(a,b,c);
          rgb=(rgb*31+(a<<16)+(b<<8)+c)>>>0;
          if(spread>12)colour++;
          if(b>a+35&&b>c+55&&a>c)green++;
          if(a>b+90&&a>c+90)red++;
          if(spread<3&&a>=180&&pixels[i+3]===255)white++;
        }
        return {colour,white,green,red,rgb};
      }
      const edges=scene.getObjectByName('category-home-edges');
      return {error:gl.getError(),edges:edges?.visible?edges.count:0,range:!!leisureCoverageGroup,
        home:sample(meshes[home].position,20),tower:sample(meshes[tower].position,20),
        near:sample(meshes[near].position,20),plot:sample(meshes[plot].position,14),
        road:sample(meshes[home+3*MAP_COLS+4].position,10),
        ground:sample(new THREE.Vector3(x,0,-3),25),
        sea:sample(new THREE.Vector3(x+5.5,0,0),15)};
    }
  };
}

async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:720},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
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
    await page.goto('http://town.test/');
    await page.evaluate(()=>checkFocus.setup());
    const focus=()=>page.locator('body').getAttribute('data-focus-category');
    const tap=selector=>page.locator(selector).tap();
    const choose=async name=>{
      await page.locator('.category-picker-item').filter({has:page.getByText(name,{exact:true})}).tap();
      assert.equal(await focus(),name==='ツール'?null:name);
    };
    const read=async(coast=false)=>{
      const view=await page.evaluate(edge=>checkFocus.read(edge),coast);
      assert.equal(view.error,0);
      return view;
    };
    const save=()=>page.evaluate(()=>localStorage.getItem('english-town-3d-save-v7'));
    const before=await save(),normal=await read();
    assert.ok(normal.ground.colour>2000&&normal.home.colour>100&&normal.tower.colour>100);
    assert.ok((await read(true)).sea.colour>850);
    await tap('#menuToggle');
    await choose('住宅');
    const houses=await read();
    assert.ok((await page.locator('#gameMenu').boundingBox()).y>360);
    assert.deepEqual(houses.home,normal.home);
    assert.ok(houses.tower.white>1500&&houses.ground.white>2400&&houses.road.white>375);
    assert.ok((await read(true)).sea.white>850);
    await tap('.category-back');
    assert.equal(await focus(),null);
    assert.deepEqual(await read(),normal);
    await choose('道路');
    const roads=await read();
    assert.ok(roads.home.white>1500&&roads.tower.white>1500&&roads.ground.white>2400);
    assert.deepEqual(roads.road,normal.road);
    await tap('.category-back');
    await choose('公園');
    const withRange=await read();
    assert.ok(withRange.range&&withRange.home.green>1500&&withRange.near.green>1500);
    await tap('.leisure-range-toggle');
    const park=await read();
    assert.ok(!park.range&&park.edges===3&&park.ground.white>2400);
    assert.deepEqual(park.home,withRange.home);
    assert.ok(park.plot.white>750);
    await tap('.category-back');
    for(const name of ['消防','娯楽']){
      await choose(name);
      const view=await read();
      assert.ok(view.home.green>1500&&view.near.red>1500,name);
      assert.ok(view.plot.white>750);
      await tap(name==='消防'?'#fireCoverageToggle':'.leisure-range-toggle');
      const hiddenRange=await read();
      assert.deepEqual(hiddenRange.home,view.home);
      assert.deepEqual(hiddenRange.near,view.near);
      await tap('.category-back');
    }
    await choose('産業');
    const industry=await read();
    assert.ok(industry.edges===0&&industry.home.white>1500&&industry.near.white>1500);
    await tap('.category-back');
    await choose('水道');
    const water=await read();
    assert.ok(water.edges===3&&water.home.red>1500&&water.near.green>1500);
    assert.ok(water.plot.white>750&&water.ground.white>2400);
    assert.deepEqual(water.tower,normal.tower);
    await tap('[data-build-id="water_tower"]');
    assert.equal(await focus(),null);
    assert.equal((await read()).edges,0);
    await tap('#cancelPlacement');
    await tap('#menuToggle');
    await choose('ツール');
    assert.deepEqual(await read(),normal);
    await tap('.category-back');
    for(const name of ['警察','医療','ゴミ処理','下水','発電']){
      await choose(name);
      const view=await read();
      assert.ok(view.home.red>1500&&view.near.red>1500&&view.plot.white>750,name);
      await tap('.category-back');
      assert.equal(await focus(),null);
    }
    await choose('行政');
    await page.keyboard.press('Escape');
    assert.equal(await focus(),null);
    assert.deepEqual(await read(),normal);
    assert.equal(await save(),before);
    assert.deepEqual(errors,[]);
    console.log('Category focus: green/red homes, capacity, ranges, plots, land, water, placement and restoration passed.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
