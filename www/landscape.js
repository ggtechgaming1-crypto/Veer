// Visual scenery only. Keep all props outside the village raycast hierarchy.
async function createLandscape(T,scene,model,loader){
 const [sky,earth,grove,light,dust]=await Promise.all(
  ['aravalli.jpg','earth.jpg','grove.png','light.png','dust.png'].map(file=>loader.loadAsync('assets/landscape/'+file)));
 for(const tex of [sky,earth,grove])tex.colorSpace=T.SRGBColorSpace;
 for(const tex of [dust,earth])tex.wrapS=tex.wrapT=T.RepeatWrapping;
 light.flipY=false; // GLB UV origin
 sky.wrapS=T.RepeatWrapping;
 model.traverse(o=>{
  if(!o.isMesh)return;
  const mat=o.material;
  mat.metalness=0;
  mat.metalnessMap=null;
  mat.normalScale.multiplyScalar(1.12);
  mat.onBeforeCompile=shader=>{
   shader.uniforms.bakedLight={value:light};
   shader.uniforms.stoneGrain={value:dust};
   shader.fragmentShader='uniform sampler2D bakedLight,stoneGrain;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 grit=texture2D(stoneGrain,vMapUv*32.).rgb-.5;
     diffuseColor.rgb*=vec3(.91,.93,.95)*(1.+grit.b*.27);`)
    .replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(.27+.65*roughnessFactor+.14*grit.b,.69,.98);`)
    .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     normal=normalize(normal+tbn*vec3(grit.xy*.37,0.));`)
    .replace('#include <opaque_fragment>',`
     float lit=texture2D(bakedLight,vMapUv).r;
     outgoingLight*=mix(vec3(.18,.23,.30),vec3(1.04,1.02,1.),lit);
     #include <opaque_fragment>`);
  };
 });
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
