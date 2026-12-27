import * as THREE from 'three';
import type { Furniture, RoomData } from '../state/model';
import type { RoomScene } from './roomScene';
import type { InteractionCandidate } from './interactions';
import type { AvatarPose } from '../avatar/adapter';
import { metres as m } from '../state/units';
import { palette } from '../theme';

type BusyKind = 'wash' | 'eat';

interface FurnitureState {
  doorOpen: boolean;
  faucetOn: boolean;
}

interface TimedAction {
  id: string;
  kind: BusyKind;
  until: number;
}

const DOOR_OPEN_ANGLE = 1.72;

/**
 * Owns ephemeral walk-mode interactions (open wardrobe/fridge, running taps,
 * washing, eating). None of this is persisted into the room plan.
 */
export class FurnitureRuntime {
  private states = new Map<string, FurnitureState>();
  private timed: TimedAction | null = null;
  private gesture: {pose: AvatarPose; until: number} | null = null;
  private time = 0;

  constructor(
    private room: RoomScene,
    private getData: () => RoomData,
    private notify: (text: string) => void,
  ) {}

  state(id: string) {
    const s = this.states.get(id);
    return {
      doorOpen: s?.doorOpen ?? false,
      faucetOn: s?.faucetOn ?? false,
      busy: this.timed?.id === id ? this.timed.kind : null,
    };
  }

  isBusy() { return !!this.timed; }
  busyLabel() { return this.timed ? (this.timed.kind === 'wash' ? '正在洗手…' : '正在吃饭…') : ''; }
  busyPose(): AvatarPose { return this.timed ? (this.timed.kind === 'eat' ? 'eat' : 'wash') : 'stand'; }
  gesturePose(): AvatarPose | null { return this.gesture ? this.gesture.pose : null; }

  label(candidate: InteractionCandidate): string {
    const s = this.states.get(candidate.furniture.id);
    switch (candidate.action) {
      case 'sleep': return '睡觉';
      case 'sit': return '坐下';
      case 'wardrobe': return s?.doorOpen ? '关闭衣柜' : '打开衣柜';
      case 'fridge': return s?.doorOpen ? '关闭冰箱' : '打开冰箱';
      case 'faucet': return s?.faucetOn ? '关闭水龙头' : '打开水龙头';
      case 'wash': return '洗手';
      case 'eat': return '吃饭';
      default: return candidate.label;
    }
  }

  /** Called after the event handler has dispatched a walk-mode action. */
  perform(candidate: InteractionCandidate) {
    const f = candidate.furniture;
    const s = this.ensure(f.id);
    switch (candidate.action) {
      case 'wardrobe':
      case 'fridge': {
        s.doorOpen = !s.doorOpen;
        const noun = candidate.action === 'wardrobe' ? '衣柜' : '冰箱';
        this.gesture = { pose: 'reach', until: performance.now() + 1050 };
        this.notify(s.doorOpen ? noun + '已打开' : noun + '已关闭');
        return;
      }
      case 'faucet': {
        s.faucetOn = !s.faucetOn;
        this.gesture = { pose: 'reach', until: performance.now() + 1050 };
        this.notify(s.faucetOn ? '水龙头已打开' : '水龙头已关闭');
        return;
      }
      case 'wash': {
        if (this.timed) return;
        s.faucetOn = true;
        this.gesture = null;
        this.timed = { id: f.id, kind: 'wash', until: performance.now() + 4000 };
        return;
      }
      case 'eat': {
        if (this.timed) return;
        this.gesture = null;
        this.timed = { id: f.id, kind: 'eat', until: performance.now() + 6000 };
        return;
      }
      case 'sleep':
      case 'sit':
        return;
    }
  }

  cancelTimed() {
    if (!this.timed) return;
    if (this.timed.kind === 'wash') {
      const s = this.states.get(this.timed.id);
      if (s) s.faucetOn = false;
    }
    this.timed = null;
  }

  private finishTimed() {
    const current = this.timed;
    if (!current) return;
    if (current.kind === 'wash') {
      const s = this.states.get(current.id);
      if (s) s.faucetOn = false;
      this.notify('洗好了');
    } else {
      this.notify('吃完了');
    }
    this.timed = null;
  }

  private ensure(id: string) {
    let s = this.states.get(id);
    if (!s) { s = { doorOpen: false, faucetOn: false }; this.states.set(id, s); }
    return s;
  }

