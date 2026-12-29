import * as T from 'three'
import {atelier} from './atelier'
import {poses,mixPose,type Pose} from '../character/poses'
import {plantedLeg,gaitPose} from '../character/gait'
import {hipHeight} from '../character/proportions'
import {ease} from './motion'

export const storey=3.64, duration=2.94
const thickness=.275
// One world-space aperture cuts the rug, floor finish, underlying lawn, foundation
// and ceiling. Move the section toward the centre only as the camera crosses it.
export function passage(scene:T.Scene,upper:T.Object3D[]){
 const studio=atelier(),section=new T.Group()
 scene.add(studio.root,section)
 const hole={value:new T.Vector4(0,0,-1,0)},front={value:new T.Vector3(0,1,100)}
 const patched=new WeakSet<T.Material>()
 function prepare(node:T.Object3D,lower=false){
  node.traverse(o=>{
   if(!(o instanceof T.Mesh))return
   for(const m of [o.material].flat() as T.Material[]){
    if(patched.has(m)||m instanceof T.ShaderMaterial)continue
    patched.add(m)
    const original=m.onBeforeCompile,cache=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>cache+'-storey-'+Number(lower)
    m.onBeforeCompile=(shader,r)=>{
     original.call(m,shader,r)
     shader.uniforms.opening=hole;shader.uniforms.sectionPlane=front
     shader.vertexShader='varying vec3 buildingPos;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nbuildingPos=cameraPosition+(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;')
     shader.fragmentShader='varying vec3 buildingPos;uniform vec4 opening;uniform vec3 sectionPlane;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      ${lower?'if(buildingPos.y>-.276)discard;':`if(opening.z>=0.){
       vec2 rel=buildingPos.xz-opening.xy;
       if(dot(rel,sectionPlane.xy)>sectionPlane.z+.001)discard;
       if(buildingPos.y<.065 && length(rel)<opening.z)discard;
      }`}`)
    }
    m.needsUpdate=true
   }
  })
 }
 function bind(){upper.forEach(o=>prepare(o))}
 bind();prepare(studio.root,true)
 const ceiling=new T.Mesh(new T.PlaneGeometry(36,32).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:0x83543a,roughness:.94,emissive:0x271811}))
 ceiling.position.y=-thickness;section.add(ceiling)
 const edge=new T.Mesh(new T.PlaneGeometry(30,1,1,1),new T.MeshBasicMaterial({color:0x66422d}))
 section.add(edge)
 const strip=edge.clone();strip.material=new T.MeshBasicMaterial({color:0xc49154});section.add(strip)
 prepare(section)
 const lining=new T.Mesh(new T.CylinderGeometry(1,1,1,112,1,true),new T.MeshStandardMaterial({side:T.BackSide,color:0x543223,roughness:.95,emissive:0x1d100a}))
 section.add(lining)
 // Only the near part of the shaft wall is cut away. Keep its back and sides.
 const clip=new T.Plane()
 lining.material.clippingPlanes=[clip]
 const rim=new T.Mesh(new T.RingGeometry(1,1.048,112).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x381f13,transparent:true,opacity:.55,depthWrite:false}))
 rim.material.clippingPlanes=[clip];section.add(rim)
 const shade=new T.Mesh(new T.PlaneGeometry(2.4,2.4).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x170f09,transparent:true,depthWrite:false}))
 shade.position.y=-.025;section.add(shade)
 studio.root.visible=section.visible=false
 function reset(){
  hole.value.z=-1;section.visible=false;studio.root.visible=false
 }
 function update(origin:T.Vector3,yaw:number,clock:number,radius:number,cut:number){
  studio.root.position.set(origin.x,-storey,origin.z);studio.root.rotation.y=yaw
  studio.root.visible=true;studio.dust.position.x=.15*Math.sin(clock*.55)
  section.visible=true;section.position.set(origin.x,0,origin.z);section.rotation.y=yaw
  const x=Math.sin(yaw),z=Math.cos(yaw),h=thickness+origin.y
  const distance=.065+11.94*(1-cut)**4
  hole.value.set(origin.x,origin.z,radius,0)
  front.value.set(x,z,distance)
  clip.normal.set(-x,0,-z);clip.constant=x*origin.x+z*origin.z+distance
  edge.position.set(0,origin.y-h/2,distance);edge.scale.y=h
  strip.position.set(0,origin.y-.035,distance);strip.scale.y=.017
  edge.visible=strip.visible=cut>.001
  lining.scale.set(radius,h,radius);lining.position.y=origin.y-h/2
  rim.position.y=origin.y+.004;rim.scale.setScalar(radius)
  lining.visible=rim.visible=radius>.001
  shade.material.opacity=.92*(1-ease(radius,.12,.56));shade.visible=radius>.001&&radius<.56
 }
 return {studio,bind,reset,update}
}
export function relaxed(clock:number){
 const p=gaitPose(poses.front,0,0,0,clock).pose as Pose
 p.relax=1;p.waist=[1+.6*Math.sin(clock*2),.8*Math.sin(clock),-1.8+.7*Math.sin(clock)]
 p.head=[.8*Math.sin(clock*1.5),2*Math.sin(clock*.7),2]
 p.face.gaze=[.07*Math.sin(clock*1.2),.035*Math.sin(clock)]
 return p
}
export function vertical(t:number,back:boolean,depth:number){
 const u=T.MathUtils.clamp((t-.94)/.85,0,1)
 const jump=T.MathUtils.clamp((t-.62)/1.37,0,1)
 return back?-depth*(1-jump)+7.7*jump*(1-jump):-depth*u*u
}
export function drop(t:number,back:boolean,clock:number,depth=storey){
 const wave=(a:number,b:number,c:number,d:number)=>ease(t,a,b)*(1-ease(t,c,d))
 const impact=back?1.99:1.79
 const air=back?wave(.43,.9,1.55,2.03):wave(.76,1.32,1.56,1.95)
 const shock=back?wave(.28,.58,1.64,2.15):wave(.46,.94,1.56,2.04)
 const brace=wave(impact-.055,impact+.128,impact+.13,impact+.64)
 const crouch=(back?.145*wave(.24,.53,.53,.72):.04*wave(.65,.86,.91,1.18))+.125*brace
 const p=mixPose(relaxed(clock),poses.float,air*.8+.34*brace)
 const glance=back?-24*wave(.04,.38,.98,1.47):23*wave(.32,.78,1.09,1.54)-18*wave(2.02,2.36,2.46,2.9)
 p.root=[(back?4:-8)*air,air*7*Math.sin(4*t),air*(back?4:-5)]
 p.head=[glance+crouch*51,0,3*air+2]
 p.face={...p.face,gaze:[0,-glance/30],wide:shock*.75,brow:[.54+.53*shock,.55+.42*shock],smile:.69-.6*shock+.16*brace,pucker:.31*shock,jaw:.14*shock}
 p.waist[0]+=crouch*108
 p.floating=.78*air
 p.legs=p.legs.map((leg,i)=>leg.map((x,j)=>T.MathUtils.lerp(plantedLeg(hipHeight-crouch,0,0)[j],x,air*(i?.76:1)))) as Pose['legs']
 const radius=.91*(back?wave(.11,.59,1.33,1.77):wave(.39,.86,2.12,2.61))
 const cut=back?wave(.54,.91,1.19,1.56):wave(.93,1.34,1.53,1.94)
 const y=vertical(t,back,depth)
 return {p,radius,cut,y,height:y-crouch,blink:wave(impact-.04,impact+.025,impact+.08,impact+.24)}
}
