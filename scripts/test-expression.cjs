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
  const results=await page.evaluate(()=>{
   const m=mapQA,q=veerQA,e=q.expression;
   const check=(ok,msg)=>{if(!ok)throw Error(msg)};
   const lids=q.headBone.getObjectByName('Veer rolling eyelids');
   const mouth=q.headBone.getObjectByName('Veer oral cavity and dental arches');
   const results=[];
   const frame=bone=>{
    const index=q.skeleton.bones.indexOf(bone);
    const inverse=new THREE.Quaternion().setFromRotationMatrix(q.skeleton.boneInverses[index]);
    const world=new THREE.Quaternion();
    return ()=>bone.getWorldQuaternion(world).multiply(inverse);
   };
   const head=frame(q.headBone),chest=frame(q.torso),angles=new THREE.Euler();
   let rigMs=0;
   const animate=e.update;
   e.update=(...args)=>{
    const start=performance.now();
    animate(...args);
    rigMs+=performance.now()-start;
   };
   function sample(name,n){
    let roll=0,twist=0;
    let spring=0,jaw=0,closed=false,reopened=false,gaze=0;
    const clips=new Set(),phases=new Set();
    rigMs=0;
    const start=performance.now();
    for(let i=0;i<n;i++){
     m.update(1/60);
     const pose=head();
     roll=Math.max(roll,Math.abs(angles.setFromQuaternion(pose,'YXZ').z));
     twist=Math.max(twist,Math.abs(angles.setFromQuaternion(chest().invert().multiply(pose),'YXZ').y));
     clips.add(q.current());
     phases.add(q.combat.phase);
     const c=e.controls;
     if(c.blink===1&&lids.visible)closed=true;
     if(closed&&!lids.visible)reopened=true;
     gaze=Math.max(gaze,Math.abs(c.gazeX));
     spring=Math.max(spring,e.spring.length());
     jaw=Math.max(jaw,c.jaw);
     check(c.jaw>=0&&c.jaw<=1&&c.blink>=0&&c.blink<=1,name+' range');
     if(c.jaw>.1)check(mouth.visible,name+' mouth');
    }
    const ms=(performance.now()-start)/n;
    q.avatar.traverse(o=>{
     if(o.isMesh&&o.geometry.attributes.position)
      check(o.geometry.attributes.position.array.every(Number.isFinite),name+' geometry '+o.name);
    });
    if(name==='idle')check(closed&&reopened&&gaze>0&&jaw<.1,'blink, gaze and breathing');
    else check(spring>0&&spring<=7.001,name+' inertia');
    if(name==='walk')check(clips.has('Walking'),'walking clip');
    if(name==='run')check(clips.has('RunFast'),'sprint clip');
    if(name==='normal')check(clips.has('Ground_Sword_Combo'),'sword clip');
    if(name==='heavy')check(clips.has('Heavy_Sword_Combo'),'heavy clip');
    if(name==='jump')check(phases.has('jump')&&!q.combat.traversal,'jump and landing');
    if(name==='normal'||name==='heavy')check(phases.has('combo')&&jaw>.3,name+' effort');
    check(roll<Math.PI/9&&twist<Math.PI/3,name+' head alignment '+[roll,twist]);
    results.push({name,roll,twist,clips:[...clips],spring,jaw,ms,rigMs:rigMs/n});
   }
   m.arenaRestart('practice');
   sample('idle',210);
   m.keys().w=true;
   q.speed('walk');sample('walk',48);
   q.speed('sprint');sample('run',48);
   q.beginTraverse();sample('jump',110);
   m.keys().w=false;
   for(const kind of ['normal','heavy']){
    m.arenaRestart('practice');
    m.walkPos.copy(m.enemyAimPoint).add(new THREE.Vector3(0,0,3.7));
    m.walkPos.y=m.fy(m.walkPos.x,m.walkPos.z);
    for(let i=0;i<20;i++)m.update(1/60);
    if(kind==='normal')q.beginSword();else q.beginHeavyCombo();
    sample(kind,120);
   }
   e.apply({...e.controls,blink:0,jaw:0,upperLip:0,lowerLip:0});
   check(!mouth.visible&&!lids.visible,'rest pose');
   return results;
  });
  if(errors.length)throw errors[0];
  console.log(JSON.stringify(results,null,2));
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
