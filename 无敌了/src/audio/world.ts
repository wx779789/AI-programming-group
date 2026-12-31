import { audio } from './mixer'
import { wallFrame } from '../room/scene/wallMath'
import type { studio } from '../room/main'
import { surface } from '../room/motion'
import { footCycle } from '../character/gait'
import { Vector3 } from 'three'

type Home = ReturnType<typeof studio>
type Cue = [number, string, number?]
const cues: Record<string, Cue[]> = {
  down: [
    [0.4, 'floor'],
    [0.72, 'gasp'],
    [0.99, 'drop'],
    [1.79, 'land'],
    [1.83, 'cloth'],
  ],
  up: [
    [0.32, 'cloth'],
    [0.62, 'up'],
    [1.3, 'air'],
    [1.99, 'land'],
  ],
  fall: [
    [0.45, 'gasp'],
    [1.09, 'air'],
    [2.42, 'drop'],
    [3.8, 'cushion', 1.5],
    [4.24, 'rise'],
    [4.63, 'cloth'],
    [6.4, 'rise'],
  ],
  bed: [
    [0.42, 'cushion'],
    [0.53, 'cloth'],
    [0.81, 'stretch'],
  ],
  chair: [
    [0.08, 'chair'],
    [0.81, 'hinge', 0.5],
  ],
  sofa: [
    [0.78, 'cushion'],
    [0.94, 'cloth', 0.5],
  ],
  drink: [
    [0.69, 'can'],
    [1, 'pop'],
    [1.11, 'fizz'],
    [1.98, 'slosh'],
    [2.67, 'sip'],
    [3.28, 'swallow'],
    [5.19, 'set'],
  ],
  eat: [
    [0.61, 'dish'],
    [0.83, 'spoon'],
    [0.95, 'scoop'],
    [2.05, 'chew', 0.32],
    [2.52, 'swallow', 0.33],
    [2.96, 'spoon'],
    [3.13, 'scoop'],
    [4.24, 'chew', 0.32],
    [4.8, 'swallow', 0.37],
    [5.21, 'dish'],
  ],
  wash: [
    [0.43, 'water'],
    [1.89, 'water'],
  ],
  跳跃: [
    [0.38, 'jump'],
    [0.89, 'land'],
  ],
  坐下: [
    [0.75, 'chair'],
    [3.55, 'rise'],
  ],
  起身: [
    [1.3, 'rise'],
    [3.7, 'stretch'],
  ],
  打招呼: [
    [0.42, 'sleeve'],
    [1.53, 'sleeve'],
    [3.1, 'cloth'],
  ],
  兴奋: [
    [0.38, 'happy'],
    [1.4, 'jump'],
    [2.12, 'land'],
    [3.1, 'sleeve'],
    [4.1, 'stretch'],
  ],
  挥手跳舞: [
    [0.35, 'sleeve'],
    [0.87, 'wood1'],
    [1.35, 'wood3'],
    [1.9, 'cloth'],
    [2.4, 'wood2'],
    [3, 'sleeve'],
    [3.6, 'wood4'],
    [4.3, 'wood1'],
    [4.95, 'sleeve'],
  ],
  鼓掌: [
    [0.5, 'clap'],
    [0.93, 'clap'],
  ],
  挥拳: [[0.32, 'punch']],
  拍照: [[0.6, 'shutter']],
  伸懒腰: [[0.48, 'stretch']],
}
export function soundWorld(home: Home) {
  const { walker: w, garden: g, camera } = home
  const times = new Map<string, { kind: string; t: number }>()
  function cue(slot: string, kind: string, t: number) {
    const prev = times.get(slot)
    const start = prev?.kind === kind && prev.t <= t ? prev.t : -1
    times.set(slot, { kind, t })
    if ((t - start > 0.55 && start >= 0) || (start < 0 && t > 0.45)) return
    for (const [at, id, v] of cues[kind] ?? [])
      if (start < at && t >= at)
        audio.play(id, ['happy', 'gasp', 'swallow', 'chew'].includes(id) ? 'voice' : 'action', v)
  }
  let outside = false,
    wet = false,
    prevMoving = false,
    prevYaw = w.yaw,
    peak = 0,
    last = -1
  let feet = [true, true],
    next = 0,
    thunder = 0,
    tree = false,
    breath = 0
  function material(p: Vector3) {
    if (surface(home.store.data, p) > 0.002) return 'rug'
    const x = p.x - g.entryX / 1000,
      z = p.z - g.house.maxZ / 1000
    if (!outside) return 'wood'
    if (wet) return 'wet'
    if (z >= 0 && z < 2.66 && Math.abs(x) < 1.6) return z > 2.28 ? 'stair' : 'wood'
    for (let i = 0; i < 6; i++) {
      const t = i / 5
      if (
        Math.abs(x - 0.28 * Math.sin(t * Math.PI * 1.4)) < 0.46 &&
        Math.abs(z - 2.7 - t * ((g.bounds.maxZ - g.house.maxZ) / 1000 - 3.4)) < 0.17
      )
        return 'stone'
    }
    return 'grass'
  }
  function step(s: string, side: number, force: number) {
    last = (last + 1 + Math.floor(Math.random() * 4)) % 5
    audio.play(s + last, 'action', force, side * 0.16, force > 1 ? 1.06 : 0.98, 0.04)
  }
  function gait(moving: boolean, phase: number, run: number, stage = false) {
    for (let i = 0; i < 2; i++) {
      const foot = footCycle(phase + i * 0.5, run)
      if (moving && foot.stance && !feet[i]) {
        const p = w.position(),
          s = i ? -1 : 1,
          a = w.facingYaw
        p.x += s * 0.11 * Math.cos(a) + foot.forward * Math.sin(a)
        p.z += foot.forward * Math.cos(a) - s * 0.11 * Math.sin(a)
        step(stage ? 'wood' : material(p), s, 0.76 + 0.47 * run)
      }
      feet[i] = !moving || foot.stance
    }
    if (stage) return
    if (!peak && w.height > 0.001) audio.play('jump')
    if (peak && w.height <= 0.001) {
      audio.play('land', 'action', 0.42 + peak)
      step(material(w.position()), 0, 0.68 + peak * 0.6)
    }
    peak = w.height > 0.001 ? Math.max(w.height, peak) : 0
    if (!peak && prevMoving && (!moving || Math.cos(w.facingYaw - prevYaw) < 0.93))
      audio.play('skid', 'action', 0.42, 0, 1, 0.48)
    prevMoving = moving
    prevYaw = w.facingYaw
  }
  function rest(kind: string, amount: number) {
    if (!kind && times.get('rest')?.kind) audio.play(times.get('rest')?.kind === 'chair' ? 'chair' : 'rise')
    cue('rest', kind, amount)
    const asleep = kind === 'bed' && amount > 0.84
    audio.sleepMode(asleep)
    if (asleep && performance.now() > breath) {
      audio.play('breath', 'voice', 0.42)
      breath = performance.now() + 4200 + Math.random() * 600
    }
  }
  function update(state: string, near: boolean) {
    const now = performance.now()
    if (now < next) return
    next = now + 90
    if (document.body.dataset.gate === 'waiting') {
      audio.setScene('home')
      audio.environment(false, 0, false, 0, 0, 0, true)
      return
    }
    const data = home.store.data,
      sky = home.weatherScene.debug
    const { minX, maxX, minZ, maxZ } = g.house
    const { x, z } = w
    outside = x < minX || x > maxX || z < minZ || z > maxZ
    wet = ['rain', 'drizzle', 'thunder'].includes(sky.category)
    const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
    audio.listen(camera.position.x, camera.position.z, right.x, right.z)
    const room = state === 'room'
    if (room) audio.setScene(outside ? 'field' : 'home')
    let opening = 0,
      wx = 0,
      wz = 0
    if (room && !outside)
      for (const o of [...data.windows, ...data.doors]) {
        const wall = data.walls.find((a) => a.id === o.wallId)
        if (wall?.kind !== 'exterior') continue
        const { x: ax, z: az, ux, uz } = wallFrame(wall)
        const px = ax + ux * o.offset,
          pz = az + uz * o.offset
        // A solid partition between the listener and the opening damps the outside bed.
        if (Math.hypot(x - px, z - pz) > 3200) continue
        const blocked = data.walls.some((part) => {
          if (part === wall || part.kind === 'exterior') return false
          const { x: sx, z: sz, ux: vx, uz: vz, length } = wallFrame(part)
          const dx = px - x,
            dz = pz - z,
            det = dx * vz - dz * vx
          if (Math.abs(det) < 0.001) return false
          const t = ((sx - x) * vz - (sz - z) * vx) / det
          const offset = ((sx - x) * dz - (sz - z) * dx) / det
          return (
            t > 0 &&
            t < 1 &&
            offset > 0 &&
            offset < length &&
            !data.doors.some((d) => d.wallId === part.id && Math.abs(d.offset - offset) < d.width / 2)
          )
        })
        const strength =
          (blocked ? 0.22 : 1) *
          Math.max(0, 1 - Math.hypot(x - px, z - pz) / 3200) *
          (data.doors.includes(o) ? 1 : 0.65)
        if (strength > opening) {
          opening = strength
          wx = px / 1000
          wz = pz / 1000
        }
      }
    audio.environment(
      outside,
      wet ? (sky.category === 'drizzle' ? 0.38 : 0.88) : 0,
      !sky.isDay,
      opening,
      wx,
      wz,
      room,
    )
    if (room && sky.category === 'thunder' && now > thunder) {
      audio.play('thunder', 'ambient', outside ? 0.7 : 0.32)
      thunder = now + 22000 + Math.random() * 26000
    }
    if (room && wet && now > drip) {
      audio.play('drip', 'ambient', outside ? 0.48 : 0.13 + opening * 0.29, Math.random() - 0.5)
      drip = now + 1300 + Math.random() * 3900
    }
    if (near && !tree) audio.play('bell', 'action', 0.53, 0, 1, 5)
    tree = near
  }
  let drip = 0
  return {
    cue,
    gait,
    rest,
    update,
    change(state: string, back: boolean) {
      times.clear()
      feet = [true, true]
      prevMoving = false
      peak = 0
      next = 0
      audio.sleepMode(false)
      if (state === 'memory' || state === 'intro') audio.clear()
      if (state !== 'room') audio.environment(false, 0, false, 0, 0, 0, false)
      if (state === 'portal') audio.setScene(back ? (outside ? 'field' : 'home') : 'studio')
      if (state === 'gold') {
        audio.play('sparkle')
        audio.setScene(back ? 'field' : 'winter')
      }
      if (state === 'intro' || state === 'resume') audio.setScene('story')
      if (state === 'focus') audio.setScene('studio')
    },
  }
}
