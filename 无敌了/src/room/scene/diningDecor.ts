import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {Materials} from './materials'

let cloth:T.CanvasTexture|undefined
function linen(){
 if(cloth)return cloth
 const c=document.createElement('canvas');c.width=768;c.height=512
 const x=c.getContext('2d')!
 x.fillStyle='#eee4cd';x.fillRect(0,0,768,512)
 // Fine woven threads underneath the printed motif.
 for(let i=0;i<768;i+=3){x.fillStyle=i%6?'#e8dcc4':'#f7eed9';x.fillRect(i,0,1,512)}
 for(let i=0;i<512;i+=3){x.fillStyle='#d9cbb344';x.fillRect(0,i,768,1)}
 for(let i=35;i<750;i+=53){
  x.strokeStyle=i%2?'#a44135':'#789bb1';x.lineWidth=2
  x.beginPath();x.moveTo(i,0);x.lineTo(i+3,512);x.stroke()
 }
 const apple=(cx:number,cy:number,s:number)=>{
  x.save();x.translate(cx,cy);x.scale(s,s);x.strokeStyle='#a43129';x.lineWidth=4
  x.beginPath();x.moveTo(0,-15);x.bezierCurveTo(-35,-37,-40,7,-19,26)
  x.bezierCurveTo(-8,36,-4,24,0,27);x.bezierCurveTo(22,40,42,-6,23,-22)
  x.bezierCurveTo(14,-30,6,-20,0,-15);x.stroke()
  x.beginPath();x.moveTo(0,-15);x.quadraticCurveTo(2,-28,-5,-34)
  x.moveTo(1,-24);x.quadraticCurveTo(15,-39,20,-30);x.quadraticCurveTo(13,-22,1,-24);x.stroke();x.restore()
 }
 for(const [a,b] of [[146,135],[380,245],[598,135]])apple(a,b,1.15)
 x.strokeStyle='#759ab2';x.lineWidth=3
 for(const [a,b] of [[270,110],[523,300],[112,308],[666,265]]){
  x.beginPath()
  for(let i=0;i<=10;i++){const r=i%2?7:18,ang=-Math.PI/2+i*Math.PI/5
   const px=a+r*Math.cos(ang),py=b+r*Math.sin(ang);i?x.lineTo(px,py):x.moveTo(px,py)}
  x.stroke()
 }
 x.fillStyle='#7c9eb1';x.font='bold 22px sans-serif';x.fillText('Apple star wish',500,45)
 x.fillStyle='#a44135';x.font='17px serif';x.fillText('May your life be as sweet as apple',90,455)
 x.fillText('and as bright as star.',240,480)
 x.strokeStyle='#b19d7f';x.lineWidth=3;x.strokeRect(8,8,752,496)
 cloth=new T.CanvasTexture(c);cloth.colorSpace=T.SRGBColorSpace;cloth.anisotropy=8
 return cloth
}
let mat:T.MeshStandardMaterial|undefined
function clothMaterial(){
 return mat??=new T.MeshStandardMaterial({map:linen(),roughness:1,side:T.DoubleSide})
}

