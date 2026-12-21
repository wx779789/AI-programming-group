import * as THREE from 'three';
import type { AvatarAdapter, AvatarConfig, AvatarPose } from './adapter';
import { Placeholder } from './placeholder';
import { loadGltfAvatar } from './gltfAvatar';

export type AvatarState = 'placeholder' | 'loading' | 'gltf' | 'error';

/**
 * Swaps between the built-in placeholder and a locally loaded glTF avatar.
 * The room controller only ever talks to this object, so a failed load never
 * leaves the scene without a character.
 */
export class AvatarRuntime implements AvatarAdapter {
  readonly root = new THREE.Group();
  private readonly placeholder = new Placeholder();
  private active: AvatarAdapter = this.placeholder;
  private config: AvatarConfig = {};
  private key = '';
  private token = 0;
  private state: AvatarState = 'placeholder';
  private message = '';
  private walking = false;
  private pose: AvatarPose = 'stand';
  private readonly notify: (message: string) => void;
  private readonly onChange: () => void;

  constructor(config: AvatarConfig, notify: (message: string) => void, onChange: () => void = () => {}) {
    this.notify = notify;
    this.onChange = onChange;
    this.root.add(this.placeholder.root);
    this.sync(config);
  }

  get info() {
    return {
      state: this.state,
      message: this.message,
      modelUrl: this.config.modelUrl ?? null,
      walking: this.walking,
      pose: this.pose,
    };
  }

  get bounds() {
    const box = new THREE.Box3().setFromObject(this.active.root);
    return { minY: box.min.y, maxY: box.max.y, height: box.max.y - box.min.y };
  }

  private use(next: AvatarAdapter) {
    if (next === this.active) return;
    const previous = this.active;
    this.root.remove(previous.root);
    this.active = next;
    this.root.add(next.root);
    if (previous !== this.placeholder) previous.dispose?.();
  }

  sync(config: AvatarConfig) {
    const key = JSON.stringify([
      config.modelUrl ?? null,
      config.scale ?? 1,
      config.yawOffset ?? 0,
      config.height ?? 1700,
      config.clips?.idle ?? 'Idle',
      config.clips?.walk ?? 'Walk',
    ]);
    if (key === this.key) return;
    this.key = key;
    this.config = config;
    const token = ++this.token;
    if (!config.modelUrl) {
      this.use(this.placeholder);
      this.state = 'placeholder';
      this.message = '';
      this.onChange();
      return;
    }
    this.state = 'loading';
    this.message = '';
    loadGltfAvatar(config.modelUrl, config).then(({ adapter, warnings }) => {
      if (token !== this.token) {
        adapter.dispose?.();
        return;
      }
      this.use(adapter);
      this.state = 'gltf';
      this.message = warnings.join('；');
      this.onChange();
      if (warnings.length) this.notify('人物模型已加载，但' + warnings[0]);
    }).catch((error: unknown) => {
      if (token !== this.token) return;
      this.use(this.placeholder);
      this.state = 'error';
      this.message = error instanceof Error ? error.message : String(error);
      this.onChange();
      this.notify('人物模型加载失败，已回退占位人物');
    });
  }

  update(dt: number, walking: boolean, pose: AvatarPose = 'stand') {
    this.walking = walking;
    this.pose = pose;
    this.active.update(dt, walking, pose);
  }
}
