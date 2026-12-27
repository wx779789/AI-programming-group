import type { Group } from 'three';

export type AvatarPose = 'stand' | 'walk' | 'sit' | 'sleep' | 'eat' | 'wash' | 'reach';

export interface AvatarConfig {
  mode?: string;
  modelUrl?: string | null;
  scale?: number;
  yawOffset?: number;
  height?: number;
  clips?: { idle?: string; walk?: string };
  shadow?: boolean;
  firstPersonVisibility?: boolean;
}

export interface AvatarAdapter {
  readonly root: Group;
  update(dt: number, walking: boolean, pose?: AvatarPose): void;
  dispose?(): void;
}
