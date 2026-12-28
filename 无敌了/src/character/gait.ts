import {MathUtils as M} from 'three'
import {hipHeight,shinLength,thighLength} from './proportions'
import type {Arm,Pose} from './poses'

export type FootContact={stance:boolean;lift:number;forward:number}
export const strideLength=(run:number)=>M.lerp(.71,1.18,run)
const ankleHeight=.085, forwardOffset=-.02
export function footCycle(phase:number,run:number):FootContact{
 const stance=M.lerp(.60,.43,run)
 const u=((phase%1)+1)%1
 const length=strideLength(run)
 if(u<stance)return {stance:true,lift:0,forward:(stance*.5-u)*length}
 const swing=(u-stance)/(1-stance)
 const easing=swing-Math.sin(2*Math.PI*swing)/(2*Math.PI)
 return {stance:false,lift:M.lerp(.085,.215,run)*Math.sin(Math.PI*swing)**1.4,forward:(easing-.5)*stance*length}
}

export function plantedLeg(hipY:number,forward:number,lift:number,toe=0){
 const z=forward+forwardOffset
 const h=hipY-.045-ankleHeight-lift
 const span=M.clamp(Math.hypot(z,h),.04,thighLength+shinLength-.001)
 const bend=Math.acos(M.clamp((span*span-thighLength*thighLength-shinLength*shinLength)/(2*thighLength*shinLength),-1,1))
 const angle=Math.atan2(z,h)+Math.atan2(shinLength*Math.sin(bend),thighLength+shinLength*Math.cos(bend))
 const bendDegrees=bend*180/Math.PI-5.3
 const pitch=angle*180/Math.PI
 return [-pitch,0,bendDegrees,pitch-bendDegrees+toe]
}

const neutralArm=(side:number):Arm=>({
 wrist:[side*.84,-.27,.14],elbowPole:[side*.86,-.19,-.55],
 direction:[side*-.12,-1,.1],palm:[-side,0,.2],point:0,curl:.22,
})

// Signed foot separation is continuous across both stance boundaries.
export function opposition(phase:number,run:number){
 const right=footCycle(phase,run).forward,left=footCycle(phase+.5,run).forward
 return (left-right)/(.48*strideLength(run))
}
export function gaitPose(pose:Pose,phase:number,amount:number,run:number,time:number){
 const pelvis=hipHeight-(.033+.051*run)*amount
  +amount*(.007+run*.022)*Math.cos(phase*Math.PI*4-Math.PI*.26)
 const arms=([-1,1] as const).map((side,i):Arm=>{
  const arm=neutralArm(side)
  const swing=opposition(phase,run)*(i?-1:1)*amount
  const elbowHeight=(.17+.50*run)*amount
  arm.wrist=[side*(.84+.075*run),arm.wrist[1]+elbowHeight+.18*swing,
   arm.wrist[2]+(.56+.44*run)*swing+.26*run*amount]
  arm.direction=[-side*.13,-1+1.02*run*amount,.20+.78*run*amount]
  arm.curl+=.19*run*amount
  return arm
 }) as Pose['arms']
 const legs=arms.map((_,i)=>{
  const foot=footCycle(phase+i*.5,run)
  return plantedLeg(pelvis,foot.forward*amount,foot.lift*amount,0)
 }) as Pose['legs']
 const rotation=opposition(phase,run)*amount
 return {
  pelvis,
  pose:{...pose,legs,arms,root:[0,0,0],waist:[2+7*run*amount,rotation*4,rotation*1.6],
   head:[-6*run*amount,-rotation*1.1,1.15*Math.sin(time*.8)*(1-amount)],
   face:{...pose.face,smile:.62-.40*run*amount,jaw:.06+.19*run*amount,brow:[.43-.17*run,.47-.18*run]} } satisfies Pose,
 }
}
