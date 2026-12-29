import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Materials } from './materials'
import { juteTexture } from './textileTextures'

/**
 * Bedroom makeovers (references IMG_9513 / IMG_9514).
 * Furniture-local builders use millimetres with +Z towards the room;
 * room-level builders use plan millimetres (x, y, z) and flip Z for three.js.
 */
const mm = (v: number) => v / 1000
type Rot = [number, number, number]
type Builder = {
  g: T.Group
  box: (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, round?: number, rot?: Rot) => void
  round: (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, r?: number, rot?: Rot) => void
  cyl: (x: number, y: number, z: number, r: number, hh: number, m: T.Material, seg?: number, rot?: Rot) => void
  ball: (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, rot?: Rot) => void
  flush: () => void
}
function builder(): Builder {
  const g = new T.Group()
  const pieces = new Map<T.Material, T.BufferGeometry[]>()
  const vec = (x: number, y: number, z: number) => new T.Vector3(mm(x), mm(y), mm(z))
  const quat = (rot?: Rot) => rot ? new T.Quaternion().setFromEuler(new T.Euler(...rot)) : new T.Quaternion()
  const add = (geo: T.BufferGeometry, m: T.Material, pos: T.Vector3, scale = new T.Vector3(1, 1, 1), rot?: Rot) => {
    geo.applyMatrix4(new T.Matrix4().compose(pos, quat(rot), scale))
    const non = geo.index ? geo.toNonIndexed() : geo
    if (non !== geo) geo.dispose()
    const list = pieces.get(m) ?? []
    list.push(non); pieces.set(m, list)
  }
  const box = (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, round = 0, rot?: Rot) =>
    add(round > 0
      ? new RoundedBoxGeometry(mm(a), mm(b), mm(c), 2, mm(Math.min(round, a / 2, b / 2, c / 2)))
      : new T.BoxGeometry(mm(a), mm(b), mm(c)), m, vec(x, y, z), undefined, rot)
  const round = (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, r = 12, rot?: Rot) =>
    add(new RoundedBoxGeometry(mm(a), mm(b), mm(c), 2, mm(Math.min(r, a / 2, b / 2, c / 2))), m, vec(x, y, z), undefined, rot)
  const cyl = (x: number, y: number, z: number, r: number, hh: number, m: T.Material, seg = 20, rot?: Rot) =>
    add(new T.CylinderGeometry(mm(r), mm(r), mm(hh), seg), m, vec(x, y, z), undefined, rot)
  const ball = (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, rot?: Rot) =>
    add(new T.SphereGeometry(1, 14, 10), m, vec(x, y, z), new T.Vector3(mm(a), mm(b), mm(c)), rot)
  const flush = () => {
    for (const [m, geos] of pieces) {
      const merged = mergeGeometries(geos, false)
      if (merged) {
        const mesh = new T.Mesh(merged, m)
        mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh)
      }
      geos.forEach(x => x.dispose())
    }
    pieces.clear()
  }
  return { g, box, round, cyl, ball, flush }
}
function canvasTexture(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d')!)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}
function texMat(tex: T.Texture, opts: Partial<T.MeshStandardMaterialParameters> = {}) {
  return new T.MeshStandardMaterial({ map: tex, roughness: .92, side: T.DoubleSide, ...opts })
}
function lamp(g: T.Group, x: number, y: number, z: number, color: number, intensity: number, dist: number) {
  const l = new T.PointLight(color, intensity, dist, 2)
  l.position.set(mm(x), mm(y), mm(z)); g.add(l)
}

/* ------------------------------------------------------------------ *
 * Programmed fabric / surface textures
 * ------------------------------------------------------------------ */
let boucleTex: T.CanvasTexture | undefined
function boucleTexture() {
  if (boucleTex) return boucleTex
  boucleTex = canvasTexture(512, 512, x => {
    x.fillStyle = '#f0e9dc'; x.fillRect(0, 0, 512, 512)
    // Fine, dense fibre flecks: stays a woven texture even on stretched sphere UVs.
    for (let i = 0; i < 30000; i++) {
      const px = (i * 173 + 31) % 512, py = (i * 271 + 67) % 512
      const s = .7 + (i % 3) * .5
      x.fillStyle = i % 3 ? 'rgba(255,252,244,.46)' : 'rgba(178,164,140,.24)'
      x.fillRect(px, py, s, s)
    }
  })
  boucleTex.wrapS = boucleTex.wrapT = T.RepeatWrapping
  boucleTex.repeat.set(4, 4)
  return boucleTex
}
let plaidTex: T.CanvasTexture | undefined
function plaidTexture() {
  if (plaidTex) return plaidTex
  plaidTex = canvasTexture(512, 512, x => {
    x.fillStyle = '#e9e5da'; x.fillRect(0, 0, 512, 512)
    // Grey-blue pinstripes with a fine woven floral check.
    for (let i = 0; i < 512; i += 34) {
      x.fillStyle = 'rgba(126,148,158,.40)'; x.fillRect(i, 0, 2, 512)
      x.fillStyle = 'rgba(170,188,194,.20)'; x.fillRect(i + 7, 0, 2, 512)
      x.fillStyle = 'rgba(126,148,158,.30)'; x.fillRect(0, i, 512, 2)
    }
    for (let y = 0; y < 512; y += 68) for (let xx = 0; xx < 512; xx += 68) {
      const oy = ((xx / 68) % 2) * 34
      x.fillStyle = 'rgba(176,160,132,.55)'
      x.beginPath(); x.arc(xx + 34, y + oy + 17, 5, 0, Math.PI * 2); x.fill()
      x.strokeStyle = 'rgba(146,132,108,.45)'; x.lineWidth = 1.5
      x.beginPath(); x.moveTo(xx + 24, y + oy + 17); x.lineTo(xx + 44, y + oy + 17); x.stroke()
      x.beginPath(); x.moveTo(xx + 34, y + oy + 7); x.lineTo(xx + 34, y + oy + 27); x.stroke()
    }
    for (let i = 0; i < 2400; i++) {
      const px = (i * 197 + 11) % 512, py = (i * 331 + 43) % 512
      x.fillStyle = i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(90,110,120,.09)'
      x.fillRect(px, py, 2, 2)
    }
  })
  plaidTex.wrapS = plaidTex.wrapT = T.RepeatWrapping
  return plaidTex
}
let leopardTex: T.CanvasTexture | undefined
function leopardTexture() {
  if (leopardTex) return leopardTex
  leopardTex = canvasTexture(256, 256, x => {
    x.fillStyle = '#d8ad78'; x.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      const px = (i * 149 + 23) % 256, py = (i * 283 + 61) % 256
      x.fillStyle = i % 3 ? 'rgba(120,84,48,.16)' : 'rgba(247,224,190,.35)'
      x.fillRect(px, py, 3, 2)
    }
    for (let i = 0; i < 78; i++) {
      const px = (i * 97 + 37) % 256, py = (i * 173 + 19) % 256, r = 7 + (i % 4) * 3
      x.fillStyle = '#4a3320'
      x.beginPath()
      for (let a = 0; a < 7; a++) {
        const ang = a * Math.PI * 2 / 7, rr = r * (1 + .22 * Math.sin(a * 3 + i))
        const vx = px + Math.cos(ang) * rr, vy = py + Math.sin(ang) * rr * .82
        a ? x.lineTo(vx, vy) : x.moveTo(vx, vy)
      }
      x.closePath(); x.fill()
      x.fillStyle = '#b98b55'; x.beginPath(); x.arc(px, py, r * .42, 0, Math.PI * 2); x.fill()
    }
  })
  return leopardTex
}
let duvetTex: T.CanvasTexture | undefined
function duvetTexture() {
  if (duvetTex) return duvetTex
  duvetTex = canvasTexture(256, 256, x => {
    x.fillStyle = '#ac9ba5'; x.fillRect(0, 0, 256, 256)
    x.strokeStyle = 'rgba(255,250,247,.16)'; x.lineWidth = 1
    for (let i = -256; i < 512; i += 34) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke() }
    x.strokeStyle = 'rgba(92,76,86,.09)'
    for (let i = -256; i < 512; i += 34) { x.beginPath(); x.moveTo(i + 3, 0); x.lineTo(i + 259, 256); x.stroke() }
    for (let i = 0; i < 1800; i++) {
      const px = (i * 151 + 19) % 256, py = (i * 293 + 41) % 256
      x.fillStyle = i % 2 ? 'rgba(255,250,246,.13)' : 'rgba(86,70,80,.07)'
      x.fillRect(px, py, 2, 2)
    }
  })
  duvetTex.wrapS = duvetTex.wrapT = T.RepeatWrapping
  duvetTex.repeat.set(2, 2)
  return duvetTex
}
let slatTex: T.CanvasTexture | undefined
function slatTexture() {
  if (slatTex) return slatTex
  slatTex = canvasTexture(256, 512, x => {
    x.fillStyle = '#ab855e'; x.fillRect(0, 0, 256, 512)
    for (let px = 0; px < 256; px += 32) {
      x.fillStyle = px % 64 ? '#b18a62' : '#a87f57'; x.fillRect(px, 0, 30, 512)
      for (let i = 0; i < 70; i++) {
        const y = (i * 79 + px * 3) % 512
        x.strokeStyle = i % 2 ? 'rgba(72,46,26,.16)' : 'rgba(226,190,146,.20)'; x.lineWidth = 1
        x.beginPath(); x.moveTo(px + 2, y); x.bezierCurveTo(px + 12, y + 30, px + 18, y + 60, px + 28, y + 96); x.stroke()
      }
      x.fillStyle = 'rgba(80,55,32,.28)'; x.fillRect(px + 30, 0, 2, 512)
    }
  })
  slatTex.wrapS = slatTex.wrapT = T.RepeatWrapping
  slatTex.repeat.set(3, 1)
  return slatTex
}
let drapeTex: T.CanvasTexture | undefined
function drapeTexture() {
  if (drapeTex) return drapeTex
  drapeTex = canvasTexture(256, 512, x => {
    const g = x.createLinearGradient(0, 0, 256, 0)
    g.addColorStop(0, '#c9b99f'); g.addColorStop(.28, '#eee5d4'); g.addColorStop(.55, '#e2d7c2')
    g.addColorStop(.8, '#f4ecdc'); g.addColorStop(1, '#c9b99f')
    x.fillStyle = g; x.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 560; i++) {
      const px = (i * 139 + 17) % 256, py = (i * 311 + 29) % 512
      x.fillStyle = i % 2 ? 'rgba(255,252,242,.14)' : 'rgba(140,124,98,.09)'
      x.fillRect(px, py, 1, 22)
    }
  })
  drapeTex.wrapS = drapeTex.wrapT = T.RepeatWrapping
  drapeTex.repeat.set(4, 1)
  return drapeTex
}
let typeTex: T.CanvasTexture | undefined
function typographyTexture() {
  if (typeTex) return typeTex
  typeTex = canvasTexture(400, 560, x => {
    x.fillStyle = '#f6f2e9'; x.fillRect(0, 0, 400, 560)
    x.fillStyle = 'rgba(120,110,95,.10)'; x.fillRect(0, 0, 400, 6)
    x.fillStyle = '#3a3a36'; x.textAlign = 'center'
    x.font = 'italic bold 30px Georgia, serif'
    x.fillText('stay in my room', 200, 180)
    x.font = 'italic 22px Georgia, serif'
    const lines = ['soft mornings,', 'slow coffee,', 'a little sunlight', 'on the sheets.', '', 'this room is', 'for resting.']
    lines.forEach((l, i) => x.fillText(l, 200, 260 + i * 40))
    x.font = '16px Georgia, serif'; x.fillStyle = '#8b8578'
    x.fillText('— notes on staying in', 200, 510)
  })
  return typeTex
}
let letterTex: T.CanvasTexture | undefined
function letterRugTexture() {
  if (letterTex) return letterTex
  letterTex = canvasTexture(640, 380, x => {
    x.fillStyle = '#f3eee2'; x.fillRect(0, 0, 640, 380)
    for (let i = 0; i < 900; i++) {
      const px = (i * 173 + 5) % 640, py = (i * 241 + 13) % 380
      x.fillStyle = 'rgba(160,146,120,.10)'; x.fillRect(px, py, 3, 1)
    }
    x.strokeStyle = '#2b2a28'; x.lineWidth = 17; x.lineCap = 'round'; x.lineJoin = 'round'
    x.font = 'italic bold 190px Georgia, serif'; x.fillStyle = '#2b2a28'
    x.save(); x.translate(320, 250); x.rotate(-.04)
    x.fillText('wakuna', -270, 0)
    x.restore()
  })
  return letterTex
}
let screenTex: T.CanvasTexture | undefined
function laptopScreenTexture() {
  if (screenTex) return screenTex
  screenTex = canvasTexture(480, 300, x => {
    x.fillStyle = '#f6d64a'; x.fillRect(0, 0, 480, 300)
    x.fillStyle = '#fff8d8'; x.fillRect(0, 0, 480, 44)
    for (const [c, px, py, w, h] of [['#e8614c', 30, 70, 110, 110], ['#4a8fb8', 160, 70, 110, 110],
      ['#6fae72', 290, 70, 110, 110], ['#e8a23c', 30, 200, 180, 60], ['#a06ab0', 230, 200, 170, 60]] as const) {
      x.fillStyle = c; x.fillRect(px, py, w, h)
    }
    x.fillStyle = '#4a3f2a'; x.font = 'bold 24px sans-serif'; x.fillText('stay in my room', 20, 30)
  })
  return screenTex
}

