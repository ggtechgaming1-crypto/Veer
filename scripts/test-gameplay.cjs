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
   for(const fps of [15,30,60,120]){
    reset('practice');
    q.beginTraverse();
    let frames=0,peak=0;
    while(q.combat.traversal&&frames<fps*3){
     tick(1,fps);
     frames++;
     peak=Math.max(peak,m.walkPos.y-m.spawn.y);
    }
    check(Math.abs(frames/fps-1.34)<=1/fps&&Math.abs(peak-3.075)<.02,'Jump timing or height at '+fps);
    reset();
    q.speed('walk');
    m.keys().w=true;
    q.beginTraverse();
    m.keys().w=false;
    let previous=0;
    for(let i=0;i<fps*5;i++){
     const yaw=m.enemy.rotation.y;
     tick(1,fps);
     const turn=m.enemy.rotation.y-yaw;
     if(i>=fps*1.4){
      check(m.readArenaInput().distance>=1.359,'Landing overlap at '+fps);
      check(turn*previous>=-.0004,'Rapid heading reversal at '+fps);
     }
     previous=turn;
    }
    check(a.heroHP<100,'Danav did not engage');
   }
   reset();
   // Switch from a moving approach to blocked terrain in one frame.
   a.engaged=true;
   tick(15);
   const head=m.enemyLookPoint.clone();
   m.walkPos.set(16.31886646,3.04145,-23.01502663);
   check(!m.readArenaInput().lineOpen,'Blocked path fixture changed');
   tick();
   check(m.enemyLookPoint.distanceTo(head)<.25,'Walk-to-idle snap');
   for(const [x,z,hold,blocked] of [
    [16.31886646,-23.01502663,80,true],[-8.8628286,-12.91952,80,true],
    [16.31886646,-23.01502663,190,true],
    [m.spawn.x,m.spawn.z,80,false],[m.spawn.x,m.spawn.z,190,false]
   ]){
    reset();
    m.walkPos.set(x,m.fy(x,z),z);
    tick();
    q.beginBow();
    tick(hold);
    const label=document.getElementById('bowLevel');
    check(!label.hidden&&label.textContent.includes(hold>=120?'LV 3':hold>=60?'LV 2':'LV 1'),'Bow HUD');
    q.releaseBow();
    tick(130);
    check(label.hidden,'Bow HUD after release');
    check(blocked?a.enemyHP===12000:a.enemyHP<12000,'Arrow collision at '+x);
   }
   reset();
   q.beginSword();
   tick(8);
   const empty=q.clash.count;
   check(q.beginDodge()&&q.current()==='Sword_Parry','Sword guard during combo');
   tick(100);
   check(q.clash.count===empty&&q.combat.phase==='idle','Empty guard or recovery');
   for(const [key,dir] of [['a','left'],['d','right'],['s','back'],['w','front']]){
    reset('practice');
    q.beginSword();
    tick(8);
    m.keys()[key]=true;
    check(q.beginDodge()&&q.combat.dodge.dir===dir,'Attack to roll '+dir);
    m.keys()[key]=false;
    tick(Math.ceil(q.combat.dodge.duration*60)+2);
    check(q.combat.phase==='idle'&&q.clash.count===empty,'Roll recovery');
   }
   for(const [distance,heavy,fps] of [[1.36,false,30],[3.1,false,60],[2,true,60],[3.1,true,15]]){
    reset();
    m.walkPos.copy(m.enemy.position);
    m.walkPos.z+=distance;
    m.walkPos.y=m.fy(m.walkPos.x,m.walkPos.z);
    a.engaged=true;
    a.cooldown=0;
    a.attackNo=heavy?2:0;
    tick(1,fps);
    if(a.state==='approach')tick(1,fps);
    check(a.state==='windup','Missing attack at '+distance);
    tick(Math.floor((a.windupDuration()-.18)*fps),fps);
    q.beginSword();
    tick(1,fps);
    const count=q.clash.count;
    check(q.beginDodge()&&q.combat.dodge.parry,'Counter during attack');
    tick(Math.ceil(.22*fps),fps);
    check(a.heroHP===100&&q.clash.count===count+1&&q.clash.gap<=.32,'Weapon contact');
    check(q.swordFX.shakeAge<.22&&q.clash.age<.36,'Parry impact feedback');
    tick(fps,fps);
    check(q.clash.count===count+1&&q.combat.phase==='idle','Single impact and recovery');
   }
   reset();
   a.enemyHP=10;
   m.arenaDamage('slash1');
   check(a.totalDamage===10&&a.lastDamage===10&&a.result==='victory','Overkill');
  });
  if(errors.length)throw errors[0];
  console.log('Gameplay checks passed');
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
