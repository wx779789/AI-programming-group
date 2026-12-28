import {fitDigits,bindDigits} from "./digits"
import {tailor} from './dropSkin'
import {Bone, Matrix4, SkinnedMesh, Vector3} from 'three'
import type {AnimationClip} from 'three'
import {MathUtils as M} from 'three'

export const hipHeight=.627
export const thighLength=.23*1.12
export const shinLength=Math.hypot(.215*1.12,.02)

// Refit the mesh and joint origins in bind space. Animated scales remain unchanged.
export function refit(mesh:SkinnedMesh,bones:Bone[],clips:AnimationClip[]){
 const geometry=mesh.geometry
 const position=geometry.attributes.position
 const original=position.clone()
 geometry.setAttribute('sculptRest',original)
 function form(v:Vector3,arm=0){
  const face=M.smoothstep(v.y,1.055,1.17)*(1-arm)
  const torso=M.smoothstep(v.y,.54,.94)*(1-face)
  v.x*=1+.10*torso-.135*face
  v.y+=.12*Math.min(.56,Math.max(0,v.y))-.138*Math.max(0,v.y-1.08)*face
  v.z=.06+(v.z-.06)*(1-.135*face)
  return v
 }
 const matrices=new Map(bones.map(b=>[b,b.matrixWorld.clone()]))
 fitDigits(matrices)
 const offsets=new Map<string,Vector3>()
 for(const b of bones){
  const world=new Vector3().setFromMatrixPosition(matrices.get(b)!)
  form(world,Number(/Shoulder|Arm|Hand/.test(b.name)))
  const parent=b.parent as Bone
  const inverse=matrices.get(parent)?.clone()??new Matrix4()
  if(matrices.has(parent))inverse.setPosition(form(new Vector3().setFromMatrixPosition(inverse),Number(/Shoulder|Arm|Hand/.test(parent.name))))
  const moved=world.applyMatrix4(inverse.invert())
  offsets.set(b.name,moved.clone().sub(b.position))
  b.position.copy(moved)
 }
 for(const clip of clips){
  for(const track of clip.tracks){
   if(!track.name.endsWith('.position'))continue
   const delta=offsets.get(track.name.slice(0,-9))
   if(!delta)continue
   for(let i=0;i<track.values.length;i+=3){
    track.values[i]+=delta.x
    track.values[i+1]+=delta.y
    track.values[i+2]+=delta.z
   }
  }
 }
 const skin=geometry.attributes.skinIndex,weights=geometry.attributes.skinWeight,temp=new Vector3()
 const joints=mesh.skeleton.bones
 tailor(mesh)
 bindDigits(mesh)
 const armJoints=joints.map(b=>/Shoulder|Arm|Hand/.test(b.name))
 for(let i=0;i<position.count;i++){
  let arm=0
  for(let j=0;j<4;j++)if(armJoints[skin.getComponent(i,j)])arm+=weights.getComponent(i,j)
  temp.fromBufferAttribute(original,i)
  // Keep V11's upper fold intact. Fade the lower rim correction to zero
  // at the eye centre so the two surfaces meet smoothly at the corners.
  const dx=Math.abs(temp.x+.008)-.084,dy=temp.y-1.333
  if(dy>-.055&&dy<0&&Math.abs(dx)<.065&&temp.z>.18&&temp.z<.253){
   const radius=Math.hypot(dx/.039,dy/.033)
   const skin=M.smoothstep(temp.z,.18,.204)*(1-M.smoothstep(temp.z,.248,.253))
   const lowerLid=1-M.smoothstep(dy,-.016,0)
   const blend=lowerLid*skin*(1-M.smoothstep(radius,1.13,1.65))
   const socket=.238-.36*dx-3.8*dx*dx+.028*dy
   const dome=.009*Math.exp(-1.9*radius*radius)
   temp.z=M.lerp(temp.z,socket+dome,blend*.985)
  }
  form(temp,arm)
  position.setXYZ(i,temp.x,temp.y,temp.z)
 }
 position.needsUpdate=skin.needsUpdate=weights.needsUpdate=true
 // Preserve authored split normals and smooth their response to the rest-space shape change.
 const normal=geometry.attributes.normal
 for(let i=0;i<normal.count;i++){
  temp.fromBufferAttribute(normal,i)
  const y=original.getY(i)
  temp.x/=1+.10*M.smoothstep(y,.54,.94)*(1-M.smoothstep(y,1.055,1.17))
  temp.y/=y<.56?1.12:1-.138*M.smoothstep(y,1.055,1.17)
  temp.normalize()
  normal.setXYZ(i,temp.x,temp.y,temp.z)
 }
 normal.needsUpdate=true
 mesh.parent!.updateWorldMatrix(true,true)
 mesh.skeleton.calculateInverses()
 geometry.computeBoundingBox()
 geometry.computeBoundingSphere()
}
