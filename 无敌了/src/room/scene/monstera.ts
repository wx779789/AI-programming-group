import * as T from 'three'
import { metres } from '../state/units'
import type { Materials } from './materials'

/**
 * A tall Monstera deliciosa in a round white ceramic pot.
 * The fenestrated leaf is drawn to a canvas once and reused as an alpha-cut
 * texture on a gently cupped plane, so leaves keep their split silhouette
 * from every viewing angle.
 */
let leafTex: T.CanvasTexture | undefined

function leafTexture(): T.CanvasTexture {
  if (leafTex) return leafTex
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const x = c.getContext('2d')!
  const cx = 256, top = 16, bot = 498, half = 234

  // Broad heart-shaped outline, symmetric around the midrib.
  const outline = () => {
    x.beginPath()
    x.moveTo(cx, top)
    x.bezierCurveTo(cx + 172, top + 16, cx + half, 142, cx + half, 262)
    x.bezierCurveTo(cx + half, 392, cx + 152, 476, cx + 24, bot - 14)
    x.quadraticCurveTo(cx, bot - 46, cx - 24, bot - 14)
    x.bezierCurveTo(cx - 152, 476, cx - half, 392, cx - half, 262)
    x.bezierCurveTo(cx - half, 142, cx - 172, top + 16, cx, top)
    x.closePath()
  }
  outline()
  const grad = x.createLinearGradient(cx - half, 0, cx + half, 0)
  grad.addColorStop(0, '#467030')
  grad.addColorStop(.26, '#639a3d')
  grad.addColorStop(.55, '#79ae50')
  grad.addColorStop(.82, '#5c9039')
  grad.addColorStop(1, '#3d662b')
  x.fillStyle = grad
  x.fill()

  // Soft mottling and a darker rim give the flat colour some depth.
  x.save(); outline(); x.clip()
  for (let i = 0; i < 220; i++) {
    const px = cx + (Math.random() - .5) * 470, py = 20 + Math.random() * 470
    x.fillStyle = i % 2 ? 'rgba(255,246,190,.045)' : 'rgba(18,52,18,.055)'
    x.beginPath(); x.ellipse(px, py, 8 + Math.random() * 26, 5 + Math.random() * 16, 0, 0, Math.PI * 2); x.fill()
  }
  const rim = x.createRadialGradient(cx, 250, 90, cx, 250, 285)
  rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(12,38,12,.30)')
  x.fillStyle = rim; x.fillRect(0, 0, 512, 512)
  // Midrib and radiating veins.
  x.strokeStyle = 'rgba(226,240,180,.34)'; x.lineWidth = 7; x.lineCap = 'round'
  x.beginPath(); x.moveTo(cx, bot - 26); x.quadraticCurveTo(cx - 9, 250, cx, top + 14); x.stroke()
  x.strokeStyle = 'rgba(20,52,20,.20)'; x.lineWidth = 3
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const y = 100 + i * 78
    x.beginPath(); x.moveTo(cx, y + 16); x.quadraticCurveTo(cx + s * 110, y - 6, cx + s * 205, y + 22); x.stroke()
  }
  x.restore()

  // Deep edge slits and a couple of inner holes (classic Monstera fenestration).
  x.globalCompositeOperation = 'destination-out'
  x.lineCap = 'round'; x.lineJoin = 'round'
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const y = 88 + i * 74
      x.lineWidth = 13 + (i % 2) * 3
      x.beginPath()
      x.moveTo(cx + s * (238 - Math.abs(i - 2) * 10), y)
      x.lineTo(cx + s * 40, y + 20)
      x.stroke()
    }
    x.fillStyle = '#000'
    for (const [hy, hw, hh] of [[176, 24, 9], [322, 27, 10], [404, 18, 7]]) {
      x.beginPath(); x.ellipse(cx + s * 78, hy, hw, hh, s * .18, 0, Math.PI * 2); x.fill()
    }
  }
  x.globalCompositeOperation = 'source-over'

  leafTex = new T.CanvasTexture(c)
  leafTex.colorSpace = T.SRGBColorSpace
  leafTex.anisotropy = 8
  return leafTex
}

function leafGeometry(): T.PlaneGeometry {
  const g = new T.PlaneGeometry(1, 1, 10, 10)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i)
    p.setZ(i, -.085 * (2 * u) ** 2 + .035 * (1 - 4 * v * v) + .02 * Math.sin(u * 6 + v * 3))
  }
  g.computeVertexNormals()
  return g
}

