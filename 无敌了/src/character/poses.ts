import * as T from 'three'
import {chairFit} from './seat'
import {sideExpression} from './gaze'
import {easeRange} from '../chapters'
// 角色面向 +Z，x 轴正向是屏幕右侧，角度以度为单位。左右均按观众视角命名。
export type Vec = [number, number, number]
export type Pair = [number, number]
export type Face = {
  gaze: Pair
  brow: Pair
  smile: number
  jaw: number
  // 噘嘴和咬合独立于嘴角的正负变化。舌头偏向以画面左右为准。
  pucker: number
  puff: number
  round: number
  bite: number
  tongueSide: number
  tongueUp: number
  tongue: number
  skew: number
  wink?:number
  wide?:number
  blush?:number
}
export type Arm = {
  wrist: Vec
  elbowPole: Vec
  direction: Vec
  palm: Vec
  point: number
  curl: number
}
export type Pose = {
  head: Vec
  waist: Vec
  root: Vec
  face: Face
  arms: [Arm, Arm]
  // 大腿的屈伸、外展，膝关节弯曲，踝部俯仰
  legs: [number[], number[]]
  seated: number
  typing: number
  floating: number
  swipe: number
  follow: Vec
  brace: number
  release: number
  relax: number
  camera: { center: Vec; height: number; pitch: number; yaw: number }
}

const neutral: Pose = {
  head: [0,0,2], waist: [1,0,-1], root: [0,0,0],
  face: { gaze: [0,0], brow: [.48,.53], smile: .72, wide:0, wink:0, blush:0, jaw: 0, pucker: 0, puff: 0, round: 0, bite: 0, tongueSide: 0, tongueUp: 0, tongue: 0, skew: .055 },
  arms: [
    { wrist: [-.93,-.26,.16], elbowPole: [-1,-.8,-1], direction: [.05,-1,.22], palm: [1,0,.25], point:0, curl: .46 },
    { wrist: [.88,-.24,.12], elbowPole: [1,-.8,-1], direction: [-.05,-1,.22], palm: [-1,0,.25], point:0, curl: .46 },
  ],
  legs: [[-6,-5,9,-3],[-6,5,9,-3]],
  seated: 0, typing: 0, floating: 0, swipe:0,follow:[0,0,0], brace:0, release:0, relax:0,
  camera: { center:[0,2.217,0], height:3.02, pitch:0, yaw:0 },
}

function looking(head: Vec, face: Partial<Face>): Pose {
  return { ...neutral, head, face: { ...neutral.face, ...face } }
}
const present: Pose = {
  ...neutral, root: [0,-8,-1], waist: [7.5,-4,6], head: [-5,5,1],
  face: { ...neutral.face, gaze:[-.14,0], brow:[.16,.73], smile:.79, jaw:.26, tongue:0, skew:-.13 },
  arms: [
    { wrist:[-1.95,1.31,.498], elbowPole:[-.25,-1,-.22], direction:[-1,.19,.10], palm:[0,1,.4], point:0, curl:.13 },
    { wrist:[.67,.55,.39], elbowPole:[1,0,-.26], direction:[-.8,-.44,.42], palm:[-.5,.05,-1], point:0, curl:.17 },
  ],
  camera:{ center:[-.685,1.65,0],height:4.04,pitch:0, yaw:0 },
}
const typeArm = (side:number): Arm => ({
  wrist:[side*.444,.397+side*.015,.732], elbowPole:[side*.93,-.34,-.40],
  direction:[-side*.22,-.21,1], palm:[0,-1,0], point:0, curl:.1,
})
const seated: Pose = {
  ...neutral, root:[0,chairFit.yaw,0], waist:[11,0,-1], head:[9,3,-3],
  face:{...neutral.face,gaze:[-.27,-.68], brow:[.43,.49], smile:.32, jaw:.06, bite:.1, tongue:0, tongueSide:0, tongueUp:0, skew:.09},
  arms:[typeArm(-1),typeArm(1)], legs:[[-90.6,-6,85.6,5],[-89.65,5,78.65,11]],
  seated:1, typing:1,
  camera:{center:[-.16,.955,0],height:5.13,pitch:7,yaw:0},
}
// 看向左侧文件夹时收起舌尖，手腕和骨盆仍留在原来的打字位置。
const watchingFolder: Pose = {
  ...seated, head:[5,-6,2],
  face:{...neutral.face,gaze:[-.76,-.22],brow:[.60,.54],smile:.94,jaw:.55,skew:.57},
}

export function folderPose(glance:number) {
  return mixPose(seated,watchingFolder,glance)
}

const float: Pose = {
  ...neutral, root:[-18,-16,-16], waist:[-5,5,-3], head:[19,-8,6],
  face:{...neutral.face,round:.72,gaze:[-.24,-.83],brow:[.84,1.04],wide:.53,smile:.12,jaw:.49,tongue:0,skew:0},
  arms:[
    {wrist:[-1.55,1.47,.46],elbowPole:[-1,-.3,-1],direction:[-.9,.75,.3],palm:[.5,.08,1],point:0, curl:.1},
    {wrist:[1.54,1.23,.54],elbowPole:[1,-.46,-1],direction:[1,.3,0],palm:[-.12,.12,1],point:0, curl:.04},
  ],
  legs:[[-36,-12,26,7],[-24,10,46,-10]], floating:1,
  camera:{center:[0,.68,0],height:6.04,pitch:4,yaw:0},
}