export function addDiningDecor(parent:T.Group,w:number,d:number,h:number,mats:Materials){
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const pad=new T.Mesh(new T.BoxGeometry(.43,.006,.29),mats.get('#e6d7bc'))
  pad.position.set(sx*w*.27/1000,h/1000+.003,sz*d*.29/1000)
  pad.receiveShadow=true;parent.add(pad)
  const print=new T.Mesh(new T.PlaneGeometry(.428,.288),clothMaterial())
  print.rotation.set(-Math.PI/2,0,sz<0?Math.PI:0)
  print.position.copy(pad.position);print.position.y+=.0032;parent.add(print)
 }
 const vase=new T.Group();vase.position.y=h/1000+.006;parent.add(vase)
 // Merge the botanical pieces by material to keep the room inexpensive to render.
 const pieces=new Map<T.Material,T.BufferGeometry[]>()
 const add=(geo:T.BufferGeometry,material:T.Material,pos:T.Vector3,rot=new T.Euler(),scale=new T.Vector3(1,1,1))=>{
  geo.applyMatrix4(new T.Matrix4().compose(pos,new T.Quaternion().setFromEuler(rot),scale))
  const non=geo.index?geo.toNonIndexed():geo
  if(non!==geo)geo.dispose()
  const list=pieces.get(material)??[];list.push(non);pieces.set(material,list)
 }
 const v=(a:number,b:number,c:number)=>new T.Vector3(a,b,c)
 const ceramic=mats.get('#eee1c8',.34),gold=mats.metal('#bd9b60')
 const profile=[[0,0],[.071,0],[.075,.012],[.049,.028],[.035,.055],[.042,.072],[.061,.13],[.068,.22],[.078,.26],[.074,.265],[.065,.25],[.055,.22]]
 const vaseGeo=new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),48)
 const pp=vaseGeo.attributes.position
 for(let i=0;i<pp.count;i++){
  const a=Math.atan2(pp.getZ(i),pp.getX(i)),y=pp.getY(i),f=1+.055*Math.cos(12*a)*Math.sin(Math.PI*y/.27)
  pp.setX(i,pp.getX(i)*f);pp.setZ(i,pp.getZ(i)*f)
 }
 vaseGeo.computeVertexNormals();add(vaseGeo,ceramic,v(0,0,0))
 for(const y of [.015,.061,.251]){
  const r=y===.015?.071:y===.061?.038:.074
  add(new T.TorusGeometry(r,.0025,6,48),gold,v(0,y,0),new T.Euler(Math.PI/2,0,0))
 }
 // Small painted blossoms on the glazed body.
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6, y=.105+(i%3)*.045, r=.058+(y-.105)*.085
  const normal=v(Math.cos(a),0,Math.sin(a)), tangent=v(-Math.sin(a),0,Math.cos(a))
  for(let j=0;j<5;j++){
   const b=j*Math.PI*2/5, p=normal.clone().multiplyScalar(r+.003)
   p.y=y+Math.sin(b)*.007;p.addScaledVector(tangent,Math.cos(b)*.007)
   add(new T.SphereGeometry(1,6,4),mats.get(i%2?'#d69ca7':'#c7aa83'),p,
    new T.Euler(0,-a,0),v(.004,.004,.004))
  }
 }
 const greens=[mats.get('#617746'),mats.get('#829260')]
 const petals=[mats.get('#f3c3c5'),mats.get('#e8aeb5'),mats.get('#f7e9dd')]
 const pollen=mats.get('#d6ae60')
 for(let i=0;i<9;i++){
  const a=i*2.39996,r=i===0?0:.075+.052*(i%3),height=.38+.048*(i%4)
  const end=v(Math.cos(a)*r,height,Math.sin(a)*r)
  const curve=new T.QuadraticBezierCurve3(v(0,.20,0),v(end.x*.35,height*.89,end.z*.35),end)
  add(new T.TubeGeometry(curve,10,.0023,5,false),greens[i%2],v(0,0,0))
  const mid=curve.getPoint(.62)
  add(new T.SphereGeometry(1,8,6),greens[(i+1)%2],mid.clone().add(v(.025,.01,0)),new T.Euler(0,a,.85),v(.012,.045,.009))
  const count=i%3===0?9:6
  for(let j=0;j<count;j++){
   const b=j*Math.PI*2/count
   add(new T.SphereGeometry(1,9,6),petals[i%3],
    end.clone().add(v(Math.cos(b)*.025,.008,Math.sin(b)*.025)),
    new T.Euler(0,-b,.22),v(.027,.012,.014))
  }
  add(new T.SphereGeometry(1,10,7),pollen,end.clone().add(v(0,.016,0)),new T.Euler(),v(.013,.009,.013))
 }
 for(const [material,geos] of pieces){
  const merged=mergeGeometries(geos,false)
  if(merged){const mesh=new T.Mesh(merged,material);mesh.castShadow=true;mesh.receiveShadow=true;vase.add(mesh)}
  geos.forEach(g=>g.dispose())
 }
}