export function monstera(parent: T.Group, w: number, d: number, h: number, mats: Materials) {
  const g = new T.Group()
  parent.add(g)
  const W = metres(w), H = metres(h)
  const potR = Math.min(W, metres(d)) * .40
  const potH = H * .225
  const soilY = potH * .93

  // Rounded white ceramic pot, lathed from a soft egg-shaped profile.
  const profile: [number, number][] = [
    [0, 0], [potR * .68, 0], [potR * .88, potH * .05], [potR, potH * .24],
    [potR * .99, potH * .44], [potR * .90, potH * .65], [potR * .70, potH * .84],
    [potR * .53, potH * .96], [potR * .50, potH]
  ]
  const pot = new T.Mesh(
    new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 36),
    mats.ceramic('#f6f3ec'))
  pot.castShadow = true; pot.receiveShadow = true
  g.add(pot)
  // Visible soil and a few small bark chips.
  const soil = new T.Mesh(new T.CylinderGeometry(potR * .49, potR * .49, .012, 24), mats.get('#6b5238'))
  soil.position.y = soilY; g.add(soil)
  const soilMat = mats.get('#4d3b28')
  for (let i = 0; i < 12; i++) {
    const a = i * 2.39996, r = potR * .38 * Math.sqrt(i / 12)
    const chip = new T.Mesh(new T.SphereGeometry(1, 6, 4), soilMat)
    chip.position.set(Math.cos(a) * r, soilY + .012, Math.sin(a) * r)
    chip.scale.set(.022, .009, .016); g.add(chip)
  }

  const stemMat = mats.get('#4b5336', .92)
  const nodeMat = mats.get('#39442e')
  const tex = leafTexture()
  const greens = [
    { color: '#ffffff', emissive: '#101c0c' },
    { color: '#a9c59c', emissive: '#0c170a' },
    { color: '#7f9d78', emissive: '#0a1408' },
    { color: '#5f7d5c', emissive: '#091208' }
  ]
  const leafMats = greens.map(v => new T.MeshStandardMaterial({
    map: tex, color: v.color, emissive: v.emissive, emissiveIntensity: .28,
    roughness: .58, metalness: 0, side: T.DoubleSide, alphaTest: .42, depthWrite: true
  }))
  const geo = leafGeometry()

  // Five slender woody stems rising out of the pot with visible nodes.
  const stems: { curve: T.CatmullRomCurve3; top: number }[] = []
  const stemSpecs: [number, number, number, number, number][] = [
    [-.055, .012, 1.00, -.05, .02], [.050, -.030, .90, .04, -.03],
    [.010, .050, .96, .03, .05], [-.030, -.050, .82, -.06, -.04],
    [.075, .035, .86, .07, .03]
  ]
  for (const [sx, sz, frac, dx, dz] of stemSpecs) {
    const base = new T.Vector3(sx * .6, soilY, sz * .6)
    const top = new T.Vector3(sx + dx, soilY + (H - soilY) * frac, sz + dz)
    const curve = new T.CatmullRomCurve3([
      base,
      new T.Vector3(sx * .9 + dx * .2, soilY + (H - soilY) * .32, sz * .9 + dz * .2),
      new T.Vector3(sx + dx * .7, soilY + (H - soilY) * .68, sz + dz * .7),
      top
    ])
    const tube = new T.Mesh(new T.TubeGeometry(curve, 20, .010, 6, false), stemMat)
    tube.castShadow = true; g.add(tube)
    for (let k = 1; k <= 6; k++) {
      const p = curve.getPoint(k / 7)
      const node = new T.Mesh(new T.CylinderGeometry(.014, .014, .014, 7), nodeMat)
      node.position.copy(p); node.rotation.z = .12; g.add(node)
    }
    stems.push({ curve, top: frac })
  }

  /** One leaf: short petiole off a stem plus a tilted, alpha-cut leaf plane. */
  const leaf = (si: number, t: number, az: number, size: number, tilt: number, matIdx: number, petiole = .30) => {
    const stem = stems[si]
    const anchor = stem.curve.getPoint(t)
    const outward = new T.Vector3(Math.sin(az), 0, Math.cos(az))
    const tip = anchor.clone().addScaledVector(outward, petiole).add(new T.Vector3(0, petiole * .45, 0))
    const pet = new T.Mesh(new T.TubeGeometry(
      new T.CatmullRomCurve3([anchor, anchor.clone().lerp(tip, .5).add(new T.Vector3(0, .035, 0)), tip]),
      10, .0075, 5, false), stemMat)
    pet.castShadow = true; g.add(pet)

    const face = new T.Mesh(geo, leafMats[matIdx])
    const leafH = size * .94
    face.position.copy(tip).addScaledVector(outward, size * .10).add(new T.Vector3(0, leafH * .46, 0))
    face.rotation.set(-tilt, az, (matIdx % 2 ? 1 : -1) * .07)
    face.scale.set(size, leafH, 1)
    face.castShadow = true; face.receiveShadow = true
    g.add(face)
  }

  // Hand-placed foliage: tall crown, mid-level fans and a low skirt,
  // mixing light-facing greens with darker back-facing leaves.
  leaf(0, .98, .35, .46, .18, 0, .13)
  leaf(1, .97, -.55, .40, .30, 3, .15)
  leaf(2, .94, 2.45, .32, .26, 2, .14)
  leaf(3, .90, -2.20, .34, .22, 1, .18)
  leaf(4, .88, 1.10, .30, .28, 3, .16)
  leaf(0, .66, 2.90, .40, .14, 2, .20)
  leaf(1, .62, -.85, .42, .20, 0, .20)
  leaf(2, .55, 1.85, .34, .24, 1, .18)
  leaf(3, .48, -1.35, .36, .18, 3, .19)
  leaf(4, .42, .75, .32, .30, 0, .17)
  leaf(0, .30, 3.40, .30, .24, 3, .16)
  leaf(1, .26, -.30, .28, .26, 1, .15)
}
