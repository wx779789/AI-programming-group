import { MathUtils } from 'three'
import { mixPose, type Pose } from '../character/poses'

const ease=MathUtils.smootherstep
export const orbitEnd=1.83

// 时间以秒计。靠近与绕行重叠；如果先驻足面对面，沿用当前的机位并多留半秒对视。
export function arrivalAt(orbit:number, seconds:number, held:number){
  const arc=MathUtils.smoothstep(orbit,.2,orbitEnd)
  const eyes=ease(orbit,0,.31)*(1-ease(orbit,1,1.65))
  const head=ease(orbit,.11,.65)*(1-ease(orbit,1.04,1.76))
  const chest=ease(orbit,.24,.82)*(1-ease(orbit,1.05,1.82))
  const settle=seconds-(1.54-held*.97)
  return {
    arc,eyes,head,chest,
    focus:ease(orbit,1.43,orbitEnd),
    lens:ease(settle,0,1.38),
    blur:ease(settle,0,1.06),
    reveal:ease(settle,.17,1.26),
    blink:ease(settle,1.17,1.26)*(1-ease(settle,1.28,1.43)),
    copy:Math.max(0,settle-1.36),
    complete:settle>=2.31,
  }
}
export function notice(base:Pose,look:Pose,shot:ReturnType<typeof arrivalAt>,tracking:number,angle:number):Pose{
  const {head,eyes,chest,focus}=shot
  const direction=MathUtils.clamp(angle/1.48,-1,1)
  const p:Pose={
    ...base,
    waist:[base.waist[0]+1.8*chest,base.waist[1]+13*chest*direction,base.waist[2]-1.7*chest],
    head:[base.head[0]-4*head,base.head[1]+29*head*direction,base.head[2]-2.4*head],
    face:{...base.face,gaze:[.68*eyes*direction,.12*eyes],
      brow:[.48+.14*eyes,.53+.32*eyes],
      smile:base.face.smile+.12*head, jaw:base.face.jaw+.2*head},
  }
  return mixPose(p,look,focus*tracking)
}