/** An irregular wooden clock with a cream face and a small botanical shelf. */
export function addWallClock(parent:T.Group,w:number,d:number,h:number,mats:Materials){
 const sx=w/580,sy=h/620,sz=d/85
 const g=new T.Group();g.scale.set(sx,sy,sz);parent.add(g)
 const shape=(points:number[][],depth:number,material:T.Material,z:number)=>{
  const s=new T.Shape();s.moveTo(points[0][0],points[0][1])
  for(const p of points.slice(1))s.lineTo(p[0],p[1])
  s.closePath()
  const mesh=new T.Mesh(new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.006,bevelThickness:.004,bevelSegments:3}),material)
  mesh.position.z=z;mesh.castShadow=true;g.add(mesh)
 }
 const wood=mats.wood('#704a32'),cream=mats.get('#ede0c4'),ink=mats.get('#302820')
 // Curved outlines are sampled so the timber and face have soft edges.
 const outline=(cx:number,cy:number,rx:number,ry:number,phase:number)=>{
  const pts:number[][]=[]
  for(let i=0;i<80;i++){
   const a=i*Math.PI*2/80, f=1+.055*Math.sin(3*a+phase)+.035*Math.cos(5*a)
   pts.push([cx+rx*Math.cos(a)*f,cy+ry*Math.sin(a)*f])
  }
  return pts
 }
 shape(outline(0,.31,.255,.29,.5),.018,wood,-.03)
 shape(outline(-.085,.31,.175,.223,1.1),.019,cream,-.003)
 const faceZ=.025,cx=-.085,cy=.31
 // Dial markings are drawn onto a transparent face layer.
 const c=document.createElement('canvas');c.width=c.height=512
 const ctx=c.getContext('2d')!;ctx.fillStyle='#302820';ctx.strokeStyle='#302820'
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 39px sans-serif'
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6,px=256+190*Math.sin(a),py=256-190*Math.cos(a)
  if(i%3===0)ctx.fillText(String(i===0?12:i),px,py)
  else {ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(256+166*Math.sin(a),256-166*Math.cos(a));ctx.stroke()}
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 const dial=new T.Mesh(new T.PlaneGeometry(.31,.39),new T.MeshStandardMaterial({map:tex,transparent:true,roughness:.9,depthWrite:false}))
 dial.position.set(cx,cy,faceZ);g.add(dial)
 const hand=(length:number,width:number,z:number,kind:number)=>{
  const geo=new T.BoxGeometry(width,length,.002);geo.translate(0,length/2-.012,0)
  const obj=new T.Mesh(geo,ink);obj.position.set(cx,cy,z)
  obj.onBeforeRender=()=>{
   const t=new Date(),sec=t.getSeconds()+t.getMilliseconds()/1000
   obj.rotation.z=-Math.PI*2*(kind===0?(t.getHours()%12+t.getMinutes()/60)/12:kind===1?(t.getMinutes()+sec/60)/60:sec/60)
   obj.updateMatrixWorld()
  }
  g.add(obj)
 }
 hand(.073,.007,.029,0);hand(.105,.004,.032,1);hand(.119,.0015,.035,2)
 const knob=new T.Mesh(new T.SphereGeometry(.007,12,8),ink);knob.position.set(cx,cy,.037);g.add(knob)
 const ledge=new T.Mesh(new T.BoxGeometry(.24,.012,.055),wood);ledge.position.set(.14,.155,.025);g.add(ledge)
 const ornament=new T.Mesh(new T.SphereGeometry(1,16,10),cream)
 ornament.scale.set(.045,.024,.022);ornament.position.set(.17,.205,.027);g.add(ornament)
 const twig=mats.get('#74804c')
 for(let i=0;i<5;i++){
  const a=(i-2)*.29,dir=new T.Vector3(Math.sin(a)*.12,.13+(i%2)*.035,.005)
  const stem=new T.Mesh(new T.CylinderGeometry(.0012,.0018,dir.length(),6),twig)
  stem.position.copy(new T.Vector3(.17,.22,.018)).addScaledVector(dir,.5)
  stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize());g.add(stem)
  const leaf=new T.Mesh(new T.SphereGeometry(1,8,6),twig)
  leaf.position.copy(new T.Vector3(.17,.22,.018)).add(dir);leaf.scale.set(.009,.018,.004);leaf.rotation.z=-a;g.add(leaf)
 }
}
