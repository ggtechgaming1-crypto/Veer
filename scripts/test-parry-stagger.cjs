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
   for(const fps of [15,30,60])for(const heavy of [false,true]){
    reset();
    m.walkPos.copy(m.enemy.position);m.walkPos.z+=3.1;m.walkPos.y=m.fy(m.walkPos.x,m.walkPos.z);
    a.engaged=true;a.cooldown=0;a.attackNo=heavy?2:0;
    tick(1,fps);if(a.state==='approach')tick(1,fps);
    check(a.state==='windup','windup');
    tick(Math.floor((a.windupDuration()-.18)*fps),fps);
    q.beginSword();tick(1,fps);
    const count=q.clash.count;check(q.beginDodge()&&q.combat.dodge.parry,'parry');
    const hp=a.enemyHP,hero=a.heroHP;
    let started=false,travel=0,age=0;
    const pos=m.enemy.position.clone(),dir=m.enemy.position.clone().sub(m.walkPos).setY(0).normalize();
    for(let i=0;i<fps*1.1;i++){
      tick(1,fps);const st=m.enemyParryStagger();
      if(st){started=true;travel=Math.max(travel,st.travel);age=Math.max(age,st.age);}
    }
    const displacement=m.enemy.position.clone().sub(pos).dot(dir);
    check(started&&q.clash.count===count+1,'clash reaction did not start exactly once');
    check(travel>.55&&travel<1.3&&displacement>.5,'backstep '+[travel,displacement]);
    check(!m.enemyParryStagger()&&a.enemyHP===hp&&a.heroHP===hero,'reaction did not settle or changed HP');
    results.push({fps,heavy,travel,displacement,age});
   }
   reset('practice');const c=q.clash.count;const pos=m.enemy.position.clone();q.beginDodge();tick(90);check(!m.enemyParryStagger()&&m.enemy.position.distanceTo(pos)<.001&&q.clash.count===c,'empty dodge pushes enemy');
   console.log(JSON.stringify(results));

  });
  if(errors.length)throw errors[0];
  console.log('Parry stagger checks passed');
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
