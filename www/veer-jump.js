// Original poses in character space. Pitch is positive forward for the trunk,
// forward from vertical for limbs, and toe-down for the feet. Angles in degrees.
// time, lean, twist, left/right thigh, shin, foot, upper arm, forearm, arm spread
function createVeerJumps(T,skeleton,idle,hipParentRest){
 const lift=.16,land=1.12,duration=1.34;
 const standing=[
  [0,    0,0,   0,0,    0,0,   0,0,    0,0,    0,0,   0],
  [.10, 29,0,  38,38, -51,-51, 0,0,  -49,-49,-32,-32, 5],
  [lift, 9,0,   9,9,  -14,-14,12,12,  10,10,  53,53,  8],
  [.33,  4,2,  24,17, -39,-44,37,40,  61,58, 104,99, 12],
  [.60, 18,4,  69,57, -38,-48,19,28,  41,33,  88,81, 22],
  [.83, 14,2,  49,41, -32,-39,12,20,  12,6,   50,43, 28],
  [1.03,  8,0,  14,13, -13,-16,10,11, -17,-18, 12,11, 23],
  [land,12,0,  12,12, -17,-17, 4,4,  -26,-26,  1,1,  16],
  [1.21, 34,0,  45,45, -58,-58, 0,0,  -46,-46,-24,-24, 8],
  [duration,9,0,10,10,-14,-14, 0,0,   -6,-6,  18,18,  3]
 ];
 const running=[
  [0,   12,  4,  8,26, -32,  0, 18, 0,  21,-30, 69, 14, 1],
  [.09, 30,  1, 32,23, -59,-24, 38, 0, -14,-17, 37, 41, 5],
  [lift,19, -9, 55,-9, -31,-26, 18,25, -45, 27,  5, 94, 6],
  [.35, 13,-16, 84,-19, -7,-64,  9,54, -62, 52,-19,126, 8],
  [.61, 22,-13, 91, 8,   5,-87,  6,67, -52, 35,-11,105,16],
  [.85, 19, -5, 66,23,  12,-68,  0,49, -28,  6, 17, 67,25],
  [1.02, 10,  4, 36,12,  11,-48, -6,35,   2,-25, 51, 22,20],
  [land,14, 10, 23, 2,  -3,-41,  0,31,  21,-42, 74,  2,10],
  [1.20, 33, 12, 31,15, -43,-61,  0,39,  31,-47, 91, -4, 5],
  [duration,16,-3,-8,48,-24,-15,19, 9, -19,  9, 31, 71, 2]
 ];
 // Bake once on a bare copy of the bone hierarchy. No per-frame IK or
 // mutation of the live character, weapons or other animation actions.
 const bones={},rest={},local={},root=new T.Group();
 root.quaternion.copy(hipParentRest);
 const channels=new Map(idle.tracks.map(t=>[t.name,t]));
 for(const source of skeleton.bones){
  const b=new T.Bone(),name=source.name.replace(/^mixamorig:?/,'');
  b.name=source.name;
  for(const key of ['position','quaternion','scale']){
   const track=channels.get(b.name+'.'+key);
   if(track)b[key].fromArray(track.values);else b[key].copy(source[key]);
  }
  bones[name]=b;
  local[name]=b.quaternion.clone();
 }
 for(const source of skeleton.bones){
  const get=b=>bones[b.name.replace(/^mixamorig:?/,'')];
  (source.parent.isBone?get(source.parent):root).add(get(source));
 }
 root.updateMatrixWorld(true);
 for(const [name,b] of Object.entries(bones))rest[name]=b.getWorldQuaternion(new T.Quaternion());
 // Use the rig's neutral right leg instead of the turned-out idle stance.
 // Narrow the stance and point the boot along the stride before pitching it.
 for(const [joint,yaw,roll] of [['RightUpLeg',0,5],['RightLeg',0,3],['RightFoot',15,0]]){
  const index=skeleton.bones.findIndex(b=>b.name===bones[joint].name);
  const bind=skeleton.boneInverses[index].clone().invert();
  const neutral=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(bind));
  rest[joint].setFromEuler(new T.Euler(0,T.MathUtils.degToRad(yaw),T.MathUtils.degToRad(roll))).multiply(neutral);
 }
 const origin=bones.Hips.position.clone(),rad=Math.PI/180;
 const feet=['LeftFoot','RightFoot','LeftToeBase','RightToeBase'];
 function clearance(){
  root.updateMatrixWorld(true);
  return Math.min(...feet.map(n=>bones[n].matrixWorld.elements[13]-(n.endsWith('Foot') ? .10 : 0)));
 }
 const floor=clearance();
 function bake(name,poses){
  const times=[],values={},positions=[];
  const curve=new T.CubicInterpolant(poses.map(p=>p[0]),poses.flatMap(p=>p.slice(1)),13);
  const world={};
  function orient(key,parent,pitch,yaw=0,roll=0){
   const rotation=new T.Quaternion().setFromEuler(new T.Euler(pitch*rad,yaw*rad,roll*rad,'YXZ'));
   world[key]=rotation.multiply(rest[key]);
   bones[key].quaternion.copy(parent).invert().multiply(world[key]);
  }
  for(let i=0;i<=Math.ceil(duration*60);i++){
   const t=Math.min(duration,i/60);
   times.push(t);
   const [lean,twist,lt,rt,ls,rs,lf,rf,la,ra,le,re,spread]=curve.evaluate(t);
   bones.Hips.position.copy(origin);
   orient('Hips',hipParentRest,lean*.28,twist*.55);
   orient('Spine',world.Hips,lean*.6,0);
   orient('Spine1',world.Spine,lean*.85,-twist*.6);
   orient('Spine2',world.Spine1,lean,-twist);
   orient('Neck',world.Spine2,lean*.55,-twist*.45);
   orient('Head',world.Neck,lean*.23);
   for(const [side,sign,thigh,shin,foot,arm,elbow] of [
    ['Left',1,lt,ls,lf,la,le],['Right',-1,rt,rs,rf,ra,re]
   ]){
    orient(side+'UpLeg',world.Hips,-thigh);
    orient(side+'Leg',world[side+'UpLeg'],-shin);
    orient(side+'Foot',world[side+'Leg'],foot);
    const shoulder=world.Spine2.clone().multiply(local[side+'Shoulder']);
    orient(side+'Arm',shoulder,-arm,0,sign*spread);
    orient(side+'ForeArm',world[side+'Arm'],-elbow,0,sign*spread*.5);
   }
   // Plant the lowest sole on the ground. Release it in flight so the
   // knee tuck lifts the feet without shifting the whole body down.
   const grounded=1-T.MathUtils.smoothstep(t,lift,lift+.13)+T.MathUtils.smoothstep(t,land-.13,land);
   bones.Hips.position.y+=(floor-clearance())*grounded;
   positions.push(...bones.Hips.position.toArray());
   for(const key in world)(values[key]??=[]).push(...bones[key].quaternion.toArray());
  }
  if(!positions.every(Number.isFinite)||Object.values(values).some(data=>!data.every(Number.isFinite)))throw Error('Invalid jump pose '+name);
  const tracks=[new T.VectorKeyframeTrack(bones.Hips.name+'.position',times,positions)];
  for(const [key,data] of Object.entries(values))tracks.push(new T.QuaternionKeyframeTrack(bones[key].name+'.quaternion',times,data));
  return new T.AnimationClip(name,duration,tracks);
 }
 return {lift,land,duration,standing:bake('Standing_Jump',standing),running:bake('Running_Jump',running)};
}
