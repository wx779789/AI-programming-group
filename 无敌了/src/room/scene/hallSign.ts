import * as T from 'three'
import type { Materials } from './materials'

/**
 * Travertine wall plaque with a brass down-light and a dark walnut
 * "T.G's world / 1703" house sign. Replaces the arched cheval mirror on the
 * east wall of the hallway, opposite the beach painting.
 */
let signTex: T.Texture | undefined
let stoneTex: T.CanvasTexture | undefined
let washTex: T.CanvasTexture | undefined
let brass: T.MeshStandardMaterial | undefined

function stoneTexture(): T.CanvasTexture {
  if (stoneTex) return stoneTex
  const c = document.createElement('canvas')
  c.width = 512; c.height = 896
  const x = c.getContext('2d')!
  x.fillStyle = '#ded4bf'; x.fillRect(0, 0, 512, 896)
  // Faint vertical sedimentation bands typical of travertine.
  for (let i = 0; i < 90; i++) {
    const px = Math.random() * 512, w = 2 + Math.random() * 26
    x.fillStyle = Math.random() > .5 ? 'rgba(120,104,80,.075)' : 'rgba(255,250,232,.14)'
    x.fillRect(px, 0, w, 896)
  }
  // Pitted, porous surface.
  for (let i = 0; i < 2600; i++) {
    const px = Math.random() * 512, py = Math.random() * 896
    const r = .6 + Math.random() * 3.4
    x.fillStyle = Math.random() > .42 ? 'rgba(92,78,58,.13)' : 'rgba(255,252,238,.30)'
    x.beginPath(); x.ellipse(px, py, r, r * (.5 + Math.random()), Math.random() * .5, 0, Math.PI * 2); x.fill()
  }
  stoneTex = new T.CanvasTexture(c)
  stoneTex.colorSpace = T.SRGBColorSpace
  stoneTex.anisotropy = 8
  return stoneTex
}

/** Warm triangular light wash cast on the stone under the cylinder lamp. */
function washTexture(): T.CanvasTexture {
  if (washTex) return washTex
  const c = document.createElement('canvas')
  c.width = 512; c.height = 512
  const x = c.getContext('2d')!
  const grad = x.createRadialGradient(256, 12, 6, 256, 40, 500)
  grad.addColorStop(0, 'rgba(255,248,214,.96)')
  grad.addColorStop(.18, 'rgba(255,222,150,.72)')
  grad.addColorStop(.48, 'rgba(255,196,116,.30)')
  grad.addColorStop(1, 'rgba(255,180,90,0)')
  // Blur the fill itself so the cone has no hard triangular edges.
  x.filter = 'blur(16px)'
  x.beginPath(); x.moveTo(256, 4); x.lineTo(396, 505); x.lineTo(116, 505); x.closePath()
  x.fillStyle = grad; x.fill()
  x.filter = 'none'
  washTex = new T.CanvasTexture(c)
  washTex.colorSpace = T.SRGBColorSpace
  return washTex
}

export function hallSign(w: number, d: number, h: number, mats: Materials) {
  const g = new T.Group()
  const W = w / 1000, H = h / 1000, D = d / 1000
  const box = (x: number, y: number, z: number, a: number, b: number, c: number, m: T.Material) => {
    const o = new T.Mesh(new T.BoxGeometry(a, b, c), m)
    o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o
  }
  const front = D / 2

  // Travertine slab with a soft stone face and slightly darker cut edges.
  const stone = new T.MeshStandardMaterial({ map: stoneTexture(), roughness: .94 })
  box(0, H / 2, 0, W, H, D, stone)
  const edge = mats.get('#c7bca4')
  for (const sx of [-1, 1]) box(sx * (W / 2 - .006), H / 2, front + .002, .012, H, .004, edge)
  for (const sy of [.006, H - .006]) box(0, sy, front + .002, W, .012, .004, edge)

  // Warm cone of light painted on the stone above the wooden plaque.
  const wash = new T.Mesh(new T.PlaneGeometry(W * .92, .56),
    new T.MeshBasicMaterial({ map: washTexture(), transparent: true, opacity: .82, depthWrite: false }))
  wash.position.set(0, H - .42, front + .004)
  g.add(wash)

  // Brass cylinder down-light with its little mounting arm and dark sensor eye.
  if (!brass) brass = new T.MeshStandardMaterial({
    color: '#c9a768', metalness: .55, roughness: .30,
    emissive: '#5b4522', emissiveIntensity: .38
  })
  const lampZ = front + .095, lampY = H - .13
  const stem = new T.Mesh(new T.CylinderGeometry(.022, .022, .11, 12), brass)
  stem.rotation.x = Math.PI / 2; stem.position.set(0, lampY + .03, front + .05); g.add(stem)
  const lamp = new T.Mesh(new T.CylinderGeometry(.072, .072, .16, 28), brass)
  lamp.position.set(0, lampY, lampZ); lamp.castShadow = true; g.add(lamp)
  const cap = new T.Mesh(new T.CylinderGeometry(.072, .072, .008, 28), mats.get('#e0c284', .35, .35))
  cap.position.set(0, lampY - .082, lampZ); g.add(cap)
  const lens = new T.Mesh(new T.CircleGeometry(.062, 24),
    new T.MeshBasicMaterial({ color: 0xffe6ad }))
  lens.rotation.x = Math.PI / 2; lens.position.set(0, lampY - .088, lampZ); g.add(lens)
  const eye = new T.Mesh(new T.CircleGeometry(.019, 16), mats.get('#211c18'))
  eye.position.set(0, lampY + .035, lampZ + .073); g.add(eye)
  const glow = new T.PointLight(0xffd9a0, .55, 1.5, 2)
  glow.position.set(0, lampY - .10, lampZ + .02); g.add(glow)

  // Dark walnut sign board with the hand-drawn house and "1703" lettering.
  const bw = W * .74, bh = H * .46, by = H * .39
  box(0, by, front + .018, bw, bh, .034, mats.wood('#40291b'))
  if (!signTex) {
    signTex = new T.TextureLoader().load(new URL('./hall-sign.webp', import.meta.url).href)
    signTex.colorSpace = T.SRGBColorSpace; signTex.anisotropy = 8
  }
  const face = new T.Mesh(new T.PlaneGeometry(bw - .012, bh - .012),
    new T.MeshStandardMaterial({ map: signTex, roughness: .88 }))
  face.position.set(0, by, front + .036)
  g.add(face)
  return g
}
