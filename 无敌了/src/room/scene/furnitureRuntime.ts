import * as THREE from 'three';
import type { Furniture, RoomData } from '../state/model';
import type { RoomScene } from './roomScene';
import type { InteractionCandidate } from './interactions';
import type { AvatarPose } from '../avatar/adapter';
import type { TakeableItem } from './furniture';
import { metres as m, radians } from '../state/units';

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

type HeldItem = TakeableItem & { sourceId: string };

const DOOR_OPEN_ANGLE = 1.72;

/**
 * Owns ephemeral walk-mode interactions (open wardrobe/fridge, running taps,
 * washing, eating). None of this is persisted into the room plan.
 */
export class FurnitureRuntime {
  private states = new Map<string, FurnitureState>();
  private timed: TimedAction | null = null;
  private gesture: {pose: AvatarPose; until: number; id: string} | null = null;
  private itemSource = new Map<string, TakeableItem[]>();
  private stock = new Map<string, string[]>();
  private carried: HeldItem | null = null;
  private time = 0;

  constructor(
    private room: RoomScene,
    private getData: () => RoomData,
    private notify: (text: string) => void,
    private isSeated: () => boolean = () => false,
    private dinerSeat: () => Furniture | null = () => null,
  ) {}

  /** World position of the active diner's rice bowl while eating. */
  mealBowlWorld(out: THREE.Vector3): THREE.Vector3 | null {
    const id = this.timed?.id;
    if (!id || this.timed!.kind !== 'eat') return null;
    const obj = this.room.objects.get(id);
    const local = (obj?.userData.meal as THREE.Group | undefined)?.userData.dinerBowl as THREE.Vector3 | undefined;
    if (!obj || !local) return null;
    return obj.localToWorld(out.copy(local));
  }

  /** World-space sink basin centre plus its front/outward and side axes. */
  sinkBasin(f: Furniture | null) {
    if (!f || (f.type !== 'vanity' && f.type !== 'counter')) return null;
    const obj = this.room.objects.get(f.id);
    if (!obj) return null;
    obj.updateWorldMatrix(true, false);
    const { w, d, h } = f.size;
    const center = obj.localToWorld(new THREE.Vector3(m(-w * .14), m(h + 55), m(-d * .16)));
    const q = obj.getWorldQuaternion(new THREE.Quaternion());
    const out = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    const tangent = new THREE.Vector3(out.z, 0, -out.x);
    return { center, out, tangent };
  }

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
  busyFurniture(): Furniture | null {
    if (!this.timed) return null;
    return this.getData().furniture.find(f => f.id === this.timed!.id) ?? null;
  }
  gesturePose(): AvatarPose | null { return this.gesture ? this.gesture.pose : null; }
  gestureFurniture(): Furniture | null {
    if (!this.gesture) return null;
    return this.getData().furniture.find(f => f.id === this.gesture!.id) ?? null;
  }

  held(): HeldItem | null { return this.carried; }
  nextItem(id: string): TakeableItem | null {
    const remain = this.stock.get(id);
    if (!remain) return null;
    return this.itemSource.get(id)?.find(item => remain.includes(item.id)) ?? null;
  }
  private take(f: Furniture): boolean {
    const item = this.nextItem(f.id);
    if (!item) return false;
    this.stock.set(f.id, this.stock.get(f.id)!.filter(id => id !== item.id));
    item.object.visible = false;
    this.carried = { ...item, sourceId: f.id };
    this.gesture = { pose: 'reach', until: performance.now() + 1050, id: f.id };
    this.notify('拿起了' + item.name + '，按 E 可放回原处或放到台面');
    return true;
  }
  private putDown(f: Furniture): boolean {
    const item = this.carried;
    if (!item) return false;
    this.carried = null;
    this.gesture = { pose: 'reach', until: performance.now() + 1050, id: f.id };
    if ((f.type === 'fridge' || f.type === 'entry-cabinet') && item.sourceId === f.id) {
      const remain = this.stock.get(f.id) ?? [];
      const match = this.itemSource.get(f.id)?.find(entry => entry.id === item.id && !remain.includes(entry.id));
      if (match) {
        match.object.visible = true;
        this.stock.set(f.id, [...remain, match.id]);
        this.notify('把' + item.name + '放回了' + (f.type === 'fridge' ? '冰箱' : '玄关柜'));
        return true;
      }
    }
    this.notify('放下了' + item.name);
    return true;
  }

