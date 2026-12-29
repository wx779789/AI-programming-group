import * as T from 'three'
import {halo} from './atelier'
import type {Garden} from './scene/garden'
const V=T.Vector3
export function evergreen(garden:Garden){
 const tree=new T.Group(),glow=halo()
 tree.name='Christmas';tree.position.set(garden.entryX*.001-2.45,0,garden.entryZ*.001+2.73)
 garden.root.add(tree)
 garden.obstacles.push({x:tree.position.x*1000,z:tree.position.z*1000,r:930})
 let seed=52
 const rand=()=>((seed=seed*48271%2147483647)/2147483647)
 const obj=new T.Object3D()
 function instances(g:T.BufferGeometry,n:number,position:(i:number)=>string){
  const mesh=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.64}),n)
  for(let i=0;i<n;i++){
   obj.rotation.set(0,0,0);obj.scale.setScalar(1)
   const color=position(i)
   obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,new T.Color(color))
  }
  tree.add(mesh);mesh.castShadow=true
  return mesh
 }
 const polar=(r:number,y:number,a:number)=>new V(Math.cos(a)*r,y,Math.sin(a)*r)
 instances(new T.CylinderGeometry(.09,.14,2.4),1,()=>{obj.position.y=1.2;return '#563625'})
 instances(new T.ConeGeometry(1,1,7),1100,i=>{
  const row=i%14,h=.56+row*.165,r=(2.98-h)*.41,a=i*2.4
  const b=polar(r*(.42+rand()*.55),h+rand()*.14,a)
  obj.position.copy(b);obj.scale.set(.11+r*.14,.25+r*.37,.1+r*.10)
  obj.quaternion.setFromUnitVectors(new V(0,1,0),polar(.75,rand()*.68+.27,a).normalize())
  return ['#15453a','#225648','#357356','#194838','#285b45'][i%5]
 })
 const spiral=(u:number)=>polar((1-u)*1.08+.113,.52+u*2.5,u*37)
 const wire=new T.CatmullRomCurve3(Array.from({length:180},(_,i)=>spiral(i/179)))
 tree.add(new T.Mesh(new T.TubeGeometry(wire,300,.009,5),new T.MeshStandardMaterial({color:0xd49c46})))
 const dots=Array.from({length:175},(_,i)=>spiral(i/174))
 const lights=instances(new T.SphereGeometry(.028,8,6),dots.length,i=>{obj.position.copy(dots[i]);return '#ffe397'})
 lights.material.emissive.set(0xffaf38)
 const sparks=new T.Points(new T.BufferGeometry().setFromPoints(dots),new T.PointsMaterial({map:glow,color:0xffb449,size:.32,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 tree.add(sparks)
 const balls=instances(new T.SphereGeometry(.073,14,10),76,i=>{
  const u=rand()*.91
  obj.position.copy(polar((1-u)*1.05+.1,.56+u*2.54,i*2.4));obj.scale.setScalar(.66+rand()*.62)
  return ['#e22928','#ffc253','#8cc6cb','#b01828'][i%4]
 })
 balls.material.roughness=.24
 const star=new T.Shape()
 for(let i=0;i<10;i++){const a=i*Math.PI/5,r=i%2?.11:.24;star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a))}
 star.closePath()
 const topper=new T.Mesh(new T.ExtrudeGeometry(star,{depth:.05,bevelSize:.014,bevelThickness:.02}),new T.MeshStandardMaterial({color:0xffdd75,emissive:0xeb8c22}))
 topper.position.y=3.21;tree.add(topper)
 instances(new T.BoxGeometry(),21,i=>{
  const j=Math.floor(i/3),h=.26+.14*(j%3)
  obj.position.copy(polar(.74,h/2,j*1.7));obj.rotation.y=-j*1.7
  obj.scale.set(i%3===1?.07:.417,h+(i%3?.01:0),i%3===2?.067:.37)
  return i%3?'#ffcf75':['#952735','#30545c','#b65a30'][j%3]
 })
 instances(new T.TorusGeometry(.06,.015,6,15),14,i=>{
  const j=Math.floor(i/2)
  obj.position.copy(polar(.74,.31+.14*(j%3),j*1.7));obj.position.x+=(i%2?1:-1)*.056
  obj.rotation.z=i%2?.62:-.62;obj.scale.set(1.35,.62,1);return '#ffcd67'
 })
 const swirl=new T.BufferAttribute(new Float32Array(300*3),3)
 const gold=new T.Points(new T.BufferGeometry().setAttribute('position',swirl),new T.PointsMaterial({map:glow,color:0xffcd69,size:.14,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 gold.frustumCulled=false;tree.add(gold)
 return {tree,update(t:number,player:T.Vector3,travel:number){
  const near=1-T.MathUtils.smoothstep(player.distanceTo(tree.position),1.55,3.3)
  const power=.7+near*.7+travel*2+.16*Math.sin(t*2)
  sparks.material.size=.26*power;lights.material.emissiveIntensity=power
  const deltaX=player.x-tree.position.x,deltaZ=player.z-tree.position.z
  topper.rotation.y=Math.atan2(deltaX,deltaZ)+.18*Math.sin(t*1.2)
  const delta=player.clone().sub(tree.position)
  gold.visible=delta.lengthSq()<64
  if(!gold.visible)return
  for(let i=0;i<swirl.count;i++){
   const u=(t*.25+i*.618)%1,a=i*1.6+t*2
   const p=polar(1.3+Math.sin(i)*.64,u*3,a)
   p.addScaledVector(delta,travel*(1-u))
   swirl.setXYZ(i,p.x,p.y,p.z)
  }
  swirl.needsUpdate=true;gold.material.size=.065+.19*travel
 }}
}
