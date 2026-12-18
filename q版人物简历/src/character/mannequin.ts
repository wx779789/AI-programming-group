import {tshirt,sleeve} from './cloth'
import * as T from 'three'
import { joint,lathe,oval,box,tube,type Palette } from './materials'
import { armMotion, bindLeg, buildHand, driveBody } from './rig'
import { buildHead } from './head'
import type { Arm } from './poses'
import type { Actor } from './adapter'

const down=new T.Vector3(0,-1,0)
function buildArm(waist:T.Group,side:number,c:Palette) {
  const prefix=side===-1?'right':'left'
  const shoulder=joint(waist,prefix+'Shoulder',[side*.735,1.168,0])
  const a=.77,b=.74
  sleeve(shoulder,c,side)
  const elbow=joint(shoulder,prefix+'Elbow',[0,-a,0])
  lathe(elbow,c.skin,[[0,-b-.08],[.083,-b-.036],[.095,-b],[.103,-.628],
    [.116,-.54],[.143,-.406],[.171,-.247],[.164,-.09],[.163,.02],[.133,.104],[0,.161]])
  oval(shoulder,c.skin,[0,-.712,0],[.166,.214,.162])
  const wrist=joint(elbow,prefix+'Wrist',[0,-b,0])
  const fingers=buildHand(wrist,side,c)
  wrist.scale.setScalar(1.16)
  // 二段逆运动学，手腕以腰部坐标指定。肘部靠极向量决定弯曲方向，前后臂长度固定。
  return (arm:Arm,seconds:number,typing:number)=>{
    const {bend,forearm,worldHand,beat}=armMotion(arm,seconds,typing,side,shoulder.position,a,b)
    shoulder.quaternion.setFromUnitVectors(down,bend.normalize())
    const elbowQ=new T.Quaternion().setFromUnitVectors(down,forearm.normalize())
    elbow.quaternion.copy(shoulder.quaternion).invert().multiply(elbowQ)
    wrist.quaternion.copy(elbowQ).invert().multiply(worldHand)
    fingers(arm.curl,typing > .5 ? beat+4 : 0)
  }
}

function buildLeg(hips:T.Group,side:number,c:Palette){
  const prefix=side===-1?'right':'left'
  const hip=joint(hips,prefix+'Hip',[side*.301,0,0])
  lathe(hip,c.trousers,[[0,-1.31],[.162,-1.27],[.25,-1.15],[.262,-1.01],[.259,-.9],[.274,-.777],[.268,-.73],[.281,-.68],[.29,-.38],[.302,-.08],[.221,.153],[0,.192]],.97)
  const knee=joint(hip,prefix+'Knee',[0,-1.1,0])
  lathe(knee,c.trousers,[[0,-.98],[.17,-.98],[.184,-.93],[.202,-.885],[.185,-.845],[.209,-.51],[.228,-.16],[.232,0],[.157,.171],[0,.213]])
  oval(knee,c.ivory,[0,-1.02,0],[.136,.144,.147])
  const ankle=joint(knee,prefix+'Ankle',[0,-1.075,0])
  box(ankle,c.sole,[0,-.153,.14],[.44,.142,.784],.065)
  box(ankle,c.ivory,[0,-.049,.143],[.427,.236,.758],.115)
  box(ankle,c.ivory,[0,.018,.006],[.419,.283,.45],.122)
  for (let i=0;i<3;i++) {
    const z=.136+i*.068,y=.139-i*.027
    tube(ankle,c.white,[[-.145,y-.041,z],[0,y,z+.014],[.145,y-.041,z]],.017)
  }
  for(let n=0;n<6;n++){
    box(ankle,c.ivory,[0,-.226,-.135+n*.108],[.333,.017,.054],.007)
  }
  return bindLeg(hip,knee,ankle,side)
}

export function createMannequin(parent:T.Group,c:Palette):Actor{
  const root=joint(parent,'body')
  const hips=joint(root,'hips')
  oval(hips,c.trousers,[0,.015,0],[.617,.314,.361])
  const waist=joint(hips,'spine',[0,.078,0])
  tshirt(waist,c)
  const neck=joint(waist,'neck',[0,1.395,0])
  lathe(neck,c.skin,[[.251,-.018],[.261,.05],[.222,.27],[.229,.445],[0,.563]])
  const collar=lathe(waist,c.hem,[[.238,1.486],[.343,1.424],[.372,1.436],[.375,1.477],[.34,1.503],[.265,1.493],[.22,1.46]],.952)
  collar.position.y=.034
  collar.position.z=-.175
  collar.rotation.x=.132
  const head=joint(neck,'head',[0,.972,0])
  const face=buildHead(head,c)
  const arms=[buildArm(waist,-1,c),buildArm(waist,1,c)]
  const legs=[buildLeg(hips,-1,c),buildLeg(hips,1,c)]
  return {
    root,
    apply(p,motion) {
      const {timeSeconds:time,animated:animate}=motion
      const blink=driveBody(root,waist,neck,head,p,motion)
      face(p.face,blink)
      for(let i=0;i<2;i++){
        arms[i](p.arms[i],time,animate?p.typing:0)
        legs[i](p.legs[i])
      }
    },
  }
}