  /** Advance door swings, tap streams and timed actions. Returns true when shadows need a refresh. */
  update(dt: number, now = performance.now()) {
    this.time += dt;
    if (this.gesture && now >= this.gesture.until) this.gesture = null;
    if (this.timed && now >= this.timed.until) this.finishTimed();
    let needsShadow = false;
    const data = this.getData();
    for (const [id, state] of this.states) {
      const obj = this.room.objects.get(id);
      if (!obj) continue;
      const f = data.furniture.find(item => item.id === id);
      if (!f) continue;
      // Hinged leaves (wardrobe / fridge).
      const doors = obj.userData.doors as THREE.Group[] | undefined;
      if (doors) {
        for (const door of doors) {
          const sign = Number(door.userData.openSign ?? 1);
          const target = state.doorOpen ? sign * DOOR_OPEN_ANGLE : 0;
          const current = door.rotation.y;
          if (Math.abs(current - target) > .0008) {
            const next = current + (target - current) * (1 - Math.exp(-dt * 9));
            door.rotation.y = Math.abs(next - target) < .0008 ? target : next;
            needsShadow = true;
          }
        }
      }
      // Sink tap stream.
      if (f.type === 'counter' || f.type === 'vanity') {
        let water = obj.userData.water as THREE.Group | undefined;
        if (state.faucetOn) {
          if (!water) { water = this.makeWater(f); obj.add(water); obj.userData.water = water; }
          water.visible = true;
          this.animateWater(water);
        } else if (water) {
          water.visible = false;
        }
      }
      // Meal tray for the dining table.
      if (f.type === 'dining-table') {
        const active = this.timed?.id === id && this.timed.kind === 'eat';
        let meal = obj.userData.meal as THREE.Group | undefined;
        if (active) {
          if (!meal) { meal = this.makeMeal(f); obj.add(meal); obj.userData.meal = meal; needsShadow = true; }
          meal.visible = true;
        } else if (meal) {
          meal.visible = false;
        }
      }
    }
    return needsShadow;
  }

  private makeWater(f: Furniture) {
    const { w, d, h } = f.size;
    const group = new THREE.Group();
    group.name = 'tap-water';
    const x = -w * .14, z = -d * .16;
    const top = h + 145, bottom = h + 18;
    const height = Math.max(30, top - bottom);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#a9dce6', transparent: true, opacity: .6, roughness: .08, metalness: 0,
      depthWrite: false, side: THREE.DoubleSide,
    });
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(.011, .018, m(height), 8, 1, true), waterMat);
    stream.position.set(m(x), m((top + bottom) / 2), m(z));
    stream.renderOrder = 6;
    group.add(stream);
    const splashMat = new THREE.MeshBasicMaterial({
      color: '#d4f2f5', transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false,
    });
    const splash = new THREE.Mesh(new THREE.RingGeometry(.025, .10, 20), splashMat);
    splash.rotation.x = -Math.PI / 2;
    splash.position.set(m(x), m(h + 18), m(z));
    splash.renderOrder = 6;
    group.add(splash);
    group.userData.stream = stream;
    group.userData.splash = splash;
    return group;
  }

  private animateWater(water: THREE.Group) {
    const stream = water.userData.stream as THREE.Mesh;
    const splash = water.userData.splash as THREE.Mesh;
    const sin = Math.sin(this.time * 11);
    stream.scale.x = 1 + sin * .12;
    stream.scale.z = 1 + Math.cos(this.time * 13) * .12;
    splash.scale.setScalar(1 + Math.sin(this.time * 18) * .16);
  }

  private makeMeal(f: Furniture) {
    const { w, h } = f.size;
    const group = new THREE.Group();
    group.name = 'meal';
    const mat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: .82 });
    const plateMat = mat(palette.paperDeep), riceMat = mat('#f4e7cd'), greenMat = mat('#5b6023');
    const orangeMat = mat('#b26a32'), brownMat = mat('#8f4b24'), soupMat = mat('#c08c49');
    const add = (geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(m(x), m(y), m(z)); mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    // Two place settings and a shared dish.
    for (const x of [-w * .23, w * .23]) {
      add(new THREE.CylinderGeometry(.14, .155, .018, 20), plateMat, x, h + 22, 0);
      add(new THREE.SphereGeometry(.07, 12, 8), riceMat, x - 40, h + 85, 15, 1, .8, .9);
      add(new THREE.SphereGeometry(.035, 10, 8), greenMat, x + 55, h + 70, -35, 1, .75, 1);
      add(new THREE.SphereGeometry(.043, 10, 8), orangeMat, x + 45, h + 75, 45, 1, .7, 1);
    }
    add(new THREE.CylinderGeometry(.105, .075, .085, 18), plateMat, 0, h + 65, 0);
    add(new THREE.CylinderGeometry(.085, .062, .012, 18), soupMat, 0, h + 102, 0);
    add(new THREE.SphereGeometry(.045, 12, 8), brownMat, -35, h + 115, 15, 1, .6, 1);
    add(new THREE.CylinderGeometry(.032, .028, .11, 12), plateMat, w * .36, h + 75, -60);
    return group;
  }
}
