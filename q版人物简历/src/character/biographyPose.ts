import type { BiographyProgress } from '../biography'
import { easeRange } from '../chapters'
import { mixPose, poses, type Pose } from './poses'

const { front, present } = poses
const relaxEnd = .36
const bowed: Pose = {
  ...front, head:[17,0,-2],
  face:{...front.face, gaze:[0,-.66], brow:[.2,.3], smile:.42, jaw:.29},
}
// 回正、低头和摊手与镜头并行，让整段位移和其他章节使用相同的曲线。
export function biographyPose({cover, entry}: BiographyProgress, returning: Pose, portrait: boolean) {
  const pullback = easeRange(cover,0,1)
  if (cover <= 0) return {pose:returning,pullback}
  const nod = Math.sin(Math.PI*entry)**2
  const facing: Pose = {
    ...present,
    head:[(portrait ? -12 : 2)+nod*4,-9,-6],
    face:{...present.face, gaze:[portrait ? -.5 : -.7,(portrait ? .69 : -.1)-nod*.22]},
  }
  if (cover>=1) return {pose:facing,pullback}
  const body = mixPose(front,present,cover)
  const look = cover<.4 ? mixPose(returning,bowed,cover/.4) : mixPose(bowed,facing,(cover-.4)/.6)
  return {pose:{...body,head:look.head,face:look.face},pullback}
}

// 在回正途中折返也继续放松表情。用剩余滚动距离计算权重，不依赖帧率。
export function createExitMotion() {
  let previous = 0
  let departure = front
  let relaxed = 1
  return (cover:number, current:Pose) => {
    if (cover<=0 || cover>=relaxEnd) {
      relaxed=1
      departure=front
    } else {
      if (previous===0) {
        departure=current
        relaxed=0
      }
      const remaining = cover<previous ? previous : relaxEnd-previous
      if (remaining>0) relaxed += (1-relaxed)*Math.abs(cover-previous)/remaining
    }
    previous=cover
    return mixPose(departure,front,relaxed)
  }
}
