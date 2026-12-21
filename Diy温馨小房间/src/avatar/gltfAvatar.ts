import * as THREE from 'three';
import type { AvatarAdapter, AvatarConfig, AvatarPose } from './adapter';

interface GltfLike {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface LoadedAvatar {
  adapter: GltfAvatar;
  warnings: string[];
}

function findClip(clips: THREE.AnimationClip[], name: string | undefined) {
  if (!name) return undefined;
  return clips.find(clip => clip.name === name) ?? clips.find(clip => clip.name.toLowerCase() === name.toLowerCase());
}

/**
 * A GLB/glTF avatar normalized to the room's millimetre-based scale.
 * The adapter owns one AnimationMixer and switches between idle and walk clips.
 */
export class GltfAvatar implements AvatarAdapter {
  readonly root = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly model: THREE.Object3D;
  private readonly idleAction?: THREE.AnimationAction;
  private readonly walkAction?: THREE.AnimationAction;
  private walking = false;

  constructor(gltf: GltfLike, config: AvatarConfig, warnings: string[]) {
    const model = gltf.scene;
    this.model = model;
    model.updateMatrixWorld(true);

    const height = Math.max((config.height ?? 1700) / 1000, 0.1);
    const initial = new THREE.Box3().setFromObject(model);
    const initialHeight = initial.max.y - initial.min.y;
    const targetHeight = height * (config.scale ?? 1);
    if (initialHeight > 1e-4) model.scale.multiplyScalar(targetHeight / initialHeight);
    else warnings.push('人物模型高度无法计算，保持原始比例');

    model.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(model);
    const centre = fitted.getCenter(new THREE.Vector3());
    model.position.x -= centre.x;
    model.position.z -= centre.z;
    model.position.y -= fitted.min.y;

    model.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = config.shadow !== false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = true;
    });

    const pivot = new THREE.Group();
    pivot.rotation.y = THREE.MathUtils.degToRad(config.yawOffset ?? 0);
    pivot.add(model);
    this.root.add(pivot);
    this.root.userData.avatarLoaded = true;

    const clips = gltf.animations;
    const idleName = config.clips?.idle ?? 'Idle';
    const walkName = config.clips?.walk ?? 'Walk';
    let idleClip = findClip(clips, idleName);
    let walkClip = findClip(clips, walkName);
    if (!idleClip && !walkClip && clips.length) {
      idleClip = clips[0];
      warnings.push(`未找到 ${idleName}/${walkName} 动画，使用第一个动画 ${clips[0].name}`);
    } else if (!idleClip && walkClip) {
      idleClip = walkClip;
      warnings.push(`未找到 idle 动画 ${idleName}，使用 ${walkClip.name}`);
    } else if (idleClip && !walkClip) {
      warnings.push(`未找到 walk 动画 ${walkName}，移动时保持 idle`);
    } else if (!clips.length) {
      warnings.push('人物模型没有动画，移动时不会切换步行');
    }

    this.mixer = new THREE.AnimationMixer(model);
    if (idleClip) {
      this.idleAction = this.mixer.clipAction(idleClip);
      this.idleAction.play();
    }
    if (walkClip && walkClip !== idleClip) {
      this.walkAction = this.mixer.clipAction(walkClip);
    }
  }

  update(dt: number, walking: boolean, _pose?: AvatarPose) {
    this.mixer.update(dt);
    if (walking === this.walking) return;
    this.walking = walking;
    const next = walking ? this.walkAction : this.idleAction;
    const previous = walking ? this.idleAction : this.walkAction;
    if (!next) return;
    next.enabled = true;
    next.reset();
    next.play();
    if (previous && previous !== next) next.crossFadeFrom(previous, 0.22, true);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (!material) continue;
        material.dispose();
      }
    });
  }
}

export async function loadGltfAvatar(url: string, config: AvatarConfig): Promise<LoadedAvatar> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync(url);
  const warnings: string[] = [];
  return { adapter: new GltfAvatar(gltf, config, warnings), warnings };
}