  label(candidate: InteractionCandidate): string {
    const s = this.states.get(candidate.furniture.id);
    switch (candidate.action) {
      case 'sleep': return '睡觉';
      case 'sit': return candidate.label || '坐下';
      case 'wardrobe': return this.carried ? '收起' + this.carried.name : (s?.doorOpen ? '关闭衣柜' : '打开衣柜');
      case 'fridge': {
        if (!s?.doorOpen) return '打开冰箱';
        if (this.carried) return (this.carried.sourceId === candidate.furniture.id ? '放回' : '放下') + this.carried.name;
        const next = this.nextItem(candidate.furniture.id);
        return next ? '拿取' + next.name : '关闭冰箱';
      }
      case 'cabinet': {
        if (!s?.doorOpen) return '打开玄关柜';
        if (this.carried) return (this.carried.sourceId === candidate.furniture.id ? '放回' : '放下') + this.carried.name;
        const next = this.nextItem(candidate.furniture.id);
        return next ? '拿取' + next.name : '关闭玄关柜';
      }
      case 'faucet': return this.carried ? '放下' + this.carried.name : (s?.faucetOn ? '关闭水龙头' : '洗手');
      case 'wash': return '洗手';
      case 'eat': return this.carried ? '放上餐桌' : (this.isSeated() ? '吃饭' : '先坐下才能吃饭');
      default: return candidate.label;
    }
  }

