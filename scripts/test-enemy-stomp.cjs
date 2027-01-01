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

   const stats=ARENA_STATS,T=THREE,results=[];
   function start(fps){
    reset();m.walkPos.copy(m.enemy.position);m.walkPos.z+=3.1;m.walkPos.y=m.fy(m.walkPos.x,m.walkPos.z);
    a.engaged=true;a.cooldown=0;a.attackNo=4;
    tick(1,fps);if(a.state==='approach')tick(1,fps);
    check(a.state==='stomp'&&a.stompCount===1,'stomp must be fifth attack');
   }
   for(const fps of [15,30,60])for(const dodge of ['none','sword-parry','analog','jump']){
    start(fps);const hp=a.heroHP,count=a.heroHits,dc=a.heroDodges;let didDodge=false,maxLift=0,maxRadius=0,warning=false,visible=false,dust=false,landAge=null;
    for(let i=0;i<fps*3;i++){
     if(dodge!=='none'&&!didDodge&&a.age>=stats.stompLand-(dodge==='jump'?.38:.15)&&a.state==='stomp'){
       if(dodge==='jump'){check(q.beginTraverse(),'jump unavailable')}
       else if(dodge==='analog'){q.stick.id=1;q.stick.x=1;q.stick.z=0;check(q.beginDodge()&&q.combat.dodge&&!q.combat.dodge.parry,'analog roll unavailable');q.clearStick()}
       else check(q.beginDodge()&&q.combat.dodge.parry,'neutral must remain sword parry');
       didDodge=true;
     }
     tick(1,fps);const st=m.stompQA();
     warning ||=st.warning;visible ||=st.wave;dust ||=st.dust;maxLift=Math.max(maxLift,st.lift);if(st.wave)maxRadius=Math.max(maxRadius,st.radius);
     if(a.stompLanded&&landAge===null)landAge=a.age;
     if(a.state==='idle'&&a.stompLanded)break;
    }
    check(warning&&visible&&dust&&maxLift>2.05&&maxRadius>8,'visual phases '+[warning,visible,dust,maxLift,maxRadius]);
    check(landAge>=stats.stompLand&&landAge<stats.stompLand+1/fps+.02,'landing timing');
    check(a.state==='idle'&&!m.stompQA().wave&&!m.stompQA().warning,'stomp recovery');
    if(dodge==='analog'||dodge==='jump')check(didDodge&&a.heroHP===hp&&a.heroDodges>dc,'dodge failed '+[fps,dodge,hp,a.heroHP,a.heroDodges]);
    else check(a.heroHP===hp-stats.stompDamage&&a.heroHits===count+1,'one hit '+[fps,hp,a.heroHP,a.heroHits]);
    results.push({fps,dodge,damage:hp-a.heroHP,maxLift,maxRadius,landAge});
   }
   // Check pure encounter state for range, wall occlusion, and jump.
   for(const [distance,lineOpen,airborne] of [[11,true,false],[3,false,false],[3,true,true]]){
    const enemy=new ArenaCombat();enemy.engaged=true;enemy.attackNo=4;enemy.cooldown=0;
    enemy.tick(.016,{distance:3.1,stompDistance:3,bodyContact:true,lineOpen:true,facing:0,targetYaw:0});
    check(enemy.state==='stomp','unit stomp start');
    for(let i=0;i<170&&enemy.state==='stomp';i++)enemy.tick(1/60,{distance,stompDistance:distance,lineOpen,airborne,facing:0,targetYaw:0});
    check(enemy.heroHP===100,'outside, wall or airborne improperly hit');
   }
   console.log(JSON.stringify(results));

  });
  if(errors.length)throw errors[0];
  console.log('Stomp checks passed');
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
