import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Materials } from './materials'

/**
 * Study room makeover (reference IMG_9508 / IMG_9509).
 * All dimensions arrive in millimetres; the local +Z face points into the room.
 */
const mm = (v: number) => v / 1000

type Rot = [number, number, number]
type Builder = {
  g: T.Group
  box: (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, rot?: Rot) => void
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
  const box = (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, rot?: Rot) =>
    add(new T.BoxGeometry(mm(a), mm(b), mm(c)), m, vec(x, y, z), undefined, rot)
  const round = (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, r = 12, rot?: Rot) =>
    add(new RoundedBoxGeometry(mm(a), mm(b), mm(c), 2, mm(Math.min(r, a / 2, b / 2, c / 2))), m, vec(x, y, z), undefined, rot)
  const cyl = (x: number, y: number, z: number, r: number, hh: number, m: T.Material, seg = 16, rot?: Rot) =>
    add(new T.CylinderGeometry(mm(r), mm(r), mm(hh), seg), m, vec(x, y, z), undefined, rot)
  const ball = (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material, rot?: Rot) =>
    add(new T.SphereGeometry(1, 12, 9), m, vec(x, y, z), new T.Vector3(mm(a), mm(b), mm(c)), rot)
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

/* ------------------------------------------------------------------ *
 * Wall-hung walnut shelving with integrated warm LED strips, books,
 * a framed print and small objects (reference IMG_9508).
 * ------------------------------------------------------------------ */
export function studyShelving(w: number, d: number, h: number, mats: Materials) {
  const b = builder(), { g, box, cyl, ball } = b
  const walnut = mats.wood('#5b3b27'), edge = mats.wood('#8d6541')
  const cream = mats.get('#efe2c8'), ink = mats.get('#26221f'), brass = mats.get('#b9925e', .5, .3)
  const glow = new T.MeshBasicMaterial({ color: 0xffd9a0 })
  const bookColors = ['#8d4a2c', '#e6dcc2', '#394a3c', '#2f3846', '#7c3f38', '#b9975f', '#d8c7a4', '#4a3a2c', '#6b7350']
    .map(c => mats.get(c))

  // Back panel, uprights and the three shelves.
  box(0, h / 2, -d / 2 + 16, w, h, 32, walnut)
  for (const s of [-1, 1]) box(s * (w / 2 - 28), h / 2, 0, 56, h, d, walnut)
  box(0, h - 26, 0, w, 52, d, edge)
  box(0, 26, 0, w, 52, d, edge)
  const shelfY = [620, 1180, 1740]
  for (const y of shelfY) {
    box(0, y, 0, w - 70, 38, d - 24, edge)
    // Recessed LED strip underneath the shelf above.
    box(0, y - 26, d / 2 - 40, w - 110, 7, 14, glow)
    const lamp = new T.PointLight(0xffc888, .42, 2.4, 2)
    lamp.position.set(0, mm(y - 60), mm(d / 2 + 90)); g.add(lamp)
  }
  // A second warm wash over the top shelf.
  box(0, h - 62, d / 2 - 40, w - 110, 7, 14, glow)

  // Books, grouped into upright rows with gilt spine bands.
  const rows = [
    { y: shelfY[2] + 19, from: -w / 2 + 90, to: w / 2 - 90 },
    { y: shelfY[1] + 19, from: -w / 2 + 90, to: w / 2 - 90 },
    { y: shelfY[0] + 19, from: -w / 2 + 90, to: w / 2 - 90 }
  ]
  rows.forEach((row, ri) => {
    let x = row.from
    let i = 0
    while (x < row.to - 60) {
      const bw = 24 + ((i * 7 + ri * 3) % 4) * 9
      const bh = 210 + ((i * 13 + ri * 5) % 5) * 26
      const bm = bookColors[(i * 3 + ri) % bookColors.length]
      // Leave gaps for the framed print and ornaments.
      if (ri === 0 && x > w * .18 && x < w * .42) { x += 360; i++; continue }
      if (ri === 1 && x > -w * .12 && x < w * .10) { x += 220; i++; continue }
      if (ri === 2 && x > w * .24) { x += 300; i++; continue }
      box(x + bw / 2, row.y + bh / 2, 10, bw, bh, d * .52, bm)
      box(x + bw / 2, row.y + bh - 34, 10 + d * .26 + 2, bw - 6, 5, 3, brass)
      box(x + bw / 2, row.y + 38, 10 + d * .26 + 2, bw - 8, 4, 3, brass)
      x += bw + 5; i++
    }
  })

  // Framed landscape print on the middle shelf.
  const fx = w * .30, fy = shelfY[0] + 19 + 160
  box(fx, fy, d / 2 - 70, 330, 250, 28, mats.wood('#6b4a2f'))
  box(fx, fy, d / 2 - 53, 288, 208, 6, cream)
  const print = new T.Mesh(new T.PlaneGeometry(mm(276), mm(196)),
    new T.MeshStandardMaterial({ map: studyPrintTexture(), roughness: .9 }))
  print.position.set(mm(fx), mm(fy), mm(d / 2 - 48)); g.add(print)

  // Little bronze trophy, stacked books, a ceramic vase and a woven box.
  const ty = shelfY[1] + 19
  cyl(-w * .02, ty + 16, 30, 46, 32, ink)
  ball(-w * .02, ty + 82, 30, 34, 46, 26, ink)
  cyl(-w * .02, ty + 116, 30, 13, 26, ink)
  for (let i = 0; i < 3; i++)
    box(w * .10, ty + 14 + i * 24, 20, 190 - i * 18, 22, 150, bookColors[(i + 2) % bookColors.length])
  cyl(-w * .34, ty + 70, 20, 42, 140, cream)
  ball(-w * .34, ty + 158, 20, 26, 60, 26, mats.get('#6b7d54'))
  box(-w * .40, shelfY[2] + 19 + 55, 10, 210, 110, 180, mats.wood('#a97c4e'))
  box(-w * .40, shelfY[2] + 19 + 112, 10, 218, 10, 188, cream)
  b.flush()
  return g
}
let printTex: T.CanvasTexture | undefined
function studyPrintTexture() {
  if (printTex) return printTex
  printTex = canvasTexture(360, 250, x => {
    const sky = x.createLinearGradient(0, 0, 0, 250)
    sky.addColorStop(0, '#d9c39a'); sky.addColorStop(1, '#efe2c4')
    x.fillStyle = sky; x.fillRect(0, 0, 360, 250)
    x.fillStyle = '#9c8a67'
    x.beginPath(); x.moveTo(0, 180); x.lineTo(90, 105); x.lineTo(150, 165); x.lineTo(230, 80); x.lineTo(360, 175); x.lineTo(360, 250); x.lineTo(0, 250); x.fill()
    x.strokeStyle = '#5c4a34'; x.lineWidth = 2
    for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(40 + i * 80, 200); x.bezierCurveTo(60 + i * 80, 170, 100 + i * 80, 220, 140 + i * 80, 190); x.stroke() }
    x.fillStyle = '#4a3b2a'; x.font = 'italic 20px Georgia, serif'; x.textAlign = 'center'
    x.fillText('study · 1703', 180, 232)
  })
  return printTex
}

