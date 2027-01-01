(async()=>{
const T=THREE, CHARACTER_SCALE=2, C=window.__mapEmbedded||null, $=id=>document.getElementById(id);
const r=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.setSize(innerWidth,innerHeight);r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.08;document.body.prepend(r.domElement);
const scene=new T.Scene();scene.background=new T.Color(0x709aba);scene.fog=new T.FogExp2(0xd7c8ae,0.0035);
const cam=new T.PerspectiveCamera(62,innerWidth/innerHeight,.12,1100);const hemi=new T.HemisphereLight(0xe8ecf0,0x997d62,1.45);scene.add(hemi);const sun=new T.DirectionalLight(0xffefd4,1.65);sun.position.set(-80,110,45);scene.add(sun);
// Small static environment reflection texture, not real-time shadow maps or postprocessing.
const envCanvas=document.createElement('canvas');envCanvas.width=256;envCanvas.height=128;const envCtx=envCanvas.getContext('2d');const grad=envCtx.createLinearGradient(0,0,0,128);grad.addColorStop(0,'#b9cadb');grad.addColorStop(.42,'#d8d6c7');grad.addColorStop(.51,'#c4ae83');grad.addColorStop(1,'#6d5541');envCtx.fillStyle=grad;envCtx.fillRect(0,0,256,128);const glow=envCtx.createRadialGradient(65,35,0,65,35,29);glow.addColorStop(0,'rgba(255,251,228,1)');glow.addColorStop(.3,'rgba(255,245,224,.7)');glow.addColorStop(1,'rgba(255,245,224,0)');envCtx.fillStyle=glow;envCtx.fillRect(0,0,256,128);
const envMap=new T.CanvasTexture(envCanvas);envMap.colorSpace=T.SRGBColorSpace;envMap.mapping=T.EquirectangularReflectionMapping;const pmrem=new T.PMREMGenerator(r);scene.environment=pmrem.fromEquirectangular(envMap).texture;envMap.dispose();pmrem.dispose();
const loader=new T.TextureLoader();function b64(s){const b=atob(s.trim()),a=new Uint8Array(b.length);for(let i=0;i<a.length;i++)a[i]=b.charCodeAt(i);return a}
// One village asset only. Original mesh and PBR materials are loaded as supplied.
// The old kingdom mesh, old patch mesh and old height map are not in this scene.
const villageFit=await(await fetch('assets/village-fit.json')).json();
const villageBuffer=await(await fetch('assets/village.glb')).arrayBuffer();
const villageGltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(villageBuffer,'',resolve,reject));
const model=villageGltf.scene;model.name='Original Village Arena Mobile Remesh';model.scale.setScalar(villageFit.scale);model.position.fromArray(villageFit.offset);scene.add(model);model.updateMatrixWorld(true);
let villageTriangles=0;model.traverse(o=>{if(o.isMesh){villageTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
const ground=await createLandscape(T,scene,model,loader);
const h=new Float32Array(await(await fetch('assets/village-heights.bin')).arrayBuffer()),N=villageFit.gridN,R=villageFit.gridR;
function fy(x,z){const ix=Math.round((x+R)/(2*R)*(N-1)),iz=Math.round((z+R)/(2*R)*(N-1));if(ix<0||ix>=N||iz<0||iz>=N)return 0;return h[iz*N+ix]}
const spawn=new T.Vector3(...villageFit.spawn);
// User-supplied demon is a stationary practice enemy with a living idle pose.
window.veerLoadingStage?.('Preparing Danav');
const enemyBuffer=await(await fetch('assets/enemy.glb')).arrayBuffer();
const enemyAsset=await new Promise((resolve,reject)=>new GLTFLoader().parse(enemyBuffer,'',resolve,reject));
const enemy=new T.Group();enemy.name='Ashen Warlord – stationary idle';enemy.add(enemyAsset.scene);scene.add(enemy);
enemy.scale.setScalar(1.34*CHARACTER_SCALE);
const enemyMixer=new T.AnimationMixer(enemyAsset.scene),enemyStance=enemyAsset.animations.find(c=>c.name==='Chest_Pound_Taunt');
if(enemyStance){const stance=enemyMixer.clipAction(enemyStance);stance.play();enemyMixer.update(Math.min(1.933,enemyStance.duration*.5));stance.paused=true}
enemy.updateMatrixWorld(true);const enemyBounds=new T.Box3();let enemyTriangles=0;
enemyAsset.scene.traverse(o=>{if(o.isMesh){o.frustumCulled=false;enemyTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;const v=new T.Vector3();for(let i=0;i<o.geometry.attributes.position.count;i++){o.getVertexPosition(i,v);enemyBounds.expandByPoint(v.applyMatrix4(o.matrixWorld))}}});
const enemyCenter=enemyBounds.getCenter(new T.Vector3());enemy.position.set(spawn.x-enemyCenter.x,fy(spawn.x,spawn.z-7)-enemyBounds.min.y,spawn.z-7-enemyCenter.z);enemy.updateMatrixWorld(true);
let enemyChest=null,enemyHead=null;enemyAsset.scene.traverse(o=>{if(o.isBone&&/Spine2$/.test(o.name))enemyChest=o;if(o.isBone&&/Head$/.test(o.name))enemyHead=o});const enemyAimPoint=enemyChest?enemyChest.getWorldPosition(new T.Vector3()):new T.Vector3(spawn.x,fy(spawn.x,spawn.z-7)+1.43,spawn.z-7),enemyLookPoint=enemyHead?enemyHead.getWorldPosition(new T.Vector3()):enemyAimPoint.clone().add(new T.Vector3(0,.63,0));
// Preserve the approved standing pose and planted lower body from the supplied
// model. A low-amplitude breathing cycle and asynchronous shoulder/head shifts
// animate the upper body only; none of the attack/locomotion clips run.
// A compact dark fantasy mace is a visual prop bound to the original curled hand.
// The source demon rig, mesh and original animation assets are unmodified.
const gadaBuffer=await(await fetch('assets/danav-gada.glb')).arrayBuffer();
const gadaAsset=await new Promise((resolve,reject)=>new GLTFLoader().parse(gadaBuffer,'',resolve,reject));
let enemyRightHand=null;enemyAsset.scene.traverse(b=>{if(b.isBone&&/RightHand$/.test(b.name))enemyRightHand=b});
if(!enemyRightHand)throw Error('Danav right hand missing');
const gadaPivot=new T.Group();gadaPivot.name='Danav dark gada hand-local mount';enemyRightHand.add(gadaPivot);
const gadaGripPos=new T.Vector3(.0299,.1344,.0476),gadaGripAxis=new T.Vector3(-.946,.220,.238).normalize(),gadaGripNormal=new T.Vector3(0,0,1).addScaledVector(gadaGripAxis,-gadaGripAxis.z).normalize(),gadaGripQuat=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(gadaGripAxis,gadaGripNormal).normalize(),gadaGripAxis,gadaGripNormal));
function restoreGadaGrip(){enemyRightHand.add(gadaPivot);gadaPivot.position.copy(gadaGripPos);gadaPivot.quaternion.copy(gadaGripQuat);gadaPivot.scale.setScalar(1)}
restoreGadaGrip();
// Compact the broad generated head without squashing the narrow grip or changing its texture.
const GADA_SCALE=.80;let gadaTriangles=0;
gadaAsset.scene.traverse(o=>{if(!o.isMesh)return;const pos=o.geometry.attributes.position;for(let i=0;i<pos.count;i++){const k=T.MathUtils.smoothstep(pos.getY(i),.18,.28);pos.setX(i,pos.getX(i)*(1-.51*k))}pos.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();gadaTriangles+=(o.geometry.index?.count??pos.count)/3;});
gadaAsset.scene.scale.setScalar(GADA_SCALE);gadaAsset.scene.position.y=.17*GADA_SCALE;gadaPivot.add(gadaAsset.scene);
let gadaDrop=null;
function startGadaDrop(){if(gadaPivot.parent===scene)return;scene.updateMatrixWorld(true);scene.attach(gadaPivot);const p=gadaPivot.position.clone(),q=gadaPivot.quaternion.clone(),d=new T.Vector3(0,1,0).applyQuaternion(q);d.y=0;if(d.lengthSq()<.01)d.set(1,0,0);d.normalize();const targetQ=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d);const dest=p.clone().addScaledVector(d,.38);gadaPivot.quaternion.copy(targetQ);gadaPivot.updateMatrixWorld(true);const box=new T.Box3().setFromObject(gadaPivot);dest.y=fy(dest.x,dest.z)+(p.y-box.min.y)+.045;gadaPivot.quaternion.copy(q);gadaDrop={age:0,p,q,dest,targetQ}}
function advanceGadaDrop(dt){if(!gadaDrop)return;gadaDrop.age+=dt;const u=T.MathUtils.smoothstep(gadaDrop.age,0,.48);gadaPivot.position.copy(gadaDrop.p).lerp(gadaDrop.dest,u);gadaPivot.position.y+=.18*Math.sin(Math.PI*u);gadaPivot.quaternion.copy(gadaDrop.q).slerp(gadaDrop.targetQ,u);if(u>=1)gadaDrop=null}
const enemyIdleBones=[];enemyAsset.scene.traverse(b=>{if(b.isBone&&/(Spine|Spine1|Spine2|Neck|Head|LeftShoulder|RightShoulder|LeftArm|RightArm|LeftForeArm|RightForeArm)$/.test(b.name))enemyIdleBones.push({bone:b,base:b.quaternion.clone(),name:b.name.match(/(Spine|Spine1|Spine2|Neck|Head|LeftShoulder|RightShoulder|LeftArm|RightArm|LeftForeArm|RightForeArm)$/)[1]})});
let enemyIdleTime=0;const enemyIdleEuler=new T.Euler(0,0,0,'XYZ'),enemyIdleDelta=new T.Quaternion();
function updateEnemyIdle(dt){
 enemyIdleTime+=dt;const t=enemyIdleTime,breath=Math.sin(t*2*Math.PI/3.4),sway=Math.sin(t*2*Math.PI/5.3),watch=Math.sin(t*2*Math.PI/7.2),settle=Math.sin(t*2*Math.PI/4.1);
 for(const {bone,base,name} of enemyIdleBones){let x=0,y=0,z=0;
  switch(name){case 'Spine':x=.009*breath;z=.009*sway;break;case 'Spine1':x=.017*breath;z=.008*sway;break;case 'Spine2':x=.021*breath;y=.014*watch;break;
   case 'Neck':x=-.012*breath;y=.013*watch;break;case 'Head':x=.017*settle;y=.035*watch;z=.009*sway;break;
   case 'LeftShoulder':x=.017*breath;z=.023*breath+.012*sway;break;case 'RightShoulder':x=.017*breath;z=-.023*breath+.012*sway;break;
   case 'LeftArm':x=.039*settle;z=.024*breath;break;case 'RightArm':x=-.034*sway;z=-.024*breath;break;
   case 'LeftForeArm':x=.021*sway;break;case 'RightForeArm':x=-.020*settle;break;}
  enemyIdleDelta.setFromEuler(enemyIdleEuler.set(x,y,z));bone.quaternion.copy(base).multiply(enemyIdleDelta);
 }
 enemy.updateMatrixWorld(true);
 if(enemyChest)enemyChest.getWorldPosition(enemyAimPoint);if(enemyHead)enemyHead.getWorldPosition(enemyLookPoint);
}


// The exact user-supplied skeleton and clips loaded by glTF, not reconstructed.
window.veerLoadingStage?.('Preparing Veer');
const veerBuffer=C?b64(C.veer).buffer:await(await fetch('assets/veer.glb')).arrayBuffer();
const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(veerBuffer,'',resolve,reject));
const avatar=new T.Group();avatar.name='Veer';avatar.scale.setScalar(CHARACTER_SCALE);avatar.add(gltf.scene);scene.add(avatar);
// Original GLB POSITION extents verified offline: y=0..1.9m.
// A skinned scene's pre-update Box3 is not a reliable rest-height measurement.
gltf.scene.scale.setScalar(1);gltf.scene.position.set(0,0,0);gltf.scene.updateMatrixWorld(true);
// Existing contact shadows gain a soft sun-direction lobe and a grounded core.
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=96;const sh=shadowCanvas.getContext('2d');
function shadeLobe(x,y,sx,sy,alpha){sh.save();sh.translate(x,y);sh.scale(sx,sy);const sg=sh.createRadialGradient(0,0,.08,0,0,1);sg.addColorStop(0,'rgba(25,20,17,'+alpha+')');sg.addColorStop(.43,'rgba(25,20,17,'+alpha*.56+')');sg.addColorStop(1,'rgba(25,20,17,0)');sh.fillStyle=sg;sh.fillRect(-1,-1,2,2);sh.restore()}
shadeLobe(57,38,37,34,.15);shadeLobe(43,51,26,24,.53);
const shadowMap=new T.CanvasTexture(shadowCanvas);const shadow=new T.Mesh(new T.PlaneGeometry(1.82,1.82),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));shadow.name='Veer soft contact shadow';shadow.rotation.x=-Math.PI/2;shadow.scale.setScalar(CHARACTER_SCALE);scene.add(shadow);
let skeleton=null;gltf.scene.traverse(o=>{if(o.isSkinnedMesh){skeleton=o.skeleton;o.frustumCulled=false}});
// Independent game-only visual props; the source rig and original motions remain untouched.
const swordBuffer=await(await fetch('assets/sword.glb')).arrayBuffer();
const swordAsset=await new Promise((resolve,reject)=>new GLTFLoader().parse(swordBuffer,'',resolve,reject));
const rightHand=skeleton.bones.find(b=>b.name.endsWith('RightHand')),leftHand=skeleton.bones.find(b=>b.name.endsWith('LeftHand'));
// Rigid hand-local mount through the curled palm, not an independent sword tween.
const swordPivot=new T.Group();rightHand.add(swordPivot);swordPivot.position.set(.008,.081,-.014);
const gripAxis=new T.Vector3(-.865,.49,.11).normalize(),gripNormal=new T.Vector3(0,0,1).addScaledVector(gripAxis,-gripAxis.z).normalize();
swordPivot.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(gripAxis,gripNormal).normalize(),gripAxis,gripNormal));const SWORD_SCALE=.59*1.20;swordAsset.scene.scale.setScalar(SWORD_SCALE);swordAsset.scene.position.y=.765*SWORD_SCALE;swordPivot.add(swordAsset.scene);
const legacy=makeLegacyBowVisual(T),bowPivot=new T.Group();leftHand.add(bowPivot);bowPivot.position.set(-.016,.066,-.025);bowPivot.add(legacy.bow);
legacy.bow.scale.setScalar(.66);legacy.arrow.scale.set(1.08,1.08,.93).multiplyScalar(CHARACTER_SCALE);scene.add(legacy.arrow);legacy.arrow.visible=false;
// Lightweight golden magic at the virtual arrow tip, no dynamic lights or extra mesh generation.
const chargeCanvas=document.createElement('canvas');chargeCanvas.width=chargeCanvas.height=128;
const cc=chargeCanvas.getContext('2d'),cg=cc.createRadialGradient(64,64,0,64,64,64);
cg.addColorStop(0,'rgba(255,255,222,1)');cg.addColorStop(.09,'rgba(255,239,145,1)');cg.addColorStop(.25,'rgba(255,184,44,.86)');cg.addColorStop(.47,'rgba(255,170,27,.32)');cg.addColorStop(.75,'rgba(255,139,10,.08)');cg.addColorStop(1,'rgba(255,139,10,0)');
cc.fillStyle=cg;cc.fillRect(0,0,128,128);cc.strokeStyle='rgba(255,220,105,.65)';cc.lineWidth=2;cc.beginPath();cc.arc(64,64,28,0,Math.PI*2);cc.stroke();
const chargeTexture=new T.CanvasTexture(chargeCanvas);chargeTexture.colorSpace=T.SRGBColorSpace;
const arrowTipGlow=new T.Sprite(new T.SpriteMaterial({map:chargeTexture,color:0xffe697,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,opacity:0}));arrowTipGlow.visible=false;arrowTipGlow.name='Growing golden arrow tip magic';scene.add(arrowTipGlow);

// V31: solar corona on the existing arrow-tip ring, plus inward energy motes.
const coronaCanvas=document.createElement('canvas');coronaCanvas.width=coronaCanvas.height=256;
const solarCtx=coronaCanvas.getContext('2d');solarCtx.translate(128,128);
for(let i=0;i<30;i++){
 const a=2*Math.PI*i/30,len=35+19*Math.pow(.5+.5*Math.sin(i*5.12),2),w=4+2*Math.sin(i*2.3);
 solarCtx.save();solarCtx.rotate(a);
 const g=solarCtx.createLinearGradient(55,0,55+len,0);g.addColorStop(0,'rgba(255,230,148,0)');g.addColorStop(.16,'rgba(255,244,180,.95)');g.addColorStop(.42,'rgba(255,166,44,.76)');g.addColorStop(1,'rgba(218,56,8,0)');
 solarCtx.fillStyle=g;solarCtx.beginPath();solarCtx.moveTo(53,-w);solarCtx.bezierCurveTo(64,-w*1.8,72,w*1.8,55+len,0);solarCtx.bezierCurveTo(75,w*1.25,62,w*1.2,53,w);solarCtx.closePath();solarCtx.fill();solarCtx.restore()
}
const coronaTex=new T.CanvasTexture(coronaCanvas);coronaTex.colorSpace=T.SRGBColorSpace;
const bowCorona=new T.Sprite(new T.SpriteMaterial({map:coronaTex,color:0xffaf62,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));bowCorona.visible=false;scene.add(bowCorona);
// Charge only: a genuinely three-dimensional energy orb, environment-rooted
// curved ribbons and drifting particles. Released arrow effects remain intact.
const bowOrbColor=new T.Color(0xffffff),bowOrbUniforms={tint:{value:bowOrbColor},time:{value:0}};
const energyOrbVertex=`varying vec3 vN; varying vec3 vP; void main(){vN=normalize(normalMatrix*normal);vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const bowOrb=new T.Mesh(new T.SphereGeometry(1,32,20),new T.ShaderMaterial({
 uniforms:bowOrbUniforms,toneMapped:false,transparent:true,depthWrite:false,
 vertexShader:energyOrbVertex,
 fragmentShader:`uniform vec3 tint; uniform float time; varying vec3 vN; varying vec3 vP;
 void main(){vec3 n=normalize(vN),p=normalize(vP);float facing=max(0.0,n.z);
 float a=atan(p.y,p.x),curve=p.z*10.0+sin(a*3.0+time*4.8)*0.8+sin(p.y*8.0-time*3.5)*0.55;
 float stream=pow(0.5+0.5*sin(curve+a*2.0-time*6.0),7.0);
 float inner=pow(facing,0.85);
 vec3 hot=mix(tint,vec3(1.0),0.18+0.39*pow(facing,3.0));
 vec3 col=mix(tint,hot,inner);col=mix(col,mix(vec3(1.0,0.84,0.33),vec3(1.0),1.0-smoothstep(0.25,1.65,time)),stream*0.62);
 gl_FragColor=vec4(col,smoothstep(0.02,0.40,facing)*(0.72+0.23*inner));
 #include <colorspace_fragment>
 }`}));
// Moving golden filaments outside the luminous core; never a dark solid shell.
const bowOrbHalo=new T.Mesh(new T.SphereGeometry(1,24,16),new T.ShaderMaterial({
 uniforms:{time:bowOrbUniforms.time,strength:{value:0}},toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:energyOrbVertex,
 fragmentShader:`uniform float time; uniform float strength; varying vec3 vN; varying vec3 vP;
 void main(){vec3 p=normalize(vP);float facing=max(normalize(vN).z,0.0);float a=atan(p.y,p.x);
 float trail=pow(0.5+0.5*sin(a*3.0+p.z*13.0+sin(a*2.0-time*3.8)*0.9-time*6.5),10.0);
 float edge=smoothstep(0.03,0.18,facing)*(1.0-smoothstep(0.35,0.9,facing));
 gl_FragColor=vec4(vec3(1.0,0.57,0.10),trail*edge*strength);
 #include <colorspace_fragment>
 }`}));
bowOrb.renderOrder=4;bowOrbHalo.renderOrder=5;
bowOrb.visible=bowOrbHalo.visible=false;scene.add(bowOrb,bowOrbHalo);
const solarCount=8,solarSegments=14,solarParticleCount=solarCount*7;
const solarPositions=new Float32Array(solarCount*(solarSegments+1)*6),solarColors=new Float32Array(solarPositions.length),solarUV=new Float32Array(solarCount*(solarSegments+1)*4),solarIndices=[];
for(let i=0;i<solarCount;i++)for(let j=0;j<solarSegments;j++){const k=(i*(solarSegments+1)+j)*2;solarIndices.push(k,k+1,k+2,k+1,k+3,k+2)}
// Feather the ribbon edges on a tiny reusable alpha texture, so the current
// reads as a wispy particle stream rather than a flat solid strip.
const solarRibbonCanvas=document.createElement('canvas');solarRibbonCanvas.width=8;solarRibbonCanvas.height=64;
const solarRibbonCtx=solarRibbonCanvas.getContext('2d'),solarGradient=solarRibbonCtx.createLinearGradient(0,0,0,64);
for(const [stop,alpha] of [[0,0],[.18,.10],[.37,.65],[.5,1],[.63,.65],[.82,.10],[1,0]])solarGradient.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
solarRibbonCtx.fillStyle=solarGradient;solarRibbonCtx.fillRect(0,0,8,64);
const solarRibbonTex=new T.CanvasTexture(solarRibbonCanvas);
for(let i=0;i<solarCount;i++)for(let j=0;j<=solarSegments;j++){const k=(i*(solarSegments+1)+j)*4;solarUV.set([j/solarSegments,0,j/solarSegments,1],k)}
const solarGeometry=new T.BufferGeometry();
solarGeometry.setAttribute('position',new T.BufferAttribute(solarPositions,3).setUsage(T.DynamicDrawUsage));
solarGeometry.setAttribute('color',new T.BufferAttribute(solarColors,3).setUsage(T.DynamicDrawUsage));solarGeometry.setAttribute('uv',new T.BufferAttribute(solarUV,2));solarGeometry.setIndex(solarIndices);
const solarMotes=new T.Mesh(solarGeometry,new T.MeshBasicMaterial({map:solarRibbonTex,vertexColors:true,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,blending:T.NormalBlending,toneMapped:false}));
solarMotes.frustumCulled=false;solarMotes.visible=false;scene.add(solarMotes);
const solarParticlePositions=new Float32Array(solarParticleCount*3),solarParticleColors=new Float32Array(solarParticleCount*3),solarParticleGeometry=new T.BufferGeometry();
solarParticleGeometry.setAttribute('position',new T.BufferAttribute(solarParticlePositions,3).setUsage(T.DynamicDrawUsage));solarParticleGeometry.setAttribute('color',new T.BufferAttribute(solarParticleColors,3).setUsage(T.DynamicDrawUsage));
const solarParticles=new T.Points(solarParticleGeometry,new T.PointsMaterial({map:chargeTexture,vertexColors:true,size:.29,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
solarParticles.frustumCulled=false;solarParticles.visible=false;scene.add(solarParticles);
const solarSources=Array.from({length:solarCount},(_,i)=>({p:new T.Vector3(),kind:'ground',seed:i*2.399963}));
const solarAnchor=new T.Vector3(Infinity,Infinity,Infinity),solarMat=new T.Matrix4(),solarPosition=new T.Vector3(),solarScale=new T.Vector3(),solarQuaternion=new T.Quaternion();
const solarTarget=new T.Vector3(),solarP=new T.Vector3(),solarNext=new T.Vector3(),solarSide=new T.Vector3(),solarView=new T.Vector3(),solarColor=new T.Color();
const soilEnergy=new T.Color(0xb99050),plantEnergy=new T.Color(0x91a96b),tipEnergy=new T.Color(0xf2b454),orbWhite=new T.Color(0xffffff),orbPale=new T.Color(0xfff0b5),orbGold=new T.Color(0xffbd43),orbRed=new T.Color(0xff793c);
function hideBowSolar(resetAnchor=true){bowCorona.visible=solarMotes.visible=solarParticles.visible=bowOrb.visible=bowOrbHalo.visible=false;if(resetAnchor)solarAnchor.set(Infinity,Infinity,Infinity)}
function chooseSolarSources(){
 solarAnchor.copy(walkPos);
 const rootY=fy(walkPos.x,walkPos.z);
 for(let i=0;i<solarCount;i++){
  const a=i*2*Math.PI/solarCount+.22,r=2.6+(i%3)*1.12,x=walkPos.x+Math.sin(a)*r,z=walkPos.z+Math.cos(a)*r,y=fy(x,z);
  solarSources[i].p.set(x,(Math.abs(y-rootY)<1.3?y:rootY)+.13,z);solarSources[i].kind='ground';
  // On steep walls and roof boundaries, select a closer unobstructed point.
  if(Math.abs(y-rootY)>1.3){const nx=walkPos.x+Math.sin(a)*1.8,nz=walkPos.z+Math.cos(a)*1.8;solarSources[i].p.set(nx,fy(nx,nz)+.13,nz)}
 }
 // Actual nearby vegetation only. No simulated trees are invented in the arena.
 const nearest=[];
 for(const mesh of scene.children){if(!mesh.isInstancedMesh||!(/Thorn woodland|Dry grass patches/.test(mesh.name)))continue;
  for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,solarMat);solarMat.decompose(solarPosition,solarQuaternion,solarScale);
   solarPosition.applyMatrix4(mesh.matrixWorld);const d=Math.hypot(solarPosition.x-walkPos.x,solarPosition.z-walkPos.z);
   if(d>1.0&&d<12){const tree=mesh.name.startsWith('Thorn');nearest.push({d,p:solarPosition.clone().add(new T.Vector3(0,tree?Math.min(solarScale.y*.36,4.1):.35,0)),kind:tree?'tree':'grass'})}
  }
 }
 nearest.sort((a,b)=>a.d-b.d);
 for(let i=0;i<Math.min(3,nearest.length);i++){solarSources[2*i+1].p.copy(nearest[i].p);solarSources[2*i+1].kind=nearest[i].kind}
}
function solarPath(source,tip,t,age,out){
 const a=source.seed,dx=tip.x-source.p.x,dz=tip.z-source.p.z,len=Math.max(.1,Math.hypot(dx,dz));
 const wave=Math.sin(Math.PI*t),sweep=wave*(.52*Math.sin(a+age*1.8+t*5.4)+.34*Math.sin(a*1.7-t*8));
 out.lerpVectors(source.p,tip,t);out.x+=-dz/len*sweep;out.z+=dx/len*sweep;
 out.y+=wave*(.38+.31*Math.sin(t*5+a+age*1.2)+.21*(source.kind==='ground'));
 return out;
}
function updateBowSolar(age,orbReady=true){
 const charge=T.MathUtils.smoothstep(age,0,BOW3_HOLD),u=(.10+.90*charge)*T.MathUtils.smoothstep(age,0,.14),red=T.MathUtils.smoothstep(age,BOW3_HOLD,BOW3_HOLD+.24);
 const radius=.065+.49*charge,tip=arrowTipGlow.position;
 leftHand.getWorldPosition(solarTarget);if(orbReady)solarTarget.lerp(tip,T.MathUtils.smoothstep(age,.32,.50));
 bowOrb.position.copy(tip);bowOrbHalo.position.copy(tip);bowOrb.scale.setScalar(radius);bowOrbHalo.scale.setScalar(radius*1.23);
 bowOrbColor.copy(orbWhite).lerp(orbPale,T.MathUtils.smoothstep(age,0,.9)).lerp(orbGold,T.MathUtils.smoothstep(age,.70,BOW3_HOLD)).lerp(orbRed,red*.34);bowOrbUniforms.time.value=age;
 bowOrbHalo.material.uniforms.strength.value=.11+.43*charge;bowOrb.visible=bowOrbHalo.visible=orbReady;
 // Charge-only glow and moving filaments; leave release trail unchanged.
 bowCorona.visible=false;arrowTipGlow.material.opacity=.035+.065*charge;arrowTipGlow.scale.setScalar(radius*2.8);
 if(u<=0){solarMotes.visible=solarParticles.visible=false;return}
 if(!Number.isFinite(solarAnchor.x)||solarAnchor.distanceToSquared(walkPos)>1.96)chooseSolarSources();
 solarMotes.visible=solarParticles.visible=true;solarMotes.material.opacity=.84*u;solarParticles.material.opacity=.80*u;solarParticles.material.size=.29*(.35+.65*u);
 for(let i=0;i<solarCount;i++){
  const src=solarSources[i],baseColor=src.kind==='ground'?soilEnergy:plantEnergy;
  for(let j=0;j<=solarSegments;j++){
   const span=.28+.72*u,t=1-span+span*j/solarSegments,k=(i*(solarSegments+1)+j)*6;
   solarPath(src,solarTarget,t,age,solarP);solarPath(src,solarTarget,Math.min(1,t+.018),age,solarNext);
   if(j===solarSegments)solarPath(src,solarTarget,t-.018,age,solarNext);
   solarNext.sub(solarP);solarView.copy(cam.position).sub(solarP);solarSide.crossVectors(solarNext,solarView).normalize();
   const pulse=.48+.52*Math.abs(Math.sin(t*13-i*1.9-age*5)),width=(.020+.11*pulse)*Math.sin(Math.PI*j/solarSegments)*(.24+.76*u);
   solarPositions[k]=solarP.x-solarSide.x*width;solarPositions[k+1]=solarP.y-solarSide.y*width;solarPositions[k+2]=solarP.z-solarSide.z*width;
   solarPositions[k+3]=solarP.x+solarSide.x*width;solarPositions[k+4]=solarP.y+solarSide.y*width;solarPositions[k+5]=solarP.z+solarSide.z*width;
   solarColor.copy(baseColor).lerp(tipEnergy,t*.85).multiplyScalar((.48+.52*Math.sin(Math.PI*t))*(.65+.35*pulse));
   for(let q=0;q<2;q++){solarColors[k+q*3]=solarColor.r;solarColors[k+q*3+1]=solarColor.g;solarColors[k+q*3+2]=solarColor.b}
  }
  for(let j=0;j<7;j++){
   const t=(age*(.58+.08*(i%3))+j*.137+i*.111)%1,k=(i*7+j)*3;
   solarPath(src,solarTarget,t,age,solarP);solarParticlePositions[k]=solarP.x;solarParticlePositions[k+1]=solarP.y;solarParticlePositions[k+2]=solarP.z;
   solarColor.copy(baseColor).lerp(tipEnergy,t);solarParticleColors[k]=solarColor.r;solarParticleColors[k+1]=solarColor.g;solarParticleColors[k+2]=solarColor.b;
  }
 }
 for(const a of [solarGeometry.attributes.position,solarGeometry.attributes.color,solarParticleGeometry.attributes.position,solarParticleGeometry.attributes.color])a.needsUpdate=true;
}

function tensionBowDraw(){
 if(!(combat.held&&(combat.phase==='draw'||combat.phase==='hold')&&combat.frontReady&&combat.holdAge>BOW2_HOLD))return;
 const u=T.MathUtils.smoothstep(combat.holdAge,BOW2_HOLD,BOW3_HOLD);
 avatar.updateMatrixWorld(true);
 const l=leftHand.getWorldPosition(new T.Vector3()),r=rightHand.getWorldPosition(new T.Vector3()),elbow=rightHand.parent.getWorldPosition(new T.Vector3()),shoulder=rightHand.parent.parent.getWorldPosition(new T.Vector3());
 const pull=r.clone().sub(l).normalize(),axis=r.clone().sub(shoulder).normalize(),pole=elbow.clone().sub(shoulder);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 // Keep original shoulders and left grip; draw hand eases back a few centimetres while the nock follows it.
 const goal=r.clone().addScaledVector(pull,.075*u*CHARACTER_SCALE);
 if(pole.lengthSq()>.01)reachSwordHand(goal,pole.clone().addScaledVector(upAxis,.12),.75*u,rightHand);
}
const vecA=new T.Vector3(),vecB=new T.Vector3(),vecC=new T.Vector3(),upAxis=new T.Vector3(0,1,0);
function lineBetween(mesh,a,b){mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(upAxis,b.clone().sub(a).normalize());mesh.scale.y=a.distanceTo(b)}
let selectedProp='sword';
// Back props follow the animated torso, not the avatar's ground root.
// Put their visual profiles across the back rather than projecting away from it.
const swordBack=new T.Group();avatar.add(swordBack);swordBack.position.set(.215,1.67,-.225);swordBack.rotation.set(.055,0,2.42,'ZYX');
const bowBack=new T.Group();avatar.add(bowBack);bowBack.position.set(-.025,1.34,-.245);bowBack.rotation.set(0,-Math.PI/2,.66,'ZYX');
const torso=skeleton.bones.find(b=>/Spine2$/.test(b.name))||skeleton.bones.find(b=>/Spine1$/.test(b.name))||avatar;
avatar.updateMatrixWorld(true);torso.attach(swordBack);torso.attach(bowBack);
const headBone=skeleton.bones.find(b=>/Head$/.test(b.name)),neckBone=skeleton.bones.find(b=>/Neck$/.test(b.name)),hipBone=skeleton.bones.find(b=>/Hips$/.test(b.name));
const expression=await createVeerExpression(T,gltf.scene,headBone);
const headForwardLocal=new T.Vector3(0,0,1).applyQuaternion(headBone.getWorldQuaternion(new T.Quaternion()).invert());
const hipParentRest=hipBone.parent.getWorldQuaternion(new T.Quaternion());
// Compare the animated head and chest in their shared bind frame. Keep the
// original clip pose separate so held frames never accumulate corrections.
function createHeadAlignment(){
 const bind=b=>new T.Quaternion().setFromRotationMatrix(
  skeleton.boneInverses[skeleton.bones.indexOf(b)]).normalize();
 const chestBind=bind(torso),headBind=bind(headBone),toBone=headBind.clone().invert();
 const inverseChest=new T.Quaternion(),chest=new T.Quaternion(),head=new T.Quaternion(),parent=new T.Quaternion();
 const animated=new T.Quaternion(),angles=new T.Euler(0,0,0,'YXZ');
 let applied=false;
 function restore(){
  if(applied)headBone.quaternion.copy(animated);
  applied=false;
 }
 function align(){
  if(arena.result==='defeat')return;
  animated.copy(headBone.quaternion);
  torso.getWorldQuaternion(chest).multiply(chestBind);
  headBone.parent.getWorldQuaternion(parent);
  head.copy(parent).multiply(animated).multiply(headBind);
  angles.setFromQuaternion(head.premultiply(inverseChest.copy(chest).invert()),'YXZ');
  // Preserve small turns. Ease into a limit as the shoulders twist.
  const bow=combat.phase==='draw'||combat.phase==='hold'||combat.phase==='release';
  const start=bow?.96:.48,range=bow?.36:.43;
  const twist=Math.abs(angles.y);
  if(twist>start)angles.y=Math.sign(angles.y)*(start+range*Math.tanh((twist-start)/range));
  head.setFromEuler(angles).premultiply(chest);
  // Level the eye line around the face's own forward axis, keeping pitch
  // and some of the attack lean. Avoid strong corrections in deep bends.
  angles.setFromQuaternion(head,'YXZ');
  const roll=angles.z;
  const upright=1-T.MathUtils.smoothstep(Math.abs(angles.x),.95,1.45);
  angles.z-=T.MathUtils.clamp(roll-.26*Math.tanh(roll*2.5),-.62,.62)*upright;
  headBone.quaternion.copy(parent.invert()).multiply(head.setFromEuler(angles)).multiply(toBone).normalize();
  applied=true;
 }
 return {restore,align};
}
const headAlignment=createHeadAlignment();



// Prepare only the upper limbs as the authored roll rises from the floor.
// All four rolls keep their original pelvis, feet and collision travel.
let rollBowArmTracks=null;
const rollBowTmpQ=new T.Quaternion(),rollBowTmpP=new T.Vector3();
function prepareRollBowPose(dt){
 const d=combat.phase==='dodge'?combat.dodge:null,r=d&&!d.parry?combat.rollBow:combat.bowTransfer;if(!r)return;
 const u=d?(d.poseAge??d.age)/d.duration:1,begin=r.dir==='left'||r.dir==='right'?.43:.55;
 if(d&&u<begin)return;
 const desired=d?T.MathUtils.clamp((u-begin)/(1-begin),0,1):1;
 r.prep=Math.min(desired,r.prep+dt/.15);r.equip=T.MathUtils.smoothstep(r.prep,.06,.72);r.drawTime=frontDrawLength*T.MathUtils.clamp(.12+.88*r.prep,0,1);
 if(!rollBowArmTracks)rollBowArmTracks=skeleton.bones.filter(b=>/(Left|Right)(Shoulder|Arm|ForeArm|Hand)(?:$|Finger|Thumb|Index|Middle|Ring|Pinky)/.test(b.name)).map(b=>{const t=frontBowClip.tracks.find(x=>x.name===b.name+'.quaternion');return t?{bone:b,sample:t.createInterpolant(),left:/Left/.test(b.name)}:null}).filter(Boolean);
 if(d){for(const t of rollBowArmTracks){const w=t.left?T.MathUtils.smoothstep(r.prep,0,.68):T.MathUtils.smoothstep(r.prep,.12,.94);t.bone.quaternion.slerp(rollBowTmpQ.fromArray(t.sample.evaluate(r.drawTime)),w).normalize()}
  avatar.updateMatrixWorld(true);
  // Only correct hands entering the torso capsule; elbows bend outward.
  const hip=hipBone.getWorldPosition(new T.Vector3()),chest=torso.getWorldPosition(new T.Vector3()),line=new T.Line3(hip,chest),forward=new T.Vector3(Math.sin(face),0,Math.cos(face)),side=new T.Vector3(-forward.z,0,forward.x);
  for(const hand of [leftHand,rightHand]){const p=hand.getWorldPosition(new T.Vector3()),near=line.closestPointToPoint(p,true,new T.Vector3()),away=p.clone().sub(near),sign=hand===leftHand?-1:1;
   if(away.length()<.43){if(away.lengthSq()<.001)away.copy(side).multiplyScalar(sign);away.normalize();const goal=near.addScaledVector(away,.45);reachSwordHand(goal,side.clone().multiplyScalar(sign),T.MathUtils.smoothstep(r.prep,.04,.45),hand,forward);avatar.updateMatrixWorld(true)}}
 }
 if(!d&&r.equip>=.999){combat.bowTransfer=null;combat.bowPreEquipped=true}
}
function showRollBowProps(r){
 avatar.updateMatrixWorld(true);legacy.bow.visible=true;legacy.arrow.visible=false;arrowTipGlow.visible=false;hideBowSolar(false);combat.charge=0;
 const l=bowPivot.getWorldPosition(new T.Vector3()),hand=rightHand.getWorldPosition(new T.Vector3()),toward=hand.clone().sub(l);toward.y=0;if(toward.lengthSq()<.001)toward.set(0,0,1);toward.normalize();
 const rotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(upAxis,toward).normalize(),upAxis,toward));bowPivot.quaternion.copy(leftHand.getWorldQuaternion(new T.Quaternion()).invert().multiply(rotation));bowPivot.updateMatrixWorld(true);
 // Move the actual single bow on an outward arc between its back and hand
 // mounts, rather than changing its parent and teleporting at a frame boundary.
 if(r.equip>=.999){if(legacy.bow.parent!==bowPivot)bowPivot.add(legacy.bow);legacy.bow.position.set(0,0,0);legacy.bow.quaternion.identity();legacy.bow.scale.setScalar(.66)}
 else {const p0=bowBack.getWorldPosition(new T.Vector3()),p1=bowPivot.getWorldPosition(new T.Vector3()),q0=bowBack.getWorldQuaternion(new T.Quaternion()),q1=bowPivot.getWorldQuaternion(new T.Quaternion()),s0=bowBack.getWorldScale(new T.Vector3()).multiplyScalar(.59),s1=bowPivot.getWorldScale(new T.Vector3()).multiplyScalar(.66),out=new T.Vector3(Math.cos(face),0,-Math.sin(face));
  if(legacy.bow.parent!==scene)scene.add(legacy.bow);legacy.bow.position.copy(p0).lerp(p1,r.equip).addScaledVector(out,.24*Math.sin(Math.PI*r.equip));legacy.bow.quaternion.copy(q0).slerp(q1,r.equip);legacy.bow.scale.copy(s0.lerp(s1,r.equip))}
 legacy.bow.updateMatrixWorld(true);
 const drawing=r.equip>=.999&&r.prep>=.73;r.drawing=drawing;
 const nock=drawing?legacy.bow.worldToLocal(hand.clone()):new T.Vector3(0,0,.23);
 for(let i=0;i<2;i++)lineBetween(legacy.cord[i],new T.Vector3(0,(i?1:-1)*1.13,.23),nock);
 if(drawing){const start=legacy.bow.localToWorld(nock.clone()),aim=l.clone().sub(start).normalize();legacy.arrow.visible=true;legacy.arrow.position.copy(start);legacy.arrow.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1),aim);combat.aimStart.copy(start);combat.aimDirection.copy(aim);
  const age=combat.phase==='dodge'?r.age:combat.holdAge;legacy.arrow.updateMatrixWorld(true);arrowTipGlow.position.copy(legacy.arrow.localToWorld(new T.Vector3(0,0,-1.39)));arrowTipGlow.visible=true;updateBowSolar(age)}
}
function updateProps(){
 const preparing=combat.phase==='dodge'&&combat.rollBow?.prep>0?combat.rollBow:combat.bowTransfer;
 const isBow=!!preparing||/Archery|Draw_and_Shoot|Bow_Front/.test(current||''),isSword=/Sword|Attack|Weapon_Combo|Charged_Axe/.test(current||'');
 const swordActive=!isBow&&(isSword||(combat.phase==='dodge'&&combat.dodge?.keepSword)||(combat.phase==='idle'&&combat.guardCarry>0));
 const swordParent=swordActive?swordPivot:swordBack;
 if(swordAsset.scene.parent!==swordParent)swordParent.add(swordAsset.scene);
 swordAsset.scene.visible=true;
 if(preparing){showRollBowProps(preparing);return}
 const bowInHand=isBow&&(combat.phase==='idle'||combat.phase==='release'||combat.frontReady||combat.bowPreEquipped);const bowParent=bowInHand?bowPivot:bowBack;
 if(legacy.bow.parent!==bowParent)bowParent.add(legacy.bow);legacy.bow.position.set(0,0,0);legacy.bow.quaternion.identity();legacy.bow.scale.setScalar(bowInHand?.66:.59);
 legacy.bow.visible=true;
 legacy.arrow.visible=false;arrowTipGlow.visible=false;hideBowSolar(false);combat.charge=0;
 if(!legacy.bow.visible)return;
 if(!bowInHand){for(let i=0;i<2;i++)lineBetween(legacy.cord[i],new T.Vector3(0,(i?1:-1)*1.13,.23),new T.Vector3(0,0,.23));if(combat.held&&current==='Bow_Front_DrawHold'&&combat.phase==='draw')updateBowSolar(combat.holdAge,false);return;}

 avatar.updateMatrixWorld(true);
 // Pose the old bow vertically relative to the game scene, with its string facing the draw hand.
 const l=bowPivot.getWorldPosition(vecA),r=rightHand.getWorldPosition(vecB);const t=actions.get(current)?.time||0;
 const windows={'Archery_Shot':[2.08,3.15],'Archery_Shot_1':[.50,.999],'Archery_Shot_2':[.0,3.73],'Archery_Shot_3':[0,.19],'Draw_and_Shoot_from_Back':[3.02,5.13]};
 const range=windows[current]||[Infinity,Infinity],drawing=current==='Bow_Front_DrawHold'?(combat.phase==='draw'||combat.phase==='hold')&&(combat.frontReady||combat.bowPreEquipped):t>=range[0]&&t<=range[1]&&combat.phase!=='release';
 const toward=drawing?r.clone().sub(l):new T.Vector3(0,0,-1).applyQuaternion(avatar.quaternion);toward.y=0;if(toward.lengthSq()<.0001)toward.set(0,0,1);toward.normalize();
 const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(upAxis,toward).normalize(),upAxis,toward));
 const inv=leftHand.getWorldQuaternion(new T.Quaternion()).invert();bowPivot.quaternion.copy(inv.multiply(q));bowPivot.updateMatrixWorld(true);
 const nock=drawing?legacy.bow.worldToLocal(r.clone()):new T.Vector3(0,0,.23);
 legacy.arrow.visible=drawing;
 for(let i=0;i<2;i++){const tip=new T.Vector3(0,(i?1:-1)*1.13,.23);lineBetween(legacy.cord[i],tip,nock)}
 if(drawing){const start=legacy.bow.localToWorld(nock.clone());const aim=l.clone().sub(start).normalize();if(combat.locked&&combat.frontReady){const desired=enemyAimPoint.clone().sub(start).normalize();aim.copy(desired)}legacy.arrow.position.copy(start);legacy.arrow.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1),aim);combat.aimStart.copy(start);combat.aimDirection.copy(aim)}
 const charge=drawing&&current==='Bow_Front_DrawHold'?T.MathUtils.smoothstep(combat.holdAge,.24,BOW2_HOLD):0;combat.charge=charge;
 legacy.arrow.traverse(o=>{if(o.isMesh&&o.material.emissive){o.material.emissive.setHex(charge>0?0xffc54d:0x000000);o.material.emissiveIntensity=.38*charge}});
 if(drawing&&current==='Bow_Front_DrawHold'){legacy.arrow.updateMatrixWorld(true);arrowTipGlow.position.copy(legacy.arrow.localToWorld(new T.Vector3(0,0,-1.39)));arrowTipGlow.visible=true;arrowTipGlow.material.opacity=.18+.76*charge;arrowTipGlow.material.color.setHex(0xffe697);arrowTipGlow.scale.setScalar((.12+.68*charge)*CHARACTER_SCALE);updateBowSolar(combat.holdAge)}

}
const mixer=new T.AnimationMixer(gltf.scene),clips=new Map(gltf.animations.map(c=>[c.name,c]));
// Re-choreographed runtime combo: two slashes from the original footwork, a new
// counterbalancing left-arm performance, then a different authored spinning leap
// and landing from Sword_Judgment. The source GLB/rig and all source clips stay exact.
const comboJoin=1.50,finisherStart=.18,finisherEnd=2.23;
function makeBalancedSwordCombo(){
 const first=clips.get('Weapon_Combo_1'),second=clips.get('Sword_Judgment'),idle=clips.get('Idle'),shout=clips.get('Sword_Shout');
 const duration=comboJoin+finisherEnd-finisherStart,times=[];for(let t=0;t<duration;t+=1/60)times.push(t);times.push(duration);
 const hipRot=c=>c.tracks.find(t=>/Hips\.quaternion$/.test(t.name)).createInterpolant(),hipPos=c=>c.tracks.find(t=>/Hips\.position$/.test(t.name)).createInterpolant();
 const A=new T.Quaternion().fromArray(hipRot(first).evaluate(comboJoin)),B=new T.Quaternion().fromArray(hipRot(second).evaluate(finisherStart));
 const hYaw=q=>{const f=new T.Vector3(0,0,1).applyQuaternion(q.clone().premultiply(hipParentRest));return Math.atan2(f.x,f.z)};
 const delta=hYaw(A)-hYaw(B),rootYaw=new T.Quaternion().setFromAxisAngle(upAxis,delta),rootLocal=hipParentRest.clone().invert().multiply(rootYaw).multiply(hipParentRest);
 const rootA=new T.Vector3().fromArray(hipPos(first).evaluate(comboJoin)),rootB=new T.Vector3().fromArray(hipPos(second).evaluate(finisherStart));
 const by=(c,n)=>c.tracks.find(t=>t.name===n)?.createInterpolant();
 const leftRefs=[[0,second,0],[.24,second,.54],[.55,shout,2.31],[.88,shout,.77],[1.10,second,.54],[1.37,shout,2.31],[1.50,second,finisherStart]];
 const fore=skeleton.bones.find(b=>b.name.endsWith('LeftForeArm')),foreAxis=fore.position.clone().normalize(),handAxis=leftHand.position.clone().normalize();
 const tracks=first.tracks.map(track=>{
   const i=track.createInterpolant(),j=by(second,track.name),idleI=by(idle,track.name),isQ=track.ValueTypeName==='quaternion',left=/Left(Shoulder|Arm|ForeArm|Hand)\.quaternion$/.test(track.name),leftHandTrack=/LeftHand\.quaternion$/.test(track.name),leftElbow=/LeftForeArm\.quaternion$/.test(track.name),rootP=/Hips\.position$/.test(track.name),rootQ=/Hips\.quaternion$/.test(track.name),vals=[];
   const mix=(a,b,u)=>isQ?new T.Quaternion().fromArray(a).slerp(new T.Quaternion().fromArray(b),u).toArray():a.map((x,k)=>T.MathUtils.lerp(x,b[k],u));
   const keys=left?leftRefs.map(([at,c,local])=>({at,value:Array.from((by(c,track.name)||i).evaluate(local))})):[];
   const leftPose=t=>{let k=0;while(k<keys.length-2&&t>keys[k+1].at)k++;const a=keys[k],b=keys[k+1];return mix(a.value,b.value,T.MathUtils.smoothstep(t,a.at,b.at))};
   const firstEnd=left?leftPose(comboJoin):Array.from(i.evaluate(comboJoin));
   for(const t of times){let v;
    if(t<=comboJoin||!j){v=left?leftPose(Math.min(t,comboJoin)):Array.from(i.evaluate(Math.min(t,comboJoin)))}
    else{
     const local=finisherStart+t-comboJoin;v=Array.from(j.evaluate(local));
     if(rootP){const p=new T.Vector3().fromArray(v).sub(rootB).applyQuaternion(rootYaw).add(rootA);v=[p.x,v[1],p.z]}
     if(rootQ)v=new T.Quaternion().fromArray(v).premultiply(rootLocal).normalize().toArray();
     const u=T.MathUtils.smoothstep(t,comboJoin,comboJoin+.16);if(u<1)v=mix(firstEnd,v,u);
    }
    // A neutral hand is less broken-looking than a heavily rolled hand. Keep
    // the natural bend of the alternate source without forcing finger geometry.
    if(leftHandTrack&&idleI){const rest=new T.Quaternion().fromArray(idleI.evaluate(.7)),dest=new T.Quaternion().fromArray(v),angle=rest.angleTo(dest);v=rest.slerp(dest,Math.min(1,.68/Math.max(.001,angle))).toArray()}
    // During the slam/settle, keep the free hand deliberately in a braced guard
    // rather than the dangling straight-arm pose of the source finishing clip.
    if(left&&t>=2.33){
      const guardI=by(second,track.name),guard=guardI?Array.from(guardI.evaluate(.54)):v,hold=T.MathUtils.smoothstep(t,2.33,2.58);
      const settle=T.MathUtils.smoothstep(t,2.77,duration),rest=idleI?Array.from(idleI.evaluate(.7)):guard;
      v=mix(v,mix(guard,rest,settle),hold)
    }
    if(leftElbow&&idleI){
      const q=new T.Quaternion().fromArray(v),actual=handAxis.clone().applyQuaternion(q),bend=foreAxis.angleTo(actual),minimum=T.MathUtils.degToRad(26);
      if(bend<minimum){
        const neutral=handAxis.clone().applyQuaternion(new T.Quaternion().fromArray(idleI.evaluate(.7))),axis=new T.Vector3().crossVectors(foreAxis,neutral).normalize();
        if(axis.lengthSq()>.1){const wanted=foreAxis.clone().applyAxisAngle(axis,minimum),fix=new T.Quaternion().setFromUnitVectors(actual,wanted);v=q.premultiply(fix).normalize().toArray()}
      }
    }
    vals.push(...v)
   }
   return new track.constructor(track.name,times,vals);
 });
 return new T.AnimationClip('Balanced_Sword_Combo',duration,tracks);
}
const comboOriginal=makeBalancedSwordCombo(),comboRuntime=comboOriginal.clone(),rootTrack=comboOriginal.tracks.find(t=>/Hips\.position$/.test(t.name)),rootRuntime=comboRuntime.tracks.find(t=>/Hips\.position$/.test(t.name));
const comboRoot=rootTrack?.createInterpolant(),rootStart=comboRoot?Array.from(comboRoot.evaluate(0)):[0,0,0];
if(rootRuntime)for(let i=0;i<rootRuntime.values.length;i+=3){rootRuntime.values[i]=rootStart[0];rootRuntime.values[i+2]=rootStart[2]}
// V25 ground combo: preserve the first two approved slashes verbatim, then
// replace the old full-body spinning leap with a grounded lift/strike/recover.
// The original combo remains available to aerial and charge source sampling.
// V35: user-approved imported motion, not the rejected procedural spin or slam.
const GROUND_STAGE3=1.41,GROUND_SLOW_START=1.50,GROUND_SLOW_END=1.56,GROUND_IMPACT=1.5666667,GROUND_END=3.0;
window.veerLoadingStage?.('Preparing combat');
const importedCombo=await(await fetch('assets/imported-combo-v35.json')).json();
const importedGrip=new T.Quaternion().fromArray(importedCombo.grip),defaultSwordGrip=swordPivot.quaternion.clone(),defaultSwordGripPos=swordPivot.position.clone(),importedGripPos=new T.Vector3(.020,.088,-.016);
const importedMarks=importedCombo.hits.map(h=>({time:h.time,delta:new T.Quaternion().fromArray(h.delta)}));
function makeGroundCombo(){
 const times=importedCombo.times,tracks=[];
 for(const bone of skeleton.bones){
  const qs=importedCombo.quaternions[bone.name]||importedCombo.quaternions[bone.name.replace('mixamorig','mixamorig:')];if(!qs)throw Error('Missing combo bone '+bone.name);
  tracks.push(new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,qs.flat()));
  const pos=bone===hipBone?importedCombo.root.flat():times.flatMap(()=>bone.position.toArray());
  tracks.push(new T.VectorKeyframeTrack(bone.name+'.position',times,pos));
  tracks.push(new T.VectorKeyframeTrack(bone.name+'.scale',times,times.flatMap(()=>bone.scale.toArray())));
 }
 return new T.AnimationClip('Ground_Sword_Combo',GROUND_END,tracks)
}
const groundComboOriginal=makeGroundCombo(),groundComboRuntime=groundComboOriginal.clone(),groundRootTrack=groundComboOriginal.tracks.find(t=>/Hips\.position$/.test(t.name)),groundComboRoot=groundRootTrack.createInterpolant(),groundRootRuntime=groundComboRuntime.tracks.find(t=>/Hips\.position$/.test(t.name));
const importedRootStart=Array.from(groundComboRoot.evaluate(0));
for(let i=0;i<groundRootRuntime.values.length;i+=3){groundRootRuntime.values[i]=importedRootStart[0];groundRootRuntime.values[i+2]=importedRootStart[2]}
// Independent Heavy button profile. Keep each donor's motion/clock isolated,
// so future mixed normal-heavy sequences can specify explicit transition routes.
const heavyComboDonor=await(await fetch('assets/imported-heavy-combo-review.json')).json();
const heavyComboGrip=new T.Quaternion().fromArray(heavyComboDonor.grip);
const heavyComboMarks=[.465,1.1166667,1.78,2.58].map(time=>({time}));
const heavyComboEnds=[.80,1.48,2.18,heavyComboDonor.duration];
function makeHeavyCombo(){
 const times=heavyComboDonor.times,base=heavyComboDonor.root[0],tracks=[];
 for(const bone of skeleton.bones){const qs=heavyComboDonor.quaternions[bone.name]||heavyComboDonor.quaternions[bone.name.replace('mixamorig','mixamorig:')];if(!qs)throw Error('Missing heavy combo bone '+bone.name);
  tracks.push(new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,qs.flat()));
  tracks.push(new T.VectorKeyframeTrack(bone.name+'.position',times,bone===hipBone?heavyComboDonor.root.flatMap(r=>[base[0],r[1],base[2]]):times.flatMap(()=>bone.position.toArray())));
  tracks.push(new T.VectorKeyframeTrack(bone.name+'.scale',times,times.flatMap(()=>bone.scale.toArray())));
 }
 return new T.AnimationClip('Heavy_Sword_Combo',heavyComboDonor.duration,tracks);
}
const heavyComboClip=makeHeavyCombo(),heavyComboRoot=new T.VectorKeyframeTrack('heavy.combo.root',heavyComboDonor.times,heavyComboDonor.root.flat()).createInterpolant();
// Only the lower spine quaternion is altered in runtime copies of these two clips.
// All original arm/leg/head/hip tracks, translations, scales, key times and duration are unchanged.
function waistLeanRuntime(name,degrees){
 const original=clips.get(name),clip=original.clone(),waist=clip.tracks.find(t=>/Spine\.quaternion$/.test(t.name)),hips=original.tracks.find(t=>/Hips\.quaternion$/.test(t.name));
 if(!waist||!hips)throw Error('Missing original waist rotation track '+name);
 const qi=hips.createInterpolant(),delta=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),T.MathUtils.degToRad(degrees)),parent=new T.Quaternion(),local=new T.Quaternion(),orig=new T.Quaternion();
 for(let k=0;k<waist.times.length;k++){parent.fromArray(qi.evaluate(waist.times[k])).premultiply(hipParentRest);local.copy(parent).invert().multiply(delta).multiply(parent);orig.fromArray(waist.values,k*4).premultiply(local).normalize().toArray(waist.values,k*4)}
 return clip;
}
const jogRuntime=waistLeanRuntime('Running',6),sprintRuntime=waistLeanRuntime('RunFast',-31);
// A single uninterrupted runtime action: front draw segment of the original clip,
// followed by the original held pose. It never cycles back to a previous motion.
const frontStart=.60,frontDraw=clips.get('Archery_Shot_1'),frontHold=clips.get('Archery_Shot_2'),frontDrawLength=frontDraw.duration-frontStart;
function createFrontBowClip(){
 const duration=frontDrawLength+frontHold.duration,ts=[];for(let x=0;x<duration;x+=1/60)ts.push(x);ts.push(duration);
 const next=new Map(frontHold.tracks.map(t=>[t.name,t])),tracks=[];
 for(const t of frontDraw.tracks){const other=next.get(t.name);if(!other)throw Error('Missing matching held pose '+t.name);const ai=t.createInterpolant(),bi=other.createInterpolant(),size=t.getValueSize(),values=[],isQ=t.ValueTypeName==='quaternion',prevQ=new T.Quaternion(),currQ=new T.Quaternion();
  const end=Array.from(ai.evaluate(frontDraw.duration));for(const time of ts){let v;if(time<frontDrawLength)v=Array.from(ai.evaluate(frontStart+time));else{const local=time-frontDrawLength;v=Array.from(bi.evaluate(local));const alpha=T.MathUtils.smoothstep(local,0,.10);if(local<.10){if(isQ){prevQ.fromArray(end);currQ.fromArray(v);v=prevQ.slerp(currQ,alpha).toArray()}else v=v.map((x,i)=>T.MathUtils.lerp(end[i],x,alpha))}}
   for(let i=0;i<size;i++)values.push(v[i]);
  }tracks.push(new t.constructor(t.name,ts,values))
 }return new T.AnimationClip('Bow_Front_DrawHold',duration,tracks)
}
const frontBowClip=createFrontBowClip();

function makeTraversalClip(){
 const source=clips.get('Jump_with_Arms_Open'),start=1.12,end=2.86,duration=end-start,times=[];for(let t=0;t<duration;t+=1/60)times.push(t);times.push(duration);
 const tracks=source.tracks.map(track=>{const i=track.createInterpolant(),values=[],initial=Array.from(i.evaluate(start)),root=/Hips\.position$/.test(track.name);if(root){const idleRoot=clips.get('Idle').tracks.find(t=>/Hips\.position$/.test(t.name)).createInterpolant().evaluate(0);initial[0]=idleRoot[0];initial[2]=idleRoot[2]}
  for(const t of times){const v=Array.from(i.evaluate(start+t));if(root){v[0]=initial[0];v[2]=initial[2]}values.push(...v)}
  return new track.constructor(track.name,times,values)
 });
 return new T.AnimationClip('Traversal_Leap',duration,tracks);
}
const traverseClip=makeTraversalClip();
const jumps=createVeerJumps(T,skeleton,clips.get('Idle'),hipParentRest);
const {lift:JUMP_LIFT,land:JUMP_LAND,duration:JUMP_DURATION,running:runningJumpClip}=jumps;
const JUMP_RISE=3.075;
const jumpDistance={walk:5.8,jog:8.8,sprint:11.2};
// V41: full donor ground-pound attack; normal jump remains unchanged.
const airPound=await(await fetch('assets/imported-ground-pound-v41.json')).json();
const AIR_SOURCE_LAND=1/3,AIR_SLAM_LAND=.60,AIR_SLAM_DURATION=AIR_SLAM_LAND+airPound.duration-AIR_SOURCE_LAND;
const airGrip=new T.Quaternion().fromArray(airPound.grip),airGripPos=new T.Vector3(.020,.088,-.016);
const airFootCurve=new T.NumberKeyframeTrack('air.foot',airPound.times,airPound.sourceFootHeight).createInterpolant();
const airSample=t=>t<=AIR_SLAM_LAND?AIR_SOURCE_LAND*t/AIR_SLAM_LAND:Math.min(airPound.duration,AIR_SOURCE_LAND+t-AIR_SLAM_LAND);
// Heavy attacks: keep the left wrist straight along the forearm and use the
// original Veer rig's authored closed grip for the free hand. Only left-hand
// tracks are changed; the donor arm, body, right-hand grip and timing stay intact.
const heavyLeftPalmAxis=skeleton.bones.find(b=>b.name.endsWith('LeftHandMiddle1')).position.clone().normalize();
const heavyLeftForearmAxis=leftHand.position.clone().normalize();
// Exact local finger rotations sampled from the original Veer's Sword_Judgment
// at 2.166667 s. They are rig-local and not a donor mannequin pose.
const heavyFistValues={LeftHandMiddle1:[.12504052,-.12519503,.60714355,.77464042],LeftHandMiddle2:[.32669723,-.07587704,.65113243,.68083636],LeftHandMiddle3:[.26814256,.00374240,.36776585,.89041218],LeftHandThumb1:[-.08695195,-.43820281,.40811366,.79615381],LeftHandThumb2:[.07404252,.08783885,-.29354977,.94901558],LeftHandThumb3:[.26522565,.04055427,-.45066773,.85141606]};
const heavyFistTracks=new Map(skeleton.bones.filter(b=>/LeftHand(?:Middle|Thumb)[123]$/.test(b.name)).map(b=>[b.name+'.quaternion',heavyFistValues[b.name.match(/LeftHand(?:Middle|Thumb)[123]$/)[0]]]));
// Close the authored sword-grip thumb across the curled fingers, rather than
// leaving a visible handle-sized gap in the free hand. Work in palm space.
{
 const thumb=skeleton.bones.filter(b=>/LeftHandThumb[123]$/.test(b.name)).sort((a,b)=>a.name.localeCompare(b.name));
 const aim=new T.Vector3(0,1,0),desired=[null,new T.Vector3(.26,.60,.75).normalize(),new T.Vector3(.55,-.25,.80).normalize()];
 let parent=new T.Quaternion();
 for(let i=0;i<thumb.length;i++){
  const key=thumb[i].name+'.quaternion',local=new T.Quaternion().fromArray(heavyFistTracks.get(key));
  const world=parent.clone().multiply(local);
  if(desired[i])world.premultiply(new T.Quaternion().setFromUnitVectors(aim.clone().applyQuaternion(world).normalize(),desired[i]));
  heavyFistTracks.set(key,parent.clone().invert().multiply(world).normalize().toArray());parent=world;
 }
}
function heavyHandQuaternion(bone,value){
 const fist=heavyFistTracks.get(bone.name+'.quaternion');
 if(fist)return fist;
 if(bone!==leftHand)return Array.from(value);
 const q=new T.Quaternion().fromArray(value).normalize();
 const axis=heavyLeftPalmAxis.clone().applyQuaternion(q).normalize();
 return q.premultiply(new T.Quaternion().setFromUnitVectors(axis,heavyLeftForearmAxis)).normalize().toArray();
}
function makeAirSlamClip(){
 const times=[];for(let t=0;t<AIR_SLAM_DURATION;t+=1/60)times.push(t);times.push(AIR_SLAM_DURATION);
 const root=new T.VectorKeyframeTrack('air.root',airPound.times,airPound.root.flat()).createInterpolant(),base=Array.from(root.evaluate(0)),tracks=[];
 for(const bone of skeleton.bones){const src=airPound.quaternions[bone.name]||airPound.quaternions[bone.name.replace('mixamorig','mixamorig:')];if(!src)throw Error('Missing ground-pound joint '+bone.name);
  const sampler=new T.QuaternionKeyframeTrack(bone.name+'.quaternion',airPound.times,src.flat()).createInterpolant();
  tracks.push(new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,times.flatMap(t=>heavyHandQuaternion(bone,sampler.evaluate(airSample(t))))));
  tracks.push(new T.VectorKeyframeTrack(bone.name+'.position',times,times.flatMap(t=>{if(bone!==hipBone)return bone.position.toArray();const v=Array.from(root.evaluate(airSample(t)));v[0]=base[0];v[2]=base[2];return v})));
  tracks.push(new T.VectorKeyframeTrack(bone.name+'.scale',times,times.flatMap(()=>bone.scale.toArray())));
 }return new T.AnimationClip('Air_Sword_Slam',AIR_SLAM_DURATION,tracks)
}
const airSlamClip=makeAirSlamClip();
// V39: imported Heavy Slash D. Keep the donor's hold and full overhead strike,
 // with the source wind-up separated at a stable crouched pose.
const heavyCharge=await (await fetch('assets/imported-heavy-charge-v40.json')).json();
const CHARGE_START=.25,CHARGE_READY=.50,HEAVY_SPLIT=.24,HEAVY_HOLD=.25,HEAVY_IMPACT=.46;
const heavyGrip=new T.Quaternion().fromArray(heavyCharge.grip),heavyGripPos=new T.Vector3(.020,.088,-.016);
const heavyRootTrack=new T.VectorKeyframeTrack('heavy.root',heavyCharge.times,heavyCharge.root.flat()),heavyRootCurve=heavyRootTrack.createInterpolant();
function makeChargeClips(){
 const source=new Map(skeleton.bones.map(b=>[b.name,new T.QuaternionKeyframeTrack(b.name+'.quaternion',heavyCharge.times,(heavyCharge.quaternions[b.name]||heavyCharge.quaternions[b.name.replace("mixamorig","mixamorig:")]).flat()).createInterpolant()]));
 function make(name,duration,release){
  const times=[];for(let t=0;t<duration;t+=1/60)times.push(t);times.push(duration);
  const sample=t=>release?Math.min(heavyCharge.duration,t+HEAVY_SPLIT):HEAVY_SPLIT*T.MathUtils.smoothstep(t,0,HEAVY_HOLD);
  const base=heavyRootCurve.evaluate(0).slice(),tracks=[];
  for(const bone of skeleton.bones){
   const q=source.get(bone.name);
   tracks.push(new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,times.flatMap(t=>heavyHandQuaternion(bone,q.evaluate(sample(t))))));
   tracks.push(new T.VectorKeyframeTrack(bone.name+'.position',times,times.flatMap(t=>{
    if(bone!==hipBone)return bone.position.toArray();
    const v=Array.from(heavyRootCurve.evaluate(sample(t)));v[0]=base[0];v[2]=base[2];return v;
   })));
   tracks.push(new T.VectorKeyframeTrack(bone.name+'.scale',times,times.flatMap(()=>bone.scale.toArray())));
  }return new T.AnimationClip(name,duration,tracks)
 }
 return [make('Sword_Charge_Hold',HEAVY_HOLD,false),make('Sword_Charge_Release',heavyCharge.duration-HEAVY_SPLIT,true)];
}
const [chargeHoldClip,chargeReleaseClip]=makeChargeClips();

// Vault has a short, grounded crouch-and-reach from the original Jump_Run before the authored leap.
function makeVaultClip(){
 const crouch=clips.get('Jump_Run'),prefix=.43,skip=.13,duration=prefix+traverseClip.duration-skip,times=[];for(let t=0;t<duration;t+=1/60)times.push(t);times.push(duration);
 const tracks=traverseClip.tracks.map(track=>{const alt=crouch.tracks.find(t=>t.name===track.name),leap=track.createInterpolant(),reach=alt?.createInterpolant(),values=[],root=/Hips\.position$/.test(track.name),q=track.ValueTypeName==='quaternion',origin=Array.from(leap.evaluate(0));
  for(const t of times){let v;if(reach&&t<prefix){v=Array.from(reach.evaluate(T.MathUtils.lerp(.12,.24,t/prefix)))}else{v=Array.from(leap.evaluate(skip+t-prefix));if(reach&&t<prefix+.17){const c=Array.from(reach.evaluate(.24)),u=T.MathUtils.smoothstep(t,prefix,prefix+.17);v=q?new T.Quaternion().fromArray(c).slerp(new T.Quaternion().fromArray(v),u).toArray():v.map((x,i)=>T.MathUtils.lerp(c[i],x,u))}}
  if(root){v[0]=origin[0];v[2]=origin[2]}values.push(...v)}
  return new track.constructor(track.name,times,values)
 });
 return new T.AnimationClip('Vault_Reach_Leap',duration,tracks)
}
const vaultClip=makeVaultClip();
// Move excessive sagittal bending from pelvis to abdomen (Spine1).
// Retain source joint lengths, root translation, and upper torso orientation.
// Compensate each thigh quaternion so its world orientation stays authored.
function abdomenBendRuntime(original){
 const c=original.clone(),find=(suffix)=>original.tracks.find(t=>t.name.endsWith(suffix));
 const hip=find('Hips.quaternion'),spine=find(':Spine.quaternion'),abdomen=find('Spine1.quaternion');
 // Three's sanitized names don't always include a colon.
 const low=spine||original.tracks.find(t=>/Spine\.quaternion$/.test(t.name));
 if(!hip||!low||!abdomen)return c;
 const h=hip.createInterpolant(),l=low.createInterpolant();
 const correction=t=>{
   const q=new T.Quaternion().fromArray(h.evaluate(t)),f=new T.Vector3(0,0,1).applyQuaternion(q);
   const pitch=Math.atan2(-f.y,Math.hypot(f.x,f.z)),neutral=T.MathUtils.degToRad(-5);
   const d=pitch-neutral,amount=Math.sign(d)*Math.min(T.MathUtils.degToRad(20),Math.max(0,Math.abs(d)-T.MathUtils.degToRad(4))*.60);
   // World-horizontal lateral axis expressed in the hip's parent space, then
   // transfer the inverse rotation in the hip's local coordinates.
   const axis=new T.Vector3(f.z,0,-f.x).normalize();if(axis.lengthSq()<.1)return new T.Quaternion();
   const parentDelta=new T.Quaternion().setFromAxisAngle(axis,-amount);
   return q.clone().invert().multiply(parentDelta).multiply(q).normalize();
 };
 for(const track of c.tracks){
  const isHip=track.name===hip.name,isAb=track.name===abdomen.name,isThigh=/UpLeg\.quaternion$/.test(track.name);
  if(!isHip&&!isAb&&!isThigh)continue;
  for(let i=0;i<track.times.length;i++){
   const t=track.times[i],delta=correction(t),q=new T.Quaternion().fromArray(track.values,i*4);
   if(isHip)q.multiply(delta);
   else if(isAb){const lowQ=new T.Quaternion().fromArray(l.evaluate(t));q.premultiply(lowQ.clone().invert().multiply(delta.invert()).multiply(lowQ))}
   else q.premultiply(delta.invert());
   q.normalize().toArray(track.values,i*4)
  }
 }
 return c
}
// V20: use the approved left roll mirrored across Veer's sagittal plane.
// The rig uses paired mirrored local axes; swap left/right tracks and reflect
// translation X and quaternion Y/Z. Keep all source GLB clips untouched.
function mirrorLeftDodge(original){
 const swap=name=>name.replace(/Left|Right/g,side=>side==='Left'?'Right':'Left');
 const tracks=original.tracks.map(track=>{
  const clone=track.clone();clone.name=swap(track.name);
  if(track.ValueTypeName==='quaternion')for(let i=0;i<clone.values.length;i+=4){clone.values[i+1]*=-1;clone.values[i+2]*=-1}
  else if(/\.position$/.test(track.name))for(let i=0;i<clone.values.length;i+=3)clone.values[i]*=-1;
  return clone;
 });
 return new T.AnimationClip('Roll_Dodge_4',original.duration,tracks);
}
const dodgeNames=['Roll_Dodge_1','Roll_Dodge_2','Roll_Dodge_3','Roll_Dodge_4'];
const dodgeMoves=new Map(dodgeNames.map(name=>{
 const raw=name==='Roll_Dodge_4'?mirrorLeftDodge(clips.get('Roll_Dodge_3')):clips.get(name),clip=raw.clone(),source=raw.tracks.find(t=>/Hips\.position$/.test(t.name)),root=clip.tracks.find(t=>/Hips\.position$/.test(t.name));
 if(!source||!root)throw new Error('Missing dodge root '+name);
 const curve=source.createInterpolant(),start=Array.from(curve.evaluate(0)),end=Array.from(curve.evaluate(raw.duration));
 const delta=new T.Vector3(end[0]-start[0],0,end[2]-start[2]);
 for(let i=0;i<root.values.length;i+=3){root.values[i]=start[0];root.values[i+2]=start[2]}
 // Integrate the original forward root travel once. Retiming then follows
 // the same authored path, without frame-rate-dependent lost distance.
 const samples=Math.max(2,Math.ceil(raw.duration*120)),travel=new Float32Array(samples+1),len=Math.max(.001,delta.length());let last=start,lead=0;
 for(let i=1;i<=samples;i++){const t=i/samples*raw.duration,next=Array.from(curve.evaluate(t));travel[i]=travel[i-1]+Math.max(0,((next[0]-last[0])*delta.x+(next[2]-last[2])*delta.z)/len);last=next;if(!lead&&travel[i]*CHARACTER_SCALE>=.035)lead=t}
 const travelAt=t=>{const k=T.MathUtils.clamp(t/raw.duration,0,1)*samples,i=Math.min(samples-1,Math.floor(k));return T.MathUtils.lerp(travel[i],travel[i+1],k-i)};
 return [name,{clip,curve,delta,duration:raw.duration,travelAt,lead:T.MathUtils.clamp(lead+.018,.022,.16)}];
}));
// The guard uses Veer's existing stance. Arm and wrist targets are solved
// against the live weapon positions after the mixer evaluates the stance.
const parryClip=clips.get('Idle').clone();
parryClip.name='Sword_Parry';
parryClip.duration=1.45;
const actions=new Map([...clips].map(([name,c])=>[name,mixer.clipAction(abdomenBendRuntime(name==='Running'?jogRuntime:name==='RunFast'?sprintRuntime:c))]));
actions.set(parryClip.name,mixer.clipAction(parryClip));
for(const [name,d] of dodgeMoves)actions.set(name,mixer.clipAction(d.clip));
actions.set('Balanced_Sword_Combo',mixer.clipAction(abdomenBendRuntime(comboRuntime)));actions.set('Ground_Sword_Combo',mixer.clipAction(groundComboRuntime));actions.set('Heavy_Sword_Combo',mixer.clipAction(heavyComboClip));actions.set('Bow_Front_DrawHold',mixer.clipAction(abdomenBendRuntime(frontBowClip)));actions.set('Traversal_Leap',mixer.clipAction(abdomenBendRuntime(traverseClip)));for(const clip of [jumps.standing,jumps.running])actions.set(clip.name,mixer.clipAction(clip));actions.set('Air_Sword_Slam',mixer.clipAction(airSlamClip));actions.set('Sword_Charge_Hold',mixer.clipAction(chargeHoldClip));actions.set('Sword_Charge_Release',mixer.clipAction(chargeReleaseClip));actions.set('Vault_Reach_Leap',mixer.clipAction(abdomenBendRuntime(vaultClip)));

// Backstep on a stomp hit: reverse the original walking motion, strip its
// horizontal hips translation (actual movement is collision-checked below),
// and keep the same skeleton. No falling or knockdown clip.
function buildHeroStompRecoilClip(){
 const source=clips.get('Walking'),idle=clips.get('Idle');
 const duration=.62,times=[0,.08,.16,.24,.32,.40,.48,.56,duration];
 const rest=idle.tracks.find(t=>/Hips\.position$/.test(t.name)).createInterpolant().evaluate(0);
 const tracks=source.tracks.map(track=>{
  const sampler=track.createInterpolant(),values=[];
  for(const t of times){const v=Array.from(sampler.evaluate(source.duration*(1-t/duration)));
   if(/Hips\.position$/.test(track.name)){v[0]=rest[0];v[2]=rest[2]}
   values.push(...v);
  }
  return new track.constructor(track.name,times,values);
 });
 return new T.AnimationClip('Hero_Stomp_Recoil',duration,tracks);
}
actions.set('Hero_Stomp_Recoil',mixer.clipAction(buildHeroStompRecoilClip()));

// Snapshot rendered bone transforms BEFORE retiring the previous action.
// Interpolate that single frozen pose into a single running clip; no stale action can contribute frames.
let poseTransition=null;
function startSinglePose(name,once,seconds){
 const snapshot=skeleton.bones.map(b=>({p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()}));
 mixer.stopAllAction();const a=actions.get(name);a.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(once?T.LoopOnce:T.LoopRepeat,once?1:Infinity);a.clampWhenFinished=once;a.play();
 current=name;shot=once;shotName=once?name:'';finishedPhase=null;
 poseTransition={snapshot,age:0,seconds};
 // stopAllAction() restores bind values immediately; keep the last displayed pose
 // on the transition frame itself so a one-frame rest-pose flash cannot occur.
 for(let i=0;i<skeleton.bones.length;i++){const b=skeleton.bones[i],o=snapshot[i];b.position.copy(o.p);b.quaternion.copy(o.q);b.scale.copy(o.s)}avatar.updateMatrixWorld(true);return a
}
function blendSnapshot(elapsed){if(!poseTransition)return;const p=poseTransition;p.age+=elapsed;const a=T.MathUtils.smoothstep(p.age,0,p.seconds);
 for(let i=0;i<skeleton.bones.length;i++){const b=skeleton.bones[i],o=p.snapshot[i];b.position.lerp(o.p,1-a);b.quaternion.slerp(o.q,1-a);b.scale.lerp(o.s,1-a)}
 if(a>=1)poseTransition=null
}

const turnDuration=.22, bowCameraTurnDuration=1.05, angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const forwardYaw=v=>Math.atan2(v.x,v.z),forwardPitch=v=>Math.asin(T.MathUtils.clamp(v.y,-1,1));
const unitForward=(yaw,pitch)=>new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
// Evaluate the existing hold pose's orientation without changing a single live bone or source track.
function originalHoldForward(rootYaw){
 const sample=frontDrawLength+.16,q=new T.Quaternion().setFromAxisAngle(upAxis,rootYaw),chain=[];
 for(let o=headBone;o&&o!==avatar;o=o.parent)chain.unshift(o);
 for(const o of chain){const tr=frontBowClip.tracks.find(t=>t.name===o.name+'.quaternion'||t.name.endsWith('/'+o.name+'.quaternion'));q.multiply(tr?new T.Quaternion().fromArray(tr.createInterpolant().evaluate(sample)):o.quaternion)}
 return headForwardLocal.clone().applyQuaternion(q).normalize()
}
function planBowTurn(finalYaw){
 avatar.updateMatrixWorld(true);
 const start=headForwardLocal.clone().applyQuaternion(headBone.getWorldQuaternion(new T.Quaternion())).normalize();
 const firstYaw=forwardYaw(start),firstPitch=forwardPitch(start),rootTarget=finalYaw+Math.PI-1.648;
 const target= combat.locked?enemyLookPoint.clone().sub(new T.Vector3(walkPos.x,headBone.getWorldPosition(new T.Vector3()).y,walkPos.z)).normalize():unitForward(finalYaw+Math.PI,0);
 const raw=originalHoldForward(rootTarget);
 // Retain the approved 10% reduction from fully forced gaze. Select the shortest signed yaw arc once.
 const goalYaw=forwardYaw(target)+.10*angleDelta(forwardYaw(raw),forwardYaw(target)),goalPitch=T.MathUtils.lerp(forwardPitch(target),forwardPitch(raw),.10);
 const directDelta=angleDelta(forwardYaw(target),firstYaw),softOffset=angleDelta(goalYaw,forwardYaw(target));
 const headDelta=Math.sign(directDelta)*T.MathUtils.clamp(Math.abs(directDelta)+Math.sign(directDelta)*softOffset,0,Math.PI),endYaw=firstYaw+headDelta;
 // Unwrap the body on the same branch as the head, avoiding opposite-direction pose turn.
 // Select the root's own shortest wrapped route; never force a long body orbit.
 combat.bodyTurn={from:face,delta:angleDelta(rootTarget,face),age:0};
 combat.headPlan={fromYaw:firstYaw,delta:headDelta,fromPitch:firstPitch,toPitch:goalPitch,yaw:firstYaw,pitch:firstPitch};
}
const swordStageEnds=[.48,.99,GROUND_STAGE3,GROUND_END],swordChainWindow=.38;
const comboProfiles={normal:{clip:'Ground_Sword_Combo',ends:swordStageEnds,marks:importedMarks,root:groundComboRoot,grip:importedGrip},heavy:{clip:'Heavy_Sword_Combo',ends:heavyComboEnds,marks:heavyComboMarks,root:heavyComboRoot,grip:heavyComboGrip}};
const activeCombo=()=>comboProfiles[combat.comboKind||'normal'];
let comboLink=null;
let swordPress=null,heroStompRecoil=null,heroStompHits=0;
const combat={rollBow:null,bowTransfer:null,bowPreEquipped:false,guardCarry:0,chargeT:0,chargeDt:0,chargeAmount:0,chargeStrikePower:0,chargeHeading:null,chargeFreeze:0,chargeSlams:0,chargeHits:0,chargeWhoosh:false,chargeHit:false,chargeReady:false,airSlams:0,airDt:0,comboKind:null,comboStage:0,comboTaps:0,comboWait:0,comboHeading:null,comboDt:0,comboFreeze:0,comboFlourish:0,comboImpact:false,swordSlams:0,swordSounds:0,slashSounds:0,swordAreaHits:0,traversal:null,vaultCooldown:0,jumps:0,vaults:0,headPlan:null,bodyTurn:null,impacts:0,hitSounds:0,hitFX:[],phase:'idle',held:false,age:0,holdAge:0,releaseRequested:false,queued:false,slow:1,focus:0,cameraFocus:0,cameraHoldRemaining:0,shots:0,aimStart:new T.Vector3(),aimDirection:new T.Vector3(0,0,-1),flights:[],comboT:0,locked:false,lookWeight:0,frontReady:false,charge:0,autoTurn:null};
const focusFX=$('bowFocus'),reticle=$('aimDot');
function changePhase(phase){combat.phase=phase;combat.age=0}
function cancelCombat(preserveBowCamera=false){combat.rollBow=null;combat.bowTransfer=null;combat.bowPreEquipped=false;combat.guardCarry=0;heroStompRecoil=null;combat.groundFinisherFeet=null;combat.slamFrozenPose=null;comboLink=null;swordPress=null;combat.chargeAmount=0;combat.chargeFreeze=0;combat.chargeHeading=null;combat.held=false;combat.releaseRequested=false;combat.queued=false;combat.phase='idle';combat.locked=false;combat.lookWeight=0;combat.frontReady=false;combat.autoTurn=null;combat.bodyTurn=null;combat.headPlan=null;combat.comboHeading=null;combat.comboKind=null;combat.comboStage=0;combat.comboTaps=0;combat.comboWait=0;combat.comboFreeze=0;combat.comboFlourish=0;combat.traversal=null;combat.dodge=null;combat.vaultCooldown=0;combat.charge=0;arrowTipGlow.visible=false;poseTransition=null;combat.age=0;combat.holdAge=0;combat.slow=1;combat.focus=0;if(!preserveBowCamera){combat.cameraFocus=0;combat.cameraHoldRemaining=0}focusFX.style.opacity=0;reticle.hidden=true}
function swordPressStart(id){
 if(arena.result)return;
 selectedProp='sword';if(mode!=='hero')modeTo('hero');
 if(combat.phase==='dodge'&&combat.dodge){beginSword();return}
 if(combat.phase==='jump'||combat.phase==='combo'||(combat.phase==='idle'&&comboLink)){beginSword();return}
 if(combat.phase==='idle'&&!swordPress){swordPress={id,age:0,charged:false};unlockHitAudio()}
}
function swordPressEnd(id,commit){
 const press=swordPress;if(!press||press.id!==id)return;swordPress=null;
 if(press.charged){if(commit)releaseSwordCharge();else{cancelCombat();startSinglePose('Idle',false,.20)}}
 else if(commit&&combat.phase==='idle')beginSword()
}
// Keep Android cancelled gestures from leaving a charging sword active.
document.addEventListener('touchcancel',()=>{if(swordPress)swordPressEnd(swordPress.id,false)},{capture:true,passive:true});
window.addEventListener('blur',()=>{if(swordPress)swordPressEnd(swordPress.id,false)});
function advanceSwordPress(elapsed){
 if(!swordPress)return;
 swordPress.age+=elapsed;
 if(swordPress.charged)return;
 if(combat.phase!=='idle'){swordPress=null;return}
 if(swordPress.age+1e-7>=CHARGE_START){swordPress.charged=true;beginSwordCharge()}
}
function beginSwordCharge(){
 const aim=assistedMeleeHeading();
 changePhase('swordCharge');combat.chargeAmount=0;combat.chargeReady=false;combat.chargeT=0;combat.chargeHeading={from:face,target:aim,delta:angleDelta(aim,face)};
 swordFX.sweepHits=0;swordFX.trail.length=0;swordFX.arcTrail.length=0;
 startSinglePose('Sword_Charge_Hold',true,.12)
}
function releaseSwordCharge(){
 if(combat.phase!=='swordCharge')return;
 combat.chargeStrikePower=Math.max(.15,combat.chargeAmount);combat.chargeT=0;combat.chargeDt=0;combat.chargeFreeze=0;combat.chargeHit=false;combat.chargeWhoosh=false;combat.comboImpact=false;combat.heavyImpactPoint=null;combat.heavySerial=(combat.heavySerial||0)+1;
 const target=assistedMeleeHeading(combat.chargeHeading.target);changePhase('swordCharged');combat.chargeHeading={from:face,target,delta:angleDelta(target,face)};swordFX.sweepHits=0;swordFX.sweepPrev=null;combat.chargeContactStops=0;swordFX.arcTrail.length=0;swordFX.trail.length=0;
 startSinglePose('Sword_Charge_Release',true,.12)
}
function beginSword(){beginCombo('normal')}
function beginHeavyCombo(){selectedProp='sword';if(mode!=='hero')modeTo('hero');beginCombo('heavy')}
function beginCombo(kind){
 if(arena.result)return;if(combat.phase==='idle')combat.autoTurn=null;
 const fromDodge=combat.phase==='dodge'&&!!combat.dodge;
 if(fromDodge){combat.rollBow=null;combat.bowTransfer=null;combat.bowPreEquipped=false;const d=combat.dodge;combat.lastDodge={name:d.name,dir:d.dir,travel:d.travel,blocked:d.blocked,rate:d.rate,distanceScale:d.distanceScale,defensive:d.defensive,cancelled:true};combat.dodge=null;combat.guardCarry=0;combat.vaultCooldown=.25;shot=false;changePhase('idle')}
 const readySword=combat.guardCarry>0;
 if(combat.phase==='jump'&&combat.traversal){if(kind!=='normal')return;if(combat.traversal.age<JUMP_LAND){beginAirSlam();return}combat.traversal=null;changePhase('idle')}
 if(combat.phase==='combo'){if(combat.comboKind===kind)combat.comboTaps=Math.min(4,combat.comboTaps+1);return}if(combat.phase!=='idle')return;
 const link=comboLink?.kind===kind?comboLink:null;comboLink=null;swordPress=null;const profile=comboProfiles[kind];
 changePhase('combo');combat.comboKind=kind;combat.comboStage=link?.stage||1;combat.comboTaps=combat.comboStage;combat.comboWait=0;combat.comboT=profile.ends[combat.comboStage-2]||0;combat.comboDt=0;combat.comboFreeze=0;combat.comboImpact=false;combat.comboFlourish=0;
 combat.comboHeading=makeComboHeading(combat.comboT);swordFX.slashes=link?.slashes||0;swordFX.trail.length=0;swordFX.arcTrail.length=0;swordFX.sweepPrev=null;swordFX.sweepHits=link?.hits||0;unlockHitAudio();
 if(!link)combat.comboSerial=(combat.comboSerial||0)+1;
 if(combat.comboStage===4)captureGroundFinisherFeet();
 combat.guardCarry=0;const action=startSinglePose(profile.clip,true,(fromDodge||readySword)?.055:link?.stage?.valueOf()>=2?.085:.125);importedTrailHistory.length=0;importedTrailSerial=combat.comboSerial;action.time=combat.comboT;

}
// An arrow press during a roll is buffered into its natural recovery, not
// an instant full-body pop. Hold time still belongs to the physical button.
function beginBow(){
 if(arena.result)return;
 if(combat.phase==='dodge'&&combat.dodge&&!combat.dodge.parry){if(!combat.rollBow){combat.rollBow={held:true,age:0,releaseRequested:false,level:null,prep:0,equip:0,drawTime:0,drawing:false,dir:combat.dodge.dir};unlockHitAudio()}return}
 if(combat.phase!=='idle')return;startBowDraw(null);
}
function startBowDraw(pending){
 combat.guardCarry=0;combat.held=pending?pending.held:true;combat.holdAge=pending?pending.age:0;combat.bowReleaseLevel=pending?.level??null;combat.bowLevel3Ready=false;combat.releaseRequested=!!pending?.releaseRequested;combat.frontReady=false;combat.charge=0;
 combat.bowPreEquipped=!!pending&&pending.equip>=.999;combat.bowTransfer=pending&&pending.equip<.999?pending:null;combat.rollBow=null;
 changePhase('draw');combat.locked=!arena.result&&walkPos.distanceTo(enemyAimPoint)<45;
 if(combat.locked){const targetYaw=Math.atan2(walkPos.x-enemyAimPoint.x,walkPos.z-enemyAimPoint.z);combat.autoTurn={from:wyaw,delta:Math.atan2(Math.sin(targetYaw-wyaw),Math.cos(targetYaw-wyaw)),age:0};}
 else combat.autoTurn=null;
 const finalYaw=combat.autoTurn?combat.autoTurn.from+combat.autoTurn.delta:wyaw;
 planBowTurn(finalYaw);unlockHitAudio();
 const action=startSinglePose('Bow_Front_DrawHold',true,pending?.prep>0?.20:.18).setEffectiveTimeScale(2.0);
 if(pending)action.time=Math.min(frontDrawLength*.94,pending.drawTime||0);
}

// Quiet, short original impact SFX generated locally; unlock on the aim button gesture.
let hitAudio=null,hitBuffer=null;
function unlockHitAudio(){try{if(!hitAudio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;hitAudio=new AC();const rate=hitAudio.sampleRate,n=Math.floor(rate*.19);hitBuffer=hitAudio.createBuffer(1,n,rate);const out=hitBuffer.getChannelData(0);let state=107,lp=0;for(let i=0;i<n;i++){const t=i/rate;state=(Math.imul(state,1664525)+1013904223)>>>0;const noise=state/4294967296*2-1;lp+=.16*(noise-lp);out[i]=(.20*lp*Math.exp(-t*34)+.095*Math.sin(2*Math.PI*156*t)*Math.exp(-t*42)+.025*Math.sin(2*Math.PI*1100*t)*Math.exp(-t*85))*Math.min(1,t/.002)}}if(hitAudio.state==='suspended')hitAudio.resume().catch(()=>{})}catch(e){}}
let swordNoise=null,swordBoom=null;
function playSwordSound(kind){
 if(!hitAudio||hitAudio.state!=='running')return;
 if(!swordNoise||!swordBoom){const rate=hitAudio.sampleRate;function makeSound(sec,slam){const n=Math.floor(rate*sec),b=hitAudio.createBuffer(1,n,rate),out=b.getChannelData(0);let state=101,lp=0;for(let i=0;i<n;i++){const t=i/rate;state=(Math.imul(state,1664525)+1013904223)>>>0;const noise=state/4294967296*2-1;lp+=.14*(noise-lp);const f=slam?64*Math.exp(-8*t)+32:220+490*t/sec;const envelope=Math.min(1,t/(slam?.004:.035))*Math.exp(-t*(slam?8:11));out[i]=slam?envelope*(.44*Math.sin(2*Math.PI*f*t)+.25*lp+.11*(noise-lp)*Math.exp(-t*28)):envelope*(.15*(noise-lp)+.085*Math.sin(2*Math.PI*f*t));}return b} swordNoise=makeSound(.27,false);swordBoom=makeSound(.56,true)}
 const src=hitAudio.createBufferSource();src.buffer=kind==='slam'?swordBoom:swordNoise;src.connect(hitAudio.destination);src.start();if(kind==='slam')combat.swordSounds++;else combat.slashSounds++;
}
function playHitSound(){if(!hitAudio||!hitBuffer||hitAudio.state!=='running')return;const src=hitAudio.createBufferSource();src.buffer=hitBuffer;src.connect(hitAudio.destination);src.start();combat.hitSounds++}
function statueVisualHit(point,level=1){if(!arenaDamage(level===2?'arrow2':'arrow',1))return;combat.impacts++;playHitSound();const flash=new T.Sprite(new T.SpriteMaterial({map:chargeTexture,color:0xffc86a,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,opacity:.88}));flash.position.copy(point);flash.scale.setScalar(.38*CHARACTER_SCALE);scene.add(flash);combat.hitFX.push({flash,age:0})}
let arrow3Carry=null,arrow3Follow=null;const arrow3Camera={weight:0,pos:new T.Vector3(),look:new T.Vector3(),ready:false},arrow3Stats={shots:0,contacts:0,wallHits:0,pinsEnded:0,lastTravel:0,lastPinTime:0,lastWall:null,lands:0,fallsCompleted:0,lastShotDistance:0,lastLandingClearance:null,lastContact:null,surfaceHits:0,impactSoundCount:0,lastContactTime:0};
const BOW2_HOLD=1,BOW3_HOLD=2,BOW3_MAX_DRAG=8.4;
function bowLevelAt(age){return age>=BOW3_HOLD-1e-6?3:age>=BOW2_HOLD-1e-6?2:1}
const ribbonVertexShader='varying vec2 vUV; void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const ribbonFragmentShader='varying vec2 vUV; uniform float phase; uniform float strand; void main(){float x=abs(vUV.y-.5)*2.0;float core=exp(-x*x*30.0);float halo=exp(-x*x*4.5);float fade=smoothstep(0.0,.08,vUV.x)*(1.0-smoothstep(.63,1.0,vUV.x));float shimmer=.83+.17*sin(phase*3.4-vUV.x*17.0+strand);vec3 col=mix(vec3(1.0,.51,.08),vec3(1.0,.94,.58),core);gl_FragColor=vec4(col,fade*shimmer*(.56*core+.17*halo));}';
const RIBBON_STEPS=54;
function decorateArrow3(mesh){
 mesh.scale.multiplyScalar(2.15);mesh.traverse(o=>{if(o.isMesh){o.material=o.material.clone();if(o.material.emissive){o.material.emissive.setHex(0xffb432);o.material.emissiveIntensity=.46}}});
 const wave=new T.Group();wave.name='Level III flowing solar trails';wave.userData.ribbons=[];wave.userData.phase=0;wave.userData.travel=0;
 for(let j=0;j<4;j++){
  const pos=new Float32Array((RIBBON_STEPS+1)*4*3),uv=new Float32Array((RIBBON_STEPS+1)*4*2),ix=[];
  for(let i=0;i<=RIBBON_STEPS;i++){for(let k=0;k<4;k++){const n=i*4+k;uv[n*2]=i/RIBBON_STEPS;uv[n*2+1]=k%2}if(i<RIBBON_STEPS){let n=i*4;for(const q of [0,2])ix.push(n+q,n+q+1,n+q+4,n+q+1,n+q+5,n+q+4)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(ix);
  const mat=new T.ShaderMaterial({vertexShader:ribbonVertexShader,fragmentShader:ribbonFragmentShader,uniforms:{phase:{value:0},strand:{value:j}},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false});
  const ribbon=new T.Mesh(g,mat);ribbon.frustumCulled=false;wave.add(ribbon);wave.userData.ribbons.push(ribbon)
 }
 mesh.add(wave);updateArrow3Wave(wave,0);return wave
}
function updateArrow3Wave(wave,elapsed){
 if(!wave)return;const t=wave.userData.phase+=elapsed;
 for(let j=0;j<wave.userData.ribbons.length;j++){
  const m=wave.userData.ribbons[j],p=m.geometry.attributes.position.array;m.material.uniforms.phase.value=t;
  for(let i=0;i<=RIBBON_STEPS;i++){
   const u=i/RIBBON_STEPS,phase=j*.92-u*6.2+t*4.2,spread=(.025+.36*Math.pow(u,.68))*(.86+.14*Math.sin(u*12+j)),axis=j*1.75,offset=Math.sin(phase)*spread,cx=Math.cos(axis)*offset+.09*Math.sin(4*u+t*2+j)*u,cy=Math.sin(axis)*offset+.07*Math.sin(7*u-t*3+j)*u,cz=-1.21+u*Math.min(3.55+.30*j,1.58+(wave.userData.travel||0)/4.15);
   const width=(.040+.067*Math.sin(Math.PI*u))*(1-.53*u)*(j===0?1.22:.86);
   const k=i*12;p.set([cx-width,cy,cz,cx+width,cy,cz,cx,cy-width,cz,cx,cy+width,cz],k)
  }m.geometry.attributes.position.needsUpdate=true
 }
}
function removeArrow3(f){if(!f)return;scene.remove(f.mesh);f.mesh.traverse(o=>{if(o.isMesh&&o.material&&o.material.dispose){if(o.material.isShaderMaterial)o.geometry.dispose();o.material.dispose()}});if(arrow3Follow===f)arrow3Follow=null}

// V33: test the visible skinned demon surface, not only a generous sphere.
// Broad phase stays cheap; triangle raycast runs only on the near-target segment.
const arrow3Ray=new T.Raycaster(),arrow3Meshes=[];enemy.traverse(o=>{if(o.isSkinnedMesh)arrow3Meshes.push(o)});
// Reuse exact deformed surface vertices throughout one combo contact query.
// The render meshes, textures and all original hit geometry remain unchanged.
// A batch is invalidated when the contact query ends; no stale pose crosses frames.
let comboRayEpoch=0,comboRayActive=false;
for(const mesh of arrow3Meshes){
 const positions=mesh.geometry.attributes.position,count=positions.count;
 const xyz=new Float64Array(count*3),seen=new Uint32Array(count),original=mesh.getVertexPosition;
 mesh.getVertexPosition=function(index,target){
  if(!comboRayActive)return original.call(this,index,target);
  const k=index*3;if(seen[index]!==comboRayEpoch){original.call(this,index,target);target.toArray(xyz,k);seen[index]=comboRayEpoch;}else target.fromArray(xyz,k);
  return target;
 };
}
function arrow3SurfaceHit(origin,dir,length){
 if(!comboRayActive)enemy.updateMatrixWorld(true);
 arrow3Ray.set(origin,dir);arrow3Ray.near=0;arrow3Ray.far=length+.002;
 return arrow3Ray.intersectObjects(arrow3Meshes,false)[0]||null;
}
// The village is static. Trace once from the nock, including the initial
// shaft, then compare the obstacle and enemy contacts along the same ray.
const villageRay=new T.Raycaster();
function obstacleAhead(f,tip){
 if(f.wallDistance===undefined){
  villageRay.set(f.origin,f.direction);
  villageRay.far=f.level3?56:36;
  f.wallDistance=villageRay.intersectObject(model,true)[0]?.distance??Infinity;
 }
 return f.wallDistance-tip.distanceTo(f.origin)
}
function advanceArrow3Flight(f,elapsed){
 f.coil.userData.travel=f.travel;updateArrow3Wave(f.coil,elapsed);
 const tip=f.mesh.localToWorld(new T.Vector3(0,0,-1.39)),travel=elapsed*34,rel=tip.clone().sub(enemyAimPoint),b=rel.dot(f.direction),c=rel.lengthSq()-(.80*CHARACTER_SCALE)**2,disc=b*b-c;
 const wall=obstacleAhead(f,tip);
 let near=c<=0?0:disc>=0&&b<0?-b-Math.sqrt(disc):Infinity;
 if((near<=travel||(f.travel<.01&&f.mesh.position.distanceTo(enemyAimPoint)<tip.distanceTo(f.mesh.position)+1.6))&&!arena.result&&!arrow3Carry){
  let h=arrow3SurfaceHit(tip,f.direction,travel),step=h?h.distance:0;
  // Point-blank release: the enlarged arrow may already reach through the
  // front of the target. Trace the visible shaft from nock to tip as well.
  if(!h&&f.travel<.01){h=arrow3SurfaceHit(f.mesh.position,f.direction,tip.distanceTo(f.mesh.position));if(h)step=h.distance-tip.distanceTo(f.mesh.position)}
  if(h&&step<wall){f.travel+=Math.max(0,step);f.mesh.position.addScaledVector(f.direction,step);f.mesh.updateMatrixWorld(true);f.surfaceContact=h.point.clone();f.carried=true;startArrow3Carry(f);return true}
 }
 if(wall<=travel)return true;
 f.travel+=travel;f.mesh.position.addScaledVector(f.direction,travel);return f.age>1.5
}
function findArrow3Wall(origin,dir,limit=BOW3_MAX_DRAG){
 const ray=new T.Raycaster(),side=new T.Vector3(-dir.z,0,dir.x),clearance=2.35;limit=Math.min(BOW3_MAX_DRAG,Math.max(0,limit));let distance=limit,wall=null;model.updateMatrixWorld(true);
 // Find the first stair riser/solid obstacle, with a prone body's rear clearance.
 for(const y of [.20,.65,1.7,2.65,3.45])for(const lateral of [-.70,0,.70]){
  const start=origin.clone().addScaledVector(side,lateral);start.y=fy(origin.x,origin.z)+y;ray.set(start,dir);ray.near=.04;ray.far=limit+clearance;
  for(const h of ray.intersectObject(model,true)){if(!h.face)continue;const n=h.face.normal.clone().transformDirection(h.object.matrixWorld);if(Math.abs(n.y)>.57)continue;if(h.distance<distance+clearance){distance=Math.max(0,h.distance-clearance);wall=h.point.clone()}break}
 }
 // Also stop short of the first height step/ledge even for back-sided geometry.
 const floor=fy(origin.x,origin.z);for(let d=.15;d<distance+clearance;d+=.15){const p=origin.clone().addScaledVector(dir,d);if(Math.abs(fy(p.x,p.z)-floor)>.38){const safe=Math.max(0,d-clearance);if(safe<distance){distance=safe;wall=p.clone();wall.y=fy(p.x,p.z)}break}}
 return{distance,wall}
}
const arrow3Debris=[];


const arrow3Impacts=[];
const impactRingCanvas=document.createElement('canvas');impactRingCanvas.width=impactRingCanvas.height=128;
const ir=impactRingCanvas.getContext('2d'),irg=ir.createRadialGradient(64,64,15,64,64,64);
irg.addColorStop(0,'rgba(255,255,255,0)');irg.addColorStop(.31,'rgba(255,226,122,0)');irg.addColorStop(.48,'rgba(255,252,210,.9)');irg.addColorStop(.58,'rgba(255,189,73,.55)');irg.addColorStop(.87,'rgba(255,142,24,.08)');irg.addColorStop(1,'rgba(255,142,24,0)');ir.fillStyle=irg;ir.fillRect(0,0,128,128);
const impactRingTex=new T.CanvasTexture(impactRingCanvas);impactRingTex.colorSpace=T.SRGBColorSpace;
function arrow3Burst(p,dir){
 // Layered white-hot contact core, warm outer bloom and short gold pressure pulse.
 const sprites=[];
 for(const [kind,map,color,opacity,scale] of [['bloom',chargeTexture,0xffa12f,.92,2.4],['core',chargeTexture,0xfff7df,1,.95],['ring',impactRingTex,0xffc960,.72,1.5]]){
  const o=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,opacity}));o.position.copy(p).addScaledVector(dir,-.07);o.scale.setScalar(scale);scene.add(o);sprites.push({kind,o,opacity,scale})
 }
 // Actual ground dust rises under the point of contact; smaller armor dust
 // blooms around the body, without obscuring the entire demon.
 const dust=[];
 for(let i=0;i<7;i++){
  const angle=i*2.399963,ground=i<5,q=p.clone().add(new T.Vector3(Math.cos(angle)*.45,0,Math.sin(angle)*.45));q.y=ground?fy(q.x,q.z)+.25:p.y-.26;
  const o=new T.Sprite(new T.SpriteMaterial({map:dustTex,color:ground?0x9d7d5c:0xc6a17c,transparent:true,opacity:0,depthWrite:false,toneMapped:false}));o.position.copy(q);o.scale.setScalar(.48);scene.add(o);dust.push({o,q,angle,ground})
 }
 const n=30,positions=new Float32Array(n*3),vel=[];for(let i=0;i<n;i++){const a=i*2.39996;positions.set(p.toArray(),i*3);vel.push(new T.Vector3(Math.cos(a)*(2.5+i%4*.64),.60+i%6*.55,Math.sin(a)*(2.5+i%4*.64)).addScaledVector(dir,-1.2))}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));const mat=new T.PointsMaterial({color:0xffd57b,size:.13,transparent:true,opacity:1,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});const mesh=new T.Points(g,mat);mesh.frustumCulled=false;scene.add(mesh);arrow3Debris.push({mesh,vel,positions,age:0});
 arrow3Impacts.push({sprites,dust,age:0,point:p.clone(),dir:dir.clone()});
 swordFX.shakePower=1.30;swordFX.shakeAge=0;
 // Same locally synthesized hit click, reinforced by the low-frequency impact.
 playHitSound();playEnemyImpact(1.65);arrow3Stats.impactSoundCount++;
}
function clearArrow3Impact(q){for(const x of [...q.sprites,...q.dust]){scene.remove(x.o);x.o.material.dispose()}}
function updateArrow3Impact(elapsed){
 for(let i=arrow3Impacts.length-1;i>=0;i--){
  const q=arrow3Impacts[i];q.age+=elapsed;
  for(const x of q.sprites){
   const duration=x.kind==='core'?.17:x.kind==='bloom'?.34:.38,u=T.MathUtils.clamp(q.age/duration,0,1);
   x.o.material.opacity=x.opacity*Math.pow(1-u,x.kind==='core'?1.2:.8);
   x.o.scale.setScalar(x.scale*(x.kind==='ring'?1+1.8*u:1+.55*u));
  }
  for(const x of q.dust){const u=T.MathUtils.clamp(q.age/.62,0,1),rise=Math.sin(Math.PI*u),a=x.angle;
   x.o.position.copy(x.q).add(new T.Vector3(Math.cos(a)*u*.90,(x.ground?.85:.36)*rise,Math.sin(a)*u*.90));
   x.o.material.opacity=(x.ground?.70:.48)*Math.min(1,u*8)*(1-u);x.o.scale.setScalar(.72+1.25*u)
  }
  if(q.age>=.65){clearArrow3Impact(q);arrow3Impacts.splice(i,1)}
 }
}
function updateArrow3Debris(elapsed){for(let i=arrow3Debris.length-1;i>=0;i--){const q=arrow3Debris[i];q.age+=elapsed;for(let j=0;j<q.vel.length;j++){q.vel[j].y-=elapsed*8;const k=j*3;q.positions[k]+=q.vel[j].x*elapsed;q.positions[k+1]+=q.vel[j].y*elapsed;q.positions[k+2]+=q.vel[j].z*elapsed}q.mesh.geometry.attributes.position.needsUpdate=true;q.mesh.material.opacity=.95*Math.max(0,1-q.age/.8);if(q.age>=.8){scene.remove(q.mesh);q.mesh.geometry.dispose();q.mesh.material.dispose();arrow3Debris.splice(i,1)}}}

// V31: the projectile ends at contact; the demon reacts independently rather
// than staying impaled on the arrow. The swing/landing pose is entirely a
// runtime skeleton layer; no supplied mesh, clips, proportions or rig changed.
function startArrow3Carry(f){
 const dir=f.direction.clone().setY(0).normalize();if(dir.lengthSq()<.1)dir.set(0,0,-1);
 const center=enemyAimPoint.clone(),contact=f.surfaceContact||f.mesh.localToWorld(new T.Vector3(0,0,-1.39));
 // Measure shot's actual origin-to-contact horizontal distance (the enlarged
 // arrow tip alone starts far ahead of the hand, so its travel undercounts).
 const start=f.origin?.clone()||f.mesh.position.clone().addScaledVector(f.direction,-(f.travel||0));
 const shotDistance=new T.Vector3().subVectors(center,start).setY(0).length(),path=findArrow3Wall(center,dir,shotDistance);
 if(!arenaDamage('arrow3',1)){removeArrow3(f);return}
 const hip=enemyBones.find(b=>/Hips$/.test(b.name));
 enemy.updateMatrixWorld(true);const hipStart=hip.getWorldPosition(new T.Vector3()),qStart=enemy.quaternion.clone();
 const duration=.58+.045*path.distance;
 arrow3Carry={f,dir,start:enemy.position.clone(),center,hip,hipStart,qStart,distance:path.distance,wall:path.wall,duration,age:0,contactAge:0,contactPoint:contact.clone(),downAge:0,recoverAge:0,stage:'contact',pinAge:0,yaw:Math.atan2(-dir.x,-dir.z),poseStart:enemyBones.map(b=>({q:b.quaternion.clone(),p:b.position.clone(),s:b.scale.clone()}))};
 arrow3Stats.contacts++;arrow3Stats.lastTravel=0;arrow3Stats.lastShotDistance=shotDistance;arrow3Stats.lastWall=path.wall?.toArray()||null;arrow3Stats.lastLandingClearance=null;arena.engaged=true;if(!arena.result){arena.transition('hurt');arena.cooldown=2.0}
 enemyWarning.visible=enemyRing.visible=false;combat.impacts++;arrow3Stats.lastContact=contact.toArray();if(f.surfaceContact)arrow3Stats.surfaceHits++;arrow3Burst(contact,dir);
}
const arrow3PoseDir=new T.Vector3(),arrow3PoseFrom=new T.Vector3(),arrow3PoseTo=new T.Vector3(),arrow3PoseHQ=new T.Quaternion(),arrow3PoseQ=new T.Quaternion(),arrow3PoseParent=new T.Quaternion(),arrow3PoseRoot=new T.Quaternion();
const arrow3Y=new T.Vector3(0,1,0),arrow3X=new T.Vector3(1,0,0);
function arrow3AimLimb(name,xyz){
 const bone=enemyBones.find(b=>b.name.endsWith(name));if(!bone||!bone.children.length)return;
 const tip=bone.children.find(b=>b.isBone)||bone.children[0];
 bone.getWorldPosition(arrow3PoseFrom);tip.getWorldPosition(arrow3PoseTo);
 arrow3PoseFrom.subVectors(arrow3PoseTo,arrow3PoseFrom).normalize();
 arrow3PoseDir.set(...xyz).normalize().applyQuaternion(arrow3PoseRoot);
 bone.getWorldQuaternion(arrow3PoseHQ);bone.parent.getWorldQuaternion(arrow3PoseParent).invert();
 arrow3PoseQ.setFromUnitVectors(arrow3PoseFrom,arrow3PoseDir).multiply(arrow3PoseHQ);
 bone.quaternion.copy(arrow3PoseParent.multiply(arrow3PoseQ)).normalize();bone.updateMatrixWorld(true)
}
function arrow3GroundGap(){
 // 4,093 vertices on the original demon mesh; exact skinning clearance is
 // cheaper and safer during this brief fall than guessing a fixed root Y.
 let low=Infinity;const v=new T.Vector3();
 enemy.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i++){
  o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);low=Math.min(low,v.y-fy(v.x,v.z))
 }});return Number.isFinite(low)?low:0
}
function arrow3EnemyPose(s,progress,tilt,lift,weight,gettingUp=0,settled=0){
 const sm=T.MathUtils.smoothstep;
 enemy.position.copy(s.start);restoreEnemyPose();
 // Root rotates backwards around the hips, not around mesh origin/feet.
 const qa=new T.Quaternion().setFromAxisAngle(arrow3Y,s.yaw),qb=new T.Quaternion().setFromAxisAngle(arrow3X,-tilt);
 enemy.quaternion.copy(s.qStart).slerp(qa.multiply(qb),weight);enemy.updateMatrixWorld(true);enemy.getWorldQuaternion(arrow3PoseRoot);
 // Flight: elbows bent, arms reached forward, thighs forward and knees soft.
 // Down: chest up; keep thighs and forearms a little raised, avoid rigid plank.
 // Recovery transitions through a sit-up / crouch, with arms lowering to brace.
 const down=sm(tilt,.85,Math.PI*.49),sit=Math.sin(Math.PI*gettingUp),relax=settled*(1-sit),lerp=T.MathUtils.lerp;
 for(const [side,sign] of [['Left',1],['Right',-1]]){
  const k=side==='Right'?.035:0;
  arrow3AimLimb(side+'Arm',[sign*lerp(.31+.20*down,.46,relax),lerp(-.62+.08*down-.10*sit,-.87,relax),lerp(.73-.10*down-.57*sit,.11,relax)]);
  arrow3AimLimb(side+'ForeArm',[sign*lerp(.12+.13*down,.26,relax),lerp(-.08-.22*down-.42*sit,-.94,relax),lerp(.98-.36*sit,side==='Right'?.28:.06,relax)]);
  arrow3AimLimb(side+'UpLeg',[sign*.13,lerp(-.92+.10*down+.36*sit,-.97,relax),lerp(.38+.18*down+.20*sit+k,.19+k,relax)]);
  arrow3AimLimb(side+'Leg',[sign*.035,lerp(-.97+.13*sit,-.98,relax),lerp(.17-.52*sit-k,-.04-k,relax)]);
 }
 if(settled>.001){const head=enemyBones.find(b=>/Head$/.test(b.name));if(head){const axis=arrow3X.clone().applyQuaternion(arrow3PoseRoot).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()).invert());head.quaternion.multiply(new T.Quaternion().setFromAxisAngle(axis,.12*relax)).normalize()}}
 if(sit>.001){for(const b of enemyBones)if(/Spine1$|Spine2$/.test(b.name))b.quaternion.multiply(new T.Quaternion().setFromAxisAngle(arrow3X,.17*sit))}
 // Slerp the hit pose from the actual live pose so the first knockback frame
 // cannot snap out of the authored idle/walk/attack.
 for(let i=0;i<enemyBones.length;i++){const b=enemyBones[i],a=s.poseStart[i],rest=enemyRest[i];
  if(gettingUp>0){const finish=sm(gettingUp,.66,1);b.quaternion.slerp(rest.q,finish);b.position.lerp(rest.p,finish)}
  b.quaternion.slerp(a.q,1-weight);b.position.lerp(a.p,1-weight);b.scale.lerp(a.s,1-weight)
 }
 enemy.updateMatrixWorld(true);
 const hip=s.hip.getWorldPosition(new T.Vector3()),target=s.hipStart.clone().addScaledVector(s.dir,s.distance*progress);
 enemy.position.x+=target.x-hip.x;enemy.position.z+=target.z-hip.z;enemy.updateMatrixWorld(true);
 const gap=arrow3GroundGap(),safe=.032;
 enemy.position.y+=safe+lift-gap;enemy.updateMatrixWorld(true);
 if(enemyChest)enemyChest.getWorldPosition(enemyAimPoint);if(enemyHead)enemyHead.getWorldPosition(enemyLookPoint);
 enemyShadow.position.set(enemyAimPoint.x,fy(enemyAimPoint.x,enemyAimPoint.z)+.035,enemyAimPoint.z);
 return safe+lift
}

// V33: a three-point ground-supported rise instead of lifting the entire
// prone enemy by its root. The original flight and landing remain unchanged.
const v33Up=new T.Vector3(0,1,0),v33AxisX=new T.Vector3(1,0,0);
function v33Bone(n){return enemyBones.find(b=>b.name.endsWith(n))}
function v33World(b){return b.getWorldPosition(new T.Vector3())}
function v33WorldQ(b,q){b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)).normalize();b.updateMatrixWorld(true)}
function v33Orient(b,c,target){const origin=v33World(b),dir=v33World(c).sub(origin).normalize(),goal=target.clone().sub(origin).normalize();if(goal.lengthSq()<.01)return;v33WorldQ(b,new T.Quaternion().setFromUnitVectors(dir,goal).multiply(b.getWorldQuaternion(new T.Quaternion())))}
function v33Reach(end,target,pole,weight){if(weight<.00001)return;const mid=end.parent,base=mid.parent,origA=base.quaternion.clone(),origB=mid.quaternion.clone(),o=v33World(base),a=v33World(mid).distanceTo(o),b=v33World(end).distanceTo(v33World(mid)),d=target.clone().sub(o);if(d.lengthSq()<1e-8)return;const l=T.MathUtils.clamp(d.length(),Math.abs(a-b)+.002,(a+b)*.998);d.normalize();const bend=pole.clone().addScaledVector(d,-pole.dot(d));if(bend.lengthSq()<1e-5)bend.copy(v33Up).addScaledVector(d,-d.y);if(bend.lengthSq()<1e-5)bend.set(1,0,0).addScaledVector(d,-d.x);bend.normalize();const r=(a*a-b*b+l*l)/(2*l),h=Math.sqrt(Math.max(0,a*a-r*r));v33Orient(base,mid,o.clone().addScaledVector(d,r).addScaledVector(bend,h));v33Orient(mid,end,o.clone().addScaledVector(d,l));base.quaternion.copy(origA.slerp(base.quaternion,weight));mid.quaternion.copy(origB.slerp(mid.quaternion,weight));enemy.updateMatrixWorld(true)}
function v33Start(s){const hip=s.hip,flatHip=v33World(hip),snap=enemyBones.map(b=>({p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()})),p=enemy.position.clone(),q=enemy.quaternion.clone(),front=s.dir.clone().negate(),left=new T.Vector3(1,0,0).applyAxisAngle(v33Up,s.yaw),startFeet=['Left','Right'].map(k=>v33World(v33Bone(k+'Foot'))),startHand=v33World(v33Bone('LeftHand'));restoreEnemyPose();enemy.quaternion.setFromAxisAngle(v33Up,s.yaw);enemy.updateMatrixWorld(true);enemy.position.y+=.032-arrow3GroundGap();enemy.updateMatrixWorld(true);const h=v33World(hip),standH=h.y-fy(h.x,h.z),flatH=flatHip.y-fy(flatHip.x,flatHip.z),shift=.54,stand=flatHip.clone().addScaledVector(front,shift),footTargets=[],footQ=[];for(const k of ['Left','Right']){const foot=v33Bone(k+'Foot'),w=v33World(foot),offset=w.clone().sub(h),groundOffset=w.y-fy(w.x,w.z),dest=stand.clone().add(offset);dest.y=fy(dest.x,dest.z)+groundOffset;footTargets.push(dest);footQ.push(foot.getWorldQuaternion(new T.Quaternion()))}enemy.position.copy(p);enemy.quaternion.copy(q);enemyBones.forEach((b,i)=>{b.position.copy(snap[i].p);b.quaternion.copy(snap[i].q);b.scale.copy(snap[i].s)});enemy.updateMatrixWorld(true);const plant=flatHip.clone().addScaledVector(left,.86).addScaledVector(front,-.58);plant.y=fy(plant.x,plant.z)+.13;s.v33={snap,flatHip,flatH,standH,shift,front,left,startFeet,startHand,footTargets,footQ,plant}}
function v33Key(r,u){const keys=[[0,r.flatH,0,0,-Math.PI*.492,0],[.19,Math.max(.52,r.flatH-.075),.075,.15,-1.34,.86],[.34,.63,.20,.16,-.91,.95],[.46,.70,.30,.10,-.48,.62],[.61,.97,.44,.03,.69,.12],[.76,r.standH*.72,r.shift,0,.36,0],[1,r.standH,r.shift,0,0,0]];let j=0;while(j<keys.length-2&&u>keys[j+1][0])j++;const a=keys[j],b=keys[j+1],t=T.MathUtils.smoothstep(u,a[0],b[0]);return a.slice(1).map((v,i)=>T.MathUtils.lerp(v,b[i+1],t))}
function v33Limb(n,dir,w){if(w<=1e-6)return;const bone=v33Bone(n),old=bone.quaternion.clone();arrow3AimLimb(n,dir);bone.quaternion.copy(old.slerp(bone.quaternion,w));enemy.updateMatrixWorld(true)}
function v33PlantPalm(hand,r,w){const long=new T.Vector3(-.26867458,.84327697,.46550825).normalize(),normal=new T.Vector3(-.08023799,-.50119191,.86160811).normalize(),side=new T.Vector3().crossVectors(long,normal).normalize(),lq=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(long,normal,side)),worldLong=v33World(hand).sub(v33World(hand.parent)).setY(0);if(worldLong.lengthSq()<.02)worldLong.copy(r.left).addScaledVector(r.front,.45);worldLong.normalize();const down=new T.Vector3(0,-1,0),worldSide=new T.Vector3().crossVectors(worldLong,down).normalize(),q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(worldLong,down,worldSide)).multiply(lq.invert());v33WorldQ(hand,hand.getWorldQuaternion(new T.Quaternion()).slerp(q,w))}
function v33RecoverPose(s,u){
 if(!s.v33)v33Start(s);const r=s.v33,sm=T.MathUtils.smoothstep,[height,forward,side,pitch,roll]=v33Key(r,u),blend=sm(u,0,.31),armW=sm(u,.05,.20)*(1-sm(u,.78,1));
 enemyBones.forEach((b,i)=>{b.position.copy(r.snap[i].p).lerp(enemyRest[i].p,blend);b.quaternion.copy(r.snap[i].q).slerp(enemyRest[i].q,blend);b.scale.copy(r.snap[i].s).lerp(enemyRest[i].s,blend)});
 enemy.quaternion.setFromAxisAngle(v33Up,s.yaw).multiply(new T.Quaternion().setFromAxisAngle(v33AxisX,pitch)).multiply(new T.Quaternion().setFromAxisAngle(v33Up,roll));enemy.updateMatrixWorld(true);
 const desired=r.flatHip.clone().addScaledVector(r.front,forward).addScaledVector(r.left,side);desired.y=fy(desired.x,desired.z)+height;enemy.position.add(desired.sub(v33World(s.hip)));enemy.updateMatrixWorld(true);enemy.getWorldQuaternion(arrow3PoseRoot);
 v33Limb('RightArm',[-.37,-.68,.63],armW);v33Limb('RightForeArm',[-.10,-.26,.92],armW);
 const feetWeight=sm(u,0,.20)*(1-sm(u,.88,1)),tuck=sm(u,.04,.33),support=sm(u,.14,.24)*(1-sm(u,.42,.57));
 const solve=()=>{for(let i=0;i<2;i++){const name=i?'Right':'Left',foot=v33Bone(name+'Foot'),goal=r.startFeet[i].clone().lerp(r.footTargets[i],tuck);goal.y+=.18*Math.sin(Math.PI*tuck);const pole=r.front.clone().addScaledVector(v33Up,.42*(1-sm(u,.25,.65))).addScaledVector(r.left,i?-.09:.09);v33Reach(foot,goal,pole,feetWeight);const old=foot.getWorldQuaternion(new T.Quaternion());v33WorldQ(foot,old.slerp(r.footQ[i],feetWeight))}if(support>.0001){const hand=v33Bone('LeftHand'),goal=r.plant.clone(),pole=r.left.clone().multiplyScalar(.75).addScaledVector(r.front,-.45).addScaledVector(v33Up,.1);v33Reach(hand,goal,pole,support);v33PlantPalm(hand,r,support)}};
 solve();let gap=arrow3GroundGap();if(gap<.032){enemy.position.y+=.032-gap;enemy.updateMatrixWorld(true);solve();gap=arrow3GroundGap();if(gap<.032){enemy.position.y+=.032-gap;enemy.updateMatrixWorld(true)}}
 if(gadaPivot.parent===enemyRightHand&&armW>.02){const box=new T.Box3().setFromObject(gadaPivot),center=box.getCenter(new T.Vector3()),floor=fy(center.x,center.z),wg=box.min.y-floor;if(wg<.025){const hand=enemyRightHand,goal=v33World(hand).addScaledVector(v33Up,Math.min(.65,.06-wg));v33Reach(hand,goal,r.left.clone().negate().addScaledVector(r.front,.4),sm(-wg,0,.18));const axis=v33Up.clone().applyQuaternion(gadaPivot.getWorldQuaternion(new T.Quaternion())),want=axis.clone();want.y=Math.max(.12,want.y);want.normalize();v33WorldQ(hand,new T.Quaternion().setFromUnitVectors(axis,want).multiply(hand.getWorldQuaternion(new T.Quaternion())));enemy.updateMatrixWorld(true)}}
 gap=arrow3GroundGap();if(gap<.025){enemy.position.y+=.025-gap;enemy.updateMatrixWorld(true)}
 if(enemyChest)enemyChest.getWorldPosition(enemyAimPoint);if(enemyHead)enemyHead.getWorldPosition(enemyLookPoint);enemyShadow.position.set(enemyAimPoint.x,fy(enemyAimPoint.x,enemyAimPoint.z)+.035,enemyAimPoint.z)
}

function advanceArrow3Carry(elapsed){
 const s=arrow3Carry;if(!s)return false;
 elapsed=Math.min(.1,elapsed);
 if(s.stage==='defeated'){advanceGadaDrop(elapsed);return true}
 const sm=T.MathUtils.smoothstep;
 if(s.stage==='contact'){
  s.contactAge+=elapsed;const u=sm(s.contactAge,0,.13);
  // Brief, readable true contact before the heavy fall: compress recoil into the chest.
  arrow3EnemyPose(s,0,0,0,.12*u);
  if(s.f){const t=s.f.mesh.localToWorld(new T.Vector3(0,0,-1.39)),p=s.contactPoint.clone().add(enemyAimPoint.clone().sub(s.center));s.f.mesh.position.add(p.sub(t));s.f.mesh.updateMatrixWorld(true);updateArrow3Wave(s.f.coil,elapsed*.30)}
  if(s.contactAge>=.13-1e-7){arrow3Stats.lastContactTime=s.contactAge;removeArrow3(s.f);s.f=null;s.stage='flight'}
 }else if(s.stage==='flight'){
  s.age=Math.min(s.duration,s.age+elapsed);const u=s.age/s.duration;
  const progress=1-Math.pow(1-u,1.8),weight=sm(s.age,0,.16),tilt=Math.PI*.492*sm(u,0,.96);
  const lift=(.45+.075*s.distance)*Math.sin(Math.PI*u);
  arrow3EnemyPose(s,progress,tilt,lift,weight);
  if(u>=1-1e-7){
   s.stage='landed';s.downAge=0;arrow3Stats.lastTravel=s.distance;arrow3Stats.lands++;arrow3Stats.lastLandingClearance=arrow3GroundGap();
   // Low dust puff and a soft landing beat, independent from arrow damage.
   const p=s.hip.getWorldPosition(new T.Vector3());p.y=fy(p.x,p.z);
   swordFX.impact={point:p,age:0,power:.72};swordFX.dust.visible=true;
   if(arena.result==='victory')startGadaDrop();
  }
 }else if(s.stage==='landed'){
  s.downAge+=elapsed;const settle=sm(s.downAge,0,.22);arrow3EnemyPose(s,1,Math.PI*.492,0,1,0,settle);
  if(s.downAge>.53){if(arena.result==='victory'){s.stage='defeated';enemyDeathAge=1.25;arenaResult.hidden=false;arrow3Stats.fallsCompleted++;return true}
   s.stage='recover';s.recoverAge=0;
  }
 }else if(s.stage==='recover'){
  s.recoverAge=Math.min(1.72,s.recoverAge+elapsed);const u=s.recoverAge/1.72;v33RecoverPose(s,u);
  if(u>=1-1e-7){
   arrow3Carry=null;enemyVisualState='arrow3';enemyPoseStart=null;arena.transition('hurt');arena.cooldown=.8;arrow3Stats.fallsCompleted++;return false
  }
 }
 advanceGadaDrop(elapsed);return true
}
function updateArrow3Camera(elapsed){
 const f=arrow3Follow,allowed=!!f&&f.age<=.32&&combat.phase!=='dodge'&&combat.phase!=='combo'&&combat.phase!=='swordCharge'&&combat.phase!=='draw'&&!arena.result;
 if(allowed){const target=f.mesh.localToWorld(new T.Vector3(0,0,-.85)),dir=f.direction.clone().setY(0).normalize(),side=new T.Vector3(-dir.z,0,dir.x);
 const want=target.clone().addScaledVector(dir,-3.7).addScaledVector(side,5).addScaledVector(upAxis,1.8);
 want.y=Math.max(want.y,fy(want.x,want.z)+.8);const look=target.clone().addScaledVector(dir,1.1);
 if(!arrow3Camera.ready){arrow3Camera.pos.copy(cam.position);arrow3Camera.look.copy(walkPos).addScaledVector(upAxis,2.3);arrow3Camera.ready=true}
 arrow3Camera.pos.lerp(want,1-Math.exp(-elapsed*7.5));arrow3Camera.look.lerp(look,1-Math.exp(-elapsed*8));
 }
 arrow3Camera.weight+=((allowed?.54:0)-arrow3Camera.weight)*(1-Math.exp(-elapsed*(allowed?11:9.5)));
 if(arrow3Camera.weight>.002){const look=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion).multiplyScalar(Math.max(4,cam.position.distanceTo(walkPos))).add(cam.position);cam.position.lerp(arrow3Camera.pos,arrow3Camera.weight);look.lerp(arrow3Camera.look,arrow3Camera.weight);cam.lookAt(look)}else arrow3Camera.ready=false
}

function advanceVisualFlight(f,dt){const tip=f.mesh.localToWorld(new T.Vector3(0,0,-1.39)),travel=dt*28,rel=tip.clone().sub(enemyAimPoint),b=rel.dot(f.direction),c=rel.lengthSq()-(.48*CHARACTER_SCALE)**2,disc=b*b-c;let hit=Infinity;if(c<=0)hit=0;else if(disc>=0&&b<0)hit=-b-Math.sqrt(disc);const wall=obstacleAhead(f,tip);if(wall<=Math.min(hit,travel))return true;if(hit<=travel&&!arena.result){const contact=tip.addScaledVector(f.direction,hit);statueVisualHit(contact,f.level||1);return true}f.mesh.position.addScaledVector(f.direction,travel);return false}

// Traversal is local movement only; use the village's original collision height data.
function headingFromInput(){const {x,z}=movementInput();if(Math.hypot(x,z)<dead)return null;return new T.Vector3(x*Math.cos(wyaw)-z*Math.sin(wyaw),0,-x*Math.sin(wyaw)-z*Math.cos(wyaw)).normalize()}
function findVault(origin,direction){
 if(!direction)return null;
 const base=origin.y,perp=new T.Vector3(-direction.z,0,direction.x),sample=(d,w=0)=>fy(origin.x+direction.x*d+perp.x*w,origin.z+direction.z*d+perp.z*w);
 let entry=null,exit=null,top=base;
 for(let d=.18;d<=4.5;d+=.18){const y=sample(d),rise=y-base;if(entry===null){
  if(rise>2.65||rise<-.75)return null;if(rise>.83){entry=d;top=y;if(entry>1.45)return null}
 }else{if(rise>2.65||rise<-.75)return null;if(rise<.48){exit=d;break}top=Math.max(top,y);if(d-entry>1.85)return null}}
 if(entry===null||exit===null||entry<.60||exit-entry<.30||exit-entry>1.85)return null;
 // A genuine crossable wall has stable ground across the approach width and a continuous top.
 for(const d of [0,Math.min(.35,entry-.2)])for(const w of [-.44,0,.44])if(Math.abs(sample(d,w)-base)>.48)return null;
 const landing=exit+1.25,landY=sample(landing);if(Math.abs(landY-base)>.55||Math.abs(sample(landing+.38)-landY)>.3||Math.abs(sample(landing,-.32)-landY)>.48||Math.abs(sample(landing,.32)-landY)>.48)return null;
 // At least one adjoining sample must also be raised: avoid jumping isolated one-cell noise.
 const mid=(entry+exit)*.5;if(Math.min(sample(mid,-.38),sample(mid,.38))-base<.72||Math.max(sample(mid,-.38),sample(mid,.38))-base>2.65)return null;
 const end=origin.clone().addScaledVector(direction,landing);end.y=landY;
 if(!terrainClear(end.x,end.z,landY,HERO_BODY_RADIUS)||!heroClearOfEnemy(origin.x,origin.z,end.x,end.z))return null;
 return {entry,exit,top,end,direction:direction.clone(),length:landing};
}
function beginDodge(holdId=null){
 if(mode!=='hero'||arena.result)return false;
 const input=readArenaInput();
 const stompThreat=arena.mode==='duel'&&arena.state==='stomp'&&arena.age<arenaStats.stompLand+arenaStats.stompWave&&input.stompDistance<=arenaStats.stompRadius+1.3;
 const threat=stompThreat||arena.mode==='duel'&&['windup','recover'].includes(arena.state)&&input.lineOpen&&input.distance<=arenaStats.heavyRange+1.3;
 const attacking=['combo','swordCharge','swordCharged','draw','hold','release'].includes(combat.phase);
 const keepSword=swordAsset.scene.parent===swordPivot||['combo','swordCharge','swordCharged'].includes(combat.phase)||combat.guardCarry>0;
 const defensive=attacking||threat||!!comboLink;
 // Dodge takes priority over grounded attacks, including an unreleased tap.
 // Clear the buffered press so lifting the finger can't start a later attack.
 if(attacking||swordPress){
  cancelCombat(combat.phase==='draw'||combat.phase==='hold');
  shot=false;
 }
 if(combat.phase!=='idle'||shot)return false;
 combat.autoTurn=null;comboLink=null;
 const {x,z}=movementInput();
 const neutral=Math.hypot(x,z)<=dead;
 const dir=neutral?'neutral':Math.abs(z)>=Math.abs(x)?(z>0?'front':'back'):(x>0?'right':'left');
 const name={neutral:parryClip.name,front:'Roll_Dodge_1',back:'Roll_Dodge_2',left:'Roll_Dodge_3',right:'Roll_Dodge_4'}[dir];
 const d=dodgeMoves.get(name);
 // Analog is screen/camera relative. Align the original authored travel to
 // that exact direction rather than assuming every clip faces +Z.
 const unit=neutral?new T.Vector3():new T.Vector3(x*Math.cos(wyaw)-z*Math.sin(wyaw),0,-x*Math.sin(wyaw)-z*Math.cos(wyaw)).normalize();
 const target=neutral?(threat?input.targetYaw+Math.PI:face):Math.atan2(unit.x,unit.z)-Math.atan2(d.delta.x,d.delta.z);
 // A guard raised during a warning lasts through that incoming swing.
 const incoming=threat&&arena.state==='windup'?arena.windupDuration()-arena.age:0;
 const guardEnd=Math.max(.62,incoming+.06);
 if(neutral)unlockHitAudio();
 combat.dodge={name,dir,unit,start:walkPos.clone(),age:0,dt:0,duration:neutral?guardEnd+.25:d.duration,
  curve:d?.curve,delta:d?.delta,travelAt:d?.travelAt,lead:d?.lead||0,poseAge:0,guardAge:0,from:face,target:face+angleDelta(target,face),blocked:false,travel:0,
  rate:neutral?1:defensive?1.18:2.30,baseRate:neutral||defensive?1:2,distanceScale:defensive?1:1.30,defensive,parry:neutral,guardEnd,keepSword:neutral||keepSword,held:neutral&&holdId!==null,holdId:neutral?holdId:null};
 combat.dodges=(combat.dodges||0)+1;combat.lastDodge={name,dir,rate:combat.dodge.rate,distanceScale:combat.dodge.distanceScale,defensive};stick.time=0;
 combat.guardCarry=0;changePhase('dodge');startSinglePose(name,true,neutral ? .085 : .055);return true;
}
function releaseDodgeHold(id,commit=true){const d=combat.dodge;if(combat.phase!=='dodge'||!d?.parry||!d.held||d.holdId!==id)return;d.held=false;d.holdId=null;
 // A fast tap retains the original timed parry. Releasing a prolonged hold
 // lowers guard immediately, while the attack button may cancel any recovery.
 if(!commit||d.age>.14){d.guardEnd=d.age;d.duration=d.age+.18}
}
function advanceDodge(dt){
 const a=combat.dodge;if(!a)return;
 const old=a.age,oldPose=a.poseAge??old;a.age=a.held&&a.parry?old+dt:Math.min(a.duration,old+dt*(a.rate||1));a.guardAge=(a.guardAge||0)+dt*(a.baseRate||1);
 // Directional rolls pull the initial stationary anticipation forward, then
 // converge on the authored clip endpoint. Pose and locomotion share the clock.
 const pose=a.parry?Math.min(a.age,1.25):Math.min(a.duration,a.age+a.lead*(1-Math.exp(-a.age/.018))*(1-a.age/a.duration));
 a.poseAge=pose;a.dt=pose-oldPose;
 face=a.from+(a.target-a.from)*T.MathUtils.smoothstep(pose,0,a.parry?.18:.11);
 if(a.dir!=='neutral'&&!a.blocked){
  // Distance is exactly the original integrated authored forward travel;
  // collision sampling remains unchanged and prevents wall/body tunnelling.
  const progress=Math.max(0,(a.travelAt(pose)-a.travelAt(oldPose))*CHARACTER_SCALE*(a.distanceScale||1));
  const steps=Math.max(1,Math.ceil(progress/.12));for(let i=0;i<steps;i++){
   const before=walkPos.clone();if(!tryStep(a.unit.x*progress/steps,a.unit.z*progress/steps)){a.blocked=true;break}a.travel+=walkPos.distanceTo(before)
  }
 }
 if(!a.held&&a.age>=a.duration-1e-6){combat.lastDodge={name:a.name,dir:a.dir,travel:a.travel,blocked:a.blocked,rate:a.rate,distanceScale:a.distanceScale,defensive:a.defensive};combat.dodge=null;combat.vaultCooldown=.25;const nextBow=combat.rollBow;combat.rollBow=null;if(a.keepSword&&!nextBow)combat.guardCarry=1.0;changePhase('idle');if(nextBow)startBowDraw(nextBow);else startSinglePose('Idle',false,.17)}
}
function beginTraverse(vault=null){
 if(arena.result)return false;
 if(mode!=='hero'||combat.phase!=='idle'||shot)return false;
 const start=walkPos.clone(),direction=vault?vault.direction:headingFromInput(),end=vault?vault.end.clone():start.clone();
 if(!vault&&direction){
  const input=movementInput();
  let stage=speedName;
  if(input.analog){
   stage='walk';
   if(isJogInput(Math.hypot(input.x,input.z)))stage=stick.stage==='sprint'?'sprint':'jog';
  }
  const distance=jumpDistance[stage],samples=Math.ceil(distance/.2);
  for(let i=1;i<=samples;i++){
   const next=start.clone().addScaledVector(direction,distance*i/samples);
   if(Math.abs(next.x)>245||Math.abs(next.z)>245)break;
   next.y=fy(next.x,next.z);
   if(Math.abs(next.y-start.y)>.62)break;
   end.copy(next)
  }
 }
 if(!vault)safeGroundPath(start,end,HERO_BODY_RADIUS);
 const endFace=direction?Math.atan2(direction.x,direction.z):face;
 const duration=vault?1.39:JUMP_DURATION;
 const enemyHeight=enemyLookPoint.y-fy(enemyLookPoint.x,enemyLookPoint.z);
 // Head of Veer at the airborne authored pose is approximately 3.0 units high.
 const moving=!vault&&start.distanceToSquared(end)>.04;
 const jumpRise=vault?Math.max(2.15,enemyHeight+0.25-2.90):JUMP_RISE;
 combat.traversal={start,end,fromFace:face,deltaFace:angleDelta(endFace,face),duration,jumpRise,age:0,vault,clearanceOffset:0,handError:null};
 if(vault){combat.vaults++;changePhase('vault')}else{combat.jumps++;changePhase('jump')}
 const clip=vault?vaultClip:moving?jumps.running:jumps.standing;const a=startSinglePose(clip.name,true,vault ? .13 : .08);a.setEffectiveTimeScale(clip.duration/duration);
 return true
}
function beginAirSlam(){
 const prior=combat.traversal;if(!prior||combat.phase!=='jump')return;
 const start=walkPos.clone(),end=prior.end.clone(),aim=swordAimTarget(),heading=aim===null?face:face+angleDelta(aim,face);
 if(aim!==null){const travel=Math.hypot(prior.end.x-start.x,prior.end.z-start.z),toEnemy=enemyAimPoint.clone().sub(start).setY(0),len=Math.min(travel,Math.max(0,toEnemy.length()-1.7));
  if(len>.08){const dir=toEnemy.normalize(),baseFY=fy(start.x,start.z);let safe=start.clone();for(let d=.18;d<=len+.18;d+=.18){const p=start.clone().addScaledVector(dir,Math.min(d,len));p.y=fy(p.x,p.z);if(Math.abs(p.y-baseFY)>.62)break;safe=p}end.copy(safe)}
 }
 safeGroundPath(start,end,HERO_BODY_RADIUS);
 const ground=end.y;
 const rise=prior.age<(JUMP_LIFT+JUMP_LAND)*.5?Math.max(start.y,prior.start.y+prior.jumpRise):start.y;
 combat.traversal={airSlam:true,start,end,ground,peak:rise,age:0,duration:AIR_SLAM_DURATION,heading,fromHeading:face,hit:false,enemyHit:false,whoosh:false,freeze:0,startedRising:rise>start.y+.04,prevBlade:null};
 combat.airSlams++;combat.airDt=0;combat.comboImpact=false;combat.airImpactPoint=null;combat.airContactPoint=null;swordFX.sweepHits=0;swordFX.trail.length=0;swordFX.arcTrail.length=0;unlockHitAudio();
 changePhase('airSlam');startSinglePose('Air_Sword_Slam',true,.14);
}
// Invisible collision radii are in world units, not sword reach. Keep both
// modes solid. Terrain is sampled with a ring rather than a point, allowing
// gradual stairs but rejecting tall walls at the body edge.
const HERO_BODY_RADIUS=.72,ENEMY_BODY_RADIUS=1.28,DUEL_SPACE=2.35,ACTUAL_BODY_GAP=1.80;
const bodyRing=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)]);
function terrainClear(x,z,ground,radius){
 for(const [cx,cz] of bodyRing)if(fy(x+cx*radius,z+cz*radius)>ground+1.05)return false;
 return true;
}
function bodyMoveClear(x,z,nx,nz,otherX,otherZ,minGap=DUEL_SPACE){
 const dx=nx-x,dz=nz-z,ox=x-otherX,oz=z-otherZ;
 const a=ox*ox+oz*oz,b=(nx-otherX)**2+(nz-otherZ)**2;
 // If an actor is externally placed inside the circle, allow it to leave,
 // never move further in. Otherwise reject any swept-circle intersection.
 if(a<minGap*minGap)return b>=a-1e-7;
 const d=dx*dx+dz*dz;
 const t=d>1e-10?T.MathUtils.clamp(-(ox*dx+oz*dz)/d,0,1):0;
 return (ox+t*dx)**2+(oz+t*dz)**2>=minGap*minGap-1e-7;
}
function bodyEnemySolid(){return !arena.result&&!arrow3Carry}
function heroClearOfEnemy(x,z,nx,nz){
 return !bodyEnemySolid()||bodyMoveClear(x,z,nx,nz,enemy.position.x,enemy.position.z)&&bodyMoveClear(x,z,nx,nz,enemyAimPoint.x,enemyAimPoint.z,ACTUAL_BODY_GAP);
}
function canGroundStep(x,z,nx,nz,radius,rise,drop){
 const ground=fy(x,z),ny=fy(nx,nz);
 if(ny-ground>rise||ground-ny>drop)return false;
 if(terrainClear(nx,nz,ny,radius))return true;
 // Permit exit from tight legacy spawn/fixtures, not a deeper wall entry.
 return !terrainClear(x,z,ground,radius)&&ny<ground-.01;
}
function safeGroundPath(start,end,radius){
 const dx=end.x-start.x,dz=end.z-start.z,len=Math.hypot(dx,dz),steps=Math.max(1,Math.ceil(len/.14));
 let x=start.x,z=start.z;
 for(let i=1;i<=steps;i++){
  const nx=start.x+dx*i/steps,nz=start.z+dz*i/steps;
  if(!canGroundStep(x,z,nx,nz,radius,.82,1.5))break;
  x=nx;z=nz;
 }
 end.set(x,fy(x,z),z);
}

function reserveLanding(a,touchdown){
 if(!bodyEnemySolid())return;
 // Intersect the already terrain-checked path with the moving enemy's
 // ground circle. Leave a leap alone if it clears him before touchdown.
 const dx=a.end.x-a.start.x,dz=a.end.z-a.start.z,len=Math.hypot(dx,dz);
 if(len<.001)return;
 let limit=len;
 for(const [cx,cz,radius] of [[enemy.position.x,enemy.position.z,DUEL_SPACE],[enemyAimPoint.x,enemyAimPoint.z,ACTUAL_BODY_GAP]]){
  const x=cx-a.start.x,z=cz-a.start.z;
  const along=(x*dx+z*dz)/len,side=(x*dz-z*dx)/len;
  if(along<=0||Math.abs(side)>=radius)continue;
  const chord=Math.sqrt(radius**2-side**2);
  if(along-chord>=len)continue;
  limit=Math.min(limit,Math.max(0,along-chord-.001));
 }
 if(limit>=len)return;
 const fraction=limit/len;
 a.end.x=a.start.x+dx*fraction;
 a.end.z=a.start.z+dz*fraction;
 a.end.y=fy(a.end.x,a.end.z);
}
function advanceTraverse(dt){
 const a=combat.traversal;if(!a)return;
 if(a.airSlam){
  reserveLanding(a,1);a.ground=a.end.y;
  const frozen=Math.min(dt,a.freeze);a.freeze=Math.max(0,a.freeze-dt);
  combat.airDt=Math.max(0,dt-frozen);a.age=Math.min(a.duration,a.age+combat.airDt);
  const t=a.age,u=T.MathUtils.clamp(t/AIR_SLAM_LAND,0,1);
  walkPos.copy(a.start).lerp(a.end,T.MathUtils.smoothstep(u,0,1));face=a.fromHeading+angleDelta(a.heading,a.fromHeading)*T.MathUtils.smoothstep(t,0,.22);
  // Preserve the actual jump's height at the input frame. Early attacks
  // still reach the original jump apex; late inputs never launch upward again.
  const apex=.14/AIR_SOURCE_LAND*AIR_SLAM_LAND,low=airFootCurve.evaluate(AIR_SOURCE_LAND)[0],high=airFootCurve.evaluate(.14)[0];
  if(a.startedRising&&t<=apex)walkPos.y=T.MathUtils.lerp(a.start.y,a.peak,T.MathUtils.smoothstep(t,0,apex));
  else if(a.startedRising){const remaining=T.MathUtils.clamp((airFootCurve.evaluate(airSample(Math.min(t,AIR_SLAM_LAND)))[0]-low)/Math.max(.001,high-low),0,1);walkPos.y=T.MathUtils.lerp(a.ground,a.peak,remaining)}
  else{const fall=T.MathUtils.smoothstep(t,0,AIR_SLAM_LAND);walkPos.y=T.MathUtils.lerp(a.start.y,a.ground,fall)}
  if(t>=AIR_SLAM_LAND)walkPos.copy(a.end);
  a.lift=Math.max(0,walkPos.y-a.ground);
  if(t>=a.duration){walkPos.copy(a.end);combat.traversal=null;combat.vaultCooldown=.55;changePhase('idle');startSinglePose('Idle',false,.20)}
  return
 }

 a.age=Math.min(a.duration,a.age+dt);const u=a.age/a.duration,sm=(x,l,h)=>T.MathUtils.smoothstep(x,l,h);
 face=a.fromFace+a.deltaFace*sm(u,0,.24);
 if(a.vault){
  const v=a.vault,pre=Math.max(0,v.entry-.90),post=v.exit+.62;
  const d=u<.32?pre*sm(u,0,.18):u<.72?T.MathUtils.lerp(pre,post,sm(u,.32,.72)):T.MathUtils.lerp(post,v.length,sm(u,.72,1));
  walkPos.copy(a.start).addScaledVector(v.direction,d);
  const lift=(v.top-a.start.y+.32)*sm(u,.26,.43)*(1-sm(u,.74,.99));
  walkPos.y=T.MathUtils.lerp(a.start.y,a.end.y,u)+lift;
 }else{
  const flight=T.MathUtils.clamp((a.age-JUMP_LIFT)/(JUMP_LAND-JUMP_LIFT),0,1);
  // Keep forward momentum through the plant, then brake after touchdown.
  const recovery=a.duration-JUMP_LAND;
  reserveLanding(a,JUMP_LAND/(JUMP_LAND+recovery*.5));
  const brake=Math.max(0,a.age-JUMP_LAND);
  const travel=(a.age-brake*brake/(2*recovery))/(JUMP_LAND+recovery*.5);
  walkPos.copy(a.start).lerp(a.end,travel);
  a.lift=a.jumpRise*4*flight*(1-flight);
  walkPos.y+=a.lift;
  // Release to locomotion after the landing bend if input is still held.
  if(brake>=.08&&headingFromInput()){
   combat.traversal=null;combat.vaultCooldown=.55;changePhase('idle');
   startSinglePose(speedTable[stick.stage==='idle'?speedName:stick.stage].name,false,.15);
   return
  }
 }
 if(u>=1){walkPos.copy(a.end);combat.traversal=null;combat.vaultCooldown=.55;changePhase('idle');startSinglePose('Idle',false,.20)}
}
function releaseBow(){if(combat.phase==='dodge'&&combat.rollBow?.held){const p=combat.rollBow;p.held=false;p.releaseRequested=true;p.level=bowLevelAt(p.age);unlockHitAudio();return}if(!combat.held)return;unlockHitAudio();combat.bowReleaseLevel=bowLevelAt(combat.holdAge);combat.held=false;combat.releaseRequested=true}
function launchVisual(){if(combat.phase==='release')return;const flight=legacy.arrow.clone(true);flight.visible=true;flight.position.copy(combat.aimStart);flight.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1),combat.aimDirection);scene.add(flight);const level=combat.bowReleaseLevel??bowLevelAt(combat.holdAge);const f={mesh:flight,direction:combat.aimDirection.clone(),age:0,travel:0,origin:combat.aimStart.clone(),power:1,level,level3:level===3};if(f.level3){f.coil=decorateArrow3(flight);arrow3Stats.shots++;arrow3Follow=f}combat.flights.push(f);combat.shots++;combat.cameraHoldRemaining=1;legacy.arrow.visible=false;arrowTipGlow.visible=false;hideBowSolar();changePhase('release');startSinglePose('Archery_Shot_3',true,.20)}
function finishCombat(){const released=combat.phase==='release',cameraTurn=released?combat.autoTurn:null;cancelCombat(released);if(cameraTurn)combat.autoTurn=cameraTurn;startSinglePose('Idle',false,.18)}
function finishComboBeat(){
 const stage=combat.comboStage,link={kind:combat.comboKind,stage:stage+1,remaining:swordChainWindow,heading:combat.comboHeading,slashes:swordFX.slashes,hits:swordFX.sweepHits};
 const input=movementInput();finishCombat();
 if(stage<4&&Math.hypot(input.x,input.z)<=dead)comboLink=link;
}
function advanceGroundClock(old,dt,end,stage){return Math.min(old+Math.max(0,dt),end)}

function combatTick(dt,elapsed){
 if(combat.phase==='dodge'&&combat.rollBow?.held)combat.rollBow.age+=elapsed;
 if(combat.guardCarry>0&&combat.phase==='idle')combat.guardCarry=Math.max(0,combat.guardCarry-elapsed);
 if(comboLink){const input=movementInput();comboLink.remaining-=elapsed;if(comboLink.remaining<=0||Math.hypot(input.x,input.z)>dead||combat.phase!=='idle')comboLink=null;}
 const aiming=combat.held&&(combat.phase==='draw'||combat.phase==='hold');
 // Camera retains the original 1.05-second orbit; its clock is independent
 // of the fast character turn and continues smoothly after a quick release.
 if(combat.autoTurn){const a=combat.autoTurn;a.age+=elapsed;const u=T.MathUtils.smoothstep(a.age,0,bowCameraTurnDuration);wyaw=a.from+a.delta*u;if(u>=1)combat.autoTurn=null}
 if(combat.locked&&aiming&&!combat.bodyTurn){const enemyYaw=Math.atan2(walkPos.x-enemyAimPoint.x,walkPos.z-enemyAimPoint.z),delta=angleDelta(enemyYaw,wyaw);if(!combat.autoTurn)wyaw+=T.MathUtils.clamp(delta,-elapsed*2.1,elapsed*2.1);if(combat.headPlan){combat.headPlan.yaw+=angleDelta(enemyYaw+Math.PI,combat.headPlan.yaw)*Math.min(1,elapsed*18);combat.headPlan.manual=false}}
 combat.age+=elapsed;
 if(combat.phase==='stompRecoil')advanceHeroStompRecoil(dt);
 if(combat.phase==='swordCharge'){
  const heldFor=swordPress?.age??(combat.age+CHARGE_START);combat.chargeAmount=heldFor+1e-6>=CHARGE_READY?1:T.MathUtils.clamp((heldFor-CHARGE_START)/(CHARGE_READY-CHARGE_START),0,1);
  const h=combat.chargeHeading,aim=swordAimTarget();if(aim!==null)h.target+=T.MathUtils.clamp(angleDelta(aim,h.target),-elapsed*4.8,elapsed*4.8);
 const goal=h.target;if(combat.age<HEAVY_HOLD){face=h.from+angleDelta(goal,h.from)*T.MathUtils.smoothstep(combat.age,0,HEAVY_HOLD)}else face+=T.MathUtils.clamp(angleDelta(goal,face),-elapsed*7,elapsed*7);
  if(combat.chargeAmount>=1&&!combat.chargeReady){combat.chargeReady=true;playChargeCue()}
 }
 if(combat.phase==='swordCharged'){
  const f=Math.min(dt,combat.chargeFreeze);combat.chargeFreeze=Math.max(0,combat.chargeFreeze-dt);combat.chargeDt=dt-f;
  const old=combat.chargeT;combat.chargeT=Math.min(chargeReleaseClip.duration,old+combat.chargeDt);
  const heading=combat.chargeHeading;
  face=heading.from+angleDelta(heading.target,heading.from)*T.MathUtils.smoothstep(combat.chargeT,0,.16);
  const a=Array.from(heavyRootCurve.evaluate(old+HEAVY_SPLIT)),b=heavyRootCurve.evaluate(combat.chargeT+HEAVY_SPLIT),step=new T.Vector3(b[0]-a[0],0,b[2]-a[2]).multiplyScalar(CHARACTER_SCALE).applyAxisAngle(upAxis,heading.target);
  tryStep(step.x,0);tryStep(0,step.z);
 }
 if(aiming){combat.holdAge+=elapsed;if(bowLevelAt(combat.holdAge)===3&&!combat.bowLevel3Ready){combat.bowLevel3Ready=true;playChargeCue()}}combat.vaultCooldown=Math.max(0,combat.vaultCooldown-elapsed);if(combat.traversal)advanceTraverse(dt);if(combat.phase==='dodge')advanceDodge(dt);
 // One progress curve governs the body and head. No early head lock.
 const turning=combat.phase==='draw'||combat.phase==='hold';
 if(turning&&combat.bodyTurn){const a=combat.bodyTurn;a.age+=elapsed;const u=T.MathUtils.smoothstep(a.age,0,turnDuration);face=a.from+a.delta*u;combat.lookWeight=u;if(combat.headPlan){const h=combat.headPlan;h.yaw=h.fromYaw+h.delta*u;h.pitch=T.MathUtils.lerp(h.fromPitch,h.toPitch,u)}if(u>=1)combat.bodyTurn=null}
 else if(turning)combat.lookWeight=1;
 if(combat.phase==='draw'&&combat.age>=.24&&!combat.bodyTurn&&!combat.bowTransfer)combat.frontReady=true;

 const slow=aiming&&combat.holdAge>=.22;
 const target=slow?.15:1;combat.slow+=(target-combat.slow)*(1-Math.exp(-elapsed*(slow?6.5:15.5)));
 const focusTarget=aiming?1:0;combat.focus+=(focusTarget-combat.focus)*(1-Math.exp(-elapsed*5));
 // Keep the last aiming camera framing through the actual arrow launch and
 // for one full real-time second afterward. The projectile, input, slow motion,
 // impact and combat recovery clocks remain unchanged.
 const pendingRelease=(combat.phase==='draw'||combat.phase==='hold')&&combat.releaseRequested;
 const heldTime=Math.min(elapsed,combat.cameraHoldRemaining);combat.cameraHoldRemaining=Math.max(0,combat.cameraHoldRemaining-elapsed);
 if(aiming)combat.cameraFocus+=(1-combat.cameraFocus)*(1-Math.exp(-elapsed*5));
 else if(!pendingRelease)combat.cameraFocus*=Math.exp(-(elapsed-heldTime)*5);

 focusFX.style.opacity=(combat.focus*.92).toFixed(3);focusFX.style.setProperty('--focus-blur',(1+3.5*combat.focus)+'vmin');
 reticle.hidden=!((combat.phase==='hold'||combat.phase==='draw')&&combat.frontReady);
 if(combat.phase==='draw'||combat.phase==='hold'){
   if(!combat.bodyTurn){const aimYaw=combat.locked?Math.atan2(walkPos.x-enemyAimPoint.x,walkPos.z-enemyAimPoint.z):wyaw;const desired=aimYaw+Math.PI-1.648;const d=angleDelta(desired,face);face+=combat.locked?T.MathUtils.clamp(d,-elapsed*12,elapsed*12):T.MathUtils.clamp(d*(1-Math.exp(-dt*4.6)),-dt*2.7,dt*2.7);} 
 }
 if(combat.phase==='combo'&&groundComboRoot){
   const profile=activeCombo(),ends=profile.ends,root=profile.root;
   const frozen=Math.min(dt,combat.comboFreeze);combat.comboFreeze=Math.max(0,combat.comboFreeze-dt);combat.comboDt=dt-frozen;
   const old=combat.comboT,heading=combat.comboHeading;
   // Each input unlocks exactly one authored section. Buffer rapid taps, or
   // hold the end pose briefly to allow a deliberate next tap; no auto combo.
   if(combat.comboStage<4&&old>=ends[combat.comboStage-1]-1e-6){
     if(combat.comboTaps>combat.comboStage){combat.comboStage++;combat.comboWait=0;if(combat.comboStage===4)captureGroundFinisherFeet()}
     else{finishComboBeat();return}
   }
   const next=advanceGroundClock(old,combat.comboDt,ends[combat.comboStage-1],combat.comboStage);
   combat.comboDt=next-old;
   refreshComboAim(heading,old,next,combat.comboDt);
   const a=Array.from(root.evaluate(old)),b=root.evaluate(next),v=new T.Vector3(b[0]-a[0],0,b[2]-a[2]).multiplyScalar(CHARACTER_SCALE).applyAxisAngle(upAxis,heading?.target??face);
   // Preserve the authored travel, stopping before the characters occupy the same space.
   const towards=enemyAimPoint.clone().sub(walkPos).setY(0),distance=towards.length();if(distance>1e-5&&v.dot(towards)>0){const dir=towards.clone().normalize(),along=v.dot(dir),allowed=Math.max(0,distance-2.10);if(along>allowed)v.addScaledVector(dir,allowed-along)}
   tryStep(v.x,0);tryStep(0,v.z);combat.comboT=next;
   // Modest extra lift on the existing spinning jump, never change the original hip/leg tracks.
   combat.comboFlourish=0;
 }
 if(combat.phase==='draw'&&combat.releaseRequested&&combat.age>.10){actions.get('Bow_Front_DrawHold').setEffectiveTimeScale(2.8)}
 for(let i=combat.flights.length-1;i>=0;i--){const f=combat.flights[i];f.age+=dt*combat.slow;if(f.level3){f.age+=elapsed-dt*combat.slow;if(advanceArrow3Flight(f,elapsed)){if(!f.carried)removeArrow3(f);combat.flights.splice(i,1)}}else if(advanceVisualFlight(f,dt*combat.slow)||f.age>1.1){scene.remove(f.mesh);combat.flights.splice(i,1)}}
 for(let i=combat.hitFX.length-1;i>=0;i--){const f=combat.hitFX[i];f.age+=elapsed;const u=Math.min(1,f.age/(f.heavy?.32:.25));f.flash.scale.setScalar((f.heavy?1.75+u*1.8:.38+u*.65)*CHARACTER_SCALE);f.flash.material.opacity=(f.heavy?.68:.88)*(1-u);if(u>=1){scene.remove(f.flash);f.flash.material.dispose();combat.hitFX.splice(i,1)}}
}

const motionSelect=$('motion');for(const name of clips.keys()){const opt=document.createElement('option');opt.value=opt.textContent=name;motionSelect.appendChild(opt)}motionSelect.value='Idle';
let current=null,shot=false,shotName='',speedName='walk';const speedTable={walk:{name:'Walking',speed:1.85},jog:{name:'Running',speed:3.9},sprint:{name:'RunFast',speed:6.7}};
function switchAnim(name,once=false){if(!actions.has(name)||current===name && shot===once)return false;const a=actions.get(name),old=current&&actions.get(current);const locomotion=/^(Walking|Running|RunFast)$/.test(name)&&/^(Walking|Running|RunFast)$/.test(current||'');const fade=locomotion?.26:.16;if(old&&old!==a)old.fadeOut(fade);a.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(once?T.LoopOnce:T.LoopRepeat,once?1:Infinity);a.clampWhenFinished=once;a.fadeIn(fade).play();current=name;shot=once;shotName=once?name:'';return true}
let finishedPhase=null;
mixer.addEventListener('finished',e=>{if(shot&&e.action===actions.get(shotName)&&current!=='Bow_Front_DrawHold'&&current!=='Sword_Charge_Hold'&&current!=='Sword_Parry')finishedPhase=combat.phase});
function afterPose(){
 if(finishedPhase!==null){const phase=finishedPhase;finishedPhase=null;
  if(phase==='combo'||phase==='release'||phase==='swordCharged'||phase==='stompRecoil')finishCombat();
  else if(phase==='jump'||phase==='vault'){if(combat.traversal){walkPos.copy(combat.traversal.end);combat.traversal=null}combat.vaultCooldown=.55;changePhase('idle');startSinglePose('Idle',false,.20)}
  else{shot=false;shotName='';switchAnim('Idle')}
 }
 if(combat.phase==='draw'&&current==='Bow_Front_DrawHold'&&actions.get(current).time>=frontDrawLength&&!combat.bodyTurn&&!combat.bowTransfer){actions.get(current).setEffectiveTimeScale(1);changePhase('hold');combat.frontReady=true;}
 if(combat.phase==='hold'&&combat.releaseRequested&&combat.frontReady&&legacy.arrow.visible&&!poseTransition)launchVisual();
 if(!reticle.hidden){const distance=combat.locked?combat.aimStart.distanceTo(enemyAimPoint):12;const point=combat.aimStart.clone().addScaledVector(combat.aimDirection,distance).project(cam);reticle.style.left=((point.x*.5+.5)*100)+'%';reticle.style.top=((.5-point.y*.5)*100)+'%'}
}
function previewMotion(name){shot=false;return switchAnim(name,true)}
$('swordTest').onclick=()=>{selectedProp='sword';if(mode!=='hero')modeTo('hero');beginSword()};$('bowTest').onclick=()=>{selectedProp='bow';if(mode!=='hero')modeTo('hero');beginBow();releaseBow()};
$('heavyTest').onclick=()=>beginHeavyCombo();
$('jumpTest').onclick=()=>{if(mode!=='hero')modeTo('hero');beginTraverse()};
$('dodgeTest').onclick=()=>{if(mode!=='hero')modeTo('hero');beginDodge()};
$('motionPlay').onclick=()=>{if(mode!=='hero')modeTo('hero');previewMotion(motionSelect.value)}
for(const b of document.querySelectorAll('[data-speed]'))b.onclick=()=>{speedName=b.dataset.speed;for(const x of document.querySelectorAll('[data-speed]'))x.style.background=x===b?'#997348':'';if(mode!=='hero')modeTo('hero')};
const analogZone=$('analogZone'),analog=$('analog'),knob=$('knob');
const stick={id:null,x:0,z:0,cx:0,cy:0,r:48,time:0,stage:'idle'};
const dead=.12,jogOn=.86,jogOff=.78;
function isJogInput(raw){return raw>=((stick.stage==='jog'||stick.stage==='sprint')?jogOff:jogOn)}
// Standard Bluetooth/USB gamepad via Android WebView's Gamepad API. Touch has
// priority. Nothing changes for players without a connected controller.
const padInput={active:false,x:0,z:0,index:-1,prev:[],armed:false,bowOwned:false};
function movementInput(){if(stick.id!==null)return{x:stick.x,z:stick.z,analog:true};if(padInput.active&&Math.hypot(padInput.x,padInput.z)>dead)return{x:padInput.x,z:padInput.z,analog:true};return{x:(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),z:(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0),analog:false}}
function clearPad(){releaseDodgeHold('gamepad',false);if(swordPress?.id==='gamepad')swordPressEnd('gamepad',false);if(padInput.bowOwned&&combat.rollBow?.held){combat.rollBow=null}if(padInput.bowOwned&&combat.held){cancelCombat(true);shot=false;startSinglePose('Idle',false,.15)}padInput.active=false;padInput.x=padInput.z=0;padInput.prev=[];padInput.armed=false;padInput.bowOwned=false;padInput.index=-1}
function pollGamepad(dt){let p;try{p=Array.from(navigator.getGamepads?.()||[]).find(x=>x&&x.connected!==false&&x.mapping==='standard')}catch(e){return}if(!p){if(padInput.active)clearPad();return}
 const pressed=i=>!!p.buttons?.[i]?.pressed,now=Array.from({length:16},(_,i)=>pressed(i));if(padInput.index!==p.index){clearPad();padInput.index=p.index;padInput.active=true;padInput.prev=now;return}
 const a=p.axes||[],ax=Number.isFinite(a[0])?a[0]:0,az=Number.isFinite(a[1])?-a[1]:0,mag=Math.max(1,Math.hypot(ax,az));padInput.x=ax/mag;padInput.z=az/mag;
 if(!padInput.armed){if(now.every(x=>!x))padInput.armed=true;padInput.prev=now;return}
 const rising=i=>now[i]&&!padInput.prev[i],falling=i=>!now[i]&&padInput.prev[i];
 const rx=Math.abs(a[2]||0)>.14?a[2]:0,ry=Math.abs(a[3]||0)>.14?a[3]:0;if((rx||ry)&&cameraPointers.size===0&&mode==='hero'){combat.autoTurn=null;if(combat.phase==='draw'||combat.phase==='hold'){combat.bodyTurn=null;combat.locked=false;if(combat.headPlan)combat.headPlan.manual=true}wyaw-=rx*dt*2.4;wpitch=T.MathUtils.clamp(wpitch+ry*dt*1.55,-.5,.75)}
 if(arena.result){if(arenaResult.hidden){padInput.prev=now;return}if(rising(0))arenaRestart(arena.mode,arena.difficulty);else if(rising(3)&&arena.result==='defeat')arenaRestart('duel','easy');padInput.prev=now;return}
 if(rising(0))beginTraverse();if(rising(1))beginDodge('gamepad');if(falling(1))releaseDodgeHold('gamepad');if(rising(2))swordPressStart('gamepad');if(falling(2)&&swordPress?.id==='gamepad')swordPressEnd('gamepad',true);
 if(rising(3)&&(combat.phase==='idle'||(combat.phase==='dodge'&&combat.dodge&&!combat.dodge.parry))){selectedProp='bow';beginBow();padInput.bowOwned=combat.held||!!combat.rollBow?.held}if(falling(3)&&padInput.bowOwned){releaseBow();padInput.bowOwned=false}
 if(rising(4))$('zoomIn').onclick();if(rising(5))$('zoomOut').onclick();padInput.prev=now;
}
window.addEventListener('gamepaddisconnected',clearPad);window.addEventListener('blur',clearPad);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPad()});

function clearStick(){stick.id=null;stick.x=stick.z=stick.time=0;stick.stage='idle';stick.cx=stick.cy=0;analog.classList.remove('active');knob.style.transform='translate(-50%,-50%)'}
function setStick(e){const dx=e.clientX-stick.cx,dy=e.clientY-stick.cy,l=Math.hypot(dx,dy),factor=l>stick.r?stick.r/l:1;stick.x=dx*factor/stick.r;stick.z=-dy*factor/stick.r;knob.style.transform='translate(calc(-50% + '+dx*factor+'px),calc(-50% + '+dy*factor+'px))';}
analogZone.addEventListener('pointerdown',e=>{e.preventDefault();if(stick.id!==null)return;stick.id=e.pointerId;stick.cx=e.clientX;stick.cy=e.clientY;stick.r=Math.max(30,Math.min(48,innerHeight*.105));analog.style.left=stick.cx+'px';analog.style.top=stick.cy+'px';analog.classList.add('active');analogZone.setPointerCapture(e.pointerId);setStick(e)});
analogZone.addEventListener('pointermove',e=>{if(e.pointerId===stick.id){e.preventDefault();setStick(e)}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])analogZone.addEventListener(type,e=>{if(e.pointerId===stick.id){e.preventDefault();clearStick()}});
for(const type of ['contextmenu','selectstart','dragstart'])document.addEventListener(type,e=>e.preventDefault(),{capture:true});
document.addEventListener('selectionchange',()=>{const s=window.getSelection();if(s&&!s.isCollapsed)s.removeAllRanges()});
for(const btn of document.querySelectorAll('#actions button,#zoomControls button')){btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);btn.classList.add('pressed');if(btn.id==='bowTest'){selectedProp='bow';if(mode!=='hero')modeTo('hero');beginBow()}else if(btn.id==='swordTest')swordPressStart(e.pointerId);else if(btn.id==='dodgeTest'){if(mode!=='hero')modeTo('hero');beginDodge(e.pointerId)}else btn.onclick?.()});btn.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation()},true);for(const e of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(e,event=>{btn.classList.remove('pressed');if(btn.id==='dodgeTest')releaseDodgeHold(event.pointerId,e==='pointerup');if(btn.id==='swordTest'){swordPressEnd(event.pointerId,e==='pointerup');if(e==='pointerup')unlockHitAudio()}if(btn.id==='bowTest'){if(e==='pointerup')releaseBow();else if(combat.rollBow?.held){combat.rollBow=null}else if(combat.held){cancelCombat();shot=false;switchAnim('Idle')}}})}
window.addEventListener('blur',()=>{if(combat.rollBow?.held)combat.rollBow=null;if(combat.dodge?.held)releaseDodgeHold(combat.dodge.holdId,false);clearStick();if(combat.held){cancelCombat();shot=false;switchAnim('Idle')}});document.addEventListener('visibilitychange',()=>{if(document.hidden){if(combat.rollBow?.held)combat.rollBow=null;if(combat.dodge?.held)releaseDodgeHold(combat.dodge.holdId,false);clearStick();if(combat.held){cancelCombat();shot=false;switchAnim('Idle')}}});
let stairBodyY=spawn.y,stairCameraY=spawn.y;
let mode='hero',yaw=.24,pitch=.71,dist=116,focus=new T.Vector3(0,11,0),walkPos=spawn.clone(),wyaw=0,wpitch=0,keys={},drag=null,face=Math.PI,zoomDistance=4.7;
$('zoomIn').onclick=()=>{zoomDistance=T.MathUtils.clamp(zoomDistance*.62,.62,10)};$('zoomOut').onclick=()=>{zoomDistance=T.MathUtils.clamp(zoomDistance/.62,.62,10)};
function reset(){clearStick();cancelCombat();heroStompHits=0;resetComboCamera();yaw=.24;pitch=.71;dist=116;focus.set(0,11,0);walkPos.copy(spawn);stairBodyY=stairCameraY=spawn.y;wyaw=0;wpitch=0;zoomDistance=4.7;face=Math.PI;avatar.position.copy(walkPos);avatar.rotation.set(0,face,0);shot=false;switchAnim('Idle');resetArena()}
function tryStep(dx,dz){
 if(Math.abs(dx)+Math.abs(dz)<1e-7)return true;
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.14));let moved=false;
 for(let i=0;i<steps;i++){
  const x=walkPos.x,z=walkPos.z,nx=x+dx/steps,nz=z+dz/steps;
  if(Math.abs(nx)>245||Math.abs(nz)>245||!canGroundStep(x,z,nx,nz,HERO_BODY_RADIUS,.82,1.5))return moved;
  if(!heroClearOfEnemy(x,z,nx,nz))return moved;
  walkPos.set(nx,fy(nx,nz),nz);moved=true;
 }
 return true;
}
function modeTo(m){mode=m;reset();$('status').textContent='';}
$('orbit').onclick=()=>modeTo('orbit');$('expand').onclick=()=>{modeTo('orbit');focus.set(0,8,0);dist=520;pitch=1.15;yaw=.1;$('status').textContent='Expansion view • soil and grass on all four sides'};$('walk').onclick=()=>modeTo('hero');$('reset').onclick=reset;
window.addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true});window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});window.addEventListener('blur',()=>keys={});
for(let btn of document.querySelectorAll('[data-key]')){const k=btn.dataset.key;btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);keys[k]=true});for(let event of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(event,()=>keys[k]=false)}
const cameraPointers=new Map();let pinch=null;
function pinchDistance(){const pts=[...cameraPointers.values()];return pts.length>=2?Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y):0}
function clearCameraPointers(){cameraPointers.clear();drag=null;pinch=null}
r.domElement.addEventListener('pointerdown',e=>{e.preventDefault();r.domElement.setPointerCapture(e.pointerId);cameraPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(cameraPointers.size===1){drag={x:e.clientX,y:e.clientY,id:e.pointerId};pinch=null}else if(cameraPointers.size===2){drag=null;pinch={start:Math.max(8,pinchDistance()),zoom:zoomDistance,orbitDist:dist}}});
r.domElement.addEventListener('pointermove',e=>{if(!cameraPointers.has(e.pointerId))return;e.preventDefault();cameraPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
if(pinch&&cameraPointers.size>=2){const ratio=pinch.start/Math.max(8,pinchDistance());if(mode==='orbit')dist=T.MathUtils.clamp(pinch.orbitDist*ratio,28,560);else zoomDistance=T.MathUtils.clamp(pinch.zoom*ratio,.62,10);return}
if(!drag||drag.id!==e.pointerId)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>1.5)combat.autoTurn=null;if((combat.phase==='draw'||combat.phase==='hold')&&Math.abs(dx)+Math.abs(dy)>1.5){combat.bodyTurn=null;combat.locked=false;if(combat.headPlan)combat.headPlan.manual=true;}drag={x:e.clientX,y:e.clientY,id:e.pointerId};if(mode==='orbit'){yaw-=dx*.007;pitch=T.MathUtils.clamp(pitch+dy*.006,.12,1.45)}else{wyaw-=dx*.006;wpitch=T.MathUtils.clamp(wpitch+dy*.005,-.5,.75)}});
for(let event of ['pointerup','pointercancel','lostpointercapture'])r.domElement.addEventListener(event,e=>{if(!cameraPointers.delete(e.pointerId))return;if(cameraPointers.size===1){const [id,p]=cameraPointers.entries().next().value;drag={id,...p};pinch=null}else if(cameraPointers.size===0){drag=null;pinch=null}else pinch={start:Math.max(8,pinchDistance()),zoom:zoomDistance,orbitDist:dist}});
r.domElement.addEventListener('wheel',e=>{e.preventDefault();if(mode==='orbit')dist=T.MathUtils.clamp(dist+e.deltaY*.1,28,560);else zoomDistance=T.MathUtils.clamp(zoomDistance*Math.exp(e.deltaY*.0015),.62,10)},{passive:false});
window.addEventListener('blur',clearCameraPointers);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearCameraPointers()});
window.addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setSize(innerWidth,innerHeight)});
// Directional feet use a distance-driven planted/swing stride while the
// untouched upper-body bow animation continues. No animation switch or lost hold.
// V32: distance-driven synchronized slow bow gait. A full stride = two planted steps.
const bowGait={phase:0,weight:0,dir:new T.Vector3(0,0,-1),moving:false,lastDist:0};
const BOW_GAIT_SPEED=1.15,BOW_GAIT_STEP=.90;
function moveWhileBowHeld(x,z,strength,elapsed){
 const len=Math.max(1,Math.hypot(x,z)),speed=BOW_GAIT_SPEED*strength,dx=(x*Math.cos(wyaw)-z*Math.sin(wyaw))*elapsed*speed/len,dz=(-x*Math.sin(wyaw)-z*Math.cos(wyaw))*elapsed*speed/len;
 const before=walkPos.clone();tryStep(dx,0);tryStep(0,dz);const delta=walkPos.clone().sub(before);delta.y=0;const travelled=delta.length();bowGait.lastDist=travelled;bowGait.moving=travelled>1e-5;
 if(bowGait.moving){const goal=delta.normalize();if(bowGait.weight<.05)bowGait.dir.copy(goal);else bowGait.dir.lerp(goal,1-Math.exp(-elapsed*12)).normalize();bowGait.phase=(bowGait.phase+travelled/(2*BOW_GAIT_STEP))%1}
 bowGait.weight+=((bowGait.moving?1:0)-bowGait.weight)*(1-Math.exp(-elapsed*6.5));
}
function poseBowFeet(){
 if(!(combat.held&&(combat.phase==='hold'||combat.phase==='draw'))||bowGait.weight<.015)return;
 avatar.updateMatrixWorld(true);const front=new T.Vector3(Math.sin(face),0,Math.cos(face)),right=new T.Vector3(-Math.cos(face),0,Math.sin(face));
 for(const foot of skeleton.bones.filter(b=>/Foot$/.test(b.name))){
  const left=/LeftFoot$/.test(foot.name),phase=(bowGait.phase+(left?0:.5))%1,swing=phase>=.5,u=swing?(phase-.5)*2:phase*2,offset=swing?T.MathUtils.lerp(-BOW_GAIT_STEP*.5,BOW_GAIT_STEP*.5,T.MathUtils.smoothstep(u,0,1)):T.MathUtils.lerp(BOW_GAIT_STEP*.5,-BOW_GAIT_STEP*.5,u),lift=swing?.25*Math.sin(Math.PI*u):0;
  const p=foot.getWorldPosition(new T.Vector3()),base=Math.max(.075,Math.min(.19,p.y-fy(p.x,p.z)));p.addScaledVector(bowGait.dir,offset*bowGait.weight);p.y=fy(p.x,p.z)+base+lift*bowGait.weight;
  const world=foot.getWorldQuaternion(new T.Quaternion());reachSwordHand(p,right.clone().multiplyScalar(left?-.18:.18),bowGait.weight,foot,front);foot.quaternion.slerp(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world),bowGait.weight);avatar.updateMatrixWorld(true);
 }
}
function moveMode(dt,elapsed=dt){let {x,z,analog:usingAnalog}=movementInput();
 let analogStrength=1,chosen=speedTable[speedName];if(usingAnalog){
  const raw=Math.hypot(x,z);if(raw<=dead){x=z=0;stick.time=0;stick.stage='idle';analogStrength=0}
  else {x/=raw;z/=raw;
   if(isJogInput(raw)){stick.time=shot?(combat.phase==='jump'?stick.time:0):stick.time+elapsed;stick.stage=stick.time+1e-8>=2?'sprint':'jog';analogStrength=1}
   else {stick.stage='walk';stick.time=0;analogStrength=T.MathUtils.clamp((raw-dead)/(jogOn-dead),.15,1)}
   chosen=speedTable[stick.stage]||speedTable.walk}
 }else{stick.time=0;stick.stage='idle'}
 if(mode==='orbit'){yaw+=x*dt;dist=T.MathUtils.clamp(dist-z*dt*35,28,560);cam.position.set(focus.x+Math.sin(yaw)*Math.cos(pitch)*dist,focus.y+Math.sin(pitch)*dist,focus.z+Math.cos(yaw)*Math.cos(pitch)*dist);cam.lookAt(focus)}else{
 if(combat.held&&(combat.phase==='draw'||combat.phase==='hold')&&!arena.result)moveWhileBowHeld(x,z,analogStrength,elapsed);else{bowGait.weight=0;bowGait.moving=false;}
 if(!shot&&!arena.result){const len=Math.max(1,Math.hypot(x,z)),dx=(x*Math.cos(wyaw)-z*Math.sin(wyaw))*dt*chosen.speed*CHARACTER_SCALE*analogStrength/len,dz=(-x*Math.sin(wyaw)-z*Math.cos(wyaw))*dt*chosen.speed*CHARACTER_SCALE*analogStrength/len;const before=walkPos.clone(),travel=new T.Vector3(dx,0,dz);const dir=travel.lengthSq()>1e-6?travel.clone().normalize():null;
  const vault=combat.vaultCooldown<=0&&dir&&Math.abs(angleDelta(Math.atan2(dir.x,dir.z),face))<.65?findVault(walkPos,dir):null;
  if(vault)beginTraverse(vault);else{tryStep(dx,0);tryStep(0,dz);const moved=walkPos.distanceTo(before)>1e-5;if(moved){const target=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(target-face),Math.cos(target-face));face+=delta*Math.min(1,dt*13);switchAnim(chosen.name)}else switchAnim('Idle');}}
 const locomotion=!shot&&!combat.traversal&&!arena.result&&combat.phase==='idle';
 const stepHeight=walkPos.y;
 // Height-grid stair edges are discrete. Keep physical collision on the
 // real height map, but ease the body and camera through each small riser.
 // Never delay jump, vault, dodge or hit poses.
 if(locomotion&&Math.abs(stepHeight-stairBodyY)<.85){
  stairBodyY=T.MathUtils.clamp(T.MathUtils.lerp(stairBodyY,stepHeight,1-Math.exp(-elapsed*22)),stepHeight-.12,stepHeight+.12);
  stairCameraY=T.MathUtils.clamp(T.MathUtils.lerp(stairCameraY,stepHeight,1-Math.exp(-elapsed*12)),stepHeight-.38,stepHeight+.38);
 }else stairBodyY=stairCameraY=stepHeight;
 avatar.position.copy(walkPos);avatar.position.y=stairBodyY;if(combat.phase==='combo')avatar.position.y+=combat.comboFlourish;avatar.rotation.y=face;shadow.position.set(walkPos.x,fy(walkPos.x,walkPos.z)+.035,walkPos.z);
 updateComboCamera(elapsed);const autoZoomWeight=T.MathUtils.smoothstep(zoomDistance,1.0,3.8);
 const d=zoomDistance*(1-.24*combat.cameraFocus)*(1-comboCamera.zoom*autoZoomWeight),close=1-T.MathUtils.smoothstep(d,.65,4.7),targetY=T.MathUtils.lerp(1.25,1.69,close),pitchFactor=Math.min(1,d/4.7),h=targetY+1.1*pitchFactor+wpitch*3.2*pitchFactor;
 // Subtle right shoulder offset in normal play; retain original close bow framing.
 // The presentation yaw does not modify the analog or aim yaw.
 // Slight extra separation only while the active demon is close, so its tell is not hidden behind Veer.
 const framingTarget=arena.mode==='duel'&&arena.engaged&&!arena.result&&combat.cameraFocus<.001?1-T.MathUtils.smoothstep(readArenaInput().distance,3.2,5.8):0;
 closeDuelFrame+=(framingTarget-closeDuelFrame)*(1-Math.exp(-elapsed*4));
 const meleeFraming=combat.cameraFocus>.001?0:closeDuelFrame;const shoulder=(.10+.38*combat.cameraFocus+.13*meleeFraming)*CHARACTER_SCALE,viewYaw=wyaw+.10+.29*combat.cameraFocus+.12*meleeFraming+comboCamera.right;
 // Let the player rise in frame while keeping nearby ground visible.
 const followY=stairCameraY-(combat.traversal?.lift||0)*.58*pitchFactor;
 cam.position.set(walkPos.x+Math.sin(viewYaw)*d*1.78+Math.cos(wyaw)*shoulder,followY+h*CHARACTER_SCALE-.72*T.MathUtils.smoothstep(Math.abs(comboCamera.right),.10,1.15),walkPos.z+Math.cos(viewYaw)*d*1.78-Math.sin(wyaw)*shoulder);
 const ch=fy(cam.position.x,cam.position.z);cam.position.y=Math.max(cam.position.y,ch+.55);cam.lookAt(walkPos.x+Math.cos(wyaw)*shoulder+Math.sin(comboCamera.heading)*comboCamera.forward,followY+(targetY+wpitch*pitchFactor)*CHARACTER_SCALE+comboCamera.up,walkPos.z-Math.sin(wyaw)*shoulder+Math.cos(comboCamera.heading)*comboCamera.forward);const fov=62-18*combat.cameraFocus;if(Math.abs(cam.fov-fov)>.03){cam.fov=fov;cam.updateProjectionMatrix()}updateArrow3Camera(elapsed);
 }}
const vaultFeet=skeleton.bones.filter(b=>/Foot$|ToeBase$/.test(b.name));
function solveVaultHand(hand,target,weight){
 const fore=hand.parent,arm=fore?.parent;if(!arm||!fore)return Infinity;
 const saved=[arm.quaternion.clone(),fore.quaternion.clone()];
 for(let i=0;i<5;i++)for(const joint of [fore,arm]){
  avatar.updateMatrixWorld(true);
  const p=joint.getWorldPosition(new T.Vector3()),a=hand.getWorldPosition(new T.Vector3()).sub(p),b=target.clone().sub(p);
  if(a.lengthSq()<1e-8||b.lengthSq()<1e-8)continue;
  const q=new T.Quaternion().setFromUnitVectors(a.normalize(),b.normalize()),world=joint.getWorldQuaternion(new T.Quaternion());
  joint.quaternion.copy(joint.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q).multiply(world));
 }
 arm.quaternion.copy(saved[0].slerp(arm.quaternion,weight));fore.quaternion.copy(saved[1].slerp(fore.quaternion,weight));
 avatar.updateMatrixWorld(true);return hand.getWorldPosition(new T.Vector3()).distanceTo(target)
}
function settleVaultPose(elapsed){
 const a=combat.traversal;if(!a?.vault)return;
 const u=a.age/a.duration,v=a.vault;avatar.updateMatrixWorld(true);
 let required=0;for(const bone of vaultFeet){const p=bone.getWorldPosition(new T.Vector3()),floor=fy(p.x,p.z);required=Math.max(required,floor+.035-p.y)}
 // Support the feet over the original mesh; smoothly release clearance after clearing an edge.
 a.clearanceOffset=Math.max(required,a.clearanceOffset*Math.exp(-elapsed*11));avatar.position.y+=a.clearanceOffset;avatar.updateMatrixWorld(true);
 const w=T.MathUtils.smoothstep(u,.06,.17)*(1-T.MathUtils.smoothstep(u,.27,.40));
 if(w>.01){
  // Existing reach pose, with a brief hand placement on the detected top edge.
  const perpendicular=new T.Vector3(-v.direction.z,0,v.direction.x),center=a.start.clone().addScaledVector(v.direction,v.entry+.06);
  const goals=[center.clone().addScaledVector(perpendicular,.32),center.clone().addScaledVector(perpendicular,-.32)];
  for(const g of goals){for(let i=0;i<3&&fy(g.x,g.z)<a.start.y+.60;i++)g.lerp(center,.5);g.y=Math.max(fy(g.x,g.z),a.start.y+.60)+.045}
  const L=leftHand.getWorldPosition(new T.Vector3()),R=rightHand.getWorldPosition(new T.Vector3());
  if(L.distanceTo(goals[0])+R.distanceTo(goals[1])>L.distanceTo(goals[1])+R.distanceTo(goals[0]))goals.reverse();
  const err1=solveVaultHand(leftHand,goals[0],w),err2=solveVaultHand(rightHand,goals[1],w);a.handError=Math.max(err1,err2)
 }
}
// Sword feedback is separate from the rigid weapon mount and the untouched source animation.
const swordFX={trail:[],arcTrail:[],slashes:0,impact:null,shakeAge:99,trailMesh:null,arcMesh:null,ring:null,dust:null,sweepPrev:null,sweepHits:0,areaRatio:2,physicalRadius:0,extendedRadius:0,hitPuff:null,hitAge:99,redBursts:[],redHits:[0,0,0,0],lastSlam:null,verticalWaves:[],waveCount:0,waveHits:0};
const swordTrailGeo=new T.BufferGeometry(),trailPositions=new Float32Array(8*2*3),trailIndices=[];
for(let i=0;i<7;i++){const k=i*2;trailIndices.push(k,k+1,k+2,k+1,k+3,k+2)}
swordTrailGeo.setAttribute('position',new T.BufferAttribute(trailPositions,3));swordTrailGeo.setIndex(trailIndices);swordTrailGeo.setDrawRange(0,0);
swordFX.trailMesh=new T.Mesh(swordTrailGeo,new T.MeshBasicMaterial({color:0x83dcff,transparent:true,opacity:.29,side:T.DoubleSide,depthWrite:false,blending:T.NormalBlending,toneMapped:false}));swordFX.trailMesh.frustumCulled=false;swordFX.trailMesh.visible=false;scene.add(swordFX.trailMesh);
// Extended blue sweep covers twice the horizontal swept sector of the physical blade.
const arcGeo=new T.BufferGeometry(),arcPos=new Float32Array(12*2*3),arcIdx=[];for(let i=0;i<11;i++){const k=i*2;arcIdx.push(k,k+1,k+2,k+1,k+3,k+2)}
arcGeo.setAttribute('position',new T.BufferAttribute(arcPos,3));arcGeo.setIndex(arcIdx);arcGeo.setDrawRange(0,0);
swordFX.arcMesh=new T.Mesh(arcGeo,new T.MeshBasicMaterial({color:0x73c9ed,transparent:true,opacity:.34,side:T.DoubleSide,depthWrite:false,blending:T.NormalBlending,toneMapped:false}));swordFX.arcMesh.frustumCulled=false;swordFX.arcMesh.visible=false;scene.add(swordFX.arcMesh);
// No light ring or luminous impact. Ground slam uses only earth-colored dust.

const dustCanvas=document.createElement('canvas');dustCanvas.width=dustCanvas.height=64;const dc=dustCanvas.getContext('2d'),dg=dc.createRadialGradient(32,32,0,32,32,32);dg.addColorStop(0,'rgba(224,193,143,.85)');dg.addColorStop(.4,'rgba(214,180,133,.55)');dg.addColorStop(1,'rgba(214,180,133,0)');dc.fillStyle=dg;dc.fillRect(0,0,64,64);
const dustTex=new T.CanvasTexture(dustCanvas),dustPos=new Float32Array(36*3),dustGeo=new T.BufferGeometry();dustGeo.setAttribute('position',new T.BufferAttribute(dustPos,3));swordFX.dust=new T.Points(dustGeo,new T.PointsMaterial({map:dustTex,color:0xb4916e,size:1.45,transparent:true,depthWrite:false,opacity:0}));swordFX.dust.frustumCulled=false;swordFX.dust.visible=false;scene.add(swordFX.dust);swordFX.hitPuff=new T.Sprite(new T.SpriteMaterial({map:dustTex,color:0xc3ae92,transparent:true,opacity:0,depthWrite:false}));swordFX.hitPuff.visible=false;scene.add(swordFX.hitPuff);
function activeSwordPivot(){return swordPivot}
function swordOrigin(){return activeSwordPivot().getWorldPosition(new T.Vector3())}
function swordTip(){return swordAsset.scene.localToWorld(new T.Vector3(0,.95,0))}
function rotateSwordWrist(desired,weight,maxAngle=1.48){
 avatar.updateMatrixWorld(true);const origin=swordOrigin(),actual=swordTip().sub(origin).normalize(),turn=new T.Quaternion().setFromUnitVectors(actual,desired.normalize()),arc=actual.angleTo(desired);
 const blend=weight*Math.min(1,maxAngle/Math.max(.0001,arc)),delta=new T.Quaternion().identity().slerp(turn,blend);
 const hand=rightHand,current=hand.getWorldQuaternion(new T.Quaternion()),inv=hand.parent.getWorldQuaternion(new T.Quaternion()).invert();
 hand.quaternion.copy(inv.multiply(delta).multiply(current));avatar.updateMatrixWorld(true);
}
// Small stylized contact droplets, distinct from earthy ground dust.
const redCanvas=document.createElement('canvas');redCanvas.width=redCanvas.height=32;
const rc=redCanvas.getContext('2d');rc.fillStyle='#9f2026';rc.beginPath();rc.ellipse(16,16,5,10,.4,0,Math.PI*2);rc.fill();
const redTex=new T.CanvasTexture(redCanvas);
// A neutral low-detail droplet texture avoids multiplying two dark red colors.
// The actual combo uses fewer, larger, more visible drops, not extra geometry.
const comboBloodCanvas=document.createElement('canvas');comboBloodCanvas.width=comboBloodCanvas.height=16;
const cb=comboBloodCanvas.getContext('2d');cb.fillStyle='#fff';cb.beginPath();cb.ellipse(8,8,3.7,6.5,.4,0,Math.PI*2);cb.fill();
const comboBloodTex=new T.CanvasTexture(comboBloodCanvas);

function emitSwordBlood(point,count,heavy=false,strength=1){
 const positions=new Float32Array(count*3),vel=[];
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(positions,3));
 const material=new T.PointsMaterial({map:redTex,color:0xc83f3b,size:heavy?.24:.16,transparent:true,depthWrite:false,opacity:.9,blending:T.NormalBlending});
 const particles=new T.Points(geo,material);particles.frustumCulled=false;
 for(let i=0;i<count;i++){point.toArray(positions,i*3);const a=i*2.39996;vel.push(new T.Vector3(Math.cos(a),.25+(i%5)*.25,Math.sin(a)).multiplyScalar((heavy?2.35:1.2)*strength))}
 scene.add(particles);swordFX.redBursts.push({particles,positions,vel,age:0,duration:heavy?.64:.39});
}
function swordStatueHit(stage,point){
 const bit=1<<(stage-1);if(swordFX.sweepHits&bit)return;
 swordFX.sweepHits|=bit;if(stage===3&&combat.phase==='combo')for(const w of swordFX.verticalWaves)if(w.serial===combat.comboSerial)w.hit=true;if(!arenaDamage(combat.phase==='airSlam'?'air':stage===3?'slam':stage===2?'slash2':'slash1'))return;combat.swordAreaHits++;swordFX.redHits[stage-1]++;
 emitSwordBlood(point,stage===3?24:8,stage===3);playHitSound();if(arena.mode==='duel'&&combat.phase==='combo'&&stage<3){combat.comboFreeze=Math.max(combat.comboFreeze,.028);swordFX.shakePower=.48;swordFX.shakeAge=0}
}
const waveCanvas=document.createElement('canvas');waveCanvas.width=160;waveCanvas.height=640;
const wc=waveCanvas.getContext('2d');wc.lineCap='round';
function waveStroke(width,color){wc.beginPath();wc.moveTo(100,16);wc.bezierCurveTo(44,140,35,440,104,623);wc.strokeStyle=color;wc.lineWidth=width;wc.stroke()}
waveStroke(48,'rgba(50,161,255,.10)');waveStroke(28,'rgba(95,195,255,.26)');waveStroke(14,'rgba(153,230,255,.64)');waveStroke(5,'rgba(255,255,255,.98)');
const waveTex=new T.CanvasTexture(waveCanvas);waveTex.colorSpace=T.SRGBColorSpace;
const waveGeo=new T.PlaneGeometry(1.65,8.4);
function launchVerticalWave(point){
 const dir=new T.Vector3(Math.sin(combat.comboHeading?.target??face),0,Math.cos(combat.comboHeading?.target??face)),mesh=new T.Mesh(waveGeo,new T.MeshBasicMaterial({map:waveTex,transparent:true,opacity:1,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false}));
 mesh.position.copy(point).addScaledVector(dir,.12);mesh.position.y=point.y+4.14;mesh.rotation.y=Math.atan2(dir.x,dir.z);mesh.renderOrder=5;scene.add(mesh);
 swordFX.verticalWaves.push({mesh,dir,age:0,travel:0,serial:combat.comboSerial,hit:!!(swordFX.sweepHits&4)});swordFX.waveCount++;
}
function updateVerticalWaves(dt){
 for(let i=swordFX.verticalWaves.length-1;i>=0;i--){const w=swordFX.verticalWaves[i],p=w.mesh.position;const old=p.clone(),travel=Math.min(26-w.travel,23*dt);w.age+=dt;w.travel+=travel;p.addScaledVector(w.dir,travel);p.y=fy(p.x,p.z)+4.14;w.mesh.material.opacity=(1-T.MathUtils.smoothstep(w.travel,19,26));w.mesh.scale.x=1+.16*w.travel/26;
  if(!w.hit&&!arena.result){const d=enemyAimPoint.clone().sub(old);d.y=0;const along=d.dot(w.dir),side=d.clone().addScaledVector(w.dir,-along).length();if(along>=-.42&&along<=travel+.65&&side<1.05){w.hit=true;if(arenaDamage('slam')){swordFX.waveHits++;combat.swordAreaHits++;emitSwordBlood(enemyAimPoint.clone(),18,true);playHitSound();if(combat.comboSerial===w.serial)swordFX.sweepHits|=4}}}
  if(w.travel>=26-1e-5){scene.remove(w.mesh);w.mesh.material.dispose();swordFX.verticalWaves.splice(i,1)}
 }
}
function groundSlam(point,power=1){
 combat.comboImpact=true;combat.swordSlams++;swordFX.lastSlam=point.clone();combat.comboFreeze=.075;swordFX.impact={point:point.clone(),age:0,power};swordFX.shakePower=power;swordFX.shakeAge=0;playSwordSound('slam');
 swordFX.dust.visible=true;swordFX.dust.material.opacity=.85;
 if(combat.phase==='combo'&&combat.comboStage===3)launchVerticalWave(point);
}
function reachSwordHand(targetHand,right,reachWeight,hand=rightHand,forwardPole=null,rig=avatar){
  const arm=hand.parent.parent,elbow=hand.parent,base=arm.getWorldPosition(new T.Vector3());
  const upper=elbow.getWorldPosition(new T.Vector3()).distanceTo(base),lower=hand.getWorldPosition(new T.Vector3()).distanceTo(elbow.getWorldPosition(new T.Vector3()));
  const direction=targetHand.clone().sub(base),length=T.MathUtils.clamp(direction.length(),Math.abs(upper-lower)+.03,(upper+lower)*.96);direction.normalize();
  targetHand.copy(base).addScaledVector(direction,length);
  const pole=right.clone().addScaledVector(upAxis,-.12);if(forwardPole)pole.addScaledVector(forwardPole,1.15);pole.addScaledVector(direction,-pole.dot(direction)).normalize();
  const a=(upper*upper-lower*lower+length*length)/(2*length),height=Math.sqrt(Math.max(0,upper*upper-a*a));
  const targetElbow=base.clone().addScaledVector(direction,a).addScaledVector(pole,height);
  const orient=(joint,child,target)=>{const origin=joint.getWorldPosition(new T.Vector3()),from=child.getWorldPosition(new T.Vector3()).sub(origin).normalize(),to=target.clone().sub(origin).normalize(),q=new T.Quaternion().setFromUnitVectors(from,to),world=joint.getWorldQuaternion(new T.Quaternion());joint.quaternion.copy(joint.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q).multiply(world));rig.updateMatrixWorld(true)};
  const armRest=arm.quaternion.clone(),elbowRest=elbow.quaternion.clone();
  orient(arm,elbow,targetElbow);orient(elbow,hand,targetHand);
  arm.quaternion.copy(armRest.slerp(arm.quaternion,reachWeight));elbow.quaternion.copy(elbowRest.slerp(elbow.quaternion,reachWeight));rig.updateMatrixWorld(true);
}
// Contact uses the actual imported blade, and a short earth impact at the
// real landing point. Never the invisible old procedural sword arc.
function airStrikeContact(a,origin,tip){
 if(a.enemyHit||arena.result||!readArenaInput().lineOpen)return;
 const v=tip.clone().sub(origin),len=v.length();if(len<.001)return;
 const ray=arrow3SurfaceHit(origin,v.clone().normalize(),len+.18);
 const floor=fy(enemyAimPoint.x,enemyAimPoint.z);
 if(ray&&ray.point.y>=floor+.13&&ray.point.y<=enemyLookPoint.y+.10){a.enemyHit=true;combat.airContactPoint=ray.point.toArray();swordStatueHit(3,ray.point);playEnemyImpact(1.15)}
}
function guideAirSlam(){
 const a=combat.traversal;if(!a?.airSlam||swordAsset.scene.parent!==swordPivot)return;
 const t=a.age;
 // donor hips are normalized to foot clearance; only align planted feet at landing.
 avatar.updateMatrixWorld(true);
 if(t>=AIR_SLAM_LAND-.001){let min=Infinity;for(const b of vaultFeet){const p=b.getWorldPosition(new T.Vector3());min=Math.min(min,p.y-fy(p.x,p.z))}if(Number.isFinite(min)){avatar.position.y+=.035-min;avatar.updateMatrixWorld(true)}}
 let o=swordOrigin(),tip=swordTip(),floor=fy(tip.x,tip.z);
 // Small pitch correction accommodates the approved longer sword, without
 // moving the hands or grafting an old pose onto the new animation.
 const weight=T.MathUtils.smoothstep(t,AIR_SLAM_LAND-.13,AIR_SLAM_LAND-.035)*(1-T.MathUtils.smoothstep(t,AIR_SLAM_LAND+.34,AIR_SLAM_LAND+.55));
 if(weight>0&&tip.y>floor+.035){const d=tip.clone().sub(o),len=d.length(),y=T.MathUtils.clamp((floor+.035-o.y)/len,-.99,.99);d.y=0;if(d.lengthSq()>.001){d.normalize().multiplyScalar(Math.sqrt(1-y*y));d.y=y;rotateSwordWrist(d,weight,.50);tip=swordTip();floor=fy(tip.x,tip.z)}}
 if(tip.y<floor+.035){const d=tip.clone().sub(o),len=d.length(),y=T.MathUtils.clamp((floor+.035-o.y)/len,-.99,.99);d.y=0;if(d.lengthSq()>.001){d.normalize().multiplyScalar(Math.sqrt(1-y*y));d.y=y;rotateSwordWrist(d,1,Math.PI);tip=swordTip();floor=fy(tip.x,tip.z)}}
 if(t>=.12&&!a.whoosh){a.whoosh=true;playSwordSound('slash')}
 if(combat.airDt>1e-8&&t>.12&&t<=AIR_SLAM_LAND+.04&&!a.enemyHit){
  if(a.prevBlade){const old=a.prevBlade;for(const u of [.33,.67,1]){if(a.enemyHit)break;airStrikeContact(a,old.o.clone().lerp(o,u),old.tip.clone().lerp(tip,u))}}else airStrikeContact(a,o,tip);
  a.prevBlade={o:o.clone(),tip:tip.clone()}
 }
 if(t>=AIR_SLAM_LAND-1e-6&&!a.hit){
  a.hit=true;const p=tip.clone();p.y=floor;combat.airImpactPoint=p.toArray();
  // Landing dust/debris is visible on the floor, and its small contact area
  // can touch the enemy only if its real mesh is beside the ground strike.
  if(!a.enemyHit&&!arena.result&&readArenaInput().lineOpen){
   const delta=enemyAimPoint.clone().sub(p).setY(0),distance=delta.length();
   if(distance<=1.65&&distance>.01){const dir=delta.normalize(),hip=enemyBones.find(b=>/Hips$/.test(b.name))?.getWorldPosition(new T.Vector3()),start=p.clone().addScaledVector(dir,-.36);start.y=(hip?.y??floor+2)+.4;
    const h=arrow3SurfaceHit(start,dir,distance+.75);if(h&&h.point.y>=floor+.2){a.enemyHit=true;combat.airContactPoint=h.point.toArray();swordStatueHit(3,h.point)}}
  }
  groundSlam(p,1.27);emitHeavyDirt(p,.80);playEnemyImpact(1.40);a.freeze=.06;
 }
 if(t>.10&&t<AIR_SLAM_LAND+.025&&!a.hit&&combat.airDt>1e-8){
  swordFX.trail.push([o.clone().lerp(tip,.65),tip.clone()]);if(swordFX.trail.length>8)swordFX.trail.shift();const n=swordFX.trail.length;
  for(let i=0;i<n;i++){const [a,b]=swordFX.trail[i];a.clone().lerp(b,.80*(1-i/Math.max(1,n-1))).toArray(trailPositions,i*6);b.toArray(trailPositions,i*6+3)}
  swordTrailGeo.attributes.position.needsUpdate=true;swordTrailGeo.setDrawRange(0,Math.max(0,(n-1)*6));swordFX.trailMesh.material=heavyTrailMaterial;swordFX.trailMesh.visible=n>1;
 }else if(a.hit||t>=AIR_SLAM_LAND+.025){swordFX.trail.length=0;swordFX.trailMesh.visible=false}
 swordFX.arcMesh.visible=false;
}
// Tapered translucent blade/sweep ribbons: the broad hit arc is not a solid disk.
const ordinaryTrailMaterial=swordFX.trailMesh.material,ordinaryArcMaterial=swordFX.arcMesh.material;
function ribbonUV(geo,n){const uv=new Float32Array(n*4);for(let i=0;i<n;i++){uv[i*4]=0;uv[i*4+1]=i/(n-1);uv[i*4+2]=1;uv[i*4+3]=i/(n-1)}geo.setAttribute('uv',new T.BufferAttribute(uv,2))}
ribbonUV(swordTrailGeo,8);ribbonUV(arcGeo,12);
function chargeRibbon(outer){
 return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.NormalBlending,toneMapped:false,uniforms:{outer:{value:outer?1:0},count:{value:1}},vertexShader:`varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 vUV;uniform float outer,count;void main(){
 float u=vUV.x,v=clamp(vUV.y/max(count,.01),0.,1.);float taper=smoothstep(0.,.48,v);
 float feather=smoothstep(0.,.12,u)*(1.-smoothstep(.57,1.,u));
 float core=exp(-pow((u-.23)*8.,2.));
 float alpha=taper*mix(.72*feather,.20*feather+.42*core,outer);
 vec3 color=mix(vec3(.68,.87,1.),vec3(.98,.995,1.),core);
 if(alpha<.006)discard;gl_FragColor=vec4(color,alpha);}`});
}
const chargeTrailMaterial=chargeRibbon(false),chargeArcMaterial=chargeRibbon(true);
// Charge particles and glow belong only to the weapon, never the ground.
const chargeMats=[];swordAsset.scene.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.emissive&&!chargeMats.some(x=>x.m===m))chargeMats.push({m,color:m.emissive.clone(),intensity:m.emissiveIntensity})});
const chargeWhiteCanvas=document.createElement('canvas');chargeWhiteCanvas.width=chargeWhiteCanvas.height=64;
const cw=chargeWhiteCanvas.getContext('2d'),cr=cw.createRadialGradient(32,32,0,32,32,32);cr.addColorStop(0,'rgba(255,255,255,1)');cr.addColorStop(.25,'rgba(235,247,255,.92)');cr.addColorStop(.62,'rgba(180,221,255,.35)');cr.addColorStop(1,'rgba(180,221,255,0)');cw.fillStyle=cr;cw.fillRect(0,0,64,64);
const chargeWhiteTex=new T.CanvasTexture(chargeWhiteCanvas);chargeWhiteTex.colorSpace=T.SRGBColorSpace;
const chargeSparkPos=new Float32Array(18*3),chargeSparkGeo=new T.BufferGeometry();chargeSparkGeo.setAttribute('position',new T.BufferAttribute(chargeSparkPos,3));
const chargeSparks=new T.Points(chargeSparkGeo,new T.PointsMaterial({map:chargeWhiteTex,color:0xd9f2ff,size:.12,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));chargeSparks.visible=false;chargeSparks.frustumCulled=false;scene.add(chargeSparks);
const chargeAura=new T.Group();scene.add(chargeAura);chargeAura.visible=false;
for(const [radius,color,opacity] of [[.039,0xffffff,.90],[.115,0xc4e7ff,.34],[.19,0x9dd6ff,.11]]){
 const mesh=new T.Mesh(new T.CylinderGeometry(radius*.18,radius,1,8,1,true),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide}));mesh.userData.baseOpacity=opacity;chargeAura.add(mesh)
}
function playChargeCue(){if(!hitAudio||hitAudio.state!=='running')return;try{const osc=hitAudio.createOscillator(),gain=hitAudio.createGain(),t=hitAudio.currentTime;osc.type='sine';osc.frequency.setValueAtTime(380,t);osc.frequency.exponentialRampToValueAtTime(790,t+.13);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.12,t+.045);gain.gain.exponentialRampToValueAtTime(.0001,t+.21);osc.connect(gain);gain.connect(hitAudio.destination);osc.start(t);osc.stop(t+.22)}catch(_){}}
function updateChargeVisual(){
 const charging=combat.phase==='swordCharge',striking=combat.phase==='swordCharged',power=charging?combat.chargeAmount:striking?combat.chargeStrikePower*(1-T.MathUtils.smoothstep(combat.chargeT,HEAVY_IMPACT,HEAVY_IMPACT+.24)):0;
 chargeMats.forEach(x=>{x.m.emissive.copy(x.color).lerp(new T.Color(0xe1f4ff),power*.88);x.m.emissiveIntensity=T.MathUtils.lerp(x.intensity,1.9,power)});
 const lit=power>.04;chargeSparks.visible=lit;chargeAura.visible=lit;
 chargeSparks.material.opacity=.68*power;chargeSparks.material.size=.035+.065*power;
 if(lit){
  const origin=swordOrigin(),tip=swordTip(),axis=tip.clone().sub(origin),side=new T.Vector3().crossVectors(axis,upAxis).normalize();if(side.lengthSq()<.05)side.set(1,0,0);const other=new T.Vector3().crossVectors(axis,side).normalize(),time=combat.age;
  const bladeStart=origin.clone().lerp(tip,.18),bladeEnd=bladeStart.clone().lerp(tip,.22+.78*power);
  chargeAura.position.copy(bladeStart).lerp(bladeEnd,.5);chargeAura.quaternion.setFromUnitVectors(upAxis,bladeEnd.clone().sub(bladeStart).normalize());chargeAura.scale.set(.50+.50*power,bladeStart.distanceTo(bladeEnd),.50+.50*power);
  for(const mesh of chargeAura.children)mesh.material.opacity=mesh.userData.baseOpacity*power;
  for(let i=0;i<18;i++){const u=(i/18+time*.48)%1,k=i*2.39996+time*5;bladeStart.clone().lerp(bladeEnd,u).addScaledVector(side,Math.sin(k)*(.04+.16*power)).addScaledVector(other,Math.cos(k)*(.04+.16*power)).toArray(chargeSparkPos,i*3)}chargeSparkGeo.attributes.position.needsUpdate=true;
 }
}
function captureGroundFinisherFeet(){
 avatar.updateMatrixWorld(true);combat.groundFinisherFeet=skeleton.bones.filter(b=>/Foot$/.test(b.name)).map(b=>({bone:b,point:b.getWorldPosition(new T.Vector3()),q:b.getWorldQuaternion(new T.Quaternion())}));
}
function groundFinisherPose(){/* Authored imported feet retain their original motion; no old slam IK. */}
function groundChargePose(){
 if(combat.phase!=='swordCharge'&&combat.phase!=='swordCharged')return;
 avatar.updateMatrixWorld(true);let clearance=Infinity;
 for(const b of vaultFeet){const p=b.getWorldPosition(new T.Vector3());clearance=Math.min(clearance,p.y-fy(p.x,p.z))}
 if(Number.isFinite(clearance)){avatar.position.y+=.035-clearance;avatar.updateMatrixWorld(true)}
}
// Forward-moving white energy blade and dirt burst, independent of the normal tap combo.
const heavyWaves=[],heavyDebris=[],heavyContacts=[];
const heavyTrailMaterial=new T.MeshBasicMaterial({color:0xf5faff,transparent:true,opacity:.34,side:T.DoubleSide,depthWrite:false,toneMapped:false});
const heavyWaveCanvas=document.createElement('canvas');heavyWaveCanvas.width=128;heavyWaveCanvas.height=512;
const hwc=heavyWaveCanvas.getContext('2d');hwc.lineCap='round';
function heavyWaveLine(width,opacity){hwc.beginPath();hwc.moveTo(82,10);hwc.bezierCurveTo(37,110,25,355,81,501);hwc.strokeStyle='rgba(255,255,255,'+opacity+')';hwc.lineWidth=width;hwc.stroke()}
heavyWaveLine(40,.08);heavyWaveLine(23,.23);heavyWaveLine(11,.66);heavyWaveLine(4,.98);
const heavyWaveTex=new T.CanvasTexture(heavyWaveCanvas);heavyWaveTex.colorSpace=T.SRGBColorSpace;
const heavyWaveGeo=new T.PlaneGeometry(1.50,4.60);
function emitHeavyDirt(point,power){
 const n=36,positions=new Float32Array(n*3),vel=[];
 for(let i=0;i<n;i++){const a=i*2.399963,r=.8+i%7*.36;positions.set([point.x,point.y+.08,point.z],i*3);vel.push(new T.Vector3(Math.cos(a)*r,1.7+i%6*.40,Math.sin(a)*r).multiplyScalar(.8+.4*power))}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));const m=new T.PointsMaterial({color:0x967352,size:.13+.07*power,transparent:true,opacity:.96,depthWrite:false,toneMapped:false});const mesh=new T.Points(g,m);mesh.frustumCulled=false;scene.add(mesh);heavyDebris.push({mesh,vel,positions,age:0});
 importedDust(point);
}
function heavyWaveHit(w,from,to){
 if(w.hit||arena.result||!readArenaInput().lineOpen)return;
 const segment=to.clone().sub(from),travel=segment.dot(w.dir),side=new T.Vector3(-w.dir.z,0,w.dir.x),d=enemyAimPoint.clone().sub(from).setY(0),along=d.dot(w.dir),lateral=d.dot(side);
 if(along<-.9||along>travel+.95||Math.abs(lateral)>1.55)return;
 const hip=enemyBones.find(b=>/Hips$/.test(b.name))?.getWorldPosition(new T.Vector3()),baseY=hip?.y??fy(enemyAimPoint.x,enemyAimPoint.z)+2;
 let chosen=null;
 for(const y of [baseY+.42,baseY+.72,enemyAimPoint.y-.16])for(const offset of [-.55,0,.55]){
  const origin=from.clone().addScaledVector(w.dir,-.28).addScaledVector(side,offset);origin.y=y;
  const h=arrow3SurfaceHit(origin,w.dir,Math.max(.3,travel+.56));if(h&&h.point.y>=baseY+.22&&h.point.y<=enemyLookPoint.y+.08&&(!chosen||h.distance<chosen.distance))chosen=h;
 }
 if(!chosen)return;
 w.hit=true;if(!arenaDamage('charge',w.power))return;
 combat.chargeHits++;combat.swordAreaHits++;combat.chargeContactStops++;
 heavyContacts.push({serial:w.serial,point:chosen.point.toArray(),time:combat.chargeT,travel:w.travel});
 emitSwordBlood(chosen.point,34,true,.88);importedDust(chosen.point);playHitSound();playEnemyImpact(1.65);swordFX.shakePower=1.5;swordFX.shakeAge=0;
}
function launchHeavyWave(p,power){
 const dir=new T.Vector3(Math.sin(combat.chargeHeading.target),0,Math.cos(combat.chargeHeading.target)),mesh=new T.Mesh(heavyWaveGeo,new T.MeshBasicMaterial({map:heavyWaveTex,transparent:true,opacity:.83,depthWrite:false,side:T.DoubleSide,blending:T.NormalBlending,toneMapped:false}));
 const ground=fy(p.x,p.z);mesh.position.copy(p).addScaledVector(dir,.08);mesh.position.y=ground+2.32;mesh.rotation.y=Math.atan2(dir.x,dir.z);scene.add(mesh);
 const w={mesh,dir,age:0,travel:0,range:8+4*power,power,serial:combat.heavySerial,hit:false};heavyWaves.push(w);swordFX.waveCount++;
 // The ground impact can touch an enemy already in the physical sword's path.
 const start=walkPos.clone().addScaledVector(dir,.30);start.y=ground;
 heavyWaveHit(w,start,p.clone().addScaledVector(dir,.30));
}
function updateHeavyEffects(dt){
 for(let i=heavyWaves.length-1;i>=0;i--){const w=heavyWaves[i],old=w.mesh.position.clone(),step=Math.min(w.range-w.travel,16.5*dt),next=old.clone().addScaledVector(w.dir,step),floor=fy(next.x,next.z);
  if(Math.abs(floor-fy(old.x,old.z))>.65)w.travel=w.range;
  else {w.travel+=step;w.age+=dt;next.y=floor+2.32;w.mesh.position.copy(next);heavyWaveHit(w,old,next);w.mesh.material.opacity=.83*(1-T.MathUtils.smoothstep(w.travel,w.range*.72,w.range))}
  if(w.travel>=w.range-1e-5){scene.remove(w.mesh);w.mesh.material.dispose();heavyWaves.splice(i,1)}
 }
 for(let i=heavyDebris.length-1;i>=0;i--){const e=heavyDebris[i];e.age+=dt;for(let j=0;j<e.vel.length;j++){const k=j*3,v=e.vel[j];v.y-=dt*7.8;e.positions[k]+=v.x*dt;e.positions[k+1]+=v.y*dt;e.positions[k+2]+=v.z*dt;const floor=fy(e.positions[k],e.positions[k+2]);if(e.positions[k+1]<floor+.035){e.positions[k+1]=floor+.035;v.y=Math.max(0,-v.y*.14);v.x*=.75;v.z*=.75}}e.mesh.geometry.attributes.position.needsUpdate=true;e.mesh.material.opacity=.96*(1-T.MathUtils.smoothstep(e.age,.30,.82));if(e.age>=.82){scene.remove(e.mesh);e.mesh.geometry.dispose();e.mesh.material.dispose();heavyDebris.splice(i,1)}}
}
function clearHeavyEffects(){for(const w of heavyWaves){scene.remove(w.mesh);w.mesh.material.dispose()}heavyWaves.length=0;for(const e of heavyDebris){scene.remove(e.mesh);e.mesh.geometry.dispose();e.mesh.material.dispose()}heavyDebris.length=0;heavyContacts.length=0}
function guideChargedSword(){
 if(swordAsset.scene.parent!==swordPivot)return;
 const holding=combat.phase==='swordCharge',t=holding?combat.age:combat.chargeT,power=holding?combat.chargeAmount:combat.chargeStrikePower;
 avatar.updateMatrixWorld(true);
 // Authored right-hand pose & rigid grip, only protect the blade from clipping through the floor.
 let origin=swordOrigin(),tip=swordTip(),floor=fy(tip.x,tip.z);
 // The source mannequin's sword is shorter than Veer's. Ease the authored
 // wrist to actual floor contact at the impact, without moving the grip.
 if(!holding){const w=T.MathUtils.smoothstep(t,.30,.43)*(1-T.MathUtils.smoothstep(t,.88,1.16)),delta=tip.clone().sub(origin),len=delta.length();if(w>0&&tip.y>floor+.04&&len>.001){const y=T.MathUtils.clamp((floor+.04-origin.y)/len,-.99,.99);delta.y=0;if(delta.lengthSq()>.0001){delta.normalize().multiplyScalar(Math.sqrt(1-y*y));delta.y=y;rotateSwordWrist(delta,w,.42);tip=swordTip();origin=swordOrigin();floor=fy(tip.x,tip.z)}}}
 if(tip.y<floor+.035){const d=tip.clone().sub(origin),n=d.length(),y=T.MathUtils.clamp((floor+.035-origin.y)/n,-.99,.99);d.y=0;if(d.lengthSq()>.0001){d.normalize().multiplyScalar(Math.sqrt(1-y*y));d.y=y;rotateSwordWrist(d,1,Math.PI);tip=swordTip();origin=swordOrigin()}}
 if(holding){swordFX.trailMesh.visible=swordFX.arcMesh.visible=false;return}
 if(t>=.11&&!combat.chargeWhoosh){combat.chargeWhoosh=true;playSwordSound('slash')}
 if(t>=.10&&t<=HEAVY_IMPACT+.10&&combat.chargeDt>1e-7){swordFX.trail.push([origin.clone().lerp(tip,.68),tip.clone()]);if(swordFX.trail.length>8)swordFX.trail.shift();
 const n=swordFX.trail.length;for(let i=0;i<n;i++){const a=swordFX.trail[i];a[0].clone().lerp(a[1],.82*(1-i/Math.max(n-1,1))).toArray(trailPositions,i*6);a[1].toArray(trailPositions,i*6+3)}
 swordTrailGeo.attributes.position.needsUpdate=true;swordTrailGeo.setDrawRange(0,Math.max(0,(n-1)*6));swordFX.trailMesh.material=heavyTrailMaterial;swordFX.trailMesh.visible=n>1;
 }else if(t>HEAVY_IMPACT+.10){swordFX.trail.length=0;swordFX.trailMesh.visible=false}
 swordFX.arcMesh.visible=false;
 if(t>=HEAVY_IMPACT&&!combat.chargeHit){
  combat.chargeHit=true;combat.chargeSlams++;combat.chargeFreeze=Math.max(combat.chargeFreeze,.045+.03*power);
  const p=tip.clone();p.y=fy(p.x,p.z);combat.heavyImpactPoint=p.toArray();
  groundSlam(p,1.20+.44*power);playEnemyImpact(1.45);emitHeavyDirt(p,power);launchHeavyWave(p,power);
 }
}

// V36 imported combo: four independent contact beats with double visible reach.
// Bow, charge, aerial slam and dodge remain independent.
const IMPORTED_REACH=1.6,importedTrailHistory=[],importedDustBursts=[],importedImpactLog=[];let importedTrailSerial=-1;
const importedTrailGeo=new T.BufferGeometry(),importedTrailP=new Float32Array(32*3),importedTrailUV=new Float32Array(32*2),importedTrailIndex=[];
for(let i=0;i<15;i++){const k=i*2;importedTrailIndex.push(k,k+1,k+2,k+1,k+3,k+2)}
importedTrailGeo.setAttribute('position',new T.BufferAttribute(importedTrailP,3).setUsage(T.DynamicDrawUsage));importedTrailGeo.setAttribute('uv',new T.BufferAttribute(importedTrailUV,2).setUsage(T.DynamicDrawUsage));importedTrailGeo.setIndex(importedTrailIndex);importedTrailGeo.setDrawRange(0,0);
const importedTrailMat=new T.ShaderMaterial({uniforms:{fade:{value:0}},vertexShader:'varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 vUV;uniform float fade;void main(){float along=pow(sin(3.14159*clamp(vUV.x,0.,1.)),.55);float across=smoothstep(0.,.18,vUV.y)*(1.-smoothstep(.70,1.,vUV.y));float core=pow(across,1.7);gl_FragColor=vec4(mix(vec3(.78,.86,.94),vec3(1.),core),(.48*across+.33*core)*along*fade*.50);}`,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.NormalBlending,toneMapped:false});
const importedTrailMesh=new T.Mesh(importedTrailGeo,importedTrailMat);importedTrailMesh.frustumCulled=false;importedTrailMesh.visible=false;scene.add(importedTrailMesh);
function clearImportedTrail(){importedTrailMesh.visible=false;importedTrailHistory.length=0}
function importedTrail(t,origin,tip){
 if(importedTrailSerial!==combat.comboSerial){clearImportedTrail();importedTrailSerial=combat.comboSerial}
 importedTrailHistory.push({t,origin:origin.clone(),tip:tip.clone()});while(importedTrailHistory.length&&importedTrailHistory[0].t<t-.135)importedTrailHistory.shift();
 const marks=combat.comboKind==='heavy'?heavyComboMarks.map(h=>h.time):[.25,.735,1.25,1.5666667],near=marks.find(h=>t>=h-.13&&t<h+.17);
 if(near===undefined||importedTrailHistory.length<2){importedTrailMesh.visible=false;return}
 const rows=importedTrailHistory,first=rows[0].t,last=rows.at(-1).t,n=16;
 for(let j=0;j<n;j++){const u=j/(n-1),tt=T.MathUtils.lerp(first,last,u);let i=0;while(i<rows.length-2&&tt>rows[i+1].t)i++;const A=rows[i],B=rows[i+1],f=T.MathUtils.clamp((tt-A.t)/Math.max(.0001,B.t-A.t),0,1),o=A.origin.clone().lerp(B.origin,f),v=A.tip.clone().lerp(B.tip,f).sub(o),center=o.clone().addScaledVector(v,.92),w=.24*Math.pow(Math.sin(Math.PI*u),.55)+.012;
 const outer=IMPORTED_REACH*(1.0+.08*Math.sin(Math.PI*u)),inner=.92-w,thickness=(2.0*(1.0+.08*Math.sin(Math.PI*u))-inner)*.50*(.22+.78*Math.sin(Math.PI*u));o.clone().addScaledVector(v,outer-thickness).toArray(importedTrailP,j*6);o.clone().addScaledVector(v,outer).toArray(importedTrailP,j*6+3);importedTrailUV.set([u,0,u,1],j*4);
 }
 importedTrailGeo.attributes.position.needsUpdate=importedTrailGeo.attributes.uv.needsUpdate=true;importedTrailGeo.setDrawRange(0,90);importedTrailMat.uniforms.fade.value=1-T.MathUtils.smoothstep(t,near+.04,near+.17);importedTrailMesh.visible=true
}
function importedDust(point,combo=false){
 const list=[],material=new T.SpriteMaterial({map:dustTex,color:0xb59b7e,transparent:true,opacity:0,depthWrite:false,toneMapped:false});for(let k=0;k<(combo?10:16);k++){const a=k*2.399963,o=new T.Sprite(material);o.position.copy(point);scene.add(o);list.push({o,a,k})}
 importedDustBursts.push({point:point.clone(),list,age:0,combo,material});
}
function updateImportedDust(dt){
 for(let i=importedDustBursts.length-1;i>=0;i--){const burst=importedDustBursts[i];burst.age+=dt;const age=burst.age,u=age/.54;
 for(const {o,a,k} of burst.list){o.position.copy(burst.point).add(new T.Vector3(Math.cos(a)*(.07+(k%4)*.11+age*.85),.10+age*.44,Math.sin(a)*(.07+(k%4)*.11+age*.85)));if(k<4)o.position.y=fy(burst.point.x,burst.point.z)+.22+age*.67;o.material.opacity=(burst.combo?.76:.64)*Math.min(age/.055,1)*Math.max(0,1-u);o.scale.setScalar((.45+age*1.9)*(burst.combo?1.45:1))}
 if(u>=1){for(const {o} of burst.list)scene.remove(o);burst.material.dispose();importedDustBursts.splice(i,1)}}
}
function importedHit(stage,point){const bit=1<<(stage-1);if(swordFX.sweepHits&bit)return false;swordFX.sweepHits|=bit;const isHeavy=combat.comboKind==='heavy',kind=isHeavy?'heavyCombo'+stage:stage===4?'slam':stage===3?'slash2':stage===2?'slash2':'slash1';if(!arenaDamage(kind))return false;combat.swordAreaHits++;swordFX.redHits[stage-1]++;emitSwordBlood(point,stage===4?50:36,stage===4||isHeavy,isHeavy?1:.80);const burst=swordFX.redBursts.at(-1);if(burst){burst.particles.material.map=comboBloodTex;burst.particles.material.size=stage===4||isHeavy?.32:.28;burst.particles.material.color.setHex(0xab242b);burst.particles.material.needsUpdate=true;const view=cam.position.clone().sub(point).normalize();for(let i=0;i<burst.vel.length;i++)burst.vel[i].multiplyScalar(1.45).addScaledVector(view,.74)}importedDust(point,true);playHitSound();playEnemyImpact(isHeavy?1.55:stage===4?1.50:1.15);swordFX.shakePower=isHeavy?1.2:stage===4?1.0:.70;swordFX.shakeAge=0;combat.comboFreeze=Math.max(combat.comboFreeze,stage===4?.045:.025);
 importedImpactLog.push({kind:combat.comboKind,stage,t:combat.comboT,point:point.toArray(),hip:enemyBones.find(b=>/Hips$/.test(b.name))?.getWorldPosition(new T.Vector3()).y??0,dist:readArenaInput().distance});return true}
function importedTorsoHit(origin,tip){
 const input=readArenaInput();if(!input.lineOpen||input.distance>8.5||arena.result)return null;
 const hip=enemyBones.find(b=>/Hips$/.test(b.name))?.getWorldPosition(new T.Vector3())||enemyAimPoint.clone().add(new T.Vector3(0,-1,0)),delta=tip.clone().sub(origin),len=delta.length();if(len<.001)return null;
 function valid(h){return h&&h.point.y>=hip.y+.24&&h.point.y<=enemyLookPoint.y+.07&&Math.hypot(h.point.x-enemyAimPoint.x,h.point.z-enemyAimPoint.z)<1.05}
 // This box fully contains every acceptable torso contact. A segment that
 // misses it cannot pass valid(), so skip triangle work without changing reach.
 const box=new T.Box3(new T.Vector3(enemyAimPoint.x-1.05,hip.y+.24,enemyAimPoint.z-1.05),new T.Vector3(enemyAimPoint.x+1.05,enemyLookPoint.y+.07,enemyAimPoint.z+1.05)),ray=new T.Ray(),point=new T.Vector3();
 function possible(o,d,r){if(box.isEmpty())return false;if(box.containsPoint(o))return true;ray.set(o,d);const q=ray.intersectBox(box,point);return !!q&&q.distanceToSquared(o)<=(r+.002)**2}
 function surface(o,d,r){return possible(o,d,r)?arrow3SurfaceHit(o,d,r):null}
 const reach=len*IMPORTED_REACH,currentDir=delta.clone().normalize();
 enemy.updateMatrixWorld(true);comboRayEpoch=(comboRayEpoch+1)>>>0;if(comboRayEpoch===0)comboRayEpoch=1;comboRayActive=true;
 try{
  let hit=surface(origin,currentDir,reach);if(valid(hit))return hit;
  // Original algorithm tested all eligible rays and selected the least-angle
  // valid one. Sort the same candidates first, and stop at that exact winner.
  const desired=[],toward=enemyAimPoint.clone().sub(origin).setY(0).normalize(),side=new T.Vector3(-toward.z,0,toward.x);
  for(const k of [.23,.40,.60])for(const x of [-.4,-.2,0,.2,.4]){const goal=enemyAimPoint.clone().lerp(hip,k).addScaledVector(side,x),dir=goal.clone().sub(origin).normalize(),angle=dir.angleTo(currentDir);if(angle>.72||!possible(origin,dir,reach))continue;desired.push({dir,angle})}
  desired.sort((a,b)=>a.angle-b.angle);let best=null;
  for(const candidate of desired){const h=surface(origin,candidate.dir,reach);if(valid(h)){best=candidate;break}}
  if(!best)return null;
  rotateSwordWrist(best.dir,1,.72);const actualOrigin=swordOrigin(),actualTip=swordTip(),actual=actualTip.clone().sub(actualOrigin);
  const confirmed=surface(actualOrigin,actual.clone().normalize(),actual.length()*IMPORTED_REACH);return valid(confirmed)?confirmed:null;
 }finally{comboRayActive=false;}
}

const importedExactTracks=new Map(groundComboRuntime.tracks.map(t=>[t.name,t.createInterpolant()])),heavyExactTracks=new Map(heavyComboClip.tracks.map(t=>[t.name,t.createInterpolant()]));
let importedPrevious=null;
function applyImportedWrist(t,heading){
 if(combat.comboKind==='heavy')return;
 const yawQ=new T.Quaternion().setFromAxisAngle(upAxis,heading-Math.PI);
 for(const h of importedMarks){const age=Math.abs(t-h.time);if(age>.145)continue;const w=1-T.MathUtils.smoothstep(age,0,.145),d=yawQ.clone().multiply(h.delta).multiply(yawQ.clone().invert()),dw=new T.Quaternion().slerp(d,w);const current=rightHand.getWorldQuaternion(new T.Quaternion()),inv=rightHand.parent.getWorldQuaternion(new T.Quaternion()).invert();rightHand.quaternion.copy(inv.multiply(dw).multiply(current)).normalize();avatar.updateMatrixWorld(true)}
}
// The imported second swing originally cuts low and away from the torso.
// Lift the forearm through the contact portion while keeping the authored grip,
// fingers, shoulder/body, footwork and all other swings intact.
const importedForearm=skeleton.bones.find(b=>/RightForeArm$/.test(b.name));
function guideSecondSwing(t){
 if(combat.comboKind==='heavy'||combat.comboStage!==2||!importedForearm||!readArenaInput().lineOpen||readArenaInput().distance>8.5)return;
 const weight=1-T.MathUtils.smoothstep(Math.abs(t-.735),0,.125);if(weight<=0)return;
 const o=swordOrigin(),direction=swordTip().sub(o).normalize(),goal=enemyAimPoint.clone().add(new T.Vector3(0,-.36,0)),target=goal.sub(o).normalize();
 const arc=direction.angleTo(target),delta=new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(direction,target),weight*Math.min(1,.95/Math.max(.0001,arc)));
 const current=importedForearm.getWorldQuaternion(new T.Quaternion()),inv=importedForearm.parent.getWorldQuaternion(new T.Quaternion()).invert();
 importedForearm.quaternion.copy(inv.multiply(delta).multiply(current)).normalize();avatar.updateMatrixWorld(true);
}
// Heavy donor has two notably low circular sweeps. Lift their plane around
// actual impact rather than allowing the white slash and blood to disagree.
// Split the bounded correction over upper arm and forearm; grip stays rigid.
const heavyComboUpperArm=skeleton.bones.find(b=>/RightArm$/.test(b.name));
function guideHeavySwing(t){
 if(combat.comboKind!=='heavy'||!heavyComboUpperArm||!importedForearm)return;
 const input=readArenaInput();if(!input.lineOpen||input.distance>8.5)return;
 const mark=heavyComboMarks[combat.comboStage-1];if(!mark)return;
 const w=1-T.MathUtils.smoothstep(Math.abs(t-mark.time),.025,.16);if(w<=0)return;
 const hip=enemyBones.find(b=>/Hips$/.test(b.name))?.getWorldPosition(new T.Vector3());
 const goal=enemyAimPoint.clone();goal.y=Math.max(hip?hip.y+.42:goal.y-.45,goal.y-.54);
 // First and third donor attacks sweep low; the other two need less assistance.
 const low=combat.comboStage===1||combat.comboStage===3;
 const steer=(bone,cap)=>{const o=swordOrigin(),v=swordTip().sub(o).normalize(),d=goal.clone().sub(o).normalize(),angle=v.angleTo(d);if(angle<.001)return;
  const correction=new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(v,d),w*Math.min(1,cap/angle));
  const now=bone.getWorldQuaternion(new T.Quaternion()),inv=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();bone.quaternion.copy(inv.multiply(correction).multiply(now)).normalize();avatar.updateMatrixWorld(true);
 };
 if(low)steer(heavyComboUpperArm,.38);steer(importedForearm,low?.82:combat.comboStage===2?.59:.36);
}
function groundImportedFeet(){avatar.updateMatrixWorld(true);let gap=Infinity;for(const bone of vaultFeet){const p=bone.getWorldPosition(new T.Vector3());gap=Math.min(gap,p.y-fy(p.x,p.z))}if(Number.isFinite(gap))avatar.position.y+=.035-gap;avatar.updateMatrixWorld(true)}
// At 30 FPS the sword can travel more than a metre between visible poses.
// Evaluate the original authored contact time as a continuous sub-frame,
// not a fabricated HP hit or a frame-dependent approximation.
function sampleImportedContact(mark,t,heading){
 const saved= skeleton.bones.map(b=>({p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()})),position=avatar.position.clone(),old=importedPrevious;
 if(old&&old.serial===combat.comboSerial&&old.t<=mark.time&&mark.time<=t){const u=(mark.time-old.t)/Math.max(.00001,t-old.t),p=old.root.clone().lerp(walkPos,u);avatar.position.copy(p)}
 else avatar.position.copy(walkPos);
 const exact=combat.comboKind==='heavy'?heavyExactTracks:importedExactTracks;
 for(const b of skeleton.bones){const P=exact.get(b.name+'.position'),Q=exact.get(b.name+'.quaternion'),S=exact.get(b.name+'.scale');if(P)b.position.fromArray(P.evaluate(mark.time));if(Q)b.quaternion.fromArray(Q.evaluate(mark.time)).normalize();if(S)b.scale.fromArray(S.evaluate(mark.time))}
 groundImportedFeet();applyImportedWrist(mark.time,heading);guideSecondSwing(mark.time);guideHeavySwing(mark.time);
 const h=importedTorsoHit(swordOrigin(),swordTip()),subOrigin=swordOrigin(),subTip=swordTip();
 for(let i=0;i<skeleton.bones.length;i++){const b=skeleton.bones[i],a=saved[i];b.position.copy(a.p);b.quaternion.copy(a.q);b.scale.copy(a.s)}avatar.position.copy(position);avatar.updateMatrixWorld(true);
 if(h&&(!importedTrailHistory.length||importedTrailHistory.at(-1).t<mark.time))importedTrailHistory.push({t:mark.time,origin:subOrigin,tip:subTip});
 return h
}
function guideImportedCombo(){
 const t=combat.comboT,heading=combat.comboHeading?.target??face;
 groundImportedFeet();applyImportedWrist(t,heading);guideSecondSwing(t);guideHeavySwing(t);
 if(combat.comboDt<=1e-8)return; // Keep the last visible ribbon during hit-stop.
 let origin=swordOrigin(),tip=swordTip();const idx=combat.comboStage-1,mark=activeCombo().marks[idx],bit=1<<idx;
 if(mark&&Math.abs(t-mark.time)<.10){if(!(swordFX.slashes&bit)){swordFX.slashes|=bit;playSwordSound('slash')}
 if(!(swordFX.sweepHits&bit)){let h=null;if(t>=mark.time-1e-7&&t-combat.comboDt<=mark.time+1e-7)h=sampleImportedContact(mark,t,heading);
 if(!h&&t>=mark.time-.035)h=importedTorsoHit(origin,tip);if(h){importedHit(idx+1,h.point);origin=swordOrigin();tip=swordTip()}}}
 importedTrail(t,origin,tip);importedPrevious={t,root:walkPos.clone(),serial:combat.comboSerial}
}

function guideSwordPose(){
 const importedActive=combat.phase==='combo',heavyActive=combat.phase==='swordCharge'||combat.phase==='swordCharged',airActive=combat.phase==='airSlam';
 // Enforce after blend/mixer to prevent an earlier animation from reopening the fist.
 if(heavyActive||airActive||(importedActive&&combat.comboKind==='heavy')){
  const weight=T.MathUtils.smoothstep(combat.age,0,.10);
  for(const bone of skeleton.bones){if(bone!==leftHand&&!heavyFistTracks.has(bone.name+'.quaternion'))continue;const desired=new T.Quaternion().fromArray(heavyHandQuaternion(bone,bone.quaternion.toArray()));bone.quaternion.slerp(desired,weight).normalize()}
 }

 swordPivot.position.copy(airActive?airGripPos:heavyActive?heavyGripPos:importedActive?importedGripPos:defaultSwordGripPos);swordPivot.quaternion.copy(airActive?airGrip:heavyActive?heavyGrip:importedActive?activeCombo().grip:defaultSwordGrip);avatar.updateMatrixWorld(true);
 if(combat.phase==='swordCharge'||combat.phase==='swordCharged'){clearImportedTrail();guideChargedSword();return}
 swordFX.trailMesh.material=ordinaryTrailMaterial;swordFX.arcMesh.material=ordinaryArcMaterial;
 if(combat.phase==='airSlam'){clearImportedTrail();guideAirSlam();return}
 // Preserve the already equipped blade through an attack-to-roll transition,
 // and steer only its wrist if the moving blade would intersect the floor.
 if(combat.phase==='dodge'&&!combat.dodge?.parry&&combat.dodge?.keepSword&&swordAsset.scene.parent===swordPivot){const o=swordOrigin(),tip=swordTip(),floor=fy(tip.x,tip.z)+.065;if(tip.y<floor){const d=tip.clone().sub(o),len=d.length(),y=T.MathUtils.clamp((floor-o.y)/Math.max(.001,len),-.99,.99);d.y=0;if(d.lengthSq()<.001)d.set(Math.sin(face),0,Math.cos(face));d.normalize().multiplyScalar(Math.sqrt(1-y*y));d.y=y;rotateSwordWrist(d,1,Math.PI)}}
 swordFX.trailMesh.visible=swordFX.arcMesh.visible=false;
 if(importedActive&&swordAsset.scene.parent===swordPivot){guideImportedCombo();return}
 clearImportedTrail();swordFX.trail.length=0;swordFX.arcTrail.length=0;swordFX.sweepPrev=null;
}

// The mace sweeps onto the raised blade and recoils. Only a valid strike
// inside the guard window can arm a clash, never a roll or an empty guard.
function poseParry(d){
 const sm=T.MathUtils.smoothstep,since=d.contactAge!=null?d.age-d.contactAge:0,hit=d.contactAge!=null&&since<.38;
 const lift=(hit?1:sm(d.age,0,.115))*(d.held?1:1-sm(d.age,d.guardEnd,d.duration));
 const recoil=hit?Math.sin(Math.PI*Math.min(1,since/.20)):0;
 const forward=new T.Vector3(Math.sin(face),0,Math.cos(face));
 const right=new T.Vector3(-forward.z,0,forward.x);
 const grip=walkPos.clone().addScaledVector(right,.46).addScaledVector(forward,.77-.16*recoil);
 grip.y+=2.60-.19*recoil;
 reachSwordHand(grip,right,lift);
 const blade=right.clone().multiplyScalar(-.92).addScaledVector(forward,.18);
 blade.y=.62-.17*recoil;
 rotateSwordWrist(blade,lift,Math.PI);
 const brace=walkPos.clone().addScaledVector(right,-.41).addScaledVector(forward,.55);
 brace.y+=2.24-.13*recoil;
 reachSwordHand(brace,right.clone().negate(),lift,leftHand);
 const remaining=arena.windupDuration()-arena.age;
 const guide=hit?1-sm(since,.06,.25):arena.state==='windup'&&(d.defensive||d.held)?lift*(1-sm(remaining,0,.16)):0;
 if(guide<=0||gadaPivot.parent!==enemyRightHand||arrow3Carry)return;
 const origin=swordOrigin(),tip=swordTip(),contact=origin.clone().lerp(tip,.43);
 // Bring the striking arm within reach, then pivot the wrist around the
 // actual grip. Keep the mace attached to the hand throughout the block.
 const head=()=>gadaPivot.localToWorld(new T.Vector3(0,.414,0));
 const wrist=enemyRightHand,reach=head().distanceTo(v33World(wrist));
 const above=forward.clone().multiplyScalar(.52).addScaledVector(right,.32);
 above.y=1;
 // Keep the wrist on the mace's reach sphere even at point-blank range.
 // Limit its elevation to what the shoulder and elbow can actually reach.
 const elbow=v33World(wrist.parent),shoulder=v33World(wrist.parent.parent);
 const armLength=.95*(shoulder.distanceTo(elbow)+elbow.distanceTo(v33World(wrist)));
 const axis=shoulder.sub(contact),distance=Math.max(.001,axis.length());
 axis.normalize();
 const limit=Math.acos(T.MathUtils.clamp((distance*distance+reach*reach-armLength*armLength)/(2*reach*distance),-1,1));
 const angle=Math.min(limit,axis.angleTo(above));
 const tangent=above.addScaledVector(axis,-above.dot(axis)).normalize();
 const goal=contact.clone().addScaledVector(axis,reach*Math.cos(angle)).addScaledVector(tangent,reach*Math.sin(angle));
 reachSwordHand(goal,right,guide,wrist,null,enemy);
 const pivot=v33World(wrist),from=head().sub(pivot).normalize(),to=contact.clone().sub(pivot).normalize();
 const turn=new T.Quaternion().setFromUnitVectors(from,to);
 const rotation=wrist.getWorldQuaternion(new T.Quaternion());
 v33WorldQ(wrist,rotation.clone().slerp(turn.multiply(rotation),guide));
 if(!hit||d.clashed)return;
 const center=head(),point=new T.Line3(origin,tip).closestPointToPoint(center,true,new T.Vector3());
 const gap=center.distanceTo(point);
 if(gap<=.32){
  d.clashed=true;
  startClash(point,d.heavy,gap);
 }
}

// Reuse a single additive flash and a small batch of ballistic spark streaks.
const clash={age:1,count:0,sounds:0,point:new T.Vector3(),rays:[],gap:null};
const sparkGeometry=new T.BufferGeometry();
const sparkPositions=new T.BufferAttribute(new Float32Array(32*6),3);
const sparkColors=new T.BufferAttribute(new Float32Array(32*6),3);
sparkGeometry.setAttribute('position',sparkPositions);
sparkGeometry.setAttribute('color',sparkColors);
for(let i=0;i<32;i++){
 sparkColors.setXYZ(i*2,1,.17,.015);
 sparkColors.setXYZ(i*2+1,1,.91,.44);
 clash.rays.push(new T.Vector3());
}
const clashSparks=new T.LineSegments(sparkGeometry,new T.LineBasicMaterial({vertexColors:true,depthTest:false,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
const clashFlash=new T.Sprite(new T.SpriteMaterial({map:chargeTexture,color:0xffdf8b,depthTest:false,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
clashSparks.frustumCulled=false;
clashSparks.renderOrder=clashFlash.renderOrder=12;
scene.add(clashSparks,clashFlash);
function resetClash(){
 enemyParryStagger=null;enemyStaggerGroundOffset=0;
 clash.age=1;
 clashSparks.visible=clashFlash.visible=false;
 swordFX.shakeAge=99;
}
let clangBuffer;
function playClang(heavy){
 const ac=hitAudio;
 if(!ac||ac.state!=='running')return;
 if(!clangBuffer){
  const rate=ac.sampleRate;
  clangBuffer=ac.createBuffer(1,Math.ceil(rate*.49),rate);
  const data=clangBuffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
   const t=i/rate,p=2*Math.PI*t;
   const strike=(Math.random()*2-1)*.48*Math.exp(-t*105);
   const ring=.19*Math.sin(p*874)+.125*Math.sin(p*2133)+.09*Math.sin(p*3521);
   data[i]=strike+ring*Math.exp(-t*10)+.21*Math.sin(p*182)*Math.exp(-t*35);
  }
 }
 const src=ac.createBufferSource();
 src.buffer=clangBuffer;src.playbackRate.value=heavy ? .83 : 1;
 src.connect(ac.destination);src.start();clash.sounds++;
}
function startClash(point,heavy,gap){
 clash.age=0;clash.count++;clash.point.copy(point);clash.gap=gap;
 clashFlash.position.copy(point);clashSparks.position.copy(point);
 for(const v of clash.rays){
  v.set(Math.random()-.5,Math.random()-.34,Math.random()-.5).normalize().multiplyScalar((heavy?7:6)+Math.random()*8);
 }
 playClang(heavy);
 beginEnemyParryStagger(heavy);
 swordFX.shakeAge=0;swordFX.shakePower=heavy?1.05:.72;
}
function updateClash(dt){
 if(clash.age>=.36)return;
 const t=clash.age+=dt;
 clashFlash.visible=t<.13;clashSparks.visible=t<.36;
 clashFlash.scale.setScalar(1.35+3*t);
 clashFlash.material.opacity=Math.max(0,1-t/.13);
 clashSparks.material.opacity=Math.max(0,1-t/.36);
 for(let i=0;i<clash.rays.length;i++){
  const v=clash.rays[i];
  for(let k=0;k<2;k++){
   const a=k?t:Math.max(0,t-.048);
   sparkPositions.setXYZ(i*2+k,v.x*a,v.y*a-8*a*a,v.z*a);
  }
 }
 sparkPositions.needsUpdate=true;
}

function updateSwordFX(elapsed){
 updateClash(elapsed);
 updateImportedDust(elapsed);updateArrow3Impact(elapsed);updateVerticalWaves(elapsed);updateHeavyEffects(elapsed);
 for(let i=swordFX.redBursts.length-1;i>=0;i--){
  const b=swordFX.redBursts[i];b.age+=elapsed;const u=Math.min(1,b.age/b.duration);
  for(let j=0;j<b.vel.length;j++){b.vel[j].y-=elapsed*4.4;b.positions[j*3]+=b.vel[j].x*elapsed;b.positions[j*3+1]+=b.vel[j].y*elapsed;b.positions[j*3+2]+=b.vel[j].z*elapsed}
  b.particles.geometry.attributes.position.needsUpdate=true;b.particles.material.opacity=.88*(1-u);
  if(u>=1){scene.remove(b.particles);b.particles.geometry.dispose();b.particles.material.dispose();swordFX.redBursts.splice(i,1)}
 }

 const e=swordFX.impact;if(e){e.age+=elapsed;const u=Math.min(1,e.age/(.76*(e.power||1))),p=e.point;
  swordFX.dust.material.opacity=.82*(1-u);swordFX.dust.material.size=1.05+u*.70;
  for(let i=0;i<36;i++){const angle=i*2.39996,radius=(.10+3.65*(e.power||1)*T.MathUtils.smoothstep(u,0,1))*(.45+(i%7)*.10);dustPos[i*3]=p.x+Math.cos(angle)*radius;dustPos[i*3+1]=p.y+.12+Math.sin(Math.PI*u)*(.20+1.18*(i%5)/4);dustPos[i*3+2]=p.z+Math.sin(angle)*radius}dustGeo.attributes.position.needsUpdate=true;
  if(u>=1){swordFX.impact=null;swordFX.dust.visible=false}
 }
 if(swordFX.hitPuff.visible){swordFX.hitAge+=elapsed;const u=Math.min(1,swordFX.hitAge/.26);swordFX.hitPuff.scale.setScalar(.35+u*.8);swordFX.hitPuff.material.opacity=.65*(1-u);if(u>=1)swordFX.hitPuff.visible=false}
 
 swordFX.shakeAge+=elapsed;if(swordFX.shakeAge<.22){const a=swordFX.shakeAge,amp=.11*(swordFX.shakePower||1)*(1-a/.22);cam.position.x+=Math.sin(a*115)*amp;cam.position.y+=Math.sin(a*150)*amp*.74;cam.position.z+=Math.cos(a*105)*amp*.52}
}

function aimHead(elapsed){
 if(!(combat.phase==='draw'||combat.phase==='hold')||!combat.headPlan)return;
 avatar.updateMatrixWorld(true);
 const h=combat.headPlan;
 if(h.manual){const target=wyaw+Math.PI,d=angleDelta(target,h.yaw);h.yaw+=T.MathUtils.clamp(d,-elapsed*3.35,elapsed*3.35);h.pitch+=(wpitch-h.pitch)*Math.min(1,elapsed*4)}
 const desired=unitForward(h.yaw,h.pitch);
 const actual=headForwardLocal.clone().applyQuaternion(headBone.getWorldQuaternion(new T.Quaternion())).normalize();
 // The neck contributes a bounded turn. The head follows the planned world heading, never re-selects a side based on a passing animation frame.
 const yawDelta=angleDelta(h.yaw,forwardYaw(actual)),neckYaw=T.MathUtils.clamp(yawDelta*.28,-.34,.34);
 const neckWorld=neckBone.getWorldQuaternion(new T.Quaternion()),neckInv=neckBone.parent.getWorldQuaternion(new T.Quaternion()).invert();
 const partial=new T.Quaternion().setFromAxisAngle(upAxis,neckYaw);
 neckBone.quaternion.copy(neckInv.multiply(partial).multiply(neckWorld));avatar.updateMatrixWorld(true);
 const headWorld=headBone.getWorldQuaternion(new T.Quaternion()),forward=headForwardLocal.clone().applyQuaternion(headWorld).normalize();
 // Explicit yaw then pitch keeps the head upright; no arbitrary 3D arc or roll when nearly opposite.
 const yawQ=new T.Quaternion().setFromAxisAngle(upAxis,angleDelta(h.yaw,forwardYaw(forward)));
 const turned=forward.applyQuaternion(yawQ),pitchQ=new T.Quaternion().setFromUnitVectors(turned,desired);
 headBone.quaternion.copy(headBone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(pitchQ).multiply(yawQ).multiply(headWorld));
 avatar.updateMatrixWorld(true);
}
// V23 playable duel. Rendering adapter uses only original enemy motion tracks; game rules are in arena-combat.js.
const arena=new ArenaCombat(),arenaStats=ARENA_STATS;
const enemyHome=enemy.position.clone(),enemyBones=[];enemyAsset.scene.traverse(b=>{if(b.isBone)enemyBones.push(b)});
const enemyRest=enemyBones.map(b=>({p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()}));
const enemyBoneMap=new Map(enemyBones.map(b=>[b.name,b]));
const enemyClips=new Map(enemyAsset.animations.map(c=>[c.name,c]));
const enemyTracks=new Map([...enemyClips].map(([name,c])=>[name,c.tracks.map(track=>{const dot=track.name.lastIndexOf('.');return{bone:enemyBoneMap.get(track.name.slice(0,dot)),prop:track.name.slice(dot+1),sample:track.createInterpolant()}}).filter(t=>t.bone)]));
// Presentation-only cinematic offsets; input/aim yaw and user's zoom remain canonical.
const comboCamera={zoom:0,right:0,forward:0,up:0,heading:Math.PI,stage:0,slamOffset:1.25};
function resetComboCamera(){comboCamera.zoom=comboCamera.right=comboCamera.forward=comboCamera.up=0;comboCamera.heading=face;comboCamera.stage=0;comboCamera.slamOffset=1.25}
function updateComboCamera(elapsed){
 const active=combat.phase==='combo',stage=active?combat.comboStage:0,linked=!!comboLink&&combat.phase==='idle',bow=combat.phase==='draw'||combat.phase==='hold'||combat.phase==='release'||combat.cameraHoldRemaining>0;
 let zoom=0,right=0,forward=0,up=0;
 comboCamera.stage=stage;
 if(active&&!bow&&!arena.result){zoom=.17;right=stage===4?.43:.20;forward=.16;up=.03;
 comboCamera.heading=combat.comboHeading?.target??face;
 }else if(combat.phase==='airSlam'&&!bow&&!arena.result){zoom=.03;right=.40;forward=.28;up=.07;comboCamera.heading=combat.traversal?.heading??face}
 else if((combat.phase==='swordCharge'||combat.phase==='swordCharged')&&!bow&&!arena.result){zoom=.06;right=.48;forward=.34;up=.02;comboCamera.heading=combat.chargeHeading?.target??face}
 else if(linked&&!bow&&!arena.result){zoom=.12;right=.03;forward=.08}
 // Damped response on entry, stage change and cancellation; bow framing takes priority.
 const a=1-Math.exp(-elapsed*(bow?16:combat.phase==='dodge'?11:8.0));
 comboCamera.zoom+=(zoom-comboCamera.zoom)*a;comboCamera.right+=T.MathUtils.clamp((right-comboCamera.right)*a,-elapsed*2.6,elapsed*2.6);comboCamera.forward+=(forward-comboCamera.forward)*a;comboCamera.up+=(up-comboCamera.up)*a;
}
let closeDuelFrame=0;let enemyVisualState='idle',enemyPoseAge=0,enemyPoseStart=null,enemyWalkClock=0,enemyDeathAge=0,heroDeathAge=0,enemyDeathStartY=0,enemyDeathEndY=0,arenaEventIndex=0;
const arenaHeroBar=$('heroHP'),arenaEnemyBar=$('enemyHP'),arenaStatus=$('arenaStatus'),arenaMode=$('arenaMode'),arenaResult=$('arenaResult'),arenaResultTitle=$('arenaResultTitle'),arenaHint=$('arenaHint');
const arenaFeedback=$('arenaFeedback'),heroDamageFX=$('heroDamageFX');let feedbackTime=0;
const playerRecoilBones=skeleton.bones.filter(b=>/Spine1$|Spine2$|Head$/.test(b.name)),recoilQuat=new T.Quaternion();
const enemyRingNormal=new T.RingGeometry(.82,1,48,1,-arenaStats.hitAngle,arenaStats.hitAngle*2),enemyRingHeavy=new T.RingGeometry(.82,1,48,1,-arenaStats.heavyAngle,arenaStats.heavyAngle*2);const enemyRing=new T.Mesh(enemyRingNormal,new T.MeshBasicMaterial({color:0xe8a54b,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));enemyRing.rotation.x=-Math.PI/2;enemyRing.visible=false;enemyRing.renderOrder=2;scene.add(enemyRing);
const enemyWarning=new T.Sprite(new T.SpriteMaterial({map:chargeTexture,color:0xffb13d,transparent:true,depthWrite:false,opacity:0,blending:T.AdditiveBlending,toneMapped:false}));enemyWarning.visible=false;enemyWarning.scale.setScalar(.74);scene.add(enemyWarning);
const enemyShockWave=new T.Mesh(new T.RingGeometry(.90,1,48),new T.MeshBasicMaterial({color:0xe9b16c,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));enemyShockWave.rotation.x=-Math.PI/2;enemyShockWave.visible=false;scene.add(enemyShockWave);const enemyDust=new T.Sprite(new T.SpriteMaterial({map:dustTex,color:0xc5a680,transparent:true,depthWrite:false,opacity:0}));enemyDust.visible=false;scene.add(enemyDust);let enemyImpactAge=1;
// Stomp wave is a distinct 360-degree ground effect, not the ordinary
// weapon hit ring. Shared dust texture and one particle draw call.
const stompWarningRing=new T.Mesh(new T.RingGeometry(.96,1,80),new T.MeshBasicMaterial({color:0xe4a34b,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));
const stompWaveRing=new T.Mesh(new T.RingGeometry(.83,1,80),new T.MeshBasicMaterial({color:0xffefd6,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));
const stompInnerRing=new T.Mesh(new T.RingGeometry(.87,1,64),new T.MeshBasicMaterial({color:0xeacda6,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));
for(const mesh of [stompWarningRing,stompWaveRing,stompInnerRing]){mesh.rotation.x=-Math.PI/2;mesh.visible=false;scene.add(mesh)}
const stompDustCount=64,stompDustPositions=new Float32Array(stompDustCount*3),stompDustGeometry=new T.BufferGeometry();
stompDustGeometry.setAttribute('position',new T.BufferAttribute(stompDustPositions,3).setUsage(T.DynamicDrawUsage));
const stompDust=new T.Points(stompDustGeometry,new T.PointsMaterial({map:dustTex,color:0xb79b76,size:2.4,transparent:true,opacity:0,depthWrite:false,sizeAttenuation:true}));
stompDust.frustumCulled=false;stompDust.visible=false;scene.add(stompDust);
// A small instanced set of stone/dirt fragments makes the impact feel heavy
// without extra meshes or CPU skinning calls.
const stompDebrisCount=22,stompDebris=new T.InstancedMesh(new T.DodecahedronGeometry(.15,0),new T.MeshStandardMaterial({color:0x9a7952,roughness:1,metalness:0}),stompDebrisCount);
const stompDebrisPose=new T.Object3D();stompDebris.frustumCulled=false;stompDebris.visible=false;scene.add(stompDebris);

let stompOrigin=null,stompRootOffset=0,stompLandingLift=0;
function clearStompFloor(){if(stompRootOffset){enemy.position.y-=stompRootOffset;stompRootOffset=0}}
function hideStompVisual(){stompWarningRing.visible=stompWaveRing.visible=stompInnerRing.visible=stompDust.visible=stompDebris.visible=false;stompOrigin=null;stompLandingLift=0}
function updateStompVisual(){
 if(arena.state!=='stomp'||!stompOrigin){hideStompVisual();return}
 const age=arena.age,land=arenaStats.stompLand,radius=arenaStats.stompRadius;
 const early=age<land,p=T.MathUtils.clamp((age-land)/arenaStats.stompWave,0,1);
 stompWarningRing.visible=early;stompWaveRing.visible=!early&&p<1;stompInnerRing.visible=!early&&p<1;stompDust.visible=!early&&age<land+arenaStats.stompWave+.32;stompDebris.visible=!early&&age<land+.72;
 for(const mesh of [stompWarningRing,stompWaveRing,stompInnerRing])mesh.position.set(stompOrigin.x,stompOrigin.y+.075+(mesh===stompInnerRing?.013:0),stompOrigin.z);
 stompWarningRing.scale.setScalar(radius);stompWarningRing.material.opacity=early?.47+.12*Math.sin(age*10):0;
 const reach=Math.max(.18,radius*p);stompWaveRing.scale.setScalar(reach);stompWaveRing.material.opacity=(1-p*.75)*.94;
 stompInnerRing.scale.setScalar(Math.max(.13,reach*.77));stompInnerRing.material.opacity=(1-p)*.58;
 for(const mesh of [stompWarningRing,stompWaveRing,stompInnerRing])if(mesh.visible){const a=mesh.geometry.attributes.position,scale=mesh.scale.x;for(let i=0;i<a.count;i++){const x=stompOrigin.x+a.getX(i)*scale,z=stompOrigin.z-a.getY(i)*scale,floor=fy(x,z);const y=Math.abs(floor-stompOrigin.y)<.65?Math.max(floor,stompOrigin.y)+.22:stompOrigin.y+.22;a.setZ(i,(y-mesh.position.y)/Math.max(.1,scale))}a.needsUpdate=true;mesh.geometry.computeBoundingSphere();}
 if(stompDust.visible){
  const t=Math.max(0,age-land),fade=T.MathUtils.clamp(t/(arenaStats.stompWave+.32),0,1);
  for(let i=0;i<stompDustCount;i++){
   const angle=i*2.399963,ring=.35+(i%7)*.08,rad=Math.max(.2,reach*ring)+.7*t*(i%3);
   const x=stompOrigin.x+Math.cos(angle)*rad,z=stompOrigin.z+Math.sin(angle)*rad,k=i*3;
   stompDustPositions[k]=x;stompDustPositions[k+1]=fy(x,z)+.15+Math.sin(Math.PI*Math.min(1,t/.85))*(.5+(i%5)*.31);stompDustPositions[k+2]=z;
  }
  stompDustGeometry.attributes.position.needsUpdate=true;stompDust.material.opacity=.96*(1-fade);stompDust.material.size=2.65+1.40*fade;
  if(stompDebris.visible){const v=T.MathUtils.clamp(t/.72,0,1);for(let i=0;i<stompDebrisCount;i++){
   const angle=i*2.399963,dist=.65+t*(3.5+(i%5)*1.1),x=stompOrigin.x+Math.cos(angle)*dist,z=stompOrigin.z+Math.sin(angle)*dist;
   const floor=fy(x,z),up=4*v*(1-v)*(.40+(i%4)*.26);
   stompDebrisPose.position.set(x,floor+.11+up,z);stompDebrisPose.rotation.set(i*.74+v*3,i*.42+v*4,v*2+i*.51);
   stompDebrisPose.scale.setScalar((.55+(i%5)*.14)*(1-T.MathUtils.smoothstep(v,.73,1)));stompDebrisPose.updateMatrix();stompDebris.setMatrixAt(i,stompDebrisPose.matrix);
  }stompDebris.instanceMatrix.needsUpdate=true;}

 }
}
// Solve each original leg in world space. The planted ankle remains fixed
// through the crouch, and folds toward the chest briefly during the jump.
const stompLegs=['Left','Right'].map(side=>({
 upper:enemyBones.find(b=>b.name.endsWith(side+'UpLeg')),
 lower:enemyBones.find(b=>b.name.endsWith(side+'Leg')&&!b.name.endsWith(side+'UpLeg')),
 foot:enemyBones.find(b=>b.name.endsWith(side+'Foot'))
})).filter(l=>l.upper&&l.lower&&l.foot);
function rotateEnemyJoint(joint,from,to){
 if(from.lengthSq()<1e-8||to.lengthSq()<1e-8)return;
 const world=joint.getWorldQuaternion(new T.Quaternion()),parent=joint.parent.getWorldQuaternion(new T.Quaternion());
 const delta=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
 joint.quaternion.copy(parent.invert().multiply(delta).multiply(world)).normalize();enemy.updateMatrixWorld(true);
}
function solveStompLeg(leg,target,footQ,forward){
 const A=leg.upper.getWorldPosition(new T.Vector3()),B=leg.lower.getWorldPosition(new T.Vector3()),C=leg.foot.getWorldPosition(new T.Vector3());
 const l1=A.distanceTo(B),l2=B.distanceTo(C),dir=target.clone().sub(A),length=dir.length();
 if(length<1e-5)return;
 dir.normalize();const distance=T.MathUtils.clamp(length,Math.abs(l1-l2)+.005,l1+l2-.005),along=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-along*along));
 const bend=forward.clone().addScaledVector(dir,-forward.dot(dir)).normalize();
 const knee=A.clone().addScaledVector(dir,along).addScaledVector(bend,height);
 rotateEnemyJoint(leg.upper,B.clone().sub(A),knee.sub(A));
 const nowK=leg.lower.getWorldPosition(new T.Vector3()),nowF=leg.foot.getWorldPosition(new T.Vector3());
 rotateEnemyJoint(leg.lower,nowF.sub(nowK),target.clone().sub(nowK));
 leg.foot.quaternion.copy(leg.foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(footQ)).normalize();enemy.updateMatrixWorld(true);
}
function poseEnemyStomp(){
 const t=arena.age,prep=arenaStats.stompPrep,land=arenaStats.stompLand;
 const u=T.MathUtils.clamp((t-prep)/(land-prep),0,1),air=t>=prep&&t<land;
 const crouch=t<prep?T.MathUtils.smoothstep(t,0,.44)*(1-T.MathUtils.smoothstep(t,.48,prep)):(1-T.MathUtils.smoothstep(t,land+.08,land+.48))*T.MathUtils.smoothstep(t,land-.12,land+.045);
 const tuck=air?Math.sin(Math.PI*u):0,forward=new T.Vector3(Math.sin(enemy.rotation.y),0,Math.cos(enemy.rotation.y));
 stompLandingLift=air?arenaStats.stompHeight*4*u*(1-u):0;enemy.updateMatrixWorld(true);
 const reference=stompLegs.map(leg=>({leg,foot:leg.foot.getWorldPosition(new T.Vector3()),q:leg.foot.getWorldQuaternion(new T.Quaternion())}));
 stompRootOffset=stompLandingLift-.50*crouch;enemy.position.y+=stompRootOffset;enemy.updateMatrixWorld(true);
 for(const r of reference){
  r.foot.y+=stompLandingLift+.37*tuck;
  r.foot.addScaledVector(forward,.18*tuck);
  solveStompLeg(r.leg,r.foot,r.q,forward);
 }
 for(const b of enemyBones){
  let x=0,y=0,z=0;
  if(/Spine1$|Spine2$/.test(b.name))x=.20*crouch-.10*tuck;
  else if(/RightArm$/.test(b.name)){x=-.29*crouch-.30*tuck;z=.18*tuck}
  else if(/LeftArm$/.test(b.name)){x=-.25*crouch-.30*tuck;z=-.24*tuck}
  if(x||y||z)b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(x,y,z)));
 }
}
function plantStompFeet(){
 if(arena.state!=='stomp'||stompLandingLift>.005)return;
 const gap=enemyFootGap();
 if(!Number.isFinite(gap)||!Number.isFinite(enemyStaggerFootRest))return;
 const offset=T.MathUtils.clamp(enemyStaggerFootRest-gap,-.28,.28);
 stompRootOffset+=offset;enemy.position.y+=offset;enemy.updateMatrixWorld(true);
}

const stompGuardFlash=new T.Sprite(new T.SpriteMaterial({map:chargeTexture,color:0xeed6a4,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}));
stompGuardFlash.visible=false;scene.add(stompGuardFlash);let stompGuardAge=1;
function flashStompGuard(){stompGuardAge=0;stompGuardFlash.position.copy(enemyAimPoint);stompGuardFlash.scale.setScalar(1.5);playClang(false)}
function updateStompGuard(dt){stompGuardAge+=dt;const u=Math.min(1,stompGuardAge/.22);stompGuardFlash.visible=u<1;stompGuardFlash.material.opacity=(1-u)*.70;stompGuardFlash.scale.setScalar(.85+u*1.2)}
const enemyShadow=new T.Mesh(new T.PlaneGeometry(2.0,2.0),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,opacity:.85}));enemyShadow.name='Danav soft contact shadow';enemyShadow.rotation.x=-Math.PI/2;enemyShadow.scale.setScalar(CHARACTER_SCALE*1.25);scene.add(enemyShadow);
function restoreEnemyPose(){enemyBones.forEach((b,i)=>{b.position.copy(enemyRest[i].p);b.quaternion.copy(enemyRest[i].q);b.scale.copy(enemyRest[i].s)})}
function sampleEnemy(name,time){const clip=enemyClips.get(name);if(!clip)return;time=T.MathUtils.clamp(time,0,clip.duration);for(const track of enemyTracks.get(name)){const vals=track.sample.evaluate(time);if(track.prop==='quaternion')track.bone.quaternion.fromArray(vals).normalize();else if(track.prop==='position'||track.prop==='scale')track.bone[track.prop].fromArray(vals)} }
// Alternate heavy gada swing: larger loaded shoulder turn, sweeping release, controlled recovery.
function heavyGadaPose(u){const load=Math.sin(Math.PI*T.MathUtils.clamp(u/.66,0,1)),follow=Math.sin(Math.PI*T.MathUtils.clamp((u-.40)/.60,0,1));for(const b of enemyBones){let x=0,y=0,z=0;if(/Spine2$/.test(b.name)){y=-.37*load+.43*follow;z=.09*load-.1*follow}else if(/RightArm$/.test(b.name)){x=-.22*load+.19*follow;z=.34*load-.23*follow}else if(/RightForeArm$/.test(b.name)){x=.18*load-.16*follow}else if(/Head$/.test(b.name)){y=.13*load-.13*follow}if(x||y||z)b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(x,y,z)))}}
function enemyFallPose(u){for(const b of enemyBones){let x=0,y=0,z=0;if(/LeftLeg$/.test(b.name))x=.28*u;else if(/RightLeg$/.test(b.name))x=.42*u;else if(/UpLeg$/.test(b.name))x=-.14*u;else if(/LeftArm$/.test(b.name))z=.20*u;else if(/RightArm$/.test(b.name))z=-.15*u;else if(/ForeArm$/.test(b.name))x=.19*u;else if(/Head$/.test(b.name))z=-.16*u;else if(/Spine2$/.test(b.name))x=.13*u;if(x||y||z)b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(x,y,z)))}}
// Shared parry-impact reaction for enemy rigs. Only an actual weapon clash
// starts it; empty guards and ordinary dodges do not push enemies.
let enemyParryStagger=null,enemyStaggerGroundOffset=0;
const enemyStaggerFeet=enemyBones.filter(b=>/(Foot|ToeBase)$/.test(b.name));
const enemyStaggerFootPoint=new T.Vector3();
function enemyFootGap(){
 let min=Infinity;
 for(const b of enemyStaggerFeet){b.getWorldPosition(enemyStaggerFootPoint);min=Math.min(min,enemyStaggerFootPoint.y-fy(enemyStaggerFootPoint.x,enemyStaggerFootPoint.z))}
 return min;
}
// Preserve the existing idle toe clearance instead of sinking the mesh.
const enemyStaggerFootRest=enemyFootGap();
function clearEnemyStaggerFloor(){if(enemyStaggerGroundOffset){enemy.position.y-=enemyStaggerGroundOffset;enemyStaggerGroundOffset=0}}
function plantEnemyStaggerFeet(){
 if(!enemyParryStagger||!Number.isFinite(enemyStaggerFootRest))return;
 const gap=enemyFootGap();
 if(!Number.isFinite(gap))return;
 const correction=T.MathUtils.clamp(enemyStaggerFootRest-gap,-.72,.32);
 // Blend out on the final small recovery interval.
 const weight=1-T.MathUtils.smoothstep(enemyParryStagger.age/enemyParryStagger.duration,.84,1);
 enemyStaggerGroundOffset=correction*weight;enemy.position.y+=enemyStaggerGroundOffset;enemy.updateMatrixWorld(true);
}
function beginEnemyParryStagger(heavy){
 if(arena.result||arena.mode!=='duel')return;
 const dir=new T.Vector3(enemyAimPoint.x-walkPos.x,0,enemyAimPoint.z-walkPos.z);
 if(dir.lengthSq()<.0001)dir.set(-Math.sin(enemy.rotation.y),0,-Math.cos(enemy.rotation.y));else dir.normalize();
 enemyParryStagger={age:0,duration:heavy?.72:.60,distance:heavy?1.12:.84,dir,travel:0,stepAmount:0};
}
// Preserve weapon attachment and original body rig; use the same backwards
// gait/recoil envelope with the existing Walking clip on any compatible rig.
function advanceEnemyParryStagger(dt){
 const st=enemyParryStagger;if(!st)return;
 if(arena.result||arrow3Carry||arena.state==='hurt'){enemyParryStagger=null;return}
 const old=st.age;st.age=Math.min(st.duration,old+dt);
 const ease=t=>T.MathUtils.smoothstep(t/st.duration,0,1);
 const progress=st.distance*(ease(st.age)-ease(old));
 const x=enemy.position.x,z=enemy.position.z;
 if(progress>1e-6)enemyStep(st.dir.x*progress,st.dir.z*progress);
 const moved=Math.max(0,(enemy.position.x-x)*st.dir.x+(enemy.position.z-z)*st.dir.z);
 st.travel+=moved;st.stepAmount=progress>1e-6?T.MathUtils.clamp(moved/progress,0,1):0;
 if(st.age>=st.duration-1e-6){enemyParryStagger=null;return}
}
function poseEnemyParryStagger(){
 const st=enemyParryStagger;if(!st)return;
 const u=st.age/st.duration,envelope=T.MathUtils.smoothstep(u,0,.14)*(1-T.MathUtils.smoothstep(u,.68,1));
 const clip=enemyClips.get('Walking'),tracks=enemyTracks.get('Walking');
 if(clip&&tracks&&st.stepAmount>.05){
  const time=clip.duration*(1-T.MathUtils.clamp(st.travel/st.distance,0,1));
  for(const track of tracks)if(track.prop==='quaternion'&&/(UpLeg|Leg|Foot|ToeBase)$/.test(track.bone.name)){
   recoilQuat.fromArray(track.sample.evaluate(time)).normalize();
   track.bone.quaternion.slerp(recoilQuat,envelope*st.stepAmount*.75);
  }
 }
 // A sharp upper body jolt, a short side-to-side recovery, then settle.
 const kick=Math.sin(Math.PI*Math.min(1,u/.48))*(1-u),sway=Math.sin(u*Math.PI*2)*envelope;
 for(const b of enemyBones){
  let x=0,y=0,z=0;
  if(/Spine1$|Spine2$/.test(b.name)){x=-.27*kick;z=.12*sway}
  else if(/Head$/.test(b.name)){x=-.16*kick;z=-.09*sway}
  else if(/RightArm$/.test(b.name)){x=-.20*kick;z=.22*envelope}
  else if(/LeftArm$/.test(b.name)){z=-.17*envelope}
  if(x||y||z)b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(x,y,z)));
 }
}
function enemyStep(dx,dz){
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.14));let moved=false;
 for(let i=0;i<steps;i++){
  const x=enemy.position.x,z=enemy.position.z,nx=x+dx/steps,nz=z+dz/steps;
  if(Math.abs(nx)>240||Math.abs(nz)>240||!canGroundStep(x,z,nx,nz,ENEMY_BODY_RADIUS,.42,.42))return moved;
  if(bodyEnemySolid()&&(!bodyMoveClear(x,z,nx,nz,walkPos.x,walkPos.z)||!bodyMoveClear(enemyAimPoint.x,enemyAimPoint.z,enemyAimPoint.x+nx-x,enemyAimPoint.z+nz-z,walkPos.x,walkPos.z,ACTUAL_BODY_GAP)))return moved;
  enemy.position.x=nx;enemy.position.z=nz;enemy.position.y+=fy(nx,nz)-fy(x,z);moved=true;
 }
 return true;
}
// A rig's animated chest is not its actor pivot. When a live pose shifts
// toward the player, resolve the remaining horizontal penetration along
// the same safe terrain-limited movement directions.
function separateAnimatedBodies(){
 if(!bodyEnemySolid()||Math.hypot(enemy.position.x-walkPos.x,enemy.position.z-walkPos.z)<DUEL_SPACE-.03)return;
 if(walkPos.y-fy(walkPos.x,walkPos.z)>3.9)return;
 let dx=enemyAimPoint.x-walkPos.x,dz=enemyAimPoint.z-walkPos.z,len=Math.hypot(dx,dz);
 if(len>=ACTUAL_BODY_GAP-.001||len<.001)return;
 const need=ACTUAL_BODY_GAP-len+.015,ux=dx/len,uz=dz/len,oldX=enemy.position.x,oldZ=enemy.position.z;
 enemyStep(ux*need,uz*need);
 const moved=(enemy.position.x-oldX)*ux+(enemy.position.z-oldZ)*uz;
 if(moved>.0001){enemy.updateMatrixWorld(true);if(enemyChest)enemyChest.getWorldPosition(enemyAimPoint);if(enemyHead)enemyHead.getWorldPosition(enemyLookPoint)}
 const left=Math.max(0,need-moved);
 if(left>.001)tryStep(-ux*left,-uz*left);
}
function clearArenaFX(){stompGuardAge=1;stompGuardFlash.visible=false;stompRootOffset=0;stompLandingLift=0;hideStompVisual();resetClash();clearHeavyEffects();for(const i of arrow3Impacts)clearArrow3Impact(i);arrow3Impacts.length=0;if(arrow3Carry){removeArrow3(arrow3Carry.f);arrow3Carry=null}if(arrow3Follow){removeArrow3(arrow3Follow);arrow3Follow=null}arrow3Camera.weight=0;arrow3Camera.ready=false;for(const d of arrow3Debris){scene.remove(d.mesh);d.mesh.geometry.dispose();d.mesh.material.dispose()}arrow3Debris.length=0;for(const w of swordFX.verticalWaves){scene.remove(w.mesh);w.mesh.material.dispose()}swordFX.verticalWaves.length=0;for(const f of combat.flights)scene.remove(f.mesh);combat.flights.length=0;for(const e of combat.hitFX){scene.remove(e.flash);e.flash.material.dispose()}combat.hitFX.length=0;for(const e of swordFX.redBursts){scene.remove(e.particles);e.particles.geometry.dispose();e.particles.material.dispose()}swordFX.redBursts.length=0;enemyRing.visible=enemyWarning.visible=enemyShockWave.visible=enemyDust.visible=false;enemyImpactAge=1;closeDuelFrame=0;swordFX.impact=null;swordFX.dust.visible=false;feedbackTime=0;arenaFeedback.textContent='';heroDamageFX.style.opacity='0'}
function resetArena(){gadaDrop=null;restoreGadaGrip();arena.reset();arenaEventIndex=0;enemy.position.copy(enemyHome);enemy.rotation.set(0,0,0);restoreEnemyPose();enemyVisualState='idle';enemyPoseAge=0;enemyPoseStart=null;enemyDeathAge=heroDeathAge=0;enemyWalkClock=0;enemyIdleTime=0;updateEnemyIdle(0);arenaResult.hidden=true;clearArenaFX();updateArenaHUD(0)}
function arenaRestart(modeName=arena.mode,difficulty='normal'){arena.setMode(modeName);modeTo('hero');arena.difficulty=difficulty;arenaMode.textContent=arena.mode==='practice'?'PRACTICE':'DUEL';arenaMode.setAttribute('aria-pressed',arena.mode==='practice'?'true':'false');updateArenaHUD(0)}
function arenaDamage(kind,power=1){const hit=arena.hitEnemy(kind,power);if(hit&&arena.mode==='duel'&&!arena.result){const d=new T.Vector3().subVectors(enemyAimPoint,walkPos).setY(0);if(d.lengthSq()>.001&&/^(charge|air|slam)$/.test(kind)){d.normalize();enemyStep(d.x*.12,d.z*.12)}}return hit}
// Sword auto-aim is intentional and independent of camera and analog direction.
// It uses the live demon position, including the practice target. No teleport,
// extra damage, or attack through terrain is introduced by the aim assist.
function swordAimTarget(){if(arena.result||arrow3Carry)return null;const data=readArenaInput();if(data.distance<.15||data.distance>45||!data.lineOpen)return null;return data.targetYaw+Math.PI}
function assistedMeleeHeading(fallback=wyaw+Math.PI){const aim=swordAimTarget();return aim===null?fallback:face+angleDelta(aim,face)}
function makeComboHeading(at=0){const aim=assistedMeleeHeading();return{from:face,delta:angleDelta(aim,face),target:aim,start:at,tracked:swordAimTarget()!==null}}
function refreshComboAim(heading,old,next,dt){if(!heading)return;const goal=swordAimTarget();if(goal!==null){heading.tracked=true;heading.target+=T.MathUtils.clamp(angleDelta(goal,heading.target),-dt*6,dt*6)}
 const u=next-heading.start;if(u<.25){face=heading.from+angleDelta(heading.target,heading.from)*T.MathUtils.smoothstep(u,0,.25)}else{const diff=angleDelta(heading.target,face);face+=T.MathUtils.clamp(diff,-dt*10,dt*10)}
}

// Use the ground pivot for steering and range. The chest is an animated
// projectile target and can swing past Veer during a close attack.
function beginHeroStompRecoil(){
 if(arena.result)return;
 const origin=stompOrigin||enemyAimPoint,dir=new T.Vector3(walkPos.x-origin.x,0,walkPos.z-origin.z);
 if(dir.lengthSq()<.001)dir.set(-Math.sin(face),0,-Math.cos(face));else dir.normalize();
 cancelCombat();clearStick();heroStompHits++;
 heroStompRecoil={dir,age:0,duration:arenaStats.stompHeroRecoil,travel:0,from:face,target:Math.atan2(-dir.x,-dir.z)};
 changePhase('stompRecoil');startSinglePose('Hero_Stomp_Recoil',true,.10);
}
function advanceHeroStompRecoil(dt){
 const st=heroStompRecoil;if(!st)return;
 const old=st.age;st.age=Math.min(st.duration,st.age+dt);
 const ease=t=>1-Math.pow(1-T.MathUtils.clamp(t/st.duration,0,1),2.5);
 const progress=arenaStats.stompHeroPush*(ease(st.age)-ease(old)),x=walkPos.x,z=walkPos.z;
 if(progress>1e-7)tryStep(st.dir.x*progress,st.dir.z*progress);
 st.travel+=Math.hypot(walkPos.x-x,walkPos.z-z);
 face=st.from+angleDelta(st.target,st.from)*T.MathUtils.smoothstep(st.age,0,.19);
}
function readArenaInput(){const v=walkPos.clone().sub(enemy.position),dist=Math.hypot(v.x,v.z),targetYaw=dist<.35?enemy.rotation.y:Math.atan2(v.x,v.z),enemyFloor=fy(enemy.position.x,enemy.position.z),heroFloor=fy(walkPos.x,walkPos.z),dodge=combat.dodge;
 let lineOpen=Math.abs(enemyFloor-heroFloor)<.8;for(let i=1;i<5&&lineOpen;i++){const f=i/5,h=fy(T.MathUtils.lerp(enemy.position.x,walkPos.x,f),T.MathUtils.lerp(enemy.position.z,walkPos.z,f));if(h>Math.max(enemyFloor,heroFloor)+.65)lineOpen=false}
 const coreDistance=Math.hypot(walkPos.x-enemyAimPoint.x,walkPos.z-enemyAimPoint.z);
 return{distance:dist,stompDistance:Math.hypot(walkPos.x-(stompOrigin?.x??enemyAimPoint.x),walkPos.z-(stompOrigin?.z??enemyAimPoint.z)),aggroDistance:coreDistance,bodyContact:dist<4.2&&coreDistance<=ACTUAL_BODY_GAP+.16,targetYaw,facing:enemy.rotation.y,lineOpen,parrying:!!dodge?.parry&&(dodge.held||dodge.age<dodge.guardEnd),invulnerable:combat.phase==='dodge'&&dodge&&!dodge.parry&&(dodge.defensive||(dodge.guardAge??dodge.age)>=.035)&&(dodge.guardAge??dodge.age)<Math.min(.76,dodge.duration*.75),airborne:walkPos.y-heroFloor>1.05};}
function handleArenaEvents(){for(;arenaEventIndex<arena.events.length;arenaEventIndex++){
 const e=arena.events[arenaEventIndex];if(e.type==='enemy-guarded'){arenaFeedback.textContent='GUARDED';feedbackTime=.45;flashStompGuard()}
 if(e.type==='enemy-hit'){arenaFeedback.textContent='−'+e.damage;feedbackTime=.55}
 if(e.type==='stomp-warning'){arenaFeedback.textContent='GROUND STOMP · DODGE!';feedbackTime=arenaStats.stompLand;playEnemyCue(true)}
 if(e.type==='stomp-land'){playEnemyImpact(1.35);swordFX.shakeAge=0;swordFX.shakePower=1.30}
 if(e.type==='warning'){arenaFeedback.textContent=e.heavy?'HEAVY ATTACK':'DODGE!';feedbackTime=.8;playEnemyCue(e.heavy)}
 if(e.type==='parry'&&combat.dodge){
  const guard=combat.dodge;
  guard.contactAge=guard.age;
  guard.heavy=e.heavy;guard.clashed=false;
  if(!guard.held){guard.guardEnd=guard.age+.15;guard.duration=guard.age+.38}
  arenaFeedback.textContent='PARRY!';feedbackTime=.7;
 }
 if(e.type==='perfect-dodge'){arenaFeedback.textContent='PERFECT DODGE';feedbackTime=.85}
 if(e.type==='enemy-dodged'){arenaFeedback.textContent='EVADED';feedbackTime=.6}
 if(e.type==='hero-hit'){arenaFeedback.textContent='−'+e.damage+' HP';feedbackTime=.65;playEnemyImpact();if(arena.result==='defeat'){cancelCombat();startSinglePose('Idle',false,.15)}else if(e.stomp){beginHeroStompRecoil()}else if(combat.phase==='draw'||combat.phase==='hold'||combat.phase==='swordCharge'){cancelCombat(combat.phase==='draw'||combat.phase==='hold');startSinglePose('Idle',false,.12)}}
 if(e.type==='strike'&&!e.parried){if(!e.hit)playEnemyImpact(.45);const point=enemyAimPoint.clone().addScaledVector(new T.Vector3(Math.sin(arena.lockYaw),0,Math.cos(arena.lockYaw)),1.25);point.y=fy(point.x,point.z)+.06;enemyShockWave.position.copy(point);enemyDust.position.copy(point);enemyDust.position.y+=.22;enemyImpactAge=0;enemyShockWave.visible=enemyDust.visible=true;enemyShockWave.material.color.setHex(e.heavy?0xf2975d:0xe7ba7f)}
 if(e.type==='victory'||e.type==='defeat'){clearStick();swordPress=null;arenaResultTitle.textContent=e.type==='victory'?'VICTORY':'DEFEAT';arenaHint.textContent=e.type==='victory'?'The arena is yours.':'Watch the warning. Dodge the strike, then counter.';$('retryEasy').hidden=e.type==='victory'}
 }
 if(arenaEventIndex>32){arena.events.splice(0,arenaEventIndex);arenaEventIndex=0}}
let enemyCueBuffer=null,enemyImpactBuffer=null;
function playEnemyCue(heavy){if(!hitAudio||hitAudio.state!=='running')return;const ac=hitAudio,osc=ac.createOscillator(),gain=ac.createGain();osc.type='triangle';osc.frequency.setValueAtTime(heavy?102:150,ac.currentTime);osc.frequency.exponentialRampToValueAtTime(heavy?56:83,ac.currentTime+.21);gain.gain.setValueAtTime(.0001,ac.currentTime);gain.gain.exponentialRampToValueAtTime(.055,ac.currentTime+.025);gain.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+.26);osc.connect(gain).connect(ac.destination);osc.start();osc.stop(ac.currentTime+.27)}
function playEnemyImpact(volume=1){if(!hitAudio||hitAudio.state!=='running')return;if(!enemyImpactBuffer){const ac=hitAudio,n=Math.floor(ac.sampleRate*.30);enemyImpactBuffer=ac.createBuffer(1,n,ac.sampleRate);const d=enemyImpactBuffer.getChannelData(0);let noise=0;for(let i=0;i<n;i++){const t=i/ac.sampleRate;noise=.72*noise+.28*(Math.random()*2-1);d[i]=(.31*Math.sin(2*Math.PI*(62*t+28*t*t))*Math.exp(-t*16)+noise*.36*Math.exp(-t*24))*Math.min(1,t/.004)}}const ac=hitAudio,src=ac.createBufferSource(),g=ac.createGain();src.buffer=enemyImpactBuffer;g.gain.value=.55*volume;src.connect(g).connect(ac.destination);src.start()}
function textIfChanged(el,value){if(el.textContent!==value)el.textContent=value}
const enemyLayerColors=['#398850','#ae842f','#a9463b','#426eae'];
let lastDisplayedEnemyHP=-1,lastDisplayedHeroHP=-1,lastDisplayedArenaMode='';
function pulseHealth(card){card.classList.remove('hit');void card.offsetWidth;card.classList.add('hit')}
for(const id of ['heroHealth','enemyHealth'])$(id).addEventListener('animationend',event=>{if(event.animationName==='hpGlint')$(id).classList.remove('hit')});
function updateEnemyHealthLayers(){
 const hp=arena.enemyHP,mode=arena.mode;
 if(hp===lastDisplayedEnemyHP&&mode===lastDisplayedArenaMode)return;
 if(mode==='duel'&&mode===lastDisplayedArenaMode&&lastDisplayedEnemyHP>hp)pulseHealth($('enemyHealth'));
 lastDisplayedEnemyHP=hp;lastDisplayedArenaMode=mode;
 const size=arenaStats.enemyLayerHP,layerCount=Math.ceil(hp/size),index=layerCount-1;
 const colorFor=n=>enemyLayerColors[(arenaStats.enemyLayers-1-n)%enemyLayerColors.length];
 const track=arenaEnemyBar.parentElement;
 track.style.background=mode==='practice'||layerCount<=1?'#242126':colorFor(index-1);
 arenaEnemyBar.style.background=mode==='practice'||layerCount===0?enemyLayerColors[0]:colorFor(index);
 arenaEnemyBar.style.transform='scaleX('+(mode==='practice'?1:layerCount?((hp-index*size)/size):0)+')';
 textIfChanged($('enemyHPText'),mode==='practice'?'∞':hp+' / '+arenaStats.enemy);
 textIfChanged($('enemyPercentText'),mode==='practice'?'':(layerCount?Math.ceil((hp-index*size)/size*100):0)+'%');
 textIfChanged($('enemyLayerText'),mode==='practice'?'':'X'+layerCount);
}
function updateBowLevelHUD(){
 const level=$('bowLevel');
 const aiming=combat.held&&(combat.phase==='draw'||combat.phase==='hold')&&!arena.result;
 level.hidden=!aiming;
 textIfChanged(level,aiming?(bowLevelAt(combat.holdAge)===3?'BOW LV 3 • READY':bowLevelAt(combat.holdAge)===2?'BOW LV 2':'BOW LV 1'):'');
}
function updateArenaHUD(elapsed){
 updateBowLevelHUD();
 feedbackTime=Math.max(0,feedbackTime-elapsed);if(!feedbackTime)textIfChanged(arenaFeedback,'');heroDamageFX.style.opacity=(arena.heroHurt*.8).toFixed(2);if(lastDisplayedHeroHP>arena.heroHP)pulseHealth($('heroHealth'));lastDisplayedHeroHP=arena.heroHP;arenaHeroBar.style.transform='scaleX('+arena.heroHP/arenaStats.hero+')';updateEnemyHealthLayers();textIfChanged($('heroHPText'),Math.ceil(arena.heroHP/arenaStats.hero*100)+'%');textIfChanged(arenaStatus,arena.mode==='practice'?'TRAINING • NO DAMAGE':arena.result?'':arena.state==='stomp'?'GROUND STOMP · DODGE!':arena.state==='windup'?'INCOMING ATTACK':arena.state==='recover'||arena.state==='hurt'?'COUNTER NOW':arena.state==='evade'?'DANAV EVADING':arena.engaged?'DUEL':'APPROACH THE DANAV');const cls=arena.state==='windup'?'warn':arena.state==='recover'||arena.state==='hurt'?'counter':'';if(arenaStatus.className!==cls)arenaStatus.className=cls}
function updateArena(dt,elapsed){
 if(mode!=='hero')return;clearEnemyStaggerFloor();clearStompFloor();if(arrow3Carry&&advanceArrow3Carry(elapsed)){handleArenaEvents();updateArenaHUD(elapsed);updateArrow3Debris(elapsed);return}updateArrow3Debris(elapsed);const sim=dt*combat.slow,input=readArenaInput();arena.tick(sim,input);
 const state=arena.mode==='practice'?'idle':arena.state;
 if(state==='stomp'&&!stompOrigin){stompOrigin=enemyAimPoint.clone();stompOrigin.y=fy(stompOrigin.x,stompOrigin.z)}
 if(state!=='stomp')hideStompVisual();
 let walking=false;
 if(state==='approach'&&input.distance>arenaStats.near&&input.lineOpen){const step=Math.min(arenaStats.approachSpeed*sim,Math.max(0,input.distance-arenaStats.near+.001));walking=enemyStep(Math.sin(input.targetYaw)*step,Math.cos(input.targetYaw)*step);if(walking)enemyWalkClock+=sim;}
 // A blocked swing rebounds instead of following through Veer.
 const rebound=state==='recover'&&arena.lastAttackParried;
 const stopTime=.79+.18*T.MathUtils.smoothstep(input.distance,1.36,3.1);
 const pose=(state==='approach'&&!walking)||(rebound&&arena.age>.43)?'idle':state;
 if(pose!==enemyVisualState){enemyPoseStart=enemyBones.map(b=>({p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()}));enemyVisualState=pose;enemyPoseAge=0;if(state==='defeated'){startGadaDrop();enemyDeathStartY=enemy.position.y;const old=enemy.rotation.z;enemy.rotation.z=-Math.PI*.48;restoreEnemyPose();enemyFallPose(1);enemy.updateMatrixWorld(true);let min=Infinity;const v=new T.Vector3();enemy.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i++){o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);min=Math.min(min,v.y-fy(v.x,v.z))}});enemyDeathEndY=enemyDeathStartY-(Number.isFinite(min)?min:0)+.02;enemy.rotation.z=old;}}enemyPoseAge+=sim;
 if(!arena.result&&arena.mode==='duel'&&arena.engaged&&['idle','approach','windup','hurt','evade'].includes(state)){
  const evadeTurn=state==='evade'?arena.evadeDir*.62*Math.sin(Math.PI*T.MathUtils.clamp(arena.age/.65,0,1)):0;const heading=state==='windup'&&arena.age>=.22?arena.lockYaw:input.targetYaw+evadeTurn;enemy.rotation.y+=T.MathUtils.clamp(angleDelta(heading,enemy.rotation.y),-sim*5.3,sim*5.3);
 }

 if(state==='evade'){const yaw=input.targetYaw+arena.evadeDir*Math.PI*.5;const speed=arenaStats.evadeSpeed*Math.sin(Math.PI*T.MathUtils.clamp(arena.age/.65,0,1));enemyStep(Math.sin(yaw)*speed*sim,Math.cos(yaw)*speed*sim)}
 restoreEnemyPose();
 if(walking){sampleEnemy('Walking',enemyWalkClock%enemyClips.get('Walking').duration)}
 else if(state==='stomp')poseEnemyStomp();
 else if(state==='windup'){const u=T.MathUtils.clamp(arena.age/arena.windupDuration(),0,1);sampleEnemy('Attack',input.parrying?Math.min(stopTime,1.10*u):1.10*u);if(arena.heavy)heavyGadaPose(u*.52)}
 else if(rebound){
  if(pose==='idle')updateEnemyIdle(sim);
  else sampleEnemy('Attack',stopTime-.34*T.MathUtils.smoothstep(arena.age,.035,.43));
 }
 else if(state==='recover'){const u=T.MathUtils.clamp(arena.age/arena.attackRecovery(),0,1);sampleEnemy('Attack',1.10+1.70*u);if(arena.heavy)heavyGadaPose(.52+.48*u)}
 else if(state==='evade'){sampleEnemy('Walking',(.2+arena.age*1.6)%enemyClips.get('Walking').duration);const b=enemyBones.find(b=>/Spine2$/.test(b.name));if(b)b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(-.18*Math.sin(arena.age/.65*Math.PI),0,.24*arena.evadeDir*Math.sin(arena.age/.65*Math.PI))))}
 else if(state==='defeated'){enemyDeathAge+=elapsed;const u=T.MathUtils.smoothstep(enemyDeathAge,0,1.25);enemy.rotation.z=-u*Math.PI*.48;enemyFallPose(u);enemy.position.y=T.MathUtils.lerp(enemyDeathStartY,enemyDeathEndY,u);}
 else updateEnemyIdle(sim);
 if(arena.enemyHurt>0&&state!=='defeated'){const w=Math.sin(Math.PI*T.MathUtils.clamp(arena.enemyHurt/.48,0,1));for(const b of enemyBones){if(/Spine1$|Spine2$/.test(b.name))b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(-.16*w,.15*w,.09*w)));if(/Head$/.test(b.name))b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(-.14*w,0,-.07*w)))}}
 if(enemyPoseStart){const w=T.MathUtils.smoothstep(enemyPoseAge,0,.16);enemyBones.forEach((b,i)=>{b.position.lerp(enemyPoseStart[i].p,1-w);b.quaternion.slerp(enemyPoseStart[i].q,1-w);b.scale.lerp(enemyPoseStart[i].s,1-w)});if(w>=1)enemyPoseStart=null;}
 advanceEnemyParryStagger(sim);poseEnemyParryStagger();
 advanceGadaDrop(elapsed);enemy.updateMatrixWorld(true);plantEnemyStaggerFeet();plantStompFeet();if(enemyChest)enemyChest.getWorldPosition(enemyAimPoint);if(enemyHead)enemyHead.getWorldPosition(enemyLookPoint);if(state!=='stomp'||arena.age<arenaStats.stompPrep||arena.age>=arenaStats.stompLand)separateAnimatedBodies();
 updateStompVisual();updateStompGuard(elapsed);
 enemyShadow.position.set(enemyAimPoint.x,fy(enemyAimPoint.x,enemyAimPoint.z)+.035,enemyAimPoint.z);enemyShadow.visible=true;if(state==='defeated'){enemyShadow.scale.set(3.2,1.25,1);enemyShadow.rotation.set(-Math.PI/2,0,-enemy.rotation.y);enemyShadow.material.opacity=.72}else{enemyShadow.scale.setScalar(CHARACTER_SCALE*1.25);enemyShadow.rotation.set(-Math.PI/2,0,0);enemyShadow.material.opacity=.85}
 const warning=state==='windup';enemyWarning.visible=warning;enemyRing.visible=warning;
 if(warning){const u=T.MathUtils.clamp(arena.age/arena.windupDuration(),0,1),range=arena.heavy?arenaStats.heavyRange:arenaStats.hitRange;enemyRing.position.set(enemy.position.x,fy(enemy.position.x,enemy.position.z)+.045,enemy.position.z);enemyRing.rotation.set(-Math.PI/2,0,arena.lockYaw-Math.PI/2);enemyRing.scale.setScalar(range);enemyRing.geometry=arena.heavy?enemyRingHeavy:enemyRingNormal;enemyRing.material.color.setHex(arena.heavy?0xf55b40:0xe8a54b);enemyRing.material.opacity=.20+.55*u;enemyWarning.position.copy(enemyLookPoint).add(new T.Vector3(0,.45,0));enemyWarning.material.opacity=.35+.65*u;enemyWarning.scale.setScalar(.58+.26*u)}
 handleArenaEvents();if(arena.result==='victory'&&enemyDeathAge>=1.25||arena.result==='defeat'&&heroDeathAge>=.92)arenaResult.hidden=false;enemyImpactAge+=elapsed;if(enemyImpactAge<.49){const k=enemyImpactAge/.49;enemyShockWave.scale.setScalar(.3+2.1*k);enemyShockWave.material.opacity=.6*(1-k);enemyDust.scale.setScalar(.55+2.8*k);enemyDust.material.opacity=.59*(1-k)}else enemyShockWave.visible=enemyDust.visible=false;updateArenaHUD(elapsed);
}
function updateHeroReaction(elapsed){if(arena.mode!=='duel')return;
 if(heroStompRecoil){const u=heroStompRecoil.age/heroStompRecoil.duration,w=Math.sin(Math.PI*T.MathUtils.clamp(u/.75,0,1))*(1-u);
  for(const b of playerRecoilBones)b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(-.19*w,.04*w,.07*w)));
 }
if(arena.heroHurt>0&&combat.phase==='idle'){const w=Math.sin(Math.PI*T.MathUtils.clamp(arena.heroHurt/.4,0,1));for(const b of playerRecoilBones)b.quaternion.multiply(recoilQuat.setFromEuler(new T.Euler(-.11*w,.10*w,.07*w)))}if(arena.result==='defeat'){heroDeathAge+=elapsed;const u=T.MathUtils.smoothstep(heroDeathAge,0,.9);avatar.rotation.z=-u*1.35;avatar.position.y-=u*.22}else avatar.rotation.z=0;}
$('arenaMode').addEventListener('pointerup',e=>{e.preventDefault();unlockHitAudio();arenaRestart(arena.mode==='duel'?'practice':'duel')});$('retryArena').addEventListener('pointerup',e=>{e.preventDefault();arenaRestart(arena.mode,arena.difficulty)});$('retryEasy').addEventListener('pointerup',e=>{e.preventDefault();arenaRestart('duel','easy')});

let dodgeFocusAmount=0;
function updateDodgeFocus(elapsed){const active=combat.phase==='dodge'&&combat.dodge?.defensive;const goal=active?.84:0;dodgeFocusAmount+=(goal-dodgeFocusAmount)*(1-Math.exp(-elapsed*(active?18:12)));$('dodgeFocus').style.opacity=dodgeFocusAmount.toFixed(3)}
// Pose-following soft silhouette, projected along the existing sun. These
// two tiny canvas masks replace any real-time shadow pass: 2 extra draws,
// no depth-map renders, no model changes and no collision.
function makePoseShadow(root,rig,scale,name){
 const bones={},names=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase'];
 for(const n of names){const bone=rig.find(b=>b.name.endsWith(n));if(bone)bones[n]=bone}
 const segments=[['Hips','Spine2',.40],['Spine','Neck',.36],['LeftArm','RightArm',.26],['Neck','Head',.17],['LeftArm','LeftForeArm',.17],['LeftForeArm','LeftHand',.12],['RightArm','RightForeArm',.17],['RightForeArm','RightHand',.12],['Hips','LeftUpLeg',.30],['Hips','RightUpLeg',.30],['LeftUpLeg','LeftLeg',.225],['LeftLeg','LeftFoot',.16],['LeftFoot','LeftToeBase',.13],['RightUpLeg','RightLeg',.225],['RightLeg','RightFoot',.16],['RightFoot','RightToeBase',.13]];
 const mask=document.createElement('canvas'),textureCanvas=document.createElement('canvas');mask.width=mask.height=textureCanvas.width=textureCanvas.height=128;
 const ctx=mask.getContext('2d'),out=textureCanvas.getContext('2d'),tex=new T.CanvasTexture(textureCanvas);tex.generateMipmaps=false;tex.minFilter=tex.magFilter=T.LinearFilter;
 const geometry=new T.PlaneGeometry(1,1,8,8);geometry.rotateX(-Math.PI/2);const attr=geometry.attributes.position,unit=Float32Array.from(attr.array);attr.setUsage(T.DynamicDrawUsage);
 const o=new T.Mesh(geometry,new T.MeshBasicMaterial({map:tex,color:0x282520,transparent:true,opacity:.30,depthWrite:false,toneMapped:false,side:T.DoubleSide}));o.name=name+' directional pose shadow';o.frustumCulled=false;o.renderOrder=1;scene.add(o);
 return {root,bones,segments,scale,mask,ctx,out,tex,o,unit,attr,projections:Object.fromEntries(names.map(n=>[n,new T.Vector3()])),count:0,length:0,refresh:0,extent:0,poseKey:'',world:new T.Vector3()};
}
const enemyShadowRig=[];enemyAsset.scene.traverse(o=>{if(o.isBone)enemyShadowRig.push(o)});
const heroCast=makePoseShadow(avatar,skeleton.bones,1,'Veer'),enemyCast=makePoseShadow(enemy,enemyShadowRig,1.47,'Danav');
// Position mapping follows the sign of the real sun (-80,110,45).
function castPoint(p,y,result){const h=Math.max(0,p.y-y);result.set(p.x+h*.727,y,p.z-h*.409);return result}
function paintPoseShadow(state,groundY,air,hero){
 const {root,bones,segments,scale,ctx,out,mask,tex,o,unit,attr,projections}=state;
 root.updateMatrixWorld(true);let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 const include=v=>{minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minZ=Math.min(minZ,v.z);maxZ=Math.max(maxZ,v.z)};
 for(const n in bones){state.world.setFromMatrixPosition(bones[n].matrixWorld);castPoint(state.world,groundY,projections[n]);include(projections[n])}
 if(!Number.isFinite(minX)){o.visible=false;return}
 // Actual sword shadow follows the existing sword (not a synthetic swing).
 let bladeA=null,bladeB=null;if(hero&&swordAsset.scene.visible){bladeA=castPoint(swordOrigin(),groundY,new T.Vector3());bladeB=castPoint(swordTip(),groundY,new T.Vector3());include(bladeA);include(bladeB)}
 const extent=Math.max(3.4,maxX-minX,maxZ-minZ)+2.0*scale+Math.min(1.6,air*.22),cx=(maxX+minX)*.5,cz=(maxZ+minZ)*.5,pp=128/extent;
 state.length=Math.hypot(maxX-minX,maxZ-minZ);state.extent=extent;state.poseKey=Object.keys(bones).map(n=>`${Math.round((projections[n].x-cx)*100)},${Math.round((projections[n].z-cz)*100)}`).join(';');state.count++;
 const X=p=>64+(p.x-cx)*pp,Z=p=>64+(p.z-cz)*pp;ctx.clearRect(0,0,128,128);ctx.strokeStyle=ctx.fillStyle='#fff';ctx.lineCap='round';ctx.lineJoin='round';
 const line=(a,b,width)=>{ctx.lineWidth=Math.max(1,width*2*scale*pp);ctx.beginPath();ctx.moveTo(X(a),Z(a));ctx.lineTo(X(b),Z(b));ctx.stroke()};
 for(const [a,b,w] of segments)if(bones[a]&&bones[b])line(projections[a],projections[b],w);
 if(bones.Head){const h=projections.Head;ctx.beginPath();ctx.arc(X(h),Z(h),.29*scale*pp,0,Math.PI*2);ctx.fill()}
 if(bladeA&&bladeB)line(bladeA,bladeB,.055);
 out.clearRect(0,0,128,128);out.filter=`blur(${1.0+Math.min(4,air*.65)}px)`;out.drawImage(mask,0,0);out.filter='none';tex.needsUpdate=true;
 // Follow floor and low stair treads. The shadow is clipped rather than
 // stretched over a vertical wall or onto the rooftop collision height.
 o.position.set(cx,groundY+.065,cz);for(let i=0;i<attr.count;i++){const x=unit[i*3]*extent,z=unit[i*3+2]*extent,h=fy(cx+x,cz+z),dy=h-groundY;attr.setXYZ(i,x,Math.abs(dy)<1.45?dy:-.55,z)}attr.needsUpdate=true;o.material.opacity=(hero?.37:.33)/(1+.20*air);o.visible=true;
}
function updateArenaContactShadows(elapsed){
 const h=fy(walkPos.x,walkPos.z),heroAir=Math.max(0,avatar.position.y-h),enemyAir=Math.max(0,stompLandingLift||0),eh=fy(enemyAimPoint.x,enemyAimPoint.z);
 shadow.position.y=h+.075;enemyShadow.position.y=eh+.075;
 shadow.material.opacity=.90/(1+.38*heroAir);shadow.scale.setScalar(CHARACTER_SCALE*(1+.08*Math.min(3,heroAir)));if(arena.state==='stomp')enemyShadow.material.opacity=.85/(1+.20*enemyAir);
 // Limit texture updates to 25 Hz and use already animated joint matrices.
 for(const [s,y,a,hero] of [[heroCast,h,heroAir,true],[enemyCast,eh,enemyAir,false]]){s.refresh+=elapsed;if(s.count===0||s.refresh>=.040){s.refresh=s.refresh%.040;paintPoseShadow(s,y,a,hero)}}
}
// Consume the full frame interval without skipping collisions or animation
// events. The frame loop already bounds stalls and resets on visibility changes.
function update(dt,elapsed=dt){
 headAlignment.restore();
 const steps=Math.ceil(elapsed/.04)||1,step=elapsed/steps;
 for(let i=0;i<steps;i++)simulate(step,step);
 headAlignment.align();
 expression.update(elapsed,walkPos,combat,enemyLookPoint,arena,face);
 updateArenaContactShadows(elapsed);
}
function simulate(dt,elapsed){pollGamepad(dt);updateArena(dt,elapsed);advanceSwordPress(elapsed);combatTick(dt,elapsed);moveMode(dt*combat.slow,elapsed);const rate=combat.phase==='draw'||combat.phase==='hold'?.5:1;mixer.update(combat.phase==='combo'?combat.comboDt:combat.phase==='airSlam'?combat.airDt:combat.phase==='swordCharged'?combat.chargeDt:combat.phase==='dodge'?combat.dodge?.dt??0:dt*rate);blendSnapshot(elapsed);settleVaultPose(elapsed);groundChargePose();groundFinisherPose();poseBowFeet();tensionBowDraw();prepareRollBowPose(elapsed);updateProps();guideSwordPose();if(combat.dodge?.parry)poseParry(combat.dodge);updateChargeVisual();aimHead(elapsed);updateHeroReaction(elapsed);updateSwordFX(elapsed);updateDodgeFocus(elapsed);afterPose();handleArenaEvents();updateBowLevelHUD()}
const renderBudget=new RenderBudget(Math.min(devicePixelRatio,1.5));let last=performance.now();function frame(t){const elapsed=Math.min(Math.max((t-last)/1000,0),.25);last=t;if(!document.hidden){const previous=renderBudget.scale,next=renderBudget.sample(elapsed);if(Math.abs(next-previous)>.001)r.setPixelRatio(next);update(elapsed);r.render(scene,cam)}requestAnimationFrame(frame)}
document.addEventListener('visibilitychange',()=>{last=performance.now();renderBudget.resetTiming()});
modeTo('hero');document.querySelector('[data-speed=walk]').style.background='#997348';window.mapQA={model,scene,cam,r,fy,shadowVisualQA:()=>({hero:{count:heroCast.count,pose:heroCast.poseKey,length:heroCast.length,extent:heroCast.extent,position:heroCast.o.position.toArray(),visible:heroCast.o.visible},enemy:{count:enemyCast.count,pose:enemyCast.poseKey,length:enemyCast.length,extent:enemyCast.extent,position:enemyCast.o.position.toArray(),visible:enemyCast.o.visible},realTimeShadowMap:r.shadowMap.enabled}),tryStep,enemyStep,terrainClear,bodyMoveClear,bodySpace:DUEL_SPACE,bodyRadius:HERO_BODY_RADIUS,actualBodyGap:ACTUAL_BODY_GAP,stompQA:()=>({heroHits:heroStompHits,heroRecoil:heroStompRecoil?{age:heroStompRecoil.age,travel:heroStompRecoil.travel}:null,guard:arena.state==='stomp'&&arena.age<arenaStats.stompLand+arenaStats.stompWave,origin:stompOrigin?.toArray(),wave:stompWaveRing.visible,radius:stompWaveRing.scale.x,dust:stompDust.visible,lift:stompLandingLift,warning:stompWarningRing.visible,pivotOffset:stompRootOffset}),enemyParryStagger:()=>enemyParryStagger?{age:enemyParryStagger.age,travel:enemyParryStagger.travel,stepAmount:enemyParryStagger.stepAmount}:null,walkPos,modeTo,update,keys:()=>keys,triangles:villageTriangles,ground,villageFit,spawn,enemy,enemyTriangles,enemyAimPoint,enemyLookPoint,enemyStance,enemyIdleBones,arena,arenaRestart,arenaDamage,readArenaInput,renderBudget,padInput,gadaPivot,gadaAsset,gadaTriangles,enemyRightHand,arrow3:()=>({carry:arrow3Carry?{stage:arrow3Carry.stage,distance:arrow3Carry.distance,pinAge:arrow3Carry.pinAge,wall:arrow3Carry.wall?.toArray(),progress:arrow3Carry.age/arrow3Carry.duration,contactAge:arrow3Carry.contactAge,downAge:arrow3Carry.downAge,recoverAge:arrow3Carry.recoverAge}:null,stats:{...arrow3Stats},follow:!!arrow3Follow,cameraWeight:arrow3Camera.weight,impact:arrow3Impacts.map(x=>({age:x.age,point:x.point.toArray(),flash:x.sprites.map(y=>({kind:y.kind,opacity:y.o.material.opacity,scale:y.o.scale.x})),dust:x.dust.length})),shake:swordFX.shakeAge,shakePower:swordFX.shakePower}),findArrow3Wall,bowGait};
window.veerQA={rollBowQA:()=>({queued:combat.rollBow?{...combat.rollBow}:null,transfer:combat.bowTransfer?{...combat.bowTransfer}:null,equipped:combat.bowPreEquipped,phase:combat.phase}),releaseDodgeHold,swordPressStart,swordPressEnd,expression,clash,airPound,AIR_SLAM_LAND,heavyCharge,heavyWaves,heavyDebris,heavyContacts,HEAVY_IMPACT,importedCombo,importedImpactLog,importedTrailMesh,importedDustBursts,avatar,mixer,clips,actions,skeleton,play:previewMotion,speed:n=>speedName=n,mode:()=>mode,current:()=>current,shot:()=>shot,face:()=>face,swordPivot,bowPivot,legacy,rightHand,leftHand,prop:n=>{selectedProp=n},stick,swordBack,bowBack,torso,cameraAngles:()=>({yaw:wyaw,pitch:wpitch,zoom:zoomDistance}),comboCamera:()=>({...comboCamera}),clearStick,combat,beginSword,beginHeavyCombo,beginBow,releaseBow,beginTraverse,beginDodge,dodgeMoves,findVault,traverseClip,runningJumpClip,airSlamClip,groundComboOriginal,chargeHoldClip,chargeReleaseClip,chargeSparks,chargeAura,swordFX,swordTip,swordOrigin,headBone,headForwardLocal,neckBone,jogRuntime,sprintRuntime,swordAsset,frontBowClip,frontDrawLength,arrowTipGlow,bowCorona,solarMotes,bowOrb,solarParticles,bowChargeQA:()=>({level:bowLevelAt(combat.holdAge),age:combat.holdAge,orbRadius:bowOrb.scale.x,orbVisible:bowOrb.visible,red:bowOrbColor.toArray(),sources:solarSources.map(s=>({kind:s.kind,p:s.p.toArray()})),ribbons:solarMotes.visible,particles:solarParticles.visible,ribbonOpacity:solarMotes.material.opacity,particleOpacity:solarParticles.material.opacity,particleSize:solarParticles.material.size,camera:arrow3Camera.weight}),poseTransition:()=>poseTransition};
// The first real frame is ready before the artwork can fade. No fixed loading delay.
r.render(scene,cam);window.mapReady=true;window.veerLoadingReady?.();requestAnimationFrame(frame)
})().catch(e=>{document.getElementById('status').textContent='Map / Veer import failed: '+e.message;window.veerLoadingFailed?.();console.error(e)})