/* ------------------------------------------------------------------ *
 * Bed A — cream boucle sofa-bed with mauve duvet (IMG_9513)
 * ------------------------------------------------------------------ */
export function masterBed(w: number, d: number, h: number, mats: Materials) {
  const b = builder(), { g, box, round, ball } = b
  g.scale.set(1, h / 950, 1)
  const shell = texMat(boucleTexture(), { roughness: .96 })
  const white = mats.get('#faf6ee', .92)
  const mauveLight = mats.get('#b9aab3', .94)
  const silver = mats.metal('#c9c9c6'), ink = mats.get('#2a2926')
  // Low upholstered base / mattress.
  round(0, 170, 0, w, 260, d, shell, 80)
  round(0, 400, 0, w - 40, 170, d - 60, white, 65)
  // Three pillowy backrests plus the long bolster, like the reference sofa-bed.
  round(0, 800, -d / 2 + 105, w - 60, 165, 190, shell, 78)
  for (let i = -1; i <= 1; i++) {
    const x = i * (w / 3 - 10)
    round(x, 670, -d / 2 + 235, w / 3 - 34, 300, 175, shell, 72)
    for (const [dx, dy] of [[-70, -60], [70, -60], [-70, 60], [70, 60]] as const)
      ball(x + dx, 670 + dy, -d / 2 + 235 + 90, 9, 9, 5, mats.get('#c9bda7'))
  }
  // Cream sheet peeking out all around a soft, rippled mauve duvet.
  round(0, 495, 0, w - 30, 80, d - 40, white, 40)
  const qgeo = new T.PlaneGeometry(mm(w - 70), mm(d * .68), 28, 20)
  qgeo.rotateX(-Math.PI / 2)
  const qp = qgeo.attributes.position, qu = qgeo.attributes.uv
  for (let i = 0; i < qp.count; i++) {
    const u = qu.getX(i), v = qu.getY(i)
    const fall = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 12)
    const ripple = 34 * Math.sin(u * 11 + v * 4) + 18 * Math.sin(v * 13 - u * 3) + 9 * Math.sin(u * 23 + v * 17)
    qp.setY(i, mm(ripple) * fall - mm(26) * (1 - fall))
  }
  qgeo.computeVertexNormals()
  const quilt = new T.Mesh(qgeo, texMat(duvetTexture(), { roughness: .96 }))
  quilt.position.set(0, mm(600), mm(d * .18))
  quilt.castShadow = true; quilt.receiveShadow = true; g.add(quilt)
  // Folded-back duvet edge and a soft pillow near the head.
  round(0, 636, -d * .14, w - 90, 66, d * .18, mauveLight, 30)
  round(-w * .22, 672, -d * .04, w * .42, 100, d * .20, mauveLight, 46)
  // MacBook on the duvet.
  box(-w * .18, 645, d * .14, 360, 16, 250, silver, 6)
  box(-w * .18, 745, d * .14 - 118, 360, 235, 12, silver, 5, [-.28, 0, 0])
  box(-w * .18, 745, d * .14 - 112, 330, 205, 4, ink, 3, [-.28, 0, 0])
  b.flush()
  return g
}

