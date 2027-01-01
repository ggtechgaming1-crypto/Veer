const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});try{
 for(const viewport of [{width:960,height:540},{width:1080,height:486}]){
  const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  let releaseModel;const gate=new Promise(r=>releaseModel=r);const errors=[];let artLoaded=false;
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',res=>{if(res.url().endsWith('veer-loading.webp')&&res.ok())artLoaded=true});
  await page.route('https://veer.test/**',async route=>{const u=new URL(route.request().url());if(u.pathname==='/favicon.ico')return route.fulfill({status:204});if(u.pathname.endsWith('/village.glb'))await gate;return route.fulfill({path:path.join(__dirname,'../www',u.pathname.slice(1)||'index.html')})});
  // The real game initializes but the deterministic tests don't need its ongoing RAF.
  await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await page.goto('https://veer.test/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('loadingScreen')&&!document.getElementById('loadingScreen').hidden,null,{polling:100});
  const read=()=>page.evaluate(()=>({hero:getComputedStyle(document.querySelector('.loadingHeroMotion')).transform,tree:getComputedStyle(document.querySelector('.loadingTreeMotion')).transform,bar:getComputedStyle(document.querySelector('.loadingSweep')).transform,ready:!!window.mapReady,loading:!document.getElementById('loadingScreen').hidden,screen:document.elementFromPoint(innerWidth*.90,innerHeight*.85)?.closest('#loadingScreen')!==null}));
  const a=await read();await page.waitForTimeout(700);const b=await read();assert(a.loading&&b.loading&&!b.ready&&a.hero!==b.hero&&a.tree!==b.tree&&a.bar!==b.bar&&b.screen);
  assert(artLoaded,'Local artwork not loaded');
  const cdp=await page.context().newCDPSession(page);
  const cap=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:90});
  require('fs').writeFileSync('Loading-screen-'+viewport.width+'.jpg',Buffer.from(cap.data,'base64'));
  releaseModel();
  await page.waitForFunction(()=>window.mapReady,null,{polling:100,timeout:120000});
  await page.waitForFunction(()=>document.getElementById('loadingScreen').hidden,null,{polling:100,timeout:3000});
  assert.equal(await page.evaluate(()=>document.getElementById('loadingScreen').getAttribute('aria-busy')),'false');
  assert.deepEqual(errors,[]);console.log('Loading screen passed',viewport, {heroAnimated:true,treeAnimated:true,barAnimated:true});
  await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