/* ------------------------------------------------------------------ *
 * Wide walnut desk with a two-drawer pedestal and a fully dressed top.
 * ------------------------------------------------------------------ */
export function studyDesk(w: number, d: number, h: number, mats: Materials) {
  const b = builder(), { g, box, round, cyl, ball } = b
  const walnut = mats.wood('#5b3b27'), veneer = mats.wood('#8d6541'), cream = mats.get('#f3e6cd')
  const brass = mats.get('#b9925e', .5, .3), dark = mats.get('#22201e'), white = mats.get('#f0ece3', .45)
  const glow = new T.MeshBasicMaterial({ color: 0xffedc9 })

  // Top, front apron and the side supports.
  round(0, h - 30, 0, w, 60, d, walnut, 10)
  box(0, h - 78, d / 2 - 14, w - 40, 30, 18, veneer)
  const pedW = 640
  // Right-hand drawer pedestal.
  box(w / 2 - pedW / 2, (h - 60) / 2, 0, pedW, h - 60, d - 30, walnut)
  for (let i = 0; i < 2; i++) {
    const y = 90 + i * 290
    box(w / 2 - pedW / 2, y + 115, d / 2 - 8, pedW - 46, 250, 18, veneer)
    box(w / 2 - pedW / 2, y + 130, d / 2 + 8, 96, 16, 14, brass)
    ball(w / 2 - pedW / 2, y + 130, d / 2 + 18, 18, 18, 10, brass)
  }
  // Slim centre drawer under the desktop.
  box(-w * .12, h - 160, d / 2 - 12, 760, 120, 20, veneer)
  box(-w * .12, h - 100, d / 2 + 2, 100, 14, 12, brass)
  // Left leg and a modest modesty panel.
  box(-w / 2 + 90, (h - 60) / 2, 0, 90, h - 60, d - 60, walnut)
  box(-w * .18, 250, -d / 2 + 90, w * .45, 260, 20, veneer)

  /* ---- desktop objects (y is measured from the floor) ---- */
  const top = h
  // Monitor with a blue abstract wallpaper.
  const mx = w * .17
  box(mx, top + 34, -d * .10, 190, 18, 130, dark)
  box(mx, top + 150, -d * .10, 42, 240, 40, dark)
  round(mx, top + 292, -d * .10, 760, 470, 34, dark, 10)
  const screen = new T.Mesh(new T.PlaneGeometry(mm(716), mm(426)),
    new T.MeshStandardMaterial({ map: studyScreenTexture(), roughness: .42, emissive: 0x1b3a55, emissiveIntensity: .28 }))
  screen.position.set(mm(mx), mm(top + 292), mm(-d * .10 + 19)); g.add(screen)
  // Keyboard and mouse.
  round(mx, top + 10, d * .24, 590, 16, 190, dark, 6)
  for (let r = 0; r < 4; r++) for (let c = 0; c < 16; c++)
    box(mx - 275 + c * 36, top + 20, d * .24 - 60 + r * 38, 28, 5, 28, mats.get('#4a4742'))
  round(mx + 370, top + 12, d * .28, 66, 24, 100, dark, 12)

  // Articulated silver task lamp on the left.
  const lx = -w * .36
  cyl(lx, top + 12, -d * .10, 95, 20, white)
  cyl(lx, top + 140, -d * .10, 13, 250, white)
  cyl(lx - 60, top + 300, -d * .10, 13, 160, white)
  round(lx - 210, top + 350, d * .06, 420, 26, 62, white, 12, [0, -.18, .12])
  box(lx - 210, top + 334, d * .06 + 34, 390, 6, 14, glow)
  const deskLight = new T.PointLight(0xffd9a2, .5, 2.1, 2)
  deskLight.position.set(mm(lx - 180), mm(top + 300), mm(d * .18)); g.add(deskLight)

  // Open notebook, pen cup, little vintage radio and a photo card.
  round(-w * .17, top + 8, d * .20, 330, 14, 230, cream, 5)
  box(-w * .17, top + 16, d * .20, 8, 4, 220, mats.get('#c8b996'))
  for (let i = 0; i < 7; i++)
    box(-w * .17, top + 18, d * .20 - 90 + i * 28, 240, 2, 2, mats.get('#c4b79a'))
  cyl(-w * .29, top + 62, d * .16, 42, 120, white)
  for (const [dx, col] of [[-16, '#c05a3c'], [4, '#2f3846'], [22, '#b9975f']] as const)
    cyl(-w * .29 + dx, top + 140, d * .16, 5, 170, mats.get(col), 16, [0, 0, dx * .004])
  round(-w * .02, top + 55, -d * .16, 230, 110, 120, cream, 10)
  for (const sx of [-1, 1]) cyl(-w * .02 + sx * 62, top + 58, -d * .16 + 63, 30, 6, dark)
  box(-w * .02, top + 112, -d * .16, 230, 8, 120, mats.get('#d8c8a8'))
  ball(-w * .02 + 82, top + 62, -d * .16 + 64, 9, 9, 6, brass)
  // Small framed card, mug and a stack of books.
  box(w * .39, top + 90, -d * .20, 190, 160, 12, mats.wood('#6b4a2f'))
  box(w * .39, top + 90, -d * .20 + 8, 164, 134, 4, cream)
  cyl(w * .34, top + 46, d * .22, 46, 92, mats.get('#f7f0e4'))
  for (let i = 0; i < 3; i++)
    box(w * .43, top + 12 + i * 22, d * .20, 210 - i * 16, 20, 150, mats.get(['#8d4a2c', '#394a3c', '#d8c7a4'][i]))
  b.flush()
  return g
}
let screenTex: T.CanvasTexture | undefined
function studyScreenTexture() {
  if (screenTex) return screenTex
  screenTex = canvasTexture(716, 426, x => {
    const grad = x.createLinearGradient(0, 0, 716, 426)
    grad.addColorStop(0, '#7fa9c8'); grad.addColorStop(.55, '#2f5f8a'); grad.addColorStop(1, '#142f4c')
    x.fillStyle = grad; x.fillRect(0, 0, 716, 426)
    // Abstract branches / light streaks across the blue gradient.
    x.strokeStyle = 'rgba(220,238,250,.55)'; x.lineWidth = 9
    x.beginPath(); x.moveTo(-30, 380); x.bezierCurveTo(180, 300, 260, 140, 690, -30); x.stroke()
    x.lineWidth = 3
    for (let i = 0; i < 9; i++) {
      const t = i / 9
      x.beginPath(); x.moveTo(120 + t * 460, 330 - t * 250)
      x.lineTo(180 + t * 470, 170 - t * 180); x.stroke()
    }
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 0, 716, 60)
  })
  return screenTex
}

