import type { BiographyProgress } from '../biography'
import { easeRange, swipeTravel } from '../chapters'
import { mixPose, poses, type Pose } from './poses'

const { front, present } = poses
const relaxEnd = .36
const bowed: Pose = {
  ...front, head:[17,0,-2],
  face:{...front.face, gaze:[0,-.66], brow:[.2,.3], smile:.42, jaw:.29},
}
// 回正、低头和摊手与镜头并行，让整段位移和其他章节使用相同的曲线。
export function biographyPose({cover}: BiographyProgress, returning: Pose, portrait: boolean) {
  const pullback = easeRange(cover,0,1)
  if (cover <= 0) return {pose:returning,pullback}
  const facing: Pose = {
    ...present,
    head:[portrait ? -17 : -4,-6,1],
    face:{...present.face, gaze:[portrait ? -.5 : -.57,portrait ? .69 : -.12]},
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

// 履历翻页只更新目标。各条曲线在舞台时钟上延续，连续切换时从当前权重接着运动。
export function createPresentation() {
  let selected=0, changed=-Infinity, previous=0, direction=1
  let eye=0, look=0, reach=0, sweep=0, glance=0
  let engaged=false
  return (base:Pose, entry:number, page:number, time:number, swipeSeconds?:number, transition=1):Pose=>{
    const dt=Math.max(0,Math.min(.1,time-previous))
    previous=time
    // 跨章直达时页面位置会先到 1，但骨骼还在从上一章姿势过渡。
    // 介绍手势的朝向以摊手姿势为基准，要和章节过渡同时渐入，不能提前整只手生效。
    const weight=easeRange(page,.72,1)*(1-easeRange(page,1,1.48))
      *Math.max(0,Math.min(1,transition))
    const next=Math.round(entry)
    if(!weight){
      engaged=false
      selected=next
      changed=-Infinity
      eye=look=reach=sweep=glance=0
      return base
    }
    if(!engaged){
      // 从别的章节回到履历（尤其跨多章直达）时，entry 会从旧值直接归零。
      // 这是一次换页，不是翻经历；先把参照条目对齐，避免把归零当成一次翻页而抬手。
      engaged=true
      selected=next
      changed=-Infinity
    } else if(next!==selected){
      direction=Math.sign(next-selected)
      selected=next
      changed=time
    }
    if(swipeSeconds!==undefined)changed=time-swipeSeconds
    const age=time-changed
    const follow=(from:number,to:number,rate:number)=>from+(to-from)*(1-Math.exp(-rate*dt))
    const wave=(start:number,peak:number,hold:number,finish:number)=>
      easeRange(age,start,peak)*(1-easeRange(age,hold,finish))
    // 看文字、伸食指、点住、上拉、松手。下翻经历时手向上拖，反向则向下。
    eye=follow(eye,1-easeRange(age,.94,1.29),25)
    look=follow(look,wave(.055,.24,.89,1.23),19)
    reach=follow(reach,wave(.12,.295,.85,1.18),21)
    sweep=follow(sweep,direction*wave(.12,.295,.83,1.19)*(2*swipeTravel(age)-1),37)
    const breath=Math.sin(time*1.54), sway=Math.sin(time*.76+.8)
    const beat=time%9.6
    const audience=easeRange(beat,4.3,4.82)*(1-easeRange(beat,5.58,6.26))
    glance=follow(glance,audience*easeRange(age,1,2),9)
    const arm=base.arms[0]
    const [x,y,z]=arm.wrist
    const press=wave(.27,.368,.78,.964)
    // 摊手到点按沿圆弧翻掌，避免插值穿过零向量。
    const roll=Math.atan2(.4,1)+2.56*reach
    const pose:Pose={
      ...base,swipe:sweep,
      waist:[base.waist[0]-.46*breath+1.4*reach,base.waist[1]+sway*.68-4*look,base.waist[2]+.66*sway-5.8*reach],
      head:[base.head[0]-3*look-4*sweep-.9*glance,base.head[1]+15*glance-23*look,base.head[2]+1.4*glance-.55*sway-2*look],
      face:{...base.face,
        gaze:[base.face.gaze[0]+.6*glance-.24*eye,base.face.gaze[1]+.23*eye+.145*sweep+.08*glance],
        brow:[base.face.brow[0]+.18*glance,base.face.brow[1]+.15*look],
        smile:base.face.smile+.05*glance,
      },
      arms:[{...arm,
        wrist:[x+.276*reach+.044*sweep-.09*press,y+.018*Math.sin(1.69*time)+.766*reach+.167*sweep,z-.3*reach+.08*press],
        direction:[-1,.19+.025*breath+.278*reach+.12*sweep-.064*press,.1+.065*press],
        palm:[-.14*reach,Math.cos(roll),Math.sin(roll)],
        point:reach,
        curl:arm.curl+.036*Math.sin(2.32*time),
      },base.arms[1]],
    }
    return mixPose(base,pose,weight)
  }
}