/* ------------------------------------------------------------------ *
 * Bed B — cream bed with grey-blue plaid bedding (IMG_9514)
 * ------------------------------------------------------------------ */
export function guestBed(w: number, d: number, h: number, mats: Materials) {
  const b = builder(), { g, round } = b
  g.scale.set(1, h / 950, 1)
  const shell = mats.get('#ece6da', .94), white = mats.get('#f8f4ea', .92)
  const plaid = texMat(plaidTexture(), { roughness: .95 })
  plaid.map!.repeat.set(1.3, 1.3)
  round(0, 150, 0, w, 240, d, shell, 70)
  round(0, 390, 0, w - 40, 155, d - 50, white, 60)
  round(0, 620, -d / 2 + 65, w - 20, 720, 130, shell, 55)
  // Plump plaid duvet with soft ripple folds.
  round(0, 540, d * .16, w - 20, 180, d * .78, plaid, 80)
  for (const s of [-1, 1])
    round(s * w * .23, 660, -d * .30, w * .42, 145, 300, plaid, 60)
  round(0, 500, -d * .06, w - 20, 70, d * .26, white, 30)
  b.flush()
  return g
}

/** Transparent acrylic folding table (replaces the old bed-end bench). */
export function acrylicTable(w: number, d: number, h: number, mats: Materials) {
  const b = builder(), { g, box, round } = b
  g.scale.set(w / 1500, 1, d / 450)
  const glass = new T.MeshPhysicalMaterial({ color: '#dfe9e6', transparent: true, opacity: .30,
    roughness: .08, metalness: .05, side: T.DoubleSide, depthWrite: false })
  const steel = mats.metal('#b9b4a8')
  round(0, h - 18, 0, 900, 18, 620, glass, 8)
  for (const s of [-1, 1]) {
    box(s * 390, h / 2, 0, 16, h - 20, 16, steel, 4)
    box(s * 390, h / 2, 0, 16, h - 20, 16, steel, 4, [s * .28, 0, 0])
    box(0, h / 2, s * 250, 16, h - 20, 16, steel, 4, [0, 0, s * .18])
  }
  // Framed photo, a book and a little dish on the glass top.
  box(-230, h + 14, -60, 180, 140, 16, mats.wood('#6b4a2f'), 5)
  box(-230, h + 14, -48, 150, 110, 5, mats.get('#e9e0cc'))
  box(210, h + 8, 60, 230, 16, 160, mats.get('#e5d7ba'), 4)
  round(60, h + 16, 150, 90, 22, 90, mats.get('#f6f0e3'), 40)
  b.flush()
  return g
}

