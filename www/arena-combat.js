/* Deterministic single-enemy sparring encounter. No rendering or frame-rate dependence. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),TAU=Math.PI*2;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const STATS=Object.freeze({hero:100,enemy:240*50,enemyLayerHP:240,enemyLayers:50,near:3.1,aggro:6.0,leash:26,approachSpeed:2.25,evadeSpeed:3.4,windup:.82,heavyWindup:1.02,recovery:1.05,heavyRecovery:1.4,hitRange:3.4,heavyRange:3.8,hitAngle:Math.PI*.34,heavyAngle:Math.PI*.42,iframes:.72,stompPrep:.70,stompLand:1.34,stompWave:.62,stompRadius:9.2,stompRecovery:.75,stompDamage:22});
const DAMAGE=Object.freeze({slash1:18,slash2:21,slam:34,air:38,arrow:24,arrow3:120,charge:56,heavyCombo1:29,heavyCombo2:34,heavyCombo3:36,heavyCombo4:50});
class ArenaCombat {
 constructor(){this.mode='duel';this.reset()}
 reset(){this.heroHP=STATS.hero;this.enemyHP=STATS.enemy;this.state='idle';this.age=0;this.cooldown=1.35;this.invuln=0;this.heroHurt=0;this.enemyHurt=0;this.result=null;this.engaged=false;this.attackNo=0;this.enemyEvades=0;this.heroDodges=0;this.heroHits=0;this.enemyHits=0;this.lastDamage=0;this.heavy=false;this.lockYaw=0;this.evadeDir=1;this.evadeReady=0;this.lastAttackHit=false;this.lastAttackParried=false;this.time=0;this.events=[];this.totalDamage=0;this.posture=0;this.comboHits=0;this.difficulty='normal';this.stompLanded=false;this.stompChecked=false;this.stompCount=0;}
 setMode(mode){this.mode=mode==='practice'?'practice':'duel';this.reset()}
 emit(type,detail={}){this.events.push({type,...detail});if(this.events.length>64)this.events.shift()}
 transition(state){this.state=state;this.age=0;this.emit('state',{state})}
 hitEnemy(kind,power=1){
  if(this.result)return false;if(this.mode==='practice'){this.enemyHurt=.26;this.emit('practice-hit',{kind});return true}
  if(this.state==='evade'&&this.age>.07&&this.age<.43){this.emit('enemy-dodged',{kind});return false}
  const isHeavy=kind==='charge'||kind==='air'||kind==='slam'||kind.startsWith('heavyCombo');
  const damage=Math.min(this.enemyHP,Math.round((DAMAGE[kind]||18)*clamp(power,.4,1.4)));this.enemyHP-=damage;this.totalDamage+=damage;this.lastDamage=damage;this.enemyHits++;this.engaged=true;this.enemyHurt=isHeavy?.48:.28;this.posture+=isHeavy?2:1;this.emit('enemy-hit',{kind,damage,hp:this.enemyHP});
  if(!this.enemyHP){this.result='victory';this.transition('defeated');this.emit('victory');return true}
  // A successful heavy hit can interrupt the crouch but an airborne stomp
  // commits until after its visible landing wave (death still cancels).
  if(this.state==='stomp'&&this.age>=STATS.stompPrep&&this.age<=STATS.stompLand+STATS.stompWave)return true;
  if(this.state==='stomp'&&isHeavy&&this.age<STATS.stompPrep){this.posture=0;this.transition('hurt');this.cooldown=.75;return true}
  // Heavy hits interrupt preparation; two lighter hits create a brief counter window.
  if((this.state==='windup'&&this.age<this.windupDuration()-.18&&(isHeavy||this.posture>=2))||this.posture>=3){this.posture=0;this.transition('hurt');this.cooldown=.75}
  else if(this.state==='idle'||this.state==='approach'){this.transition('hurt');this.cooldown=.45;}
  return true;
 }
 windupDuration(){return this.heavy?STATS.heavyWindup:STATS.windup}
 attackRecovery(){return this.heavy?STATS.heavyRecovery:STATS.recovery}
 hitHero(input){
  if(this.result||this.mode!=='duel')return false;
  if((input.distance>(this.heavy?STATS.heavyRange:STATS.hitRange)&&!input.bodyContact)||Math.abs(wrap(input.targetYaw-this.lockYaw))>(this.heavy?STATS.heavyAngle:STATS.hitAngle)||!input.lineOpen){this.emit('miss');return false}
  if(input.parrying){this.lastAttackParried=true;this.heroDodges++;this.emit('parry',{heavy:this.heavy});return false}
  const vulnerable=!input.invulnerable&&!input.airborne&&this.invuln<=0;
  if(!vulnerable){if(input.invulnerable){this.heroDodges++;this.emit('perfect-dodge')}else this.emit('miss');return false}
  const damage=(this.heavy?21:13)*(this.difficulty==='easy'?.55:1);const amount=Math.round(damage);this.heroHP=Math.max(0,this.heroHP-amount);this.heroHurt=.4;this.invuln=STATS.iframes;this.heroHits++;this.emit('hero-hit',{damage:amount,hp:this.heroHP});if(!this.heroHP){this.result='defeat';this.transition('idle');this.emit('defeat')}
  return true;
 }
 tick(dt, input){
  dt=clamp(dt,0,.1);this.time+=dt;this.enemyHurt=Math.max(0,this.enemyHurt-dt);this.heroHurt=Math.max(0,this.heroHurt-dt);this.invuln=Math.max(0,this.invuln-dt);this.cooldown=Math.max(0,this.cooldown-dt);this.evadeReady=Math.max(0,this.evadeReady-dt);this.age+=dt;
  if(this.mode==='practice'||this.result)return;
  if(input.distance>STATS.leash&&!['windup','recover','hurt','stomp'].includes(this.state)){this.engaged=false;if(this.state!=='idle')this.transition('idle');return;}
  if((input.aggroDistance??input.distance)<STATS.aggro&&input.lineOpen)this.engaged=true;
  if(!this.engaged){if(this.state!=='idle')this.transition('idle');return}
  switch(this.state){
   case 'idle':case 'approach':
    if((input.distance>STATS.near&&!input.bodyContact)||!input.lineOpen){if(this.state!=='approach')this.transition('approach');return}
    if(this.state!=='idle')this.transition('idle');
    if(this.cooldown>0)return;
    // Avoid repeated defensive spam. Evade only on an independent periodic cadence,
    // not instant input-reading; there is always a recovery window.
    if(this.attackNo>0&&this.attackNo%3===0&&this.evadeReady<=0){this.evadeDir=this.enemyEvades%2?-1:1;this.enemyEvades++;this.evadeReady=4.2;this.transition('evade');return}
    this.attackNo++;this.heavy=this.attackNo%3===0;this.lockYaw=input.facing;this.lastAttackHit=false;this.lastAttackParried=false;
    if(this.attackNo%5===0){this.stompLanded=false;this.stompChecked=false;this.stompCount++;this.transition('stomp');this.emit('stomp-warning');return}
    this.transition('windup');this.emit('warning',{heavy:this.heavy});return;
   case 'windup':
    // Track only during the first quarter of the warning; commit the direction afterward.
    if(this.age<.22)this.lockYaw=input.facing;
    if(this.age+1e-7>=this.windupDuration()){this.lastAttackHit=this.hitHero(input);if(!this.result)this.transition('recover');this.cooldown=.65;this.emit('strike',{hit:this.lastAttackHit,heavy:this.heavy,parried:this.lastAttackParried})}return;
   case 'stomp':{
    if(this.age>=STATS.stompLand&&!this.stompLanded){this.stompLanded=true;this.emit('stomp-land')}
    if(this.stompLanded&&!this.stompChecked&&this.age<=STATS.stompLand+STATS.stompWave+dt){
     const elapsed=this.age-STATS.stompLand,p=clamp(elapsed/STATS.stompWave,0,1),prev=clamp((elapsed-dt)/STATS.stompWave,0,1);
     const r=STATS.stompRadius*p,oldR=STATS.stompRadius*prev,d=input.stompDistance??input.distance;
     // Match the visible radial front. A successful dodge/jump consumes the
     // one contact; walking through after the ring passes is not hit again.
     if(d<=r+.28&&d>=oldR-.40&&d<=STATS.stompRadius+.28&&input.lineOpen){
      this.stompChecked=true;
      if(input.invulnerable||input.airborne){this.heroDodges++;this.emit('perfect-dodge',{stomp:true})}
      else if(this.invuln<=0){
       const damage=Math.round(STATS.stompDamage*(this.difficulty==='easy'?.55:1));this.heroHP=Math.max(0,this.heroHP-damage);this.heroHurt=.4;this.invuln=STATS.iframes;this.heroHits++;this.emit('hero-hit',{damage,hp:this.heroHP,stomp:true});this.lastAttackHit=true;
       if(!this.heroHP){this.result='defeat';this.transition('idle');this.emit('defeat');return}
      }
     }
    }
    if(this.age>=STATS.stompLand+STATS.stompWave+STATS.stompRecovery){this.posture=0;this.cooldown=.55;this.transition('idle')}
    return;
   }
   case 'recover':if(this.age>=this.attackRecovery()){this.cooldown=.5;this.posture=0;this.transition('idle')}return;
   case 'evade':if(this.age>=.65){this.cooldown=.65;this.transition('idle')}return;
   case 'hurt':if(this.age>=.32){this.cooldown=Math.max(this.cooldown,.35);this.transition('idle')}return;
  }
 }
}
// Slow render-quality changes, independent of simulation and input.
class RenderBudget{
 constructor(max=1.5){this.max=max;this.min=Math.min(max,.85);this.scale=max;this.avg=0;this.hot=0;this.cool=0;this.samples=0;this.changes=0;}
 resetTiming(){this.avg=this.hot=this.cool=this.samples=0}
 sample(seconds){if(!Number.isFinite(seconds)||seconds<=0||seconds>.20){this.resetTiming();return this.scale}const ms=seconds*1000;this.avg=this.samples?this.avg+(ms-this.avg)*.08:ms;this.samples++;
  if(this.avg>24){this.hot+=seconds;this.cool=0}else if(this.avg<17.8){this.cool+=seconds;this.hot=0}else{this.hot=Math.max(0,this.hot-seconds);this.cool=0}
  if(this.hot>=1.6&&this.scale>this.min+.001){this.scale=Math.max(this.min,Math.round((this.scale-.12)*100)/100);this.changes++;this.hot=0;this.cool=0}
  if(this.cool>=7&&this.scale<this.max-.001){this.scale=Math.min(this.max,Math.round((this.scale+.08)*100)/100);this.changes++;this.cool=0}
  return this.scale;
 }
}
root.RenderBudget=RenderBudget;root.ArenaCombat=ArenaCombat;root.ARENA_STATS=STATS;root.ARENA_DAMAGE=DAMAGE;if(typeof module!=='undefined')module.exports={ArenaCombat,STATS,DAMAGE,RenderBudget};
})(typeof globalThis!=='undefined'?globalThis:this);