  /** Called after the event handler has dispatched a walk-mode action. */
  perform(candidate: InteractionCandidate) {
    const f = candidate.furniture;
    const s = this.ensure(f.id);
    switch (candidate.action) {
      case 'wardrobe': {
        if (this.putDown(f)) return;
        s.doorOpen = !s.doorOpen;
        this.gesture = { pose: 'reach', until: performance.now() + 1050, id: f.id };
        this.notify(s.doorOpen ? '衣柜已打开' : '衣柜已关闭');
        return;
      }
      case 'fridge': {
        if (!s.doorOpen) {
          s.doorOpen = true;
          this.gesture = { pose: 'reach', until: performance.now() + 1050, id: f.id };
          this.notify('冰箱已打开，按 E 拿取食物');
          return;
        }
        if (this.carried && this.carried.sourceId === f.id) { this.putDown(f); return; }
        if (this.take(f)) return;
        s.doorOpen = false;
        this.gesture = { pose: 'reach', until: performance.now() + 1050, id: f.id };
        this.notify('冰箱里的东西都拿完了');
        return;
      }
      case 'cabinet': {
        if (this.putDown(f)) return;
        if (!s.doorOpen) {
          s.doorOpen = true;
          this.gesture = { pose: 'reach', until: performance.now() + 1050, id: f.id };
          this.notify('玄关柜已打开，按 E 拿取物品');
          return;
        }
        if (this.take(f)) return;
        s.doorOpen = false;
        this.gesture = { pose: 'reach', until: performance.now() + 1050, id: f.id };
        this.notify('玄关柜已关好');
        return;
      }
      case 'faucet': {
        if (this.putDown(f)) return;
        // 厨房水槽：开水即开始洗手，角色会走到池前转身把双手放进盆里。
        if (s.faucetOn) {
          if (this.timed?.id === f.id && this.timed.kind === 'wash') this.cancelTimed();
          s.faucetOn = false;
          this.notify('水龙头已关闭');
          return;
        }
        if (this.timed) return;
        s.faucetOn = true;
        this.gesture = null;
        this.timed = { id: f.id, kind: 'wash', until: performance.now() + 4000 };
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
        if (this.putDown(f)) return;
        if (!this.isSeated()) { this.notify('先坐下才能吃饭'); return; }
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
    // Rebuild stock when furniture meshes are recreated (edit/import/undo), and
    // reapply which items have already been taken.
    for (const [id, obj] of this.room.objects) {
      const list = obj.userData.items as TakeableItem[] | undefined;
      if (!list) continue;
      if (this.itemSource.get(id) !== list) {
        this.itemSource.set(id, list);
        this.stock.set(id, list.map(item => item.id));
      }
      const remain = this.stock.get(id) ?? [];
      for (const item of list) item.object.visible = remain.includes(item.id);
    }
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
          // 玄关柜门板较宽，全开会挡住柜内物品；半开即可露出两层隔板。
          const angle = f.type === 'entry-cabinet' ? 1.12 : DOOR_OPEN_ANGLE;
          const target = state.doorOpen ? sign * angle : 0;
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
      // Meal tray for the dining table: one place setting, laid in front of the
      // seat the character actually occupies. Rebuild when the diner changes seat.
      if (f.type === 'dining-table') {
        const active = this.timed?.id === id && this.timed.kind === 'eat';
        let meal = obj.userData.meal as THREE.Group | undefined;
        if (active) {
          const seat = this.dinerSeat();
          const seatId = seat?.id ?? '';
          if (meal && meal.userData.dinerSeatId !== seatId) {
            obj.remove(meal); this.disposeMeal(meal);
            meal = undefined; obj.userData.meal = undefined;
          }
          if (!meal) {
            meal = this.makeMeal(f, seat); obj.add(meal); obj.userData.meal = meal; needsShadow = true;
          }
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

  private disposeMeal(meal: THREE.Group) {
    meal.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      if (Array.isArray(o.material)) o.material.forEach(mat => mat.dispose());
      else o.material.dispose();
    });
  }

  private makeMeal(f: Furniture, diner: Furniture | null) {
    const { w, d, h } = f.size;
    const group = new THREE.Group();
    group.name = 'meal';
    group.userData.dinerSeatId = diner?.id ?? '';
    const mat = (color: string, roughness = .78) => new THREE.MeshStandardMaterial({ color, roughness });
    const ceramic = mat('#f8f2e6', .45), rimMat = mat('#d9cbb4', .5), riceMat = mat('#fdf8ec', .9);
    const greenMat = mat('#5b6023'), orangeMat = mat('#b26a32'), brownMat = mat('#8f4b24');
    const soupMat = mat('#c08c49'), woodMat = mat('#d9b382', .55), steelMat = mat('#c9c4b8', .35);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material,
      x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(m(x), m(y), m(z)); mesh.scale.set(sx, sy, sz);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    // The furniture object is rotated by -f.rotation, so undo that to get the
    // diner's direction in the table's own frame.
    const a = radians(f.rotation), c = Math.cos(a), s = Math.sin(a);
    const dx = diner ? diner.position[0] - f.position[0] : 0;
    const dz = diner ? diner.position[1] - f.position[1] : -700;
    const lx = c * dx + s * dz, lz = -s * dx + c * dz;
    const halfW = w * .5, halfD = d * .5;
    // Pick the edge the seat faces and keep the place setting just inside it,
    // aligned with the seat along the other axis.
    const zSide = Math.abs(lz) / halfD >= Math.abs(lx) / halfW;
    const ux = zSide ? 0 : (Math.sign(lx) || 1);
    const uz = zSide ? (Math.sign(lz) || -1) : 0;
    const px = zSide ? THREE.MathUtils.clamp(lx, -halfW + 230, halfW - 230) : ux * (halfW - 175);
    const pz = zSide ? uz * (halfD - 175) : THREE.MathUtils.clamp(lz, -halfD + 190, halfD - 190);
    // Rotate the whole setting so its +z side faces the diner: the side plate
    // and shared dishes sit between the bowl and the table centre.
    const place = new THREE.Group();
    place.name = 'place-setting';
    place.position.set(m(px), 0, m(pz));
    place.rotation.y = Math.atan2(ux, uz);
    group.add(place);
    group.userData.dinerBowl = new THREE.Vector3(m(px), m(h + 72), m(pz));

    // Rice bowl with a visible mound of rice and a rim line.
    add(place, new THREE.CylinderGeometry(.115, .078, .062, 20), ceramic, 0, h + 43, 0);
    add(place, new THREE.CylinderGeometry(.117, .117, .008, 20), rimMat, 0, h + 73, 0);
    add(place, new THREE.SphereGeometry(.095, 14, 10), riceMat, 0, h + 72, 0, 1, .52, 1);
    // Side plate with a couple of dishes, behind the bowl toward the centre.
    add(place, new THREE.CylinderGeometry(.105, .115, .014, 20), ceramic, 0, h + 12, -180);
    add(place, new THREE.SphereGeometry(.036, 10, 8), greenMat, -25, h + 34, -180, 1, .7, 1);
    add(place, new THREE.SphereGeometry(.042, 10, 8), orangeMat, 30, h + 36, -172, 1, .72, 1);
    // Soup spoon on the diner's left of the bowl.
    add(place, new THREE.SphereGeometry(.028, 10, 8), steelMat, -155, h + 16, 25, .8, .35, 1.35);
    add(place, new THREE.CylinderGeometry(.006, .005, .14, 8), steelMat, -155, h + 13, -55, 1, 1, 1, Math.PI / 2);
    // Chopstick rest on the diner's right; while eating they are held in hand.
    const sticks = new THREE.Group();
    sticks.name = 'chopsticks';
    place.add(sticks);
    add(sticks, new THREE.BoxGeometry(.056, .014, .026), rimMat, 152, h + 9, -58);
    for (const sx of [0, 18]) {
      add(sticks, new THREE.CylinderGeometry(.0042, .0028, .24, 8), woodMat,
        152 + sx, h + 17, 0, 1, 1, 1, Math.PI / 2, sx ? .04 : -.03);
    }
    sticks.visible = !diner;
    // Shared soup tureen and cup also follow the diner's side of the table.
    add(place, new THREE.CylinderGeometry(.115, .085, .09, 20), ceramic, -220, h + 62, -300);
    add(place, new THREE.CylinderGeometry(.095, .07, .012, 18), soupMat, -220, h + 104, -300);
    add(place, new THREE.SphereGeometry(.042, 12, 8), brownMat, -248, h + 117, -288, 1, .6, 1);
    add(place, new THREE.CylinderGeometry(.032, .028, .11, 12), ceramic, 220, h + 75, -300);
    return group;
  }
}
