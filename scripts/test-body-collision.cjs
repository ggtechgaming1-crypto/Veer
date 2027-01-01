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

   const T=THREE,dist=()=>Math.hypot(m.walkPos.x-m.enemy.position.x,m.walkPos.z-m.enemy.position.z),gap=m.bodySpace,coreDist=()=>Math.hypot(m.walkPos.x-m.enemyAimPoint.x,m.walkPos.z-m.enemyAimPoint.z);
   function place(d=3.7){m.walkPos.copy(m.enemy.position);m.walkPos.z+=d;m.walkPos.y=m.fy(m.walkPos.x,m.walkPos.z);tick(2)}
   const summaries=[];
   for(const fps of [15,30,60])for(const mode of ['practice','duel']){
    reset(mode);place(4);a.cooldown=999;
    for(let i=0;i<fps*2;i++){m.tryStep(0,-6/fps);tick(1,fps);check(dist()>=gap-.001,'body overlap walking '+mode+' '+fps);check(coreDist()>=m.actualBodyGap-.12,'animated chest overlap walking '+mode+' '+fps+' '+coreDist())}
    const walkGap=dist(),coreWalkGap=coreDist();
    // Both actors must reject a swept movement through each other.
    m.enemyStep(0,8);check(dist()>=gap-.001,'enemy body overlap');
    m.tryStep(0,2);check(dist()>gap+.4,'walk away blocked');
    for(const kind of ['normal','heavy']){
     reset(mode);place(3.7);a.cooldown=999;
     let min=Infinity,minCore=Infinity;
     const start=kind==='normal'?q.beginSword:q.beginHeavyCombo;
     start();for(let i=0;i<3;i++)start();
     for(let i=0;i<fps*5;i++){tick(1,fps);min=Math.min(min,dist());minCore=Math.min(minCore,coreDist());check(dist()>=gap-.001,'body overlap '+kind+' '+mode+' '+fps)}
     check(q.combat.phase==='idle','combo recovery');check(minCore>=m.actualBodyGap-.03,'animated chest overlap in combo '+[minCore,mode,kind,fps]);
     summaries.push({fps,mode,kind,minGap:min,minCore,walkGap,coreWalkGap});
    }
    reset(mode);place(3.7);a.cooldown=999;m.keys().w=true;q.beginDodge();m.keys().w=false;
    for(let i=0;i<fps*3;i++){tick(1,fps);check(dist()>=gap-.001,'dodge overlap')}
    reset(mode);place(4);a.cooldown=999;m.keys().w=true;q.beginTraverse();m.keys().w=false;
    for(let i=0;i<fps*3;i++){tick(1,fps);check(dist()>=gap-.001,'jump overlap')}
   }
   // Tall west wall: radius check must stop before the center alone enters
   // its grid cell; moving out and along the wall remain possible.
   reset('practice');m.walkPos.set(-23,m.fy(-23,0),0);tick(2);
   const before=m.walkPos.x;m.tryStep(-8,0);tick();
   check(m.walkPos.x<before-.5&&m.walkPos.x>-27.5,'wall stop '+m.walkPos.x);
   check(m.terrainClear(m.walkPos.x,m.walkPos.z,m.fy(m.walkPos.x,m.walkPos.z),m.bodyRadius),'wall body radius');
   const edge=m.walkPos.x;m.tryStep(-4,0);check(Math.abs(m.walkPos.x-edge)<.15,'wall penetrated');
   m.tryStep(2,0);check(m.walkPos.x>edge+1.5,'wall escape');
   reset('practice');m.walkPos.set(-23,m.fy(-23,0),0);tick(2);
   m.keys().a=true;q.beginDodge();m.keys().a=false;tick(120);
   check(m.walkPos.x>-27.5,'roll through wall');
   // Existing broad stair lane. Physical height rises while body/camera
   // smoothing stays bounded; no invisible wall is added to stairs.
   reset('practice');m.walkPos.set(1.03,m.fy(1.03,-24.8),-24.8);tick(2);
   q.speed('walk');m.keys().s=true;let lastRoot=m.walkPos.y,lastVisual=q.avatar.position.y,raw=0,visual=0;
   for(let i=0;i<75;i++){tick();raw=Math.max(raw,Math.abs(m.walkPos.y-lastRoot));visual=Math.max(visual,Math.abs(q.avatar.position.y-lastVisual));lastRoot=m.walkPos.y;lastVisual=q.avatar.position.y;}
   m.keys().s=false;tick(30);
   check(m.walkPos.z>-21.4&&m.walkPos.y>4.1,'stairs blocked '+m.walkPos.toArray());
   check(Math.abs(q.avatar.position.y-m.walkPos.y)<.02,'stairs settle');
   const up=m.walkPos.clone();m.keys().w=true;let downRaw=0,downVisual=0;lastRoot=m.walkPos.y;lastVisual=q.avatar.position.y;
   for(let i=0;i<75;i++){tick();downRaw=Math.max(downRaw,Math.abs(m.walkPos.y-lastRoot));downVisual=Math.max(downVisual,Math.abs(q.avatar.position.y-lastVisual));lastRoot=m.walkPos.y;lastVisual=q.avatar.position.y}
   m.keys().w=false;tick(30);check(m.walkPos.y<up.y-.9&&Math.abs(q.avatar.position.y-m.walkPos.y)<.02,'stairs descent not smooth');
   check(visual<=raw+.01&&downVisual<=downRaw+.01,'stair smoothing regression');
   console.log(JSON.stringify({summaries,edge,stair:{up:up.toArray(),down:m.walkPos.toArray(),raw,visual,downRaw,downVisual}}));

  });
  if(errors.length)throw errors[0];
  console.log('Body and stair checks passed');
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
