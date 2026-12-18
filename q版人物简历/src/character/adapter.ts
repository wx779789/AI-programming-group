import type { BiographyProgress } from '../biography'
import type { Group } from 'three'
import type { Palette } from './materials'
import type { Pose, PoseId } from './poses'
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

// 临时人偶节点 → 推荐 GLB 名称。左右按角色自身定义。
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

export function createActor(parent:Group, materials:Palette):Actor {
  return createMannequin(parent,materials)
}
