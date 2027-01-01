// V43 facial rig. All authoring coordinates are bind-space millimetres.
// No modifications to the source skeleton, material maps or animation mixer.
async function createVeerExpression(T,model,head){
 const buffer=await (await fetch('assets/veer-expression.bin')).arrayBuffer();
 let body;
 model.traverse(o=>{if(o.isSkinnedMesh)body=o});
 const geo=body.geometry,sk=body.skeleton,headID=sk.bones.indexOf(head);
 const [base,added,kept,faces]=new Uint32Array(buffer,0,4);
 if(base!==geo.attributes.position.count||headID!==5)throw Error('Unexpected Veer rig');
 const patch=new Float32Array(buffer,16,added*17);
 const offset=16+patch.byteLength,keep=new Uint16Array(buffer,offset,kept);
 const faceIndices=new Uint16Array(buffer,offset+2*kept,faces*3);
 const hairMask=new Uint8Array(buffer,offset+2*kept+faceIndices.byteLength,base);
 const indices=new Uint16Array((kept+faces)*3);
 for(let i=0;i<kept;i++){
  for(let j=0;j<3;j++)indices[i*3+j]=geo.index.array[keep[i]*3+j];
 }
 indices.set(faceIndices,kept*3);
 geo.setIndex(new T.BufferAttribute(indices,1));
 for(const [key,start] of [['position',0],['normal',3],['uv',6],['skinIndex',8],['skinWeight',12]]){
  const src=geo.attributes[key],n=src.itemSize;
  const data=new src.array.constructor((base+added)*n);
  data.set(src.array);
  for(let i=0;i<added;i++)for(let k=0;k<n;k++){
   data[(i+base)*n+k]=patch[i*17+start+k]*(key==='position'?.001:1);
  }
  geo.setAttribute(key,new T.BufferAttribute(data,n,src.normalized));
 }
 const {position,skinWeight,skinIndex}=geo.attributes;
 position.setUsage(T.DynamicDrawUsage);
 const p=position.array,rest=p.slice(),sm=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp;
 const eye=[],jaw=[],brow=[],hair=[],seam=[],rim=[[],[]];
 // The mouth has independent upper/lower boundaries. Keep the surrounding
 // skin bound to the same head frame as the dental arches.
 for(let i=base;i<base+added;i++){
  const o=(i-base)*17,x=patch[o],y=patch[o+1],z=patch[o+2],r=patch[o+16];
  if(Math.abs(r)===3&&Math.abs(y-lip(x))<.08&&r===3)seam.push([x,y,z]);
  if(Math.abs(r)===1){
   const cx=x<0?-38:37,u=(x-cx)/20;
   const h=(x<0?1741.5:1742.25)+(x<0?-.6:.6)*u+(r>0?7.7:-7.4)*Math.max(0,1-u*u)**.72;
   if(Math.abs(h-y)<.65)rim[r>0?1:0].push([x,y,z]);
  }
 }
 for(const path of [seam,...rim])path.sort((a,b)=>a[0]-b[0]);
 function sample(path,x,k){
  let j=1;
  while(j<path.length-1&&path[j][0]<x)j++;
  const a=path[j-1],b=path[j];
  return T.MathUtils.lerp(a[k],b[k],clamp((x-a[0])/Math.max(.00001,b[0]-a[0]),0,1));
 }
 function lip(x){return 1667.3+2.5*(1-(x/31)**2)-.65*Math.exp(-((x/5)**2))}
 for(let i=0;i<position.count;i++){
  const j=i*3,x=rest[j]*1000,y=rest[j+1]*1000,z=rest[j+2]*1000;
  if(y<1580)continue;
  const ax=Math.abs(x),r=i<base?0:patch[(i-base)*17+16];
  // Keep both cheeks, temples and the chin in the same rigid frame as
  // the eye sockets. Blend below the jawline and behind the ears, away
  // from the visible face. Use bind coordinates so UV seam copies agree.
  const jawline=1650-40*sm(z,10,78);
  const lock=sm(y,jawline-36,jawline)*sm(z,-42,0);
  if(lock){
   const start=i*4;
   let headSlot=-1;
   for(let k=start;k<start+4;k++){
    if(skinIndex.array[k]===headID)headSlot=k;
   }
   if(headSlot>=0){
    for(let k=start;k<start+4;k++)skinWeight.array[k]*=1-lock;
    skinWeight.array[headSlot]+=lock;
   }
  }
  if(i<base&&hairMask[i]){
   const side=sm(ax,72,125),back=sm(-z,42,135),curl=sm(y,1770,1810)*(1-sm(y,1820,1860))*sm(-x,42,90);
   const w=Math.max(side*.85,back*(1-sm(y,1700,1830)),curl,sm(y,1830,1900)*.22);
   if(w>.01)hair.push([j,w*.001,Math.sign(x),back]);
   continue;
  }
  if(z<20)continue;
  if((r===1||r===-1||r===2)&&y>1720&&y<1766){
   const lo=sample(rim[0],x,1),hi=sample(rim[1],x,1),h=hi-lo;
   if(h<.02)continue;
   const lowZ=sample(rim[0],x,2),topZ=sample(rim[1],x,2);
   if(r===2){
    // Retain the original iris and sclera on a curved, movable surface.
    const t=clamp((y-lo)/h,0,1),center=sm(t,0,.32)*(1-sm(t,.72,1))*sm(h,1,10);
    const iris=center*(1-sm(Math.abs(x-(x<0?-38:37)),7,18));
    rest[j+2]=p[j+2]=(lowZ+(topZ-lowZ)*t+2.2*4*t*(1-t)*h/15)*.001;
    eye.push([j,iris*.001,(topZ-lowZ)/h]);
   }
  }
  if(y>1750&&y<1782&&ax<68){
   const w=sm(y,1750,1759)*(1-sm(y,1768,1782))*sm(ax,2,18)*(1-sm(ax,42,68));
   if(w)brow.push([j,w*.001]);
  }
  if(y<1690&&ax<73){
   const dy=y-lip(x),lower=r===-3||(r!==3&&dy<0);
   const chin=sm(y,1605,1630)*sm(z,20,95)*(1-sm(ax,24,73));
   const lips=(1-sm(ax,13,31))*(1-sm(Math.abs(dy),0,lower?18:7))*sm(z,80,97);
   // Keep the lip corners welded. Jaw hinge is near the ears, behind the chin.
   const hinge=lower?chin*sm(-dy,0,20):0;
   jaw.push([j,hinge,(lower?-1:1)*lips,sm(ax,4,26)*lips*Math.sign(x)]);
  }
 }
  // Volumetric lid strips follow the socket rim, arch over the eye and
 // turn back under the lash line. Only update them while blinking.
 function buildLids(){
  const rows=[],colors=[],idx=[];
  for(const side of [-1,1])for(const upper of [false,true]){
   const cx=side<0?-38:37;
   const profile=upper?[.45,.67,.89,1,.87,.54,.17,.034,.025]:[.66,.80,.9,.94,.91,.80,.64,.27,.09];
   const steps=[0,.12,.28,.48,.7,.86,.95,1,1];
   const stride=steps.length;
   for(let k=0;k<=32;k++){
    const x=cx-20+k*1.25;
    const lo=sample(rim[0],x,1),hi=sample(rim[1],x,1);
    const z0=sample(rim[0],x,2),z1=sample(rim[1],x,2);
    for(let j=0;j<stride;j++){
     const i=rows.length;
     const shade=profile[j]*(.67+.33*Math.sin(k*Math.PI/32));
     colors.push(.59*shade,.287*shade,.143*shade);
     rows.push({x,lo,hi,z0,z1,upper,u:steps[j],edge:j===stride-1});
     if(k&&j){
      if(upper)idx.push(i-stride-1,i-stride,i,i-stride-1,i,i-1);
      else idx.push(i-stride-1,i,i-stride,i-stride-1,i-1,i);
     }
    }
   }
  }
  const g=new T.BufferGeometry(),a=new T.Float32BufferAttribute(new Float32Array(colors.length),3);
  g.setAttribute('position',a);
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(idx);
  const lids=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.82,side:T.DoubleSide}));
  lids.name='Veer rolling eyelids';
  lids.frustumCulled=false;
  lids.matrixAutoUpdate=false;
  lids.matrix.multiplyMatrices(sk.boneInverses[headID],body.bindMatrix);
  head.add(lids);
  lids.visible=false;
  return blink=>{
   lids.visible=blink>.005;
   if(!lids.visible)return;
   for(let i=0;i<rows.length;i++){
    const {x,lo,hi,z0,z1,upper,u,edge}=rows[i];
    const h=hi-lo,t=upper?1-.71*u*blink:.30*u*blink;
    const roll=4*t*(1-t)*h/15;
    const depth=z0+(z1-z0)*t+4.5*roll+(edge?-2.9:0)+.55+(upper?.45:0)*u;
    a.setXYZ(i,x*.001,(lo+t*h-(upper?0:2.7*blink*(1-u)*Math.min(h/7,1)))*.001,depth*.001);
   }
   a.needsUpdate=true;
   g.computeVertexNormals();
  };
 }
 const lids=buildLids();
 const mouth=makeMouth();
 function makeMouth(){
  const coords=[],colors=[],movement=[],tri=[];
  function vertex(x,y,z,color,down=0,back=0){
   colors.push(...color);movement.push([down,back]);
   return coords.push(x*.001,y*.001,z*.001)/3-1;
  }
  function quad(a,b,c,d){tri.push(a,b,c,a,c,d)}
  // A recessed pocket, including the inner edges of both lips.
  const arch=x=>sample(seam,x,2);
  let prev;
  for(const [x,y,z] of seam){
   const w=1-sm(Math.abs(x),13,31);
   const row=[
    vertex(x,y+.18,z-.1,[.14,.038,.027],2.4*w),
    vertex(x,y+3,z-6,[.050,.009,.006],2.4*w),
    vertex(x,y+1,z-17,[.009,.002,.002]),
    vertex(x,y-3,z-17,[.013,.002,.003],-12*w),
    vertex(x,y-3,z-7,[.069,.011,.012],-12*w),
    vertex(x,y-.18,z-.1,[.16,.035,.027],-12*w,-2*w)
   ];
   if(prev)for(let k=0;k<5;k++)quad(prev[k],row[k],row[k+1],prev[k+1]);
   prev=row;
  }
  // Rounded individual incisors and canines follow the curvature of the lip.
  for(const lower of [false,true])for(const side of [-1,1]){
   let x0=0;
   for(const width of (lower?[5.5,5.8,6,5]:[7.8,6.2,5.4,4])){
    const x=side*(x0+width/2),z=arch(x)-(lower?8:6.5);
    const front=lip(x)+(lower?-4:-1.55),scale=(lower?.43:.78)*(1-.60*sm(x0,3,22));
    let last;
    for(const [v,r,light] of [[0,.74,.76],[.7,.96,1],[3,1,.88],[6,.87,.38]]){
     const ring=[];
     for(let i=0;i<8;i++){
      const a=i*Math.PI/4,u=width*.49*r*Math.cos(a),l=scale*light;
      ring.push(vertex(x+u,front+(lower?-v:v),z+1.65*r*Math.sin(a)-u*x*.026,[.78*l,.665*l,.51*l],lower?-6.8:0,lower?-1.6:0));
     }
     if(last)for(let i=0;i<8;i++)quad(last[i],last[(i+1)%8],ring[(i+1)%8],ring[i]);
     else for(let i=1;i<7;i++)tri.push(ring[0],ring[i],ring[i+1]);
     last=ring;
    }
    x0+=width;
   }
  }
  const geometry=new T.BufferGeometry(),attr=new T.Float32BufferAttribute(coords,3);
  geometry.setIndex(tri);
  geometry.setAttribute('position',attr);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const oral=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.63,side:T.DoubleSide}));
  oral.name='Veer oral cavity and dental arches';
  oral.matrixAutoUpdate=false;
  oral.matrix.multiplyMatrices(sk.boneInverses[headID],body.bindMatrix);
  head.add(oral);
  oral.frustumCulled=false;
  const original=attr.array.slice();
  const deform=(opening,upper,lower)=>{
   oral.visible=opening>.001||upper>.001||lower>.001;
   if(!oral.visible)return;
   for(let i=0;i<movement.length;i++){
    const j=i*3,a=movement[i];
    const weight=i<seam.length*6?(i%6<3?upper:lower):opening;
    attr.array[j+1]=original[j+1]+a[0]*weight*.001;
    attr.array[j+2]=original[j+2]+a[1]*weight*.001;
   }
   attr.needsUpdate=true;
  };
  deform(.75,.75,.75);
  geometry.computeVertexNormals();
  oral.visible=false;
  return deform;
 }
 const controls={blink:0,gazeX:0,gazeY:0,jaw:0,upperLip:0,lowerLip:0,tension:0};
 const spring=new T.Vector3(),velocity=new T.Vector3(),target=new T.Vector3();
 const previous=new T.Vector3(),motion=new T.Vector3(),previousSpeed=new T.Vector3();
 const headQ=new T.Quaternion(),previousQ=new T.Quaternion(),relative=new T.Quaternion();
 let clock=0,nextBlink=2.35,nextLook=.46,lookX=0,lookY=0,started=false;
 let seed=27189;
 function random(){seed=1664525*seed+1013904223>>>0;return seed/4294967296}
 function update(dt,root,combat,focus,arena,heading){
  dt=clamp(dt,0,.1);
  clock+=dt;
  head.getWorldQuaternion(headQ);
  if(!started||previous.distanceToSquared(root)>4){
   previous.copy(root);previousQ.copy(headQ);previousSpeed.setScalar(0);
   spring.setScalar(0);velocity.setScalar(0);started=true;
  }
  const inv=1/Math.max(dt,.001);
  motion.subVectors(root,previous).multiplyScalar(inv);
  const speed=Math.hypot(motion.x,motion.z);
  relative.copy(previousQ).invert().multiply(headQ);
  const omega=2*inv*Math.sign(relative.w);
  const acceleration=clamp((motion.y-previousSpeed.y)*inv,-95,95);
  const exertion=combat.phase==='combo'||combat.phase==='swordCharged'||combat.phase==='airSlam';
  // Damped secondary motion, driven by head rotation and actual locomotion.
  // Integrate in short steps even when the WebView skips a frame.
  target.set(-relative.y*omega*.68,-motion.y*.36-acceleration*.045+relative.x*omega*.25,
    -speed*.32-relative.x*omega*.33).clampLength(0,7);
  const steps=Math.ceil(dt*90);
  for(let i=0;i<steps;i++){
   const h=dt/steps;
   velocity.multiplyScalar(1-24*h).addScaledVector(target,310*h).addScaledVector(spring,-310*h);
   spring.addScaledVector(velocity,h).clampLength(0,7);
  }
  previousQ.copy(headQ);previous.copy(root);previousSpeed.copy(motion);
  const blinkTime=clock-nextBlink;
  controls.blink=sm(blinkTime,0,.074)*(1-sm(blinkTime,.112,.238));
  if(blinkTime>.24)nextBlink=clock+2.05+random()*3.3;
  if(clock>=nextLook){
   lookX=(random()-.5)*2.2;lookY=(random()-.5)*1.05;
   nextLook=clock+.55+random()*1.6;
  }
  const dx=focus.x-root.x,dz=focus.z-root.z;
  const attention=arena.engaged&&dx*Math.sin(heading)+dz*Math.cos(heading)>0;
  const glance=attention?clamp((dx*Math.cos(heading)-dz*Math.sin(heading))*.55,-1.7,1.7):0;
  const approach=1-Math.exp(-dt*25);
  controls.gazeX+=(clamp(glance+lookX,-2,2)-controls.gazeX)*approach;
  controls.gazeY+=((attention?.4:0)+lookY-controls.gazeY)*approach;
  const effort=exertion?1:combat.phase==='swordCharge'?.65:combat.phase==='jump'?.4:arena.heroHurt>0?.7:0;
  controls.tension+=(effort-controls.tension)*(1-Math.exp(-dt*(effort?15:7)));
  const breath=.5-.5*Math.cos(clock*1.81);
  const opening=breath*(.085+.012*Math.min(speed,11))+controls.tension*(.56+.19*Math.sin(clock*9));
  controls.jaw+=(opening-controls.jaw)*(1-Math.exp(-dt*18));
  controls.upperLip=controls.jaw*.58+controls.tension*.24;
  controls.lowerLip=controls.jaw;
  apply(controls);
 }
 function apply(c){
  const blink=clamp(c.blink,0,1);
  for(let i=0;i<eye.length;i++){
   const e=eye[i],j=e[0],g=e[1]*(1-blink);
   p[j]=rest[j]+c.gazeX*g;
   p[j+1]=rest[j+1]+c.gazeY*g;
   p[j+2]=rest[j+2]+c.gazeY*g*e[2];
  }
  for(let i=0;i<brow.length;i++){
   const e=brow[i];
   p[e[0]+1]=rest[e[0]+1]-e[1]*(c.tension*1.65+blink*.24);
  }
  for(let i=0;i<jaw.length;i++){
   const e=jaw[i],j=e[0],hinge=e[1]*c.jaw;
   const lip=e[2]*(e[2]>0?c.upperLip:c.lowerLip);
   p[j]=rest[j]+e[3]*.00135*c.tension;
   p[j+1]=rest[j+1]-.011*hinge+lip*(lip>0?.0024:.012);
   p[j+2]=rest[j+2]-.004*hinge+.002*Math.min(0,lip);
  }
  lids(blink);
  mouth(c.jaw,c.upperLip,c.lowerLip);
  for(let i=0;i<hair.length;i++){
   const e=hair[i],j=e[0],w=e[1];
   p[j]=rest[j]+w*(spring.x-e[2]*spring.z*.16);
   p[j+1]=rest[j+1]+w*(spring.y-e[2]*spring.x*.26);
   p[j+2]=rest[j+2]+w*(spring.z+e[2]*spring.x*.42);
  }
  position.needsUpdate=true;
 }
 return {update,controls,apply,spring};
}
