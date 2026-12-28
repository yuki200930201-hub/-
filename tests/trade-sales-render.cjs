// Run like tests/render-benchmark.cjs. The local adapter simulates only the network;
// the game, WebGL, trade dialog, sale query and collection logic are the shipped scripts.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),assets=process.argv[2]||'.';
function fakeConnection(){
  const create=window.createTownCloud;
  window.createTownCloud=bridge=>create(bridge,async market=>{
    const uid='seller',lots=new Map(),issued={toMillis:()=>1,isEqual:t=>t===issued};
    const town=JSON.parse(bridge.blank());
    town.starterGuide='paused';
    town.highestTownLevel=10;
    town.coin=5;
    // Keep the test marker inside the opening camera view on coastal maps.
    const row=town.land.startEdge==='north'?11:71;
    const i=row*288+143;
    town.grid[i]={id:'trade_center',seed:1};
    town.grid[i+3*288+1]={id:'road'};
    let listener,previous,version=0,readPeers=0,watchCount=0;
    const docs=()=>[...lots].map(([id,data])=>({id,data:()=>data}));
    const notify=(fromCache=false,hasPendingWrites=false)=>listener?.({
      docs:docs().filter(d=>d.data().status==='sold').slice(0,1),metadata:{fromCache,hasPendingWrites}
    });
    const fire={
      collection:(_,name,owner,sub)=>[name,owner,sub].join('/'),doc:(_,id)=>({id}),
      query:(...terms)=>terms,where:(...args)=>args,orderBy:(...args)=>args,limit:n=>n,
      onSnapshot(q,opts,fn){
        if(JSON.stringify(q)!==JSON.stringify(['friendMarkets/seller/listings',['status','==','sold'],1]))throw Error('Unexpected sales query');
        watchCount++;listener=fn;notify();
        return ()=>{previous=listener;listener=null;};
      },
      async getDocsFromServer(){return {docs:docs(),size:lots.size};}
    };
    const listings=market.connect(fire,{});
    window.salesTest={
      post(id,total){lots.set(id.repeat(20),{status:'open',quantity:1,item:'iron',total,createdAt:issued});notify();},
      sell(id,cached=false){lots.get(id.repeat(20)).status='sold';notify(cached);},
      notify,
      stats:()=>({readPeers,watchCount,watching:!!listener,coin:JSON.parse(bridge.snapshot()).coin}),
      stale(){previous?.({docs:docs(),metadata:{}});}
    };
    return {
      listings,watch(fn){salesTest.logout=()=>fn(null);fn({uid,emailVerified:true,email:'seller@example.test'});},
      friendAPI:()=>({register:async()=>{},rows:async()=>{readPeers++;return [];}}),
      read:async()=>({version:'0',raw:JSON.stringify(town),marketReady:true}),
      async write(owner,base,raw,order){
        if(owner!==uid||base!==String(version))throw Error('Wrong account or save');
        if(order){
          const op=listings.prepare(owner,order);
          await op.stage({get:async ref=>({data:()=>lots.get(ref.id)}),delete:ref=>lots.delete(ref.id)});
          notify();
        }
        return String(++version);
      }
    };
  });
}
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1180,height:820},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=path.basename(url.pathname)||'index.html';
      if(['three.min.js','OrbitControls.js'].includes(file))return route.fulfill({path:path.join(assets,file)});
      if(url.hostname!=='town.test')return route.abort();
      if(file==='cloud-save.js')return route.fulfill({contentType:'text/javascript',
        body:fs.readFileSync(path.join(root,file),'utf8')+'\n;('+fakeConnection.toString()+')();'});
      const local=path.join(root,file);
      return fs.existsSync(local)?route.fulfill({path:local}):route.abort();
    });
    await page.goto('http://town.test/');
    const marker=page.locator('#salesGift');
    await page.waitForFunction(()=>window.salesTest?.stats().watching);
    await page.evaluate(()=>{salesTest.post('a',7);salesTest.post('b',9);salesTest.sell('a',true);});
    assert(await marker.isHidden());
    await page.evaluate(()=>salesTest.notify());
    await marker.waitFor({state:'visible'});
    assert.equal((await marker.boundingBox()).width,44);
    await page.evaluate(()=>salesTest.sell('b'));
    for(const [count,coin] of [[2,5],[1,12]]){
      await marker.tap();
      await page.waitForSelector('#marketMine:visible');
      assert.equal(await page.locator('#marketSaleCount').innerText(),String(count));
      assert.deepEqual(await page.evaluate(()=>salesTest.stats()),{readPeers:0,watchCount:1,watching:true,coin});
      await page.locator('#marketOwnLots [data-sold="true"] button').first().tap();
      await page.tap('#marketConfirm');
      await page.waitForFunction(n=>document.querySelectorAll('#marketOwnLots article').length===n,count-1);
      await page.tap('#marketClose');
      await page.tap('#tradeDialog .close-menu');
      if(count===2)await page.setViewportSize({width:820,height:1180});
    }
    assert(await marker.isHidden());
    assert.equal(await page.evaluate(()=>salesTest.stats().coin),21);
    await page.evaluate(()=>{salesTest.post('c',20);salesTest.sell('c');});
    await marker.waitFor({state:'visible'});
    await page.evaluate(()=>salesTest.logout());
    await page.waitForFunction(()=>!salesTest.stats().watching);
    await page.evaluate(()=>salesTest.stale());
    assert(await marker.isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS trade marker, verified snapshots, two receipts, account change');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