/* ------------------------------------------------------------------ *
 * Master bedroom shell (world plan coordinates in millimetres)
 * ------------------------------------------------------------------ */
export function masterRoom(mats: Materials) {
  const b = builder(), { g, box, round, cyl, ball } = b
  const panel = texMat(slatTexture(), { roughness: .88 })
  panel.map!.repeat.set(1, 1)
  const cream = mats.get('#f4ede0', .9), wood = mats.wood('#8a5a35')
  const boucle = texMat(boucleTexture(), { roughness: .98 })
  const ink = mats.get('#26251f')

  // Vertical oak-slat wainscot on the north wall (below the window sill).
  box(2937, 440, 95, 5875, 880, 26, panel)
  box(2937, 884, 100, 5875, 22, 40, wood)
  for (const x of [980, 4900]) {
    box(x, 1510, 92, 170, 95, 12, ink)
    box(x - 44, 1510, 100, 8, 30, 4, cream)
  }
  // Small white globe pendant over the left side of the bed.
  cyl(1000, 2225, 1350, 3, 950, ink)
  ball(1000, 1860, 1350, 150, 110, 150, cream)
  const glow = new T.MeshBasicMaterial({ color: 0xffe6bb })
  ball(1000, 1780, 1350, 105, 45, 105, glow)
  lamp(g, 1000, 1700, 1350, 0xffd9a2, .55, 3.2)

  // Jute rug in front of the bed.
  const rug = new T.Mesh(new T.PlaneGeometry(mm(3000), mm(1700)),
    new T.MeshStandardMaterial({ map: juteTexture(), roughness: 1, side: T.DoubleSide }))
  rug.geometry.rotateX(-Math.PI / 2)
  rug.position.set(mm(3000), mm(9), mm(3450))
  rug.receiveShadow = true; g.add(rug)

  // Curly boucle lounge chair with a leopard cushion.
  const cx = 4900, cz = 3050
  round(cx, 330, cz, 900, 250, 850, boucle, 110)
  ball(cx, 470, cz + 20, 420, 110, 380, boucle)
  ball(cx, 730, cz - 330, 450, 280, 180, boucle)
  for (const s of [-1, 1]) ball(cx + s * 350, 640, cz - 40, 130, 230, 330, boucle)
  for (const [lx, lz] of [[cx - 300, cz - 270], [cx + 300, cz - 270], [cx - 300, cz + 270], [cx + 300, cz + 270]] as const)
    cyl(lx, 170, lz, 34, 340, wood)
  const leopard = texMat(leopardTexture(), { roughness: .95 })
  round(cx - 60, 640, cz - 120, 360, 300, 130, leopard, 70, [0, .18, .16])

  // White cylindrical lamp / side table with an oak stem.
  const tx = 5330, tz = 1880
  cyl(tx, 215, tz, 175, 430, cream)
  cyl(tx, 560, tz, 55, 260, wood)
  round(tx, 702, tz, 430, 24, 430, cream, 20)
  cyl(tx, 839, tz, 190, 250, boucle)
  cyl(tx, 975, tz, 195, 22, cream)
  lamp(g, tx, 900, tz, 0xffdfae, .45, 2.6)

  // Brown shearling slippers on the rug.
  for (const [sx, sz] of [[2150, 3620], [2440, 3670]] as const) {
    round(sx, 45, sz, 180, 90, 300, mats.fabric('#8a6150'), 44)
    round(sx, 84, sz - 60, 150, 45, 130, mats.get('#b9957b'), 30)
  }
  b.flush()
  return g
}

