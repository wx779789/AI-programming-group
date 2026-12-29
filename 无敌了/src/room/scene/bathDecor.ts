import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { metres as m } from '../state/units'
import type { Materials } from './materials'
import { towelTexture } from './textileTextures'

type Ring = { y: number; rx: number; rz: number }

/** Loft an oval vessel wall through a sequence of (height, x-radius, z-radius) rings. */
function ovalShell(rings: Ring[], segs = 72) {
  const verts: number[] = [], uvs: number[] = [], idx: number[] = []
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]
    for (let s = 0; s <= segs; s++) {
      const a = s / segs * Math.PI * 2
      verts.push(m(Math.cos(a) * r.rx), m(r.y), m(Math.sin(a) * r.rz))
      uvs.push(s / segs, i / (rings.length - 1))
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const a = i * (segs + 1) + s, b = a + 1, c = a + segs + 1, d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(idx)
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}

/** Freestanding oval soaking tub with floor tap, wooden caddy, branches, towel and bath stool. */
export function addBathtub(g: T.Group, mats: Materials, w: number, d: number, h: number, color: string) {
  const add = (geo: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(geo, material)
    mesh.position.set(m(x), m(y), m(z))
    mesh.castShadow = true; mesh.receiveShadow = true
    g.add(mesh)
    return mesh
  }
  const box = (x: number, y: number, z: number, a: number, b: number, c: number, material: T.Material, r = 0) =>
    add(r > 0
      ? new RoundedBoxGeometry(m(a), m(b), m(c), 2, m(Math.min(r, a / 2, b / 2, c / 2)))
      : new T.BoxGeometry(m(a), m(b), m(c)), material, x, y + b / 2, z)
  const cyl = (x: number, y: number, z: number, r: number, hh: number, material: T.Material, rt = r) =>
    add(new T.CylinderGeometry(m(rt), m(r), m(hh), 24), material, x, y + hh / 2, z)
  const ball = (x: number, y: number, z: number, a: number, b: number, c: number, material: T.Material) => {
    const o = add(new T.SphereGeometry(1, 12, 10), material, x, y, z)
    o.scale.set(m(a), m(b), m(c))
    return o
  }

  const ceramic = mats.ceramic(color)
  const chrome = mats.metal('#c4c3be')
  const wood = mats.wood('#b37846')
  const darkWood = mats.wood('#8f5b32')
  const ink = mats.get('#2d2a27', .35)

  // Smooth boat-shaped tub: flared outer wall, rounded rim, deep inner basin.
  const RX = w / 2, RZ = d / 2
  const profile: [number, number][] = [
    [0, .66], [45, .70], [130, .78], [250, .87], [380, .95],
    [h - 28, .995], [h - 6, 1], [h, .985], [h, .935], [h - 12, .915],
    [h - 110, .87], [h - 260, .78], [175, .66], [168, .04]
  ]
  const rings: Ring[] = profile.map(([y, s]) => ({ y, rx: RX * s, rz: RZ * s }))
  add(ovalShell(rings), ceramic)
  // Subtle drain at the bottom of the basin.
  cyl(0, 168, 0, 26, 4, chrome)

  // Floor-mounted slender gooseneck tap just behind the right side of the tub.
  const tapX = 180, tapZ = -RZ - 105
  cyl(tapX, 0, tapZ, 42, 10, chrome)
  cyl(tapX, 10, tapZ, 13, 1010, chrome)
  const spout = new T.CatmullRomCurve3([
    new T.Vector3(m(tapX), m(1015), m(tapZ)),
    new T.Vector3(m(tapX), m(1110), m(tapZ + 35)),
    new T.Vector3(m(tapX), m(1105), m(tapZ + 150)),
    new T.Vector3(m(tapX), m(980), m(tapZ + 205)),
    new T.Vector3(m(tapX), m(880), m(tapZ + 210))
  ])
  add(new T.TubeGeometry(spout, 32, m(12), 10, false), chrome)

  // Wall-mounted control lever and round knob above the back rim.
  const wallZ = -RZ - 325
  cyl(-140, 745, wallZ + 8, 16, 16, chrome)
  const lever = box(-140, 748, wallZ + 24, 250, 14, 16, chrome, 4)
  lever.rotation.x = Math.PI / 2
  const knob = cyl(75, 748, wallZ + 6, 27, 18, ink)
  knob.rotation.x = Math.PI / 2

  // Striped terry towel draped over the front rim.
  const towelMat = new T.MeshStandardMaterial({ map: towelTexture(), roughness: .96, side: T.DoubleSide })
  const cols = 16, rows = 16, verts: number[] = [], uvs: number[] = [], idx: number[] = []
  for (let r = 0; r <= rows; r++) {
    const t = r / rows
    // Path: inside rim -> over lip -> down the outside front wall.
    const z = t < .35 ? RZ - 105 + t / .35 * 135 : RZ + 30 + (t - .35) / .65 * 28
    const y = t < .35 ? h - 50 + Math.sin(t / .35 * Math.PI) * 52 : h - 10 - (t - .35) / .65 * 345
    for (let c = 0; c <= cols; c++) {
      const u = c / cols, x = -135 + (u - .5) * 470
      const wave = Math.sin(u * Math.PI * 3) * 2.5 * t
      verts.push(m(x + wave), m(y + Math.sin(u * Math.PI * 2) * 2 * t), m(z + Math.cos(u * Math.PI * 4) * 3))
      uvs.push(u * 1.1, t * .85)
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + 1, d0 = a + cols + 1, e = d0 + 1
    idx.push(a, d0, b, b, d0, e)
  }
  const towelGeo = new T.BufferGeometry()
  towelGeo.setIndex(idx)
  towelGeo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  towelGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  towelGeo.computeVertexNormals()
  add(towelGeo, towelMat)

  // Teak bath caddy spanning the rim, with a glass vase of airy green branches.
  const caddyX = 380, caddyY = h + 8, caddyLen = d + 60
  for (let i = 0; i < 5; i++) box(caddyX + (i - 2) * 48, caddyY, 0, 40, 18, caddyLen, wood, 3)
  for (const s of [-1, 1]) {
    box(caddyX, caddyY + 14, s * (caddyLen / 2 - 12), 250, 24, 22, darkWood, 3)
    box(caddyX, caddyY - 46, s * (RZ + 12), 230, 56, 20, darkWood, 3)
  }
  const glass = new T.MeshPhysicalMaterial({ color: '#e9f0e6', transparent: true, opacity: .38, roughness: .1, depthWrite: false })
  cyl(caddyX, caddyY + 18, -40, 40, 155, glass, 48)
  const greens = [mats.get('#75895b', .85), mats.get('#8ea174', .85), mats.get('#5d724a', .85)]
  for (let i = 0; i < 7; i++) {
    const a = i * 2.399, reach = 110 + (i % 3) * 85, tall = 340 + (i % 4) * 85
    const base = new T.Vector3(m(caddyX), m(caddyY + 150), m(-40))
    const stem = new T.CatmullRomCurve3([
      base,
      new T.Vector3(m(caddyX + Math.cos(a) * 30), m(caddyY + 150 + tall * .45), m(-40 + Math.sin(a) * 30)),
      new T.Vector3(m(caddyX + Math.cos(a) * reach), m(caddyY + 150 + tall), m(-40 + Math.sin(a) * reach))
    ])
    add(new T.TubeGeometry(stem, 14, m(2.4), 5, false), greens[i % 3])
    for (let k = 1; k <= 7; k++) {
      const p = stem.getPoint(k / 7.5)
      const spread = Math.cos(a + k) * 18
      const leaf = ball(p.x * 1000 + spread, p.y * 1000, p.z * 1000 + Math.sin(a + k) * 18,
        15, 7, 9, greens[(i + k) % 3])
      leaf.rotation.set(.3 * k, a + k, .4)
    }
  }

  // Small wooden tripod stool at the left front with books, amber pump bottle and a candle.
  const sx = -RX - 145, sz = RZ + 45
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + .35
    const from = new T.Vector3(m(sx), m(345), m(sz))
    const to = new T.Vector3(m(sx + Math.cos(a) * 185), m(0), m(sz + Math.sin(a) * 185))
    const len = from.distanceTo(to)
    const leg = add(new T.CylinderGeometry(m(26), m(17), len, 8), darkWood)
    leg.position.copy(from).add(to).multiplyScalar(.5)
    leg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), from.clone().sub(to).normalize())
  }
  cyl(sx, 340, sz, 178, 26, wood, 178)
  box(sx, 366, sz, 260, 18, 195, mats.get('#f3ead9'), 3)
  box(sx - 6, 384, sz + 5, 240, 14, 180, mats.get('#d9c8ae'))
  const amber = mats.get('#6f3c1e', .25)
  cyl(sx - 62, 398, sz - 18, 32, 125, amber, 32)
  cyl(sx - 62, 523, sz - 18, 12, 24, ink, 12)
  box(sx - 62, 544, sz - 4, 56, 8, 12, ink, 2)
  cyl(sx + 52, 398, sz + 18, 30, 42, mats.get('#f6eedf', .6), 30)
  cyl(sx + 52, 440, sz + 18, 2, 12, ink, 2)

  // Cloud-shaped bath mat in front of the tub.
  const shape = new T.Shape()
  shape.moveTo(-410, -90)
  shape.bezierCurveTo(-465, -175, -350, -240, -235, -205)
  shape.bezierCurveTo(-160, -285, -20, -280, 45, -205)
  shape.bezierCurveTo(165, -265, 305, -215, 320, -130)
  shape.bezierCurveTo(450, -110, 460, 65, 330, 105)
  shape.bezierCurveTo(255, 205, 105, 200, 35, 135)
  shape.bezierCurveTo(-65, 215, -225, 185, -250, 110)
  shape.bezierCurveTo(-380, 125, -470, 5, -410, -90)
  const matGeo = new T.ShapeGeometry(shape, 24)
  matGeo.scale(m(1), m(1), m(1))
  const matMesh = add(matGeo, mats.get('#e9dfcc', .98), 0, 4, RZ + 310)
  matMesh.rotation.x = -Math.PI / 2
  matMesh.castShadow = false
}