/* ------------------------------------------------------------------ *
 * White ergonomic chair with an ochre seat (reference IMG_9508).
 * ------------------------------------------------------------------ */
export function studyChair(w: number, d: number, h: number, mats: Materials) {
  const b = builder(), { g, box, round, cyl, ball } = b
  b.g.scale.set(w/550,h/900,d/550)
  const white = mats.get('#edeae1', .42), seat = mats.fabric('#bd7748')
  const dark = mats.get('#2b2926'), metal = mats.get('#9b9a92', .4, .3)
  // Five-star base with castors.
  cyl(0, 60, 0, 30, 120, metal)
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5
    box(Math.cos(a) * 150, 68, Math.sin(a) * 150, 300, 34, 46, white, [0, -a, 0])
    ball(Math.cos(a) * 290, 34, Math.sin(a) * 290, 34, 34, 24, dark)
  }
  cyl(0, 210, 0, 42, 300, metal)
  // Seat and its underside.
  round(0, 380, 0, 490, 70, 460, white, 46)
  round(0, 424, 10, 440, 46, 410, seat, 30)
  // Split "butterfly" backrest with a central spine.
  box(0, 640, -200, 90, 460, 60, white)
  for (const s of [-1, 1]) {
    round(s * 145, 720, -215, 250, 380, 46, white, 90, [0, 0, s * .10])
    round(s * 145, 720, -184, 210, 330, 20, mats.fabric('#e7ded0'), 84)
  }
  round(0, 500, -195, 300, 120, 44, seat, 40)
  // Armrests.
  for (const s of [-1, 1]) {
    box(s * 235, 520, -40, 34, 150, 40, white)
    round(s * 235, 600, 40, 90, 34, 260, dark, 16)
  }
  b.flush()
  return g
}

