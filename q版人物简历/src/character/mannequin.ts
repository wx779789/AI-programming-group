import * as T from 'three'
import { joint,lathe,oval,box,rad,tube,v,type Palette } from './materials'
import { buildHead } from './head'
import type { Arm } from './poses'
import type { Actor } from './adapter'

function buildHand(wrist:T.Group,side:number,c:Palette){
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

const down=new T.Vector3(0,-1,0)
function buildArm(waist:T.Group,side:number,c:Palette) {
  const prefix=side===-1?'right':'left'
  const shoulder=joint(waist,prefix+'Shoulder',[side*.65,1.21,0])
  const a=.77,b=.74
  lathe(shoulder,c.shirt,[[0,-a-.16],[.17,-a-.11],[.226,-a],[.222,-.51],[.24,-.25],[.248,-.02],[.205,.125],[.116,.186],[0,.204]])
  lathe(shoulder,c.stitch,[[.223,-.517],[.226,-.51],[.226,-.505]])
  lathe(shoulder,c.hem,[[.228,-.499],[.231,-.486],[.226,-.46]])
  oval(shoulder,c.shirt,[0,-.475,0],[.228,.138,.228])
  const elbow=joint(shoulder,prefix+'Elbow',[0,-a,0])
  lathe(elbow,c.shirt,[[0,-b+.025],[.135,-b+.058],[.174,-.62],[.194,-.51],[.182,-.455],[.208,-.38],[.204,-.222],[.222,0],[.137,.154],[0,.188]])
  lathe(elbow,c.hem,[[0,-b],[.148,-b],[.16,-b+.035],[.161,-b+.14],[.138,-b+.17]])
  oval(elbow,c.skin,[0,-b,0],[.096,.09,.098])
  const wrist=joint(elbow,prefix+'Wrist',[0,-b,0])
  const fingers=buildHand(wrist,side,c)
  wrist.scale.setScalar(1.16)
  // 二段逆运动学，手腕以腰部坐标指定。肘部靠极向量决定弯曲方向，前后臂长度固定。
  return (arm:Arm,seconds:number,typing:number)=>{
    const beat=seconds*15+side*1.44
    const offset=v(arm.wrist).sub(shoulder.position)
    offset.y+=typing*(.017+.02*Math.sin(beat))
    offset.z+=typing*.032*Math.cos(beat*.52)
    const reach=T.MathUtils.clamp(offset.length(),.12,a+b-.002)
    const axis=offset.normalize()
    const plane=v(arm.elbowPole)
    plane.addScaledVector(axis,-axis.dot(plane)).normalize()
    const d=(reach*reach+a*a-b*b)/(2*reach)
    const bend=axis.clone().multiplyScalar(d).addScaledVector(plane,Math.sqrt(Math.max(0,a*a-d*d)))
    const forearm=axis.multiplyScalar(reach).sub(bend)
    shoulder.quaternion.setFromUnitVectors(down,bend.normalize())
    const elbowQ=new T.Quaternion().setFromUnitVectors(down,forearm.normalize())
    elbow.quaternion.copy(shoulder.quaternion).invert().multiply(elbowQ)
    const z=v(arm.direction).normalize()
    const x=v(arm.palm).cross(z).normalize()
    const y=z.clone().cross(x)
    const worldHand=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
    wrist.quaternion.copy(elbowQ).invert().multiply(worldHand)
    fingers(arm.curl,typing > .5 ? beat+4 : 0)
  }
}

function buildLeg(hips:T.Group,side:number,c:Palette){
  const prefix=side===-1?'right':'left'
  const hip=joint(hips,prefix+'Hip',[side*.298,0,0])
  lathe(hip,c.trousers,[[0,-1.31],[.162,-1.27],[.234,-1.15],[.251,-.76],[.29,-.38],[.302,-.08],[.221,.153],[0,.192]],.97)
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
  return ([lift,spread,bend,foot]:number[])=>{
    hip.rotation.set(lift*rad,side*.055,spread*rad,'ZXY')
    knee.rotation.x=bend*rad
    ankle.rotation.x=foot*rad
  }
}

export function createMannequin(parent:T.Group,c:Palette):Actor{
  const root=joint(parent,'body')
  const hips=joint(root,'hips')
  oval(hips,c.trousers,[0,.015,0],[.617,.314,.361])
  const waist=joint(hips,'spine',[0,.078,0])
  lathe(waist,c.shirt,[[0,-.08],[.536,-.08],[.672,.01],[.712,.128],[.685,.23],[.699,.275],[.668,.35],[.698,.44],[.719,.84],[.74,1.16],[.654,1.359],[.415,1.473],[.22,1.505],[0,1.5]],.61)
  lathe(waist,c.hem,[[.52,-.065],[.625,-.078],[.635,.012],[.616,.064]],.62)
  // 肩线和袖口双层缝边
  for(const side of [-1,1]){
    tube(waist,c.stitch,[[side*.32,1.446,.12],[side*.455,1.416,.127],[side*.577,1.37,.15],[side*.69,1.28,.19]],.008)
  }
  const neck=joint(waist,'neck',[0,1.395,0])
  lathe(neck,c.skin,[[0,-.04],[.246,0],[.245,.35],[.19,.435],[0,.46]])
  lathe(waist,c.hem,[[.236,1.49],[.39,1.401],[.417,1.44],[.39,1.52],[.33,1.555],[.245,1.55]],.94)
  lathe(waist,c.knit,[[.245,1.55],[.283,1.55],[.28,1.571],[.242,1.568]],.94)
  const head=joint(neck,'head',[0,.922,0])
  const face=buildHead(head,c)
  const pin=joint(waist,'pin',[.369,1.088,.41])
  pin.rotation.set(-.1,.288,-.18)
  box(pin,c.badge,[0,0,0],[.278,.245,.047],.023)
  oval(pin,c.knit,[0,.111,.028],[.029,.031,.032])
  for(const side of [-1,1])tube(pin,c.dark,[[side*.056,.037,.026],[side*.104,.004,.026],[side*.056,-.035,.026]],.009)
  tube(pin,c.dark,[[.023,.067,.026],[-.021,-.058,.026]],.009)
  const arms=[buildArm(waist,-1,c),buildArm(waist,1,c)]
  const legs=[buildLeg(hips,-1,c),buildLeg(hips,1,c)]
  return {
    root,
    apply(p,{timeSeconds:time,animated:animate}) {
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
      face(p.face,blink)
      for(let i=0;i<2;i++){
        arms[i](p.arms[i],time,animate?p.typing:0)
        legs[i](p.legs[i])
      }
    },
  }
}
