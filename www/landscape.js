// A small seamless packed noise texture. World-space masks keep the stone's
// original carved UV detail and vary independent dampness and wear fields.
function arenaWeatherTexture(T){
 const N=128,data=new Uint8Array(N*N*4);let s=96137;
 const rnd=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
 function field(k){const a=Float32Array.from({length:k*k},rnd);return(x,y)=>{x=x*k/N;y=y*k/N;const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,U=u*u*(3-2*u),V=v*v*(3-2*v);const z=(p,q)=>a[(p%k)+k*(q%k)];return T.MathUtils.lerp(T.MathUtils.lerp(z(i,j),z(i+1,j),U),T.MathUtils.lerp(z(i,j+1),z(i+1,j+1),U),V)}}
 const f=[field(4),field(9),field(20),field(42),field(7),field(18)];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4;data[i]=255*(.57*f[0](x,y)+.25*f[1](x,y)+.13*f[2](x,y)+.05*f[3](x,y));data[i+1]=255*(.70*f[4](x,y)+.30*f[5](x,y));data[i+2]=255*(.50*f[2](x,y)+.35*f[3](x,y)+.15*rnd());data[i+3]=255}
 const texture=new T.DataTexture(data,N,N,T.RGBAFormat);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}
// Sparse, static, ray-attached growth. Deliberately not parented to the arena
// collision model, so attacks, stairs, wall geometry and walkability stay exact.
function addArenaGrowth(T,scene,model){
 let seed=43391;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),up=V(0,1,0),ray=new T.Raycaster(),nm=new T.Matrix3();
 const normal=h=>h.face.normal.clone().applyMatrix3(nm.getNormalMatrix(h.object.matrixWorld)).normalize();
 function hit(origin,dir,far){ray.set(origin,dir);ray.far=far;return ray.intersectObject(model,true)[0]}
 const foliage={p:[],c:[]},wood={p:[],c:[]},grass={p:[],c:[]};const col=h=>new T.Color(h);const colorVar=(hex,k=.28)=>col(hex).multiplyScalar(1-k*.55+random()*k);
 function tri(buf,a,b,c,ca,cb=ca,cc=ca){for(const [v,k]of [[a,ca],[b,cb],[c,cc]]){buf.p.push(v.x,v.y,v.z);buf.c.push(k.r,k.g,k.b)}}
 function stem(a,b,width,c,n){if(a.distanceToSquared(b)<.0001)return;const t=b.clone().sub(a).normalize(),side=t.clone().cross(n).normalize().multiplyScalar(width);const x=a.clone().add(side),y=a.clone().sub(side),z=b.clone().add(side),w=b.clone().sub(side);tri(wood,x,y,z,c);tri(wood,y,w,z,c)}
 // Leaves have a raised vein, tapering smooth lobes, asymmetric color halves,
 // and an occasional outward-arching tip. One shared material for all leaves.
 function leaf(base,n,dir,len){const axis=dir.clone().normalize(),s=axis.clone().cross(n).normalize(),end=base.clone().addScaledVector(axis,len).addScaledVector(n,.12*len),middle=base.clone().addScaledVector(axis,len*.42),ridge=middle.clone().addScaledVector(n,len*.12),w=len*(.23+.12*random()),left=middle.clone().addScaledVector(s,w),right=middle.clone().addScaledVector(s,-w*.89),l2=base.clone().addScaledVector(axis,len*.75).addScaledVector(s,w*.63),r2=base.clone().addScaledVector(axis,len*.76).addScaledVector(s,-w*.64),m2=base.clone().addScaledVector(axis,len*.76).addScaledVector(n,len*.085);const a=colorVar(0x365824,.49),b=a.clone().multiplyScalar(.72),vein=a.clone().lerp(col(0x96aa64),.35);tri(foliage,base,left,ridge,b,b,vein);tri(foliage,base,ridge,right,a,vein,a);tri(foliage,left,l2,ridge,b,b,vein);tri(foliage,l2,m2,ridge,b,vein,vein);tri(foliage,ridge,m2,r2,vein,vein,a);tri(foliage,ridge,r2,right,vein,a,a);tri(foliage,l2,end,m2,b,a,vein);tri(foliage,m2,end,r2,vein,a,a)}
 let vines=0,leafCount=0,grassCount=0;const vineBases=[];
 // Probe from the courtyard interior. Every stem segment must follow nearby
 // vertical stone; do not bridge doorways, arches or unsupported gaps.
 for(const angle of [-2.82,-2.39,-1.92,-1.48,-.94,-.42,.16,.56,1.22,1.72,2.20,2.67]){
  const a0=angle+(random()-.5)*.09,dir=V(Math.sin(a0),0,Math.cos(a0)),origin=V(0,4.25,0),first=hit(origin,dir,42);if(!first||Math.abs(normal(first).y)>.50||first.distance<13)continue;
  const face=first.point.clone(),n0=normal(first);if(n0.dot(dir)>0)n0.negate();const lateral=up.clone().cross(n0).normalize(),height=3.3+random()*4.5;
  const cluster=[];let prev=null;for(let y=0;y<height;y+=.27){const wiggle=Math.sin(y*1.1+angle*5)*.47+Math.sin(y*2.9)*.18,probe=face.clone().add(V(0,y-.45,0)).addScaledVector(lateral,wiggle).addScaledVector(n0,2.8);const h=hit(probe,n0.clone().negate(),5.6);if(!h)break;let n=normal(h);if(Math.abs(n.y)>.63||Math.abs(n.dot(n0))<.62)break;if(n.dot(n0)<0)n.negate();const p=h.point.clone().addScaledVector(n,.075);if(prev&&p.distanceTo(prev)>.92)break;
   if(prev){stem(prev,p,.026+(.015*(1-y/height)),colorVar(0x67583a),n);for(let k=0;k<2;k++){const d=lateral.clone().multiplyScalar((k?1:-1)*(.8+random()*.5)).addScaledVector(up,.3-random()*.8).addScaledVector(n,.10+random()*.48);const b=p.clone().addScaledVector(d,.13+random()*.16);stem(p,b,.013,colorVar(0x776b3c),n);leaf(b,n,d,.26+random()*.26);leafCount++};if(random()>.48){const d=lateral.clone().multiplyScalar(random()-.5).addScaledVector(up,.9).addScaledVector(n,.8);leaf(p.clone().addScaledVector(n,.05),n,d,.25+random()*.24);leafCount++}
    // A vine branches laterally along the actual stone, with leaves on both sides.
    if(y>.55&&Math.floor(y/.27)%4===1&&random()>.18){let from=p;const sign=random()>.5?1:-1;for(let k=1;k<=3;k++){const raw=p.clone().addScaledVector(lateral,.37*k*sign).addScaledVector(up,.17*k+.12*Math.sin(k));const branchHit=hit(raw.clone().addScaledVector(n,1.15),n.clone().negate(),2.3);if(!branchHit||Math.abs(normal(branchHit).y)>.7)break;const q=branchHit.point.clone().addScaledVector(n,.11+.045*k);if(q.distanceTo(from)>.8)break;stem(from,q,.019-.003*k,colorVar(0x74603b),n);for(let l=0;l<2;l++){const d=lateral.clone().multiplyScalar(sign*.45).addScaledVector(up,l?-.72:.76).addScaledVector(n,.25+random()*.48);const end=q.clone().addScaledVector(d,.11);leaf(end,n,d,.25+random()*.24);leafCount++}from=q}}
}
   cluster.push(p);prev=p;
  }
  if(cluster.length>3){vines++;vineBases.push(cluster[0].toArray())}
 }
 // Low grass tufts along outer joints, with a few tiny isolated interior tufts.
 const addGrass=(x,z,scale)=>{const h=hit(V(x,9.3,z),V(0,-1,0),9.5);if(!h||h.point.y<1.4||h.point.y>6.1||normal(h).y<.78)return;const root=h.point.clone().add(V(0,.026,0));for(let i=0;i<5+Math.floor(random()*4);i++){const a=random()*Math.PI*2,l=(.15+.33*random())*scale,w=(.018+.032*random())*scale,axis=V(Math.cos(a),0,Math.sin(a)),side=V(-axis.z,0,axis.x),base=root.clone().addScaledVector(axis,random()*.15*scale),mid=base.clone().add(V(0,l*.6,0)).addScaledVector(axis,l*.19),tip=base.clone().add(V(0,l,0)).addScaledVector(axis,l*.55),c=colorVar(random()>.23?0x6d843a:0xa49457,.40),d=c.clone().multiplyScalar(.51),e=c.clone().lerp(col(0xb4ac65),.25);const bl=base.clone().addScaledVector(side,w),br=base.clone().addScaledVector(side,-w),ml=mid.clone().addScaledVector(side,w*.70),mr=mid.clone().addScaledVector(side,-w*.7);tri(grass,bl,br,ml,d,d,c);tri(grass,br,mr,ml,d,c,c);tri(grass,ml,mr,tip,c,c,e)}grassCount++};
 for(let i=0;i<110;i++){const a=random()*Math.PI*2,r=18+random()*9;addGrass(Math.cos(a)*r,Math.sin(a)*r,.65+random()*.8)}
 for(let i=0;i<15;i++){const a=random()*Math.PI*2,r=7+random()*11;addGrass(Math.cos(a)*r,Math.sin(a)*r,.35+random()*.27)}
 for(const p of vineBases)for(let j=0;j<5;j++)addGrass(p[0]+(random()-.5)*1.3,p[2]+(random()-.5)*1.3,.7+random()*.45);
 const group=new T.Group();group.name='Arena weathering vegetation (visual only)';scene.add(group);
 function batch(data,name,roughness){if(!data.p.length)return;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data.p,3));g.setAttribute('color',new T.Float32BufferAttribute(data.c,3));g.computeVertexNormals();g.computeBoundingSphere();const o=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness,metalness:0,side:T.DoubleSide}));o.name=name;group.add(o)}
 batch(wood,'Weathered vine stems',.94);batch(foliage,'Climbing vine detailed leaves',.80);batch(grass,'Scattered arena stone-joint grasses',.94);
 group.userData={vines,leafCount,grassCount,triangles:(wood.p.length+foliage.p.length+grass.p.length)/9,vineBases};return group;
}