export const poses = {
  front: neutral,
  up: looking([-17,0,4], {gaze:[.05,.82],brow:[.92,.87],smile:.15,jaw:.85,round:1,skew:0}),
  down: looking([21,1,-4], {gaze:[0,-.8],brow:[-.44,-.58],smile:-.81,jaw:.42,bite:1,skew:.11}),
  left: looking([0,-24,-1.7], {...sideExpression(-1),gaze:[-.86,0]}),
  right: looking([0,24,1.7], {...sideExpression(1),gaze:[.86,0]}),
  present, seated,
  gallery: {...seated, head:[6,-10,1] as Vec, face: { ...seated.face,gaze:[-.7,-.2] as Pair },
    camera:{center:[-.18,.925,0] as Vec, height:5.35,pitch:6,yaw:0}},
  float,
}
export type PoseId = keyof typeof poses
export const chapters: PoseId[] = ['front','present','seated','gallery','float']

// 只用章节位置取样。滚轮中途折返时，四肢沿相同的弧线收回到键盘和座垫上。
export function fallPose(t:number):Pose {
  const {gallery,float}=poses
  if(t<=0)return gallery
  if(t>=1)return float
  const between=(start:number,end:number)=>mixPose(gallery,float,(t-start)/(end-start))
  const reaction=between(.035,.59)
  const body=between(.18,.96)
  const reach=between(.1,.83)
  const release=easeRange(t,.1,.83)
  const lift=4*release*(1-release)
  const arms=reach.arms.map((arm,i)=>{
    const [x,y,z]=arm.wrist
    const wrist:Vec=[x+(i ? .17 : -.22)*lift,y+(i ? .23 : .47)*lift,z+.34*lift]
    return {...arm,wrist}
  }) as [Arm,Arm]
  const legs=between(.28,1).legs
  const kick=Math.sin(Math.PI*easeRange(t,.28,1))
  return {...body,release:1,arms,head:reaction.head,face:reaction.face,typing:1-easeRange(t,0,.17),
    legs:legs.map(([hip,side,knee,ankle],i)=>[
      hip-(i ? 9 : 16)*kick,side,knee+(i ? 15 : -8)*kick,ankle+12*kick,
    ]) as Pose['legs'],
  }
}
export const demos = [
  ['front','正面半身'],['up','抬头'],['down','低头'],['left','向左转头'],
  ['right','向右转头'],['present','站立摊手'],['seated','坐下打字'],['float','向后失重'],
] as const

export type View = 'page' | 'studio' | 'side'

// 预览只调整镜头。切换视角时保留动作、道具和时间轴。
export function poseForView(id: PoseId, view: View): Pose {
  const pose = poses[id]
  if (view === 'page') return pose
  if (id === 'present') {
    return { ...pose, camera:{center:[-.6,.555,0], height:6.34, pitch:0, yaw:0} }
  }
  if (id === 'seated') {
    const side=view === 'side'
    return { ...pose, camera:{center:[-.22,.97,.33], height:5.74, pitch:side?8:7, yaw:side?60:0} }
  }
  return pose
}

function handRotation(arm:Arm) {
  const z=new T.Vector3(...arm.direction).normalize()
  const x=new T.Vector3(...arm.palm).cross(z).normalize()
  const y=z.clone().cross(x)
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
}

// 对相同结构的姿势进行数值插值，快速切换时从当前中间帧续接。
export function mixPose(from:Pose, to:Pose, progress:number):Pose {
  const p = Math.max(0,Math.min(1,progress))
  if (p === 0) return from
  if (p === 1) return to
  const t = p*p*(3-2*p)
  function mix(a:unknown,b:unknown):unknown {
    if (typeof a === 'number' && typeof b === 'number') return a + (b-a)*t
    if (Array.isArray(a) && Array.isArray(b)) return a.map((v,i)=>mix(v,b[i]))
    const start = a as Record<string,unknown>, end = b as Record<string,unknown>
    const result: Record<string,unknown> = {}
    for (const key of Object.keys(start)) result[key]=mix(start[key],end[key])
    return result
  }
  const pose=mix(from,to) as Pose
  // 切换嘴角或卷舌方向时先收回原侧。选定方向后，只有伸出量连续变化。
  const a=from.face,b=to.face
  const change=a.tongueSide!==b.tongueSide || a.tongueUp!==b.tongueUp
  if(change){
    const reach=a.tongue*(1-t)-b.tongue*t
    const direction=reach>0 ? a : b
    pose.face.tongue=Math.abs(reach)
    pose.face.tongueSide=direction.tongueSide
    pose.face.tongueUp=direction.tongueUp
  }
  // 手心朝向按四元数走最短弧线。直接线性混合 palm 会穿过零向量，
  // 在坐在电脑前（掌心向下）与摊手（掌心向上）之间切换时把腕部拧得突然加速。
  for(let i=0;i<2;i++){
    const a=from.arms[i], b=to.arms[i], arm=pose.arms[i]
    const start=handRotation(a), finish=handRotation(b)
    if(start.angleTo(finish)<1e-7)continue
    const rotation=start.slerp(finish,t)
    const direction=new T.Vector3(0,0,1).applyQuaternion(rotation)
    direction.multiplyScalar(Math.hypot(...a.direction)*(1-t)+Math.hypot(...b.direction)*t)
    arm.direction=direction.toArray()
    const palm=new T.Vector3(0,1,0).applyQuaternion(rotation)
    palm.multiplyScalar(Math.hypot(...a.palm)*(1-t)+Math.hypot(...b.palm)*t)
    arm.palm=palm.toArray()
  }
  return pose
}
