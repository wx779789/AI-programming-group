import type { BiographyProgress } from '../biography'
import type { Group } from 'three'
import type { Pose, PoseId } from './poses'
import { nativeActor,type Playback } from './native'

// pose 是插值后的关节目标，target / progress 供带命名动画片段的模型使用。
export type Motion = {
  target: PoseId
  playback?:Playback; instant?:boolean
  touch?: [number,number,number]
  progress: number
  biography?: Readonly<BiographyProgress>
  timeSeconds: number
  animated: boolean
}

export type Actor = {
  root: Group
  blink?(value:number):void
  framing?(height:number):{height:number;drop:number}
  apply(pose: Pose, motion: Motion): void
  dispose?(): void
}

export function createActor(parent:Group,model:Group|null):Actor {
  const team=model && nativeActor(model)
  if(!team)throw Error("正式人物未载入，请重新加载")
  parent.add(team.root)
  return team
}
