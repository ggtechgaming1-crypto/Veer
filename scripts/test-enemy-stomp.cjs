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
    start(fps);const hp=a.heroHP,count=a.heroHits,dc=a.heroDodges;let didDodge=false,maxLift=0,maxRadius=0,warning=false,visible=false,dust=false,landAge=null,maxPush=0,heroHits=0;
    for(let i=0;i<fps*4.5;i++){
     if(dodge!=='none'&&!didDodge&&a.age>=stats.stompLand-(dodge==='jump'?.38:.15)&&a.state==='stomp'){
       if(dodge==='jump'){check(q.beginTraverse(),'jump unavailable')}
       else if(dodge==='analog'){q.stick.id=1;q.stick.x=1;q.stick.z=0;check(q.beginDodge()&&q.combat.dodge&&!q.combat.dodge.parry,'analog roll unavailable');q.clearStick()}
       else check(q.beginDodge()&&q.combat.dodge.parry,'neutral must remain sword parry');
       didDodge=true;
     }
     tick(1,fps);const st=m.stompQA();
     heroHits=Math.max(heroHits,st.heroHits);if(st.heroRecoil)maxPush=Math.max(maxPush,st.heroRecoil.travel);warning ||=st.warning;visible ||=st.wave;dust ||=st.dust;maxLift=Math.max(maxLift,st.lift);if(st.wave)maxRadius=Math.max(maxRadius,st.radius);
     if(a.stompLanded&&landAge===null)landAge=a.age;
     if(a.state!=='stomp'&&a.stompLanded)break;
    }
    check(warning&&visible&&dust&&maxLift>5.7&&maxRadius>8,'visual phases '+[warning,visible,dust,maxLift,maxRadius]);
    check(landAge>=stats.stompLand&&landAge<stats.stompLand+1/fps+.02,'landing timing');
    check(a.state!=='stomp'&&!m.stompQA().wave&&!m.stompQA().warning,'stomp recovery');
    if(dodge==='analog'||dodge==='jump')check(heroHits===0&&maxPush===0&&didDodge&&a.heroHP===hp&&a.heroDodges>dc,'dodge failed '+[fps,dodge,hp,a.heroHP,a.heroDodges]);
    else check(a.heroHP===hp-stats.stompDamage&&a.heroHits===count+1&&heroHits===1&&maxPush>1.8&&!m.stompQA().heroRecoil&&q.combat.phase==='idle','one hit and upright pushback '+[fps,hp,a.heroHP,a.heroHits,heroHits,maxPush]);
    results.push({fps,dodge,damage:hp-a.heroHP,maxLift,maxRadius,landAge,heroHits,maxPush});
   }
   // Check pure encounter state for range, wall occlusion, and jump.
   for(const [distance,lineOpen,airborne] of [[11,true,false],[3,false,false],[3,true,true]]){
    const enemy=new ArenaCombat();enemy.engaged=true;enemy.attackNo=4;enemy.cooldown=0;
    enemy.tick(.016,{distance:3.1,stompDistance:3,bodyContact:true,lineOpen:true,facing:0,targetYaw:0});
    check(enemy.state==='stomp','unit stomp start');
    for(let i=0;i<260&&enemy.state==='stomp';i++)enemy.tick(1/60,{distance,stompDistance:distance,lineOpen,airborne,facing:0,targetYaw:0});
    check(enemy.heroHP===100,'outside, wall or airborne improperly hit');
   }
   // Actual game adapter uses the same guard and displays readable feedback.
   start(60);tick(12);const guardHP=a.enemyHP;
   check(!m.arenaDamage('heavyCombo4'),'adapter guard failed');tick(1);
   check(a.enemyHP===guardHP&&a.state==='stomp'&&document.getElementById('arenaFeedback').textContent==='GUARDED','no guard feedback');
   // All incoming player attack types are guarded across the full committed
   // stomp. They do not increment damage, hit counts, or interrupt it.
   const guard=new ArenaCombat();guard.engaged=true;guard.attackNo=4;guard.cooldown=0;
   const input={distance:3.1,stompDistance:12,bodyContact:true,lineOpen:true,facing:0,targetYaw:0};
   guard.tick(.016,input);
   for(const time of [.15,.55,1.2,stats.stompLand-.03,stats.stompLand+.30]){
    while(guard.age<time)guard.tick(1/120,input);
    const initial=guard.enemyHP;
    for(const kind of ['slash1','heavyCombo4','charge','air','arrow','arrow3'])check(!guard.hitEnemy(kind),'guard failed '+kind+' '+time);
    check(guard.enemyHP===initial&&guard.enemyHits===0&&guard.state==='stomp','guard changed health/state');
   }
   while(guard.age<stats.stompLand+stats.stompWave+.04)guard.tick(1/120,input);
   check(guard.hitEnemy('slash1')&&guard.enemyHP<stats.enemy,'recovery counter window missing');
   console.log(JSON.stringify(results));

  });
  if(errors.length)throw errors[0];
  console.log('Stomp checks passed');
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
