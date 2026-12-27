import * as T from 'three'
import { joint, oval, rad, v, type Palette } from './materials'
import type { Arm, Pose } from './poses'
import type { Motion } from './adapter'

// 后备人偶用的手指。队友模型和后备人偶共用下方的手臂求解器及动作时间。
export function buildHand(wrist:T.Group,side:number,c:Palette){
  oval(wrist,c.skin,[0,0,.082],[.139,.067,.132])
  const fingers=[-.096,-.032,.032,.096].map((x,i)=>{
    const digit=joint(wrist,'finger'+i,[x,0,.155-Math.abs(x)*.24])
    const length=[.132,.164,.174,.156][side===-1?3-i:i]
    oval(digit,c.skin,[0,0,.046],[.035,.036,.073])
    const tip=joint(digit,'knuckle',[0,0,.089])
    oval(tip,c.skin,[0,0,length*.27],[.032,.034,length*.41])
    return {digit,tip,x}
  })
  const thumb=joint(wrist,'thumb',[.092*side,.005,.042])
  thumb.rotation.y=.85*side
  oval(thumb,c.skin,[0,0,.068],[.048,.043,.108])
  return (curl:number,tap:number)=>{
    fingers.forEach(({digit,tip,x},i)=>{
      const flex=curl+Math.max(0,Math.sin(tap+i*1.65))*Math.min(1,tap)*.11
      digit.rotation.set(-.65*flex,x*2.5,0)
      tip.rotation.x=-.95*flex
    })
    thumb.rotation.x=-.3-curl*.3
  }
}

// 通用二段逆运动学，腕点与肘极向量在腰部坐标系中给出。
export function armMotion(arm:Arm,seconds:number,typing:number,side:number,origin:T.Vector3,a:number,b:number,
  lift=.017,stroke=.02){
  const beat=seconds*15+side*1.44
  const offset=v(arm.wrist).sub(origin)
  offset.y+=typing*(lift+stroke*Math.sin(beat))
  offset.z+=typing*.032*Math.cos(beat*.52)
  const reach=T.MathUtils.clamp(offset.length(),.12,a+b-.002)
  const axis=offset.normalize()
  const plane=v(arm.elbowPole)
  plane.addScaledVector(axis,-axis.dot(plane)).normalize()
  const d=(reach*reach+a*a-b*b)/(2*reach)
  const bend=axis.clone().multiplyScalar(d).addScaledVector(plane,Math.sqrt(Math.max(0,a*a-d*d)))
  const forearm=axis.multiplyScalar(reach).sub(bend)
  const z=v(arm.direction).normalize()
  const x=v(arm.palm).cross(z).normalize()
  const y=z.clone().cross(x)
  const worldHand=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
  return {bend,forearm,worldHand,beat}
}

export function bindLeg(hip:T.Object3D,knee:T.Object3D,ankle:T.Object3D,side:number){
  return ([lift,spread,bend,foot]:number[])=>{
    hip.rotation.set(lift*rad,side*.055,spread*rad,'ZXY')
    knee.rotation.x=bend*rad
    ankle.rotation.x=foot*rad
  }
}

export function driveBody(root:T.Group,waist:T.Object3D,neck:T.Object3D,head:T.Object3D,p:Pose,{timeSeconds:time,animated:animate}:Motion){
  const breath=animate?Math.sin(time*2.1):0
  const drift=animate?p.floating*Math.sin(time*1.4):0
  const phase=time%4.3
  const blink=animate?Math.max(0,1-Math.abs(phase-3.55)/.098):0
  root.position.set(.035*drift,.084*drift,0)
  root.rotation.set(p.root[0]*rad,p.root[1]*rad,p.root[2]*rad+.025*drift,'ZXY')
  waist.rotation.set(p.waist[0]*rad+.004*breath,p.waist[1]*rad,p.waist[2]*rad,'YXZ')
  waist.position.y=.078+.008*breath
  const [pitch,yaw,roll]=p.head
  neck.rotation.set(pitch*rad*.36,yaw*rad*.42,roll*rad*.48,'YXZ')
  head.rotation.set(pitch*rad*.64+.006*breath,yaw*rad*.58,roll*rad*.52,'YXZ')
  return blink
}