/* ------------------------------------------------------------------ *
 * Guest bedroom shell (world plan coordinates in millimetres)
 * ------------------------------------------------------------------ */
export function guestRoom(mats: Materials) {
  const b = builder(), { g, box, round, cyl, ball } = b
  const cream = mats.get('#f2ecdf', .92), wood = mats.wood('#7a4f2e')
  const walnut = mats.wood('#6b4327'), brass = mats.metal('#b9925e')
  const ink = mats.get('#2f2c28'), ochre = mats.fabric('#d9b45c')

  // Tall pleated drapes + a sheer across the north window.
  const drape = texMat(drapeTexture(), { roughness: .96, side: T.DoubleSide })
  drape.map!.repeat.set(1, 1)
  const sheer = new T.MeshStandardMaterial({ color: '#f6efe0', transparent: true, opacity: .58,
    roughness: 1, side: T.DoubleSide, depthWrite: false })
  const curtain = (x0: number, x1: number, z: number, mat: T.Material, folds: number, amp: number) => {
    const geo = new T.PlaneGeometry(mm(x1 - x0), mm(2600), folds * 6, 24)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = geo.attributes.uv.getX(i)
      p.setZ(i, mm(amp) * Math.cos(u * Math.PI * 2 * folds))
    }
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(mm((x0 + x1) / 2), mm(1300), mm(z))
    mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh)
  }
  curtain(10650, 13800, 240, sheer, 26, 26)
  curtain(10650, 11250, 285, drape, 6, 46)
  curtain(13200, 13800, 285, drape, 6, 46)
  cyl(12225, 2640, 150, 16, 3150, brass, 20, [0, 0, Math.PI / 2])
  for (const x of [10680, 13770]) box(x, 2620, 140, 90, 40, 60, wood)

  // Typography card on the wall beside the floor lamp.
  const card = new T.Mesh(new T.PlaneGeometry(mm(380), mm(530)),
    texMat(typographyTexture(), { roughness: .95 }))
  card.position.set(mm(9800), mm(1780), mm(104)); g.add(card)
  box(9800, 1780, 95, 400, 550, 12, mats.get('#e8e1d3'))

  // Big warm drum-shade floor lamp.
  const lx = 10350, lz = 2250
  cyl(lx, 13, lz, 190, 26, ink)
  cyl(lx, 701, lz, 18, 1350, brass)
  const shadeGeo = new T.CylinderGeometry(mm(230), mm(480), mm(520), 32, 1, true)
  const shade = new T.Mesh(shadeGeo, new T.MeshStandardMaterial({ color: '#efc17c',
    emissive: 0xffb85c, emissiveIntensity: .55, roughness: .95, side: T.DoubleSide,
    transparent: true, opacity: .94 }))
  shade.position.set(mm(lx), mm(1650), mm(lz)); g.add(shade)
  cyl(lx, 1915, lz, 232, 18, mats.get('#f6e2bd'))
  lamp(g, lx, 1600, lz, 0xffc078, .95, 4.2)

  // Blue-patterned ceramic lamp on the left nightstand (F06, 520 mm high).
  const nx = 10462, nz = 1062
  cyl(nx, 530, nz, 80, 20, wood)
  ball(nx, 620, nz, 95, 120, 95, mats.get('#e8dcc0'))
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3
    ball(nx + Math.cos(a) * 88, 620, nz + Math.sin(a) * 88, 20, 26, 20, mats.get('#4a6f8c'))
  }
  cyl(nx, 740, nz, 8, 90, brass)
  cyl(nx, 830, nz, 145, 210, mats.get('#f3e5cb'))
  lamp(g, nx, 830, nz, 0xffd9a2, .35, 2.0)

  // Jute rug, a handwritten letter rug and a little round tea table.
  const rug = new T.Mesh(new T.PlaneGeometry(mm(3200), mm(1900)),
    new T.MeshStandardMaterial({ map: juteTexture(), roughness: 1, side: T.DoubleSide }))
  rug.geometry.rotateX(-Math.PI / 2)
  rug.position.set(mm(12050), mm(9), mm(3350)); rug.receiveShadow = true; g.add(rug)
  const letters = new T.Mesh(new T.PlaneGeometry(mm(1100), mm(650)),
    texMat(letterRugTexture(), { roughness: 1 }))
  letters.geometry.rotateX(-Math.PI / 2)
  letters.position.set(mm(13050), mm(12), mm(4050)); letters.receiveShadow = true; g.add(letters)

  const ttx = 11550, ttz = 3150
  cyl(ttx, 400, ttz, 390, 46, walnut)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3
    cyl(ttx + Math.cos(a) * 250, 200, ttz + Math.sin(a) * 250, 32, 400, walnut)
  }
  // Laptop, cup and small bowl on the table.
  round(ttx - 60, 425, ttz + 30, 330, 16, 220, mats.metal('#c9c9c6'), 6, [0, .12, 0])
  box(ttx - 60, 540, ttz - 60, 330, 220, 12, ink, 5, [-.20, 0, 0])
  const screen = new T.Mesh(new T.PlaneGeometry(mm(310), mm(200)),
    new T.MeshStandardMaterial({ map: laptopScreenTexture(), roughness: .5, side: T.DoubleSide,
      emissive: 0x554422, emissiveIntensity: .22 }))
  screen.position.set(mm(ttx - 60), mm(540), mm(ttz - 48))
  g.add(screen)
  cyl(ttx + 230, 425, ttz + 130, 55, 90, mats.get('#f0d16a'))
  round(ttx + 230, 472, ttz + 130, 92, 12, 92, ochre, 6)
  round(ttx - 10, 445, ttz + 200, 170, 55, 120, wood, 26)

  // Pale yellow slippers and a soft white corner seat.
  for (const [sx, sz] of [[12600, 3500], [12900, 3560]] as const) {
    round(sx, 45, sz, 170, 85, 290, mats.fabric('#e6d492'), 42)
    round(sx, 76, sz - 60, 145, 42, 125, mats.get('#f1e6b4'), 28)
  }
  round(9520, 300, 3980, 900, 420, 800, cream, 110)
  round(9520, 540, 3980, 820, 110, 720, mats.get('#f8f3e9'), 80)
  b.flush()
  return g
}