/* ------------------------------------------------------------------ *
 * Half chalkboard / half cork pin-board (reference IMG_9509).
 * Chalk maths, code and English words, pinned notes and sketches.
 * ------------------------------------------------------------------ */
export function studyComboBoard(w: number, d: number, h: number, mats: Materials) {
  const b = builder(), { g, box, cyl, ball } = b
  const frame = mats.get('#242422'), black = mats.get('#1a1c1b')
  const wood = mats.wood('#8a5a35')
  const half = w / 2

  // Slim black frame and centre divider.
  box(0, h / 2, 0, w, h, d, frame)
  box(0, h / 2, d / 2 - 4, half - 8, h - 34, 8, black)
  box(half / 2 + 4, h / 2, d / 2 - 4, half - 8, h - 34, 8, mats.get('#bb9468'))
  box(0, h / 2, d / 2 + 4, 12, h, 14, frame)
  for (const y of [8, h - 8]) box(0, y, d / 2 + 4, w, 16, 14, frame)
  for (const x of [-w / 2 + 8, w / 2 - 8]) box(x, h / 2, d / 2 + 4, 16, h, 14, frame)

  // Painted content: chalk writing on the left, pinned paper on the right.
  const chalk = new T.Mesh(new T.PlaneGeometry(mm(half - 34), mm(h - 56)),
    new T.MeshStandardMaterial({ map: chalkTexture(), roughness: .96 }))
  chalk.position.set(mm(-half / 2 - 4), mm(h / 2), mm(d / 2 + 2)); g.add(chalk)
  const corkFace = new T.Mesh(new T.PlaneGeometry(mm(half - 34), mm(h - 56)),
    new T.MeshStandardMaterial({ map: corkTexture(), roughness: .95 }))
  corkFace.position.set(mm(half / 2 + 4), mm(h / 2), mm(d / 2 + 2)); g.add(corkFace)

  // A few real objects pinned to the board: magnets, chalk, a wooden tray.
  for (const [x, y, c] of [[-half * .74, h * .82, '#f2ead6'], [-half * .52, h * .78, '#e6a56b'], [half * .16, h * .84, '#f4efe3']] as const)
    cyl(x, y, d / 2 + 14, 22, 12, mats.get(c))
  box(-half * .18, h * .12, d / 2 + 26, 150, 60, 24, wood)
  box(-half * .18, h * .12 + 32, d / 2 + 26, 130, 12, 20, mats.get('#6b4a2f'))
  cyl(-half * .20, h * .14, d / 2 + 20, 9, 90, mats.get('#f7f2e6'))
  // White note slips on the blackboard.
  box(-half * .30, h * .48, d / 2 + 12, 130, 100, 6, mats.get('#fbf8ef'))
  box(half * .78, h * .30, d / 2 + 12, 150, 120, 6, mats.get('#fbf8ef'))
  for (const [x, y, c] of [[half * .30, h * .72, '#c8854e'], [half * .74, h * .66, '#7d8c6a']] as const)
    ball(x, y, d / 2 + 16, 14, 14, 8, mats.get(c))
  b.flush()
  return g
}
let chalkTex: T.CanvasTexture | undefined
function chalkTexture() {
  if (chalkTex) return chalkTex
  chalkTex = canvasTexture(760, 1000, x => {
    x.fillStyle = '#202322'; x.fillRect(0, 0, 760, 1000)
    // Eraser smudges.
    for (let i = 0; i < 90; i++) {
      x.fillStyle = `rgba(255,255,255,${.008 + Math.random() * .02})`
      x.fillRect(Math.random() * 760, Math.random() * 1000, 40 + Math.random() * 160, 8 + Math.random() * 26)
    }
    x.strokeStyle = 'rgba(244,246,240,.82)'; x.fillStyle = 'rgba(244,246,240,.88)'
    x.lineCap = 'round'; x.lineWidth = 3
    const chalk = (t: string, px: number, py: number, size = 30, font = 'italic') => {
      x.font = `${font} ${size}px "Comic Sans MS", "Chalkboard SE", cursive`
      x.fillText(t, px, py)
    }
    chalk('E = mc²', 46, 90, 44)
    chalk('e^{iπ} + 1 = 0', 46, 148, 28)
    chalk('∫ f(x)dx = F(x) + C', 46, 202, 26)
    chalk('∇ · E = ρ / ε₀', 46, 258, 27)
    chalk('P = NP ?', 46, 322, 34)
    // Hand-drawn grid / graph.
    x.strokeStyle = 'rgba(238,242,232,.45)'; x.lineWidth = 1.5
    for (let i = 0; i <= 10; i++) {
      x.beginPath(); x.moveTo(40 + i * 26, 360); x.lineTo(40 + i * 26, 480); x.stroke()
      x.beginPath(); x.moveTo(40, 360 + i * 12); x.lineTo(300, 360 + i * 12); x.stroke()
    }
    x.strokeStyle = 'rgba(250,246,220,.9)'; x.lineWidth = 3
    x.beginPath(); x.moveTo(40, 470)
    for (let i = 0; i <= 26; i++) x.lineTo(40 + i * 10, 470 - 100 * Math.sin(i / 26 * Math.PI))
    x.stroke()
    // Code block.
    x.fillStyle = 'rgba(190,226,196,.9)'
    x.font = '24px "SFMono-Regular", Menlo, monospace'
    const code = ['const sum = (a, b) => a + b;', 'for (let i = 0; i < n; i++) {', '  total += f(i);', '}', 'console.log("hello world");']
    code.forEach((l, i) => x.fillText(l, 46, 550 + i * 38))
    x.fillStyle = 'rgba(244,246,240,.88)'
    chalk('entropy   gradient   vector', 46, 790, 27)
    chalk('derivative / matrix / lambda', 46, 838, 25)
    chalk('F = ma      Σ 1/n² = π²/6', 46, 900, 27)
    chalk('keep curious ✦', 46, 960, 26)
    // Colour swatches and a couple of magnet cards.
    const cols = ['#b9533f', '#d9b45c', '#5f8a72', '#5b7fa6', '#c9865c']
    cols.forEach((c, i) => { x.fillStyle = c; x.fillRect(46 + i * 44, 420, 36, 22) })
  })
  return chalkTex
}
let corkTex: T.CanvasTexture | undefined
function corkTexture() {
  if (corkTex) return corkTex
  corkTex = canvasTexture(760, 1000, x => {
    x.fillStyle = '#b98a5c'; x.fillRect(0, 0, 760, 1000)
    for (let i = 0; i < 9000; i++) {
      const v = Math.random()
      x.fillStyle = v > .5 ? 'rgba(255,232,190,.16)' : 'rgba(90,58,32,.13)'
      x.fillRect(Math.random() * 760, Math.random() * 1000, 1 + Math.random() * 4, 1 + Math.random() * 3)
    }
    const paper = (px: number, py: number, w: number, h: number, c: string, tilt: number) => {
      x.save(); x.translate(px, py); x.rotate(tilt)
      x.fillStyle = 'rgba(60,40,20,.22)'; x.fillRect(6, 8, w, h)
      x.fillStyle = c; x.fillRect(0, 0, w, h)
      x.restore()
    }
    // Architectural sketches on tan paper.
    paper(40, 40, 650, 300, '#e2c693', -.012)
    x.strokeStyle = 'rgba(80,58,36,.75)'; x.lineWidth = 2
    x.save(); x.translate(40, 40); x.rotate(-.012)
    for (let i = 0; i < 5; i++) {
      x.beginPath(); x.moveTo(20, 50 + i * 48); x.lineTo(620, 50 + i * 48); x.stroke()
    }
    for (let i = 0; i < 9; i++) {
      x.beginPath(); x.moveTo(40 + i * 70, 20); x.lineTo(40 + i * 70, 280); x.stroke()
    }
    x.beginPath(); x.moveTo(90, 260); x.lineTo(300, 90); x.lineTo(560, 190); x.stroke()
    x.font = 'italic 20px Georgia, serif'; x.fillStyle = 'rgba(80,58,36,.8)'
    x.fillText('section A — study / 1703', 60, 36)
    x.restore()
    paper(40, 370, 300, 210, '#d9bb8c', .02)
    x.strokeStyle = 'rgba(70,50,30,.7)'
    x.save(); x.translate(40, 370); x.rotate(.02)
    x.beginPath(); x.moveTo(20, 150); x.bezierCurveTo(100, 60, 180, 120, 280, 40); x.stroke()
    x.beginPath(); x.moveTo(20, 170); x.bezierCurveTo(120, 110, 200, 180, 280, 90); x.stroke()
    x.restore()
    // Photos and postcards.
    const photos: [number, number, number, number, string][] = [[370, 380, 150, 120, '#7e8b79'], [540, 380, 150, 120, '#a57a5c'],
      [370, 520, 150, 120, '#8d6f68'], [540, 520, 150, 120, '#6d7f8c'],
      [60, 640, 200, 150, '#c8a77b'], [290, 640, 190, 150, '#8e9a86'], [510, 660, 180, 140, '#b58a67']]
    photos.forEach(([px, py, pw, ph, c], i) => {
      paper(px, py, pw, ph, i % 2 ? '#f3ede0' : '#e8dfcd', (i % 3 - 1) * .03)
      x.save(); x.translate(px, py); x.rotate((i % 3 - 1) * .03)
      x.fillStyle = c; x.fillRect(8, 8, pw - 16, ph - 40)
      x.fillStyle = 'rgba(70,60,45,.55)'
      for (let j = 0; j < 4; j++) x.fillRect(12, ph - 26 + j * 5, pw * (.4 + .12 * j), 2)
      x.restore()
    })
    // Sticky notes and pins.
    paper(70, 840, 130, 120, '#f5e7a8', -.05)
    paper(230, 860, 130, 110, '#e8c9a1', .04)
    paper(400, 850, 160, 120, '#f1eee3', -.02)
    x.fillStyle = 'rgba(90,70,50,.8)'; x.font = 'italic 20px Georgia, serif'
    x.fillText('todo: read / build / rest', 240, 940)
    for (const [px, py] of [[135, 845], [295, 865], [480, 855], [365, 375], [615, 385]]) {
      x.fillStyle = '#8c4c37'; x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.fill()
    }
  })
  return corkTex
}
