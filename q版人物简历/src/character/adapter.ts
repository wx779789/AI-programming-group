import type { BiographyProgress } from '../biography'
import type { Group } from 'three'
import type { Palette } from './materials'
import type { Pose, PoseId } from './poses'
import { teamActor } from './teamActor'
import { createMannequin } from './mannequin'

// pose 是插值后的关节目标，target / progress 供带命名动画片段的模型使用。
export type Motion = {
  target: PoseId
  progress: number
  biography?: Readonly<BiographyProgress>
  timeSeconds: number
  animated: boolean
}

export type Actor = {
  root: Group
  apply(pose: Pose, motion: Motion): void
  dispose?(): void
}

// 后续带原生动画的 GLB 推荐名。当前静态模型的绑定由 teamActor.ts 负责。
// 替换时只需在这个模块加载资源、校正基准姿势并返回同一个 Actor 接口。
export const glbMapping = {
  bones: {
    hips:'Hips', spine:'Spine', neck:'Neck', head:'Head',
    leftEye:'LeftEye',rightEye:'RightEye',
    leftShoulder:'LeftUpperArm', leftElbow:'LeftLowerArm', leftWrist:'LeftHand',
    rightShoulder:'RightUpperArm', rightElbow:'RightLowerArm', rightWrist:'RightHand',
    leftHip:'LeftUpperLeg', leftKnee:'LeftLowerLeg', leftAnkle:'LeftFoot',
    rightHip:'RightUpperLeg', rightKnee:'RightLowerLeg', rightAnkle:'RightFoot',
  },
  morphs: {
    brow:['browOuterUp_R','browOuterUp_L'], browDown:['browDown_R','browDown_L'],
    jaw:'jawOpen', round:'mouthFunnel', pucker:'mouthPucker', puff:'cheekPuff', bite:'jawClench', smile:'mouthSmile', frown:'mouthFrown',
    skew:['mouthLeft','mouthRight'],tongue:'tongueOut',tongueUp:'tongueUp',tongueSide:['tongueLeft','tongueRight'],
    blink:['eyeBlink_L','eyeBlink_R'],
  },
  clips: {
    front:'Idle', up:'LookUp', down:'LookDown', left:'LookLeft', right:'LookRight',
    present:'Present', seated:'TypeLoop', gallery:'TypeLoop', float:'Float',
  },
} as const

export function createActor(parent:Group, materials:Palette,model:Group|null):Actor {
  const team=model && teamActor(model,materials)
  if(team){
    parent.add(team.root)
    return team
  }
  return createMannequin(parent,materials)
}
