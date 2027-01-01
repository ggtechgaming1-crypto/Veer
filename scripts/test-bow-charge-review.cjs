// Run after restore-assets.py with Playwright installed. Set CHROMIUM_PATH
// for a system Chromium, or leave unset for Playwright's bundled browser.
const {chromium}=require('playwright');
const path=require('node:path');

async function test(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:800,height:450}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error));
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())});
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://veer.test')return route.abort();
   if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
   return route.fulfill({path:path.join(__dirname,'../www',url.pathname.slice(1)||'index.html')});
  });
  // Drive the actual game loop with deterministic frame intervals.
  await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await page.goto('https://veer.test/');
  await page.waitForFunction(()=>window.mapReady,null,{polling:100,timeout:90000});
  await page.evaluate(()=>{
   const m=window.mapQA,q=window.veerQA,a=m.arena;
   const check=(ok,message)=>{if(!ok)throw Error(message)};
   const tick=(n=1,fps=60)=>{for(let i=0;i<n;i++)m.update(1/fps)};
   function reset(mode='duel'){
    m.keys().w=false;
    m.arenaRestart(mode);
    tick(2);
   }

   const results=[];
   const advance=(seconds,fps)=>{const n=Math.floor(seconds*fps+1e-6);tick(n,fps);const rem=seconds-n/fps;if(rem>1e-7)m.update(rem)};
   for(const fps of [30,60])for(const [hold,expected,level] of [[.18,50,1],[.98,50,1],[1,100,2],[1.5,100,2],[1.98,100,2],[2,200,3],[2.5,200,3]]){
    reset();a.cooldown=999;const hp=a.enemyHP,shots=q.combat.shots;q.beginBow();advance(hold,fps);
    const before=q.bowChargeQA(),hud=document.getElementById('bowLevel').textContent;
    check(before.level===level&&hud.includes('LV '+level),'charge tier '+[fps,hold,before.level,hud]);
    q.releaseBow();check(q.combat.bowReleaseLevel===level,'release tier');
    let cameraMax=0,afterCamera=0;
    for(let i=0;i<fps*6;i++){tick(1,fps);const qa=q.bowChargeQA();cameraMax=Math.max(cameraMax,qa.camera);if(i>fps*2)afterCamera=Math.max(afterCamera,qa.camera)}
    check(a.enemyHP===hp-expected,'body damage '+[fps,hold,expected,hp-a.enemyHP]);
    check(q.combat.shots===shots+1,'extra shot');
    check(afterCamera<.005,'camera followed too long '+afterCamera);
    if(level===3)check(cameraMax>.04&&cameraMax<.56,'brief camera started '+cameraMax);
    else check(cameraMax<.005,'unexpected low-level camera follow');
    check(!q.bowChargeQA().orbVisible&&!q.bowChargeQA().ribbons,'charge remains after release');
    results.push({fps,hold,level,damage:hp-a.enemyHP,cameraMax,afterCamera});
   }
   reset();a.cooldown=999;q.beginBow();advance(.10,60);const initial=q.bowChargeQA();check(initial.ribbons&&initial.particles&&initial.ribbonOpacity>0&&initial.ribbonOpacity<.15,'incoming energy begins during draw');advance(.4,60);const small=q.bowChargeQA();advance(.5,60);const mid=q.bowChargeQA();advance(.9,60);const near=q.bowChargeQA();advance(.4,60);const full=q.bowChargeQA();
   check(small.orbVisible&&small.orbRadius<mid.orbRadius&&mid.orbRadius<near.orbRadius&&near.orbRadius<=full.orbRadius,'orb growth');
   check(full.red[1]<near.red[1]&&full.orbRadius<.56,'red hue or cap');
   check(small.red[0]>.99&&small.red[2]>.48&&mid.red[2]<small.red[2]&&near.red[2]<mid.red[2],'white to pale to gold');
   check(small.ribbons&&small.particles&&small.ribbonOpacity>0&&small.ribbonOpacity<mid.ribbonOpacity&&mid.ribbonOpacity<near.ribbonOpacity&&near.ribbonOpacity<full.ribbonOpacity,'continuous early currents');
   check(small.particleSize<mid.particleSize&&mid.particleSize<full.particleSize&&Math.abs(full.particleSize-.29)<1e-6,'particle size ramp and cap');
   check(Math.abs(full.ribbonOpacity-.84)<1e-6&&Math.abs(full.particleOpacity-.80)<1e-6,'unchanged level three energy ceiling');
   check(full.ribbons&&full.particles&&full.sources.every(x=>x.kind==='ground'),'ground source charge');
   const pos=q.solarMotes.geometry.attributes.position;check(pos.count>100&&Array.from(pos.array).every(Number.isFinite),'curved ribbon geometry');
   // Verify nearby actual instances are used, without adding vegetation in the arena.
   reset('practice');const tree=m.scene.children.find(o=>o.isInstancedMesh&&o.name.startsWith('Thorn woodland'));check(tree,'tree source missing');
   const mat=new THREE.Matrix4(),treePos=new THREE.Vector3();tree.getMatrixAt(0,mat);treePos.setFromMatrixPosition(mat).applyMatrix4(tree.matrixWorld);
   m.walkPos.set(treePos.x+5,m.fy(treePos.x+5,treePos.z),treePos.z);tick(2);q.beginBow();advance(2.2,60);
   const treeQA=q.bowChargeQA();check(treeQA.sources.some(s=>s.kind==='tree'&&Math.hypot(s.p[0]-treePos.x,s.p[2]-treePos.z)<.1),'tree energy not attached');
   console.log(JSON.stringify({results,orb:[small.orbRadius,mid.orbRadius,near.orbRadius,full.orbRadius],tree:treeQA.sources}));

  });
  if(errors.length)throw errors[0];
  console.log('Bow charge checks passed');
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
