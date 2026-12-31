// Visual props reused from the original Mahaveer game. No new generation.
window.makeLegacyBowVisual=function(T){
const V=T.Vector3, bow=new T.Group(),cord=[];
const piece=(parent,mat,geo,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o};
const organic=(parent,mat,x,y,z,sx,sy,sz)=>{const o=piece(parent,mat,new T.SphereGeometry(1,8,6),x,y,z);o.scale.set(sx,sy,sz);return o};
const stringMat=new T.MeshBasicMaterial({color:0xffefbd});
function arrowModel(){
 const a=new T.Group
 const material=(color,metalness=.56,roughness=.28)=>new T.MeshStandardMaterial({color,metalness,roughness,emissive:0x000000,emissiveIntensity:0,side:T.DoubleSide})
 const gold=material(0xeabb47),point=material(0xffdd91,.51,.23),feather=material(0xe1ca89,.20,.64)
 for(const m of [gold,point,feather])m.userData.arrowBase=m.color.getHex()
 const o=(g,m,x,y,z)=>{const q=new T.Mesh(g,m);a.add(q);q.position.set(x,y,z);return q}
 const shaft=o(new T.CylinderGeometry(.009,.009,1.24,8),gold,0,0,-.62);shaft.rotation.x=Math.PI/2
 const head=o(new T.ConeGeometry(.037,.18,4),point,0,0,-1.30);head.rotation.x=-Math.PI/2
 for(const z of [-1.21,-.23,-.025]){
  const ring=o(new T.CylinderGeometry(.016,.016,.035,8),gold,0,0,z);ring.rotation.x=Math.PI/2
 }
 for(let i=0;i<3;i++){
  const f=new T.Shape([new T.Vector2(0,-.232),new T.Vector2(.041,-.178),new T.Vector2(.052,-.056),new T.Vector2(.016,-.014),new T.Vector2(0,-.025)])
  const vane=o(new T.ShapeGeometry(f),feather,0,0,0)
  vane.rotation.set(Math.PI/2,0,i*Math.PI*2/3,'ZYX')
 }
 a.name='MahaveerGoldenArrow';return a
}
 // Approved slim gold bow with a dark wrapped grip. String endpoints are
 // kept at the original coordinates so the existing nock/hand animations align.
 const gripMat=new T.MeshStandardMaterial({color:0x2d2824,metalness:.04,roughness:.86})
 const bowGold=new T.MeshStandardMaterial({color:0xd8a548,metalness:.60,roughness:.28,emissive:0xf7bd47,emissiveIntensity:.065})
 const edgeGold=new T.MeshStandardMaterial({color:0xffdd88,metalness:.52,roughness:.23,emissive:0xffbb32,emissiveIntensity:.11})
 piece(bow,gripMat,new T.CylinderGeometry(.047,.046,.37,12))
 for(let i=0;i<8;i++){
  const wrap=piece(bow,gripMat,new T.TorusGeometry(.0475,.005,5,14),0,-.148+i*.041,0)
  wrap.rotation.x=Math.PI/2
 }
 for(let side of [-1,1]){
  const band=piece(bow,bowGold,new T.CylinderGeometry(.055,.055,.048,12),0,side*.19,0)
  const points=[[0,.17,0],[0,.32,-.03],[0,.46,-.12],[0,.67,-.045],[0,.88,.158],[0,1.04,.265],[0,1.13,.23]]
  const arc=new T.CatmullRomCurve3(points.map(([x,y,z])=>new V(x,y*side,z)))
  // Tapered, slightly flattened limb, two reflective golden edge strips.
  const n=32,radial=8,frames=arc.computeFrenetFrames(n,false),pos=[],uv=[],indices=[]
  for(let i=0;i<=n;i++){
   const u=i/n,p=arc.getPointAt(u)
   const w=.034+.019*Math.exp(-Math.pow((u-.24)/.19,2))-.024*u
   const depth=.025+.008*Math.exp(-Math.pow((u-.23)/.2,2))-.013*u
   for(let j=0;j<radial;j++){
    const theta=j/radial*Math.PI*2
    const v=p.clone().addScaledVector(frames.normals[i],Math.cos(theta)*w).addScaledVector(frames.binormals[i],Math.sin(theta)*depth)
    pos.push(v.x,v.y,v.z);uv.push(j/radial,u)
    if(i<n){const a=i*radial+j,b=i*radial+(j+1)%radial;indices.push(a,b,a+radial,b,b+radial,a+radial)}
   }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();piece(bow,bowGold,geo)
  for(const dir of [-1,1]){
   let pts=[]
   for(let i=0;i<=n;i++){
    const u=i/n,c=arc.getPointAt(u);const w=.034+.019*Math.exp(-Math.pow((u-.24)/.19,2))-.024*u
    pts.push(c.addScaledVector(frames.normals[i],dir*w*.98))
   }
   piece(bow,edgeGold,new T.TubeGeometry(new T.CatmullRomCurve3(pts),n,.0035,5,false))
  }
  // Decorative collar; delicate golden outline rather than bulky studs.
  const c=arc.getPointAt(.13);organic(bow,bowGold,c.x,c.y,c.z,.041,.065,.030)
  const bead=arc.getPointAt(.94);organic(bow,edgeGold,bead.x,bead.y,bead.z,.014,.023,.012)
  cord.push(piece(bow,stringMat,new T.CylinderGeometry(.00325,.00325,1,6)))
 }

const arrow=arrowModel(); arrow.scale.setScalar(.72);
return {bow,cord,arrow};
};
