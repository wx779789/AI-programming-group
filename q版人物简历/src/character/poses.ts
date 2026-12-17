// 角色面向 +Z，x 轴正向是屏幕右侧，角度以度为单位。左右均按观众视角命名。
export type Vec = [number, number, number]
export type Pair = [number, number]
export type Face = {
  gaze: Pair
  brow: Pair
  smile: number
  jaw: number
  tongue: number
  skew: number
}
export type Arm = {
  wrist: Vec
  elbowPole: Vec
  direction: Vec
  palm: Vec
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
  camera: { center: Vec; height: number; pitch: number; yaw: number }
}

const neutral: Pose = {
  head: [0,0,-3], waist: [0,0,0], root: [0,0,0],
  face: { gaze: [0,0], brow: [.48,-.2], smile: .94, jaw: .46, tongue: 0, skew: .32 },
  arms: [
    { wrist: [-.86,-.12,.36], elbowPole: [-1,-.8,-1], direction: [.05,-1,.22], palm: [1,0,.25], curl: .46 },
    { wrist: [.86,-.12,.36], elbowPole: [1,-.8,-1], direction: [-.05,-1,.22], palm: [-1,0,.25], curl: .46 },
  ],
  legs: [[-6,-5,9,0],[-6,5,9,0]],
  seated: 0, typing: 0, floating: 0,
  camera: { center:[0,2.191,0], height:2.865, pitch:0, yaw:0 },
}

function looking(head: Vec, face: Partial<Face>): Pose {
  return { ...neutral, head, face: { ...neutral.face, ...face } }
}
const present: Pose = {
  ...neutral, root: [0,-12,0], waist: [2,0,1], head: [6,-14,9],
  face: { gaze:[-.66,-.36], brow:[.16,.73], smile:.83, jaw:.62, tongue:0, skew:-.38 },
  arms: [
    { wrist:[-1.98,1.13,.47], elbowPole:[-.25,-1,-.3], direction:[-1,.07,.12], palm:[0,1,.38], curl:.06 },
    { wrist:[.72,.51,.47], elbowPole:[1,0,-.26], direction:[-.77,-.58,.06], palm:[-.3,.2,-1], curl:.36 },
  ],
  camera:{ center:[-.645,1.50,0],height:4.18,pitch:0, yaw:0 },
}
const typeArm = (side:number): Arm => ({
  wrist:[side*.465,.586,.64], elbowPole:[side*.67,-.56,-.78],
  direction:[-side*.22,-.21,1], palm:[0,-1,0], curl:.1,
})
const seated: Pose = {
  ...neutral, root:[0,-34,0], waist:[7,0,0], head:[10,10,-7],
  face:{gaze:[-.27,-.68], brow:[.66,-.35], smile:.72, jaw:.6, tongue:1, skew:.64},
  arms:[typeArm(-1),typeArm(1)], legs:[[-89,-6,83,8],[-92,4,77,13]],
  seated:1, typing:1,
  camera:{center:[-.13,1.29,0],height:4.49,pitch:5,yaw:0},
}
const float: Pose = {
  ...neutral, root:[-12,-33,-44], waist:[-8,0,0], head:[15,13,9],
  face:{gaze:[-.28,.72],brow:[1,.82],smile:0,jaw:1,tongue:0,skew:0},
  arms:[
    {wrist:[-1.8,1.85,.24],elbowPole:[-1,-.3,-1],direction:[-.9,.75,.3],palm:[.5,.08,1],curl:.1},
    {wrist:[1.87,1.65,.52],elbowPole:[1,-.46,-1],direction:[1,.3,0],palm:[-.12,.12,1],curl:.04},
  ],
  legs:[[-58,-16,29,6],[-87,9,61,4]], floating:1,
  camera:{center:[0,.68,0],height:6.04,pitch:4,yaw:0},
}

export const poses = {
  front: neutral,
  up: looking([-19,0,4], {gaze:[.05,.82],brow:[.92,.87],smile:.15,jaw:.85,skew:0}),
  down: looking([19,0,-5], {gaze:[0,-.8],brow:[.35,-.77],smile:-.7,jaw:.39,skew:.86}),
  left: looking([1,-27,6], {gaze:[-.86,.02],brow:[.86,-.3],smile:.76,jaw:.3,skew:-.73}),
  right: looking([0,27,-7], {gaze:[.86,.02],brow:[-.36,.9],smile:.75,jaw:.34,skew:.72}),
  present, seated,
  gallery: {...seated, head:[6,-10,1] as Vec, face: { ...seated.face,gaze:[-.7,-.2] as Pair },
    camera:{center:[-.18,.86,0] as Vec, height:4.75,pitch:6,yaw:0}},
  float,
}
export type PoseId = keyof typeof poses
export const chapters: PoseId[] = ['front','present','seated','gallery','float']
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
    return { ...pose, camera:{center:[-.22,.99,.33], height:5.38, pitch:side?21:5, yaw:side?44:0} }
  }
  return pose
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
  return mix(from,to) as Pose
}