// Visual scenery only. Keep all props outside the village raycast hierarchy.
async function createLandscape(T,scene,model,loader){
 const [sky,earth,grove,light,dust]=await Promise.all(
  ['aravalli.jpg','earth.jpg','grove.png','light.png','dust.png'].map(file=>loader.loadAsync('assets/landscape/'+file)));
 for(const tex of [sky,earth,grove])tex.colorSpace=T.SRGBColorSpace;
 for(const tex of [dust,earth])tex.wrapS=tex.wrapT=T.RepeatWrapping;
 light.flipY=false; // GLB UV origin
 sky.wrapS=T.RepeatWrapping;
 const weatherTexture=arenaWeatherTexture(T);
 model.traverse(o=>{
  if(!o.isMesh)return;
  const mat=o.material;
  mat.metalness=0;
  mat.metalnessMap=null;
  mat.normalScale.multiplyScalar(1.12);
  mat.onBeforeCompile=shader=>{
   shader.uniforms.bakedLight={value:light};
   shader.uniforms.stoneGrain={value:dust};
   shader.uniforms.arenaWeather={value:weatherTexture};
   shader.vertexShader='varying vec3 vWeatherWorld; varying vec3 vWeatherNormal;\n'+shader.vertexShader.replace('#include <project_vertex>',`vWeatherWorld=(modelMatrix*vec4(transformed,1.0)).xyz;vWeatherNormal=normalize(mat3(modelMatrix)*objectNormal);\n#include <project_vertex>`);
   shader.fragmentShader='uniform sampler2D bakedLight,stoneGrain,arenaWeather; varying vec3 vWeatherWorld,vWeatherNormal;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 grit=texture2D(stoneGrain,vMapUv*32.).rgb-.5;
     diffuseColor.rgb*=vec3(.91,.93,.95)*(1.+grit.b*.27);
     float floorFacing=smoothstep(.48,.86,abs(normalize(vWeatherNormal).y));
     vec2 stoneUV=mix(vec2(vWeatherWorld.x+vWeatherWorld.z*.88,vWeatherWorld.y),vWeatherWorld.xz,floorFacing);
     vec3 weather=texture2D(arenaWeather,stoneUV*.075).rgb;
     vec3 flecks=texture2D(arenaWeather,stoneUV*.59+vec2(.173,.419)).rgb;
     float damp=1.-smoothstep(5.2,15.5,vWeatherWorld.y);
     float microMoss=texture2D(arenaWeather,stoneUV*2.1+vec2(.61,.13)).b;
     float moss=smoothstep(.54,.71,weather.r+(.21*flecks.b-.105)+.035*damp*(1.-floorFacing));
     moss*=smoothstep(.20,.69,microMoss)*.66+.28;
     moss*=mix(.94,.58,floorFacing)*mix(.50,1.,damp);
     float polish=smoothstep(.46,.75,weather.g)*(1.-moss)*floorFacing;
     float erosion=smoothstep(.30,.71,weather.b)*(1.-polish);
     vec3 mossColor=mix(vec3(.055,.082,.023),vec3(.225,.276,.085),smoothstep(.15,.82,microMoss));
     diffuseColor.rgb=mix(diffuseColor.rgb,mossColor,moss);
     diffuseColor.rgb*=1.-erosion*.09+polish*.035;`)
    .replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(.27+.65*roughnessFactor+.14*grit.b-mix(.0,.28,polish)+moss*.17+erosion*.08,.45,.99);`)
    .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     normal=normalize(normal+tbn*vec3(grit.xy*(.23+.40*erosion+.38*moss)*(1.-.63*polish),0.));`)
    .replace('#include <opaque_fragment>',`
     float lit=texture2D(bakedLight,vMapUv).r;
     outgoingLight*=mix(vec3(.18,.23,.30),vec3(1.04,1.02,1.),lit);
     #include <opaque_fragment>`);
  };
 });
 const growth=addArenaGrowth(T,scene,model);
 console.log("Arena weathering",JSON.stringify(growth.userData));
 // The distant ridges are pre-shaded at three depths. Cylindrical UVs
 // preserve vertical perspective. Render after opaque geometry for early Z.
 const shell=new T.CylinderGeometry(510,510,1450,80,1,true);
 const uv=shell.attributes.uv;
 for(let i=0;i<uv.count;i++){
  uv.setXY(i,uv.getX(i)-.225,(186+(uv.getY(i)*2-1)*725/510*975)/1024);
 }
 const horizon=new T.Mesh(shell,new T.MeshBasicMaterial({map:sky,side:T.BackSide,toneMapped:false,fog:false}));
 horizon.name='Aravalli ridgelines';
 horizon.renderOrder=4;
 scene.add(horizon);
 const sm=T.MathUtils.smoothstep;
 let state=45981;
 const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 const grid=Float32Array.from({length:4096},rand);
 function noise(x,z,k){
  x/=k;z/=k;
  const a=Math.floor(x),b=Math.floor(z),u=sm(x-a,0,1),v=sm(z-b,0,1);
  const sample=(i,j)=>grid[(i&63)+64*(j&63)];
  return (1-v)*((1-u)*sample(a,b)+u*sample(a+1,b))+v*((1-u)*sample(a,b+1)+u*sample(a+1,b+1));
 }
 function elevation(x,z){
  const d=Math.hypot(x,z);
  return -.035+sm(d,75,152)*(5+noise(x,z,49)*22+noise(x,z,19)*7+noise(x,z,7)*3)
    +sm(d,146,245)*noise(x,z,65)*24;
 }
 // Densest around the perimeter, with progressively larger distant cells.
 const sectors=80,radii=[0,54,60,...Array.from({length:20},(_,i)=>63+i*4.2),156,174,198,232,273,330];
 const field=new T.BufferGeometry(),xyz=[],coords=[],indices=[],colors=[];
 const color=new T.Color(),green=new T.Color(0x95ab68),brown=new T.Color(0xdeb993);
 for(let row=0;row<radii.length;row++){
  const d=radii[row];
  for(let i=0;i<sectors;i++){
   const a=i*2*Math.PI/sectors,x=Math.sin(a)*d,z=Math.cos(a)*d;
   xyz.push(x,elevation(x,z),z);
   coords.push(x/14,z/14);
   const patch=.6*noise(x,z,28)+.26*noise(x,z,11)+.14*noise(x,z,4);
   color.copy(brown).lerp(green,sm(patch,.28,.72));
   color.multiplyScalar((.62+.28*noise(x,z,7))*(.62+.38*sm(d,54,67)));
   colors.push(color.r,color.g,color.b);
   if(row){
    const b=row*sectors+i,c=row*sectors+(i+1)%sectors;
    indices.push(b-sectors,b,c,c,c-sectors,b-sectors);
   }
  }
 }
 field.setIndex(indices);
 const p=new T.Float32BufferAttribute(xyz,3);
 field.setAttribute('position',p);
 field.setAttribute('uv',new T.Float32BufferAttribute(coords,2));

 field.computeVertexNormals();
 // Opaque earth is fully rough, non-metallic diffuse. Bake its daylight
 // once per vertex rather than sampling the reflection probe per pixel.
 const sun=new T.Vector3(-80,110,45).normalize(),normal=new T.Vector3();
 for(let i=0;i<p.count;i++){
  normal.fromBufferAttribute(field.attributes.normal,i);
  const direct=Math.max(0,normal.dot(sun));
  colors[i*3]*=1.06+direct*1.48;
  colors[i*3+1]*=1.03+direct*1.31;
  colors[i*3+2]*=1.03+direct*1.1;
 }
 const ground=new T.Mesh(field,new T.MeshBasicMaterial({map:earth,vertexColors:true}));
 ground.renderOrder=1;
 ground.name='Dry foothills';
 scene.add(ground);
 // Each grove shares a cutout atlas and material. Crossed crowns avoid
 // per-frame billboard updates. Sparse low grass stops at the near slope.
 const leaves=new T.MeshBasicMaterial({map:grove,side:T.DoubleSide,alphaTest:.41,toneMapped:false});
 const obj=new T.Object3D();
 function plants(type,count){
  const xyz=[],uvs=[],idx=[];
  for(let j=0;j<(type===3?1:2);j++){
   const a=j*Math.PI/2,x=.5*Math.cos(a),z=.5*Math.sin(a);
   const u=(type%2)*.5+.002,v=type<2?.502:.002,k=4*j;
   xyz.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z);
   uvs.push(u,v,u+.496,v,u+.496,v+.496,u,v+.496);
   idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(idx);
  const trees=new T.InstancedMesh(geometry,leaves,count);
  const grass=type===3;
  for(let i=0;i<count;i++){
   const a=rand()*Math.PI*2,d=63+rand()**1.35*(grass?44:110);
   const x=Math.sin(a)*d,z=Math.cos(a)*d;
   const height=grass?.45+rand()*.86:7+rand()*14;
   obj.position.set(x,elevation(x,z)-(grass?.12:1.05),z);
   obj.rotation.y=rand()*Math.PI;
   obj.scale.setScalar(height*(grass?2:1));
   obj.scale.y=height;
   obj.updateMatrix();
   trees.setMatrixAt(i,obj.matrix);
   trees.setColorAt(i,color.setScalar(.78+.53*rand()));
   if(!grass){
    // Shade the ground beneath each canopy, biased away from the sun.
    const radius=height*.46;
    for(let k=0;k<p.count;k++){
     const dx=p.getX(k)-x-height*.23,dz=p.getZ(k)-z+height*.13;
     const f=(dx*dx+dz*dz)/(radius*radius);
     if(f<1)for(let l=0;l<3;l++)colors[3*k+l]*=1-.59*(1-f)**2;
    }
   }
  }
  trees.renderOrder=2;
  trees.name=grass?'Dry grass patches':'Thorn woodland '+type;
  scene.add(trees);
 }
 plants(0,72);plants(1,64);plants(2,32);plants(3,180);
 // Groups of exposed boulders break up the smooth slopes. Reuse one
 // flat-shaded rock, sunk into the hillside at varying orientations.
 const rock=new T.IcosahedronGeometry(1);
 const rocks=new T.InstancedMesh(rock,new T.MeshStandardMaterial({
  roughness:.93,metalness:0,flatShading:true
 }),65);
 rocks.renderOrder=1;
 rocks.name='Sandstone outcrops';
 for(let i=0;i<rocks.count;i+=5){
  const a=rand()*Math.PI*2,d=80+rand()*61;
  for(let j=0;j<5;j++){
   const x=d*Math.sin(a)+rand()*12,z=d*Math.cos(a)+rand()*8;
   const size=(1.3+rand()*3.8)*(1-j*.14);
   obj.position.set(x,elevation(x,z)-size*.32,z);
   obj.scale.set(size*1.4,size*.81,size);
   obj.rotation.set(rand()*.6,rand()*3,rand()*.32);
   obj.updateMatrix();
   rocks.setMatrixAt(i+j,obj.matrix);
   rocks.setColorAt(i+j,color.setHex(0x957455).multiplyScalar(.6+.38*rand()));
  }
 }
 scene.add(rocks);
 field.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 return ground;
}
