import * as THREE from 'three';
import type { RoomData } from '../state/model';
import { metres as m } from '../state/units';
import { palette, gardenPalette } from '../theme';
import { wallFrame } from './wallMath';

export interface GardenBounds { minX: number; maxX: number; minZ: number; maxZ: number; }

/**
 * Procedural lawn, patio and planted yard around the house. Everything is built
 * locally (no downloaded textures) so the main room flow keeps working offline.
 */
export class Garden {
  readonly root = new THREE.Group();
  readonly bounds: GardenBounds;
  readonly house: GardenBounds;
  readonly entryX: number;
  readonly entryZ: number;
  readonly obstacles: {x:number;z:number;r:number}[] = [];
  private lawnMaterial: THREE.MeshStandardMaterial;
  private snowMaterial: THREE.MeshStandardMaterial;
  private leafMaterials: THREE.MeshStandardMaterial[] = [];
  private crowns: {group: THREE.Group; phase: number}[] = [];
  private snowOpacity = 0;
  private snowTarget = 0;

  constructor(scene: THREE.Scene, data: RoomData) {
    const xs: number[] = [], zs: number[] = [];
    for (const w of data.walls) for (const p of [w.start, w.end]) { xs.push(p[0]); zs.push(p[1]); }
    const house = {
      minX: Math.min(...xs), maxX: Math.max(...xs),
      minZ: Math.min(...zs), maxZ: Math.max(...zs),
    };
    this.house = house;
    const margin = 5000;
    this.bounds = {
      minX: house.minX - margin, maxX: house.maxX + margin,
      minZ: house.minZ - margin, maxZ: house.maxZ + margin,
    };
    const entry = data.doors.find(d => d.type === 'entry') ?? data.doors.find(d => d.id === 'd-entry');
    const entryWall = entry ? data.walls.find(w => w.id === entry.wallId) : null;
    if (entry && entryWall) {
      const frame = wallFrame(entryWall);
      this.entryX = frame.x + frame.ux * entry.offset;
      this.entryZ = frame.z + frame.uz * entry.offset;
    } else {
      this.entryX = (house.minX + house.maxX) / 2;
      this.entryZ = house.maxZ;
    }
    scene.add(this.root);
    this.root.name = 'garden';
    this.root.userData.garden = true;

    this.lawnMaterial = new THREE.MeshStandardMaterial({
      map: this.grassTexture(), roughness: 1, metalness: 0, color: '#ffffff',
    });
    this.snowMaterial = new THREE.MeshStandardMaterial({
      color: '#f7f3e8', transparent: true, opacity: 0, depthWrite: false, roughness: 1, metalness: 0,
    });
    this.buildLawn();
    this.buildPatioAndPath();
    this.buildFence();
    this.buildTrees();
    this.buildShrubs();
    this.buildFlowers();
    this.buildBench();
  }

  private grassTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = gardenPalette.lawn;
    ctx.fillRect(0, 0, size, size);
    let seed = 9113;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    // Broad tonal mottling.
    for (let i = 0; i < 80; i++) {
      const x = rnd() * size, y = rnd() * size, r = 18 + rnd() * 70;
      ctx.fillStyle = rnd() > .5 ? 'rgba(255,220,145,.055)' : 'rgba(36,48,24,.075)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Small blades; the texture is repeated across the lawn.
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * size, y = rnd() * size;
      const h = 3 + rnd() * 7, lean = (rnd() - .5) * 5;
      ctx.strokeStyle = rnd() > .6 ? 'rgba(238,224,165,.28)' : 'rgba(42,58,28,.32)';
      ctx.lineWidth = .8 + rnd();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + lean, y - h); ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(165,145,82,.10)';
      ctx.beginPath(); ctx.ellipse(rnd() * size, rnd() * size, 36 + rnd() * 50, 18 + rnd() * 30, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(24, 24);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  private buildLawn() {
    const centerX = (this.bounds.minX + this.bounds.maxX) / 2000;
    const centerZ = (this.bounds.minZ + this.bounds.maxZ) / 2000;
    const geometry = new THREE.PlaneGeometry(84, 84);
    const lawn = new THREE.Mesh(geometry, this.lawnMaterial);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(centerX, -.035, centerZ);
    lawn.receiveShadow = true;
    this.root.add(lawn);
    const snow = new THREE.Mesh(geometry, this.snowMaterial);
    snow.rotation.x = -Math.PI / 2;
    snow.position.set(centerX, -.028, centerZ);
    snow.renderOrder = 1;
    this.root.add(snow);
  }

  private addBoxInstances(material: THREE.Material, boxes: {x:number;y:number;z:number;sx:number;sy:number;sz:number}[], castShadow = false) {
    if (!boxes.length) return null;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, boxes.length);
    const dummy = new THREE.Object3D();
    boxes.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow; mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  private buildPatioAndPath() {
    const wood = new THREE.MeshStandardMaterial({ color: palette.wood, roughness: .86 });
    const x = m(this.entryX);
    const wallFaceZ = m(this.house.maxZ) + .08;
    const width = 3.2, depth = 2.2;
    const deckZ = wallFaceZ + depth / 2;
    const planks: {x:number;y:number;z:number;sx:number;sy:number;sz:number}[] = [];
    const count = 11;
    for (let i = 0; i < count; i++) {
      const z = wallFaceZ + (i + .5) * depth / count;
      planks.push({ x, y: .012, z, sx: width, sy: .045, sz: depth / count - .012 });
    }
    this.addBoxInstances(wood, planks, true);
    // Short frame rails under the deck.
    this.addBoxInstances(wood, [
      { x: x - width / 2 + .08, y: -.025, z: deckZ, sx: .12, sy: .11, sz: depth },
      { x: x + width / 2 - .08, y: -.025, z: deckZ, sx: .12, sy: .11, sz: depth },
    ], true);
    // Two low steps toward the lawn.
    this.addBoxInstances(wood, [
      { x, y: .0, z: wallFaceZ + depth + .16, sx: width - .35, sy: .07, sz: .30 },
    ], true);

    const stone = new THREE.MeshStandardMaterial({ color: gardenPalette.stone, roughness: .96 });
    const slabs: {x:number;y:number;z:number;sx:number;sy:number;sz:number}[] = [];
    const pathStart = wallFaceZ + depth + .42;
    const pathEnd = m(this.bounds.maxZ) - .7;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const z = THREE.MathUtils.lerp(pathStart, pathEnd, t);
      const offset = Math.sin(t * Math.PI * 1.4) * .28;
      slabs.push({ x: x + offset, y: -.006, z, sx: .92, sy: .035, sz: .34 });
    }
    this.addBoxInstances(stone, slabs, false);
  }

  private buildFence() {
    const minX = m(this.bounds.minX), maxX = m(this.bounds.maxX);
    const minZ = m(this.bounds.minZ), maxZ = m(this.bounds.maxZ);
    const fenceMat = new THREE.MeshStandardMaterial({ color: gardenPalette.fence, roughness: .92 });
    const darkMat = new THREE.MeshStandardMaterial({ color: gardenPalette.fenceDark, roughness: .94 });
    const boxes: {x:number;y:number;z:number;sx:number;sy:number;sz:number}[] = [];
    const H = .92, post = .11;
    const posts = (start: number, end: number, fixed: number, alongX: boolean) => {
      const length = end - start;
      const n = Math.max(2, Math.round(length / 2.4));
      for (let i = 0; i <= n; i++) {
        const p = start + length * i / n;
        boxes.push(alongX
          ? { x: p, y: H / 2, z: fixed, sx: post, sy: H, sz: post }
          : { x: fixed, y: H / 2, z: p, sx: post, sy: H, sz: post });
      }
    };
    const rail = (start: number, end: number, fixed: number, alongX: boolean, y: number) => {
      boxes.push(alongX
        ? { x: (start + end) / 2, y, z: fixed, sx: end - start, sy: .09, sz: .07 }
        : { x: fixed, y, z: (start + end) / 2, sx: .07, sy: .09, sz: end - start });
    };
    for (const side of [
      { a: minX, b: maxX, fixed: minZ, alongX: true },
      { a: minX, b: maxX, fixed: maxZ, alongX: true },
      { a: minZ, b: maxZ, fixed: minX, alongX: false },
      { a: minZ, b: maxZ, fixed: maxX, alongX: false },
    ]) {
      posts(side.a, side.b, side.fixed, side.alongX);
      rail(side.a, side.b, side.fixed, side.alongX, .35);
      rail(side.a, side.b, side.fixed, side.alongX, .72);
    }
    this.addBoxInstances(fenceMat, boxes, true);
    // Closed front gate at the end of the stepping-stone path.
    const gx = m(this.entryX), gz = maxZ;
    const gate: {x:number;y:number;z:number;sx:number;sy:number;sz:number}[] = [];
    for (let i = 0; i < 7; i++) gate.push({ x: gx - .66 + i * .22, y: .46, z: gz + .035, sx: .15, sy: .78, sz: .045 });
    gate.push({ x: gx, y: .78, z: gz + .035, sx: 1.49, sy: .09, sz: .05 });
    gate.push({ x: gx, y: .22, z: gz + .035, sx: 1.49, sy: .09, sz: .05 });
    this.addBoxInstances(darkMat, gate, true);
  }

  private buildTrees() {
    const specs = [
      [-2.9, -2.7, 1.05], [5.9, -3.2, .88], [17.2, -2.6, 1.0],
      [-3.1, 5.7, .92], [17.9, 6.0, .94],
      [-2.3, 15.5, .80], [3.4, 15.9, .98], [17.0, 15.3, .86],
    ];
    const trunkGeo = new THREE.CylinderGeometry(1, 1.18, 1, 10);
    const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
    const trunkMat = new THREE.MeshStandardMaterial({ color: gardenPalette.trunk, roughness: 1 });
    const leafMats = gardenPalette.leaves.map((c, i) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: .96, flatShading: true, name: 'garden-leaf-' + i }));
    this.leafMaterials = leafMats;
    specs.forEach(([x, z, scale], index) => {
      const tree = new THREE.Group();
      tree.position.set(x, 0, z);
      const trunkH = 2.45 * scale;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.scale.set(.28 * scale, trunkH, .28 * scale);
      trunk.position.y = trunkH / 2;
      trunk.castShadow = true; trunk.receiveShadow = true;
      tree.add(trunk);
      const crown = new THREE.Group();
      crown.position.y = trunkH;
      const blobs = [
        [0, .75, 0, 1.38, 1.18, 1.25, 0],
        [-.78, .26, .24, .93, .84, .9, 1],
        [.8, .18, -.18, .98, .9, .92, 2],
        [.1, 1.55, -.18, .82, .75, .8, 1],
        [.08, .26, .77, .78, .72, .74, 3],
      ];
      for (const [bx, by, bz, sx, sy, sz, mat] of blobs) {
        const blob = new THREE.Mesh(canopyGeo, leafMats[mat]);
        blob.position.set(bx * scale, by * scale, bz * scale);
        blob.scale.set(sx * scale, sy * scale, sz * scale);
        blob.rotation.set(index * .41, index * .77, (index + 1) * .23);
        blob.castShadow = true; blob.receiveShadow = true;
        crown.add(blob);
      }
      tree.add(crown);
      this.root.add(tree);
      this.crowns.push({ group: crown, phase: index * 1.37 + .4 });
      this.obstacles.push({ x: x * 1000, z: z * 1000, r: 300 * scale });
    });
  }

  private buildShrubs() {
    const positions: {x:number;z:number;s:number;c:number}[] = [];
    const add = (x: number, z: number, s: number, c: number) => positions.push({ x, z, s, c });
    for (const x of [1.0, 2.8, 5.3, 6.8, 9.2, 17.4]) add(x, 13.1, .42 + (x % .3) * .4, Math.round(x) % 4);
    for (const z of [2.1, 4.0, 7.0, 10.2]) add(-.72, z, .45, Math.round(z) % 4);
    for (const z of [2.3, 5.2, 8.4, 11.0]) add(15.72, z, .46, Math.round(z + 1) % 4);
    for (const x of [3.2, 6.4, 9.6, 12.6]) add(x, -.72, .42, Math.round(x) % 4);
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
    const mesh = new THREE.InstancedMesh(geo, mat, positions.length);
    const colors = gardenPalette.leaves.map(c => new THREE.Color(c));
    const dummy = new THREE.Object3D();
    positions.forEach((p, i) => {
      dummy.position.set(p.x, .30 * (p.s / .45), p.z);
      dummy.scale.set(p.s, p.s * .76, p.s);
      dummy.rotation.set(0, i * .6, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colors[p.c % colors.length]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  private buildFlowers() {
    const spots: {x:number;z:number;y:number}[] = [];
    const addBed = (cx: number, cz: number, rx: number, rz: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, r = Math.sqrt((i + 1) / n);
        spots.push({ x: cx + Math.cos(a) * rx * r, z: cz + Math.sin(a) * rz * r, y: .22 + (i % 4) * .08 });
      }
    };
    addBed(11.2, 16.25, .7, .35, 16);
    addBed(15.8, 16.2, .65, .32, 15);
    addBed(1.7, 14.2, .8, .35, 16);
    addBed(-3.6, 14.8, .65, .6, 14);
    addBed(18.2, 13.2, .5, 1.0, 14);
    const geo = new THREE.SphereGeometry(1, 6, 4);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .85 });
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const colors = gardenPalette.flowers.map(c => new THREE.Color(c));
    const dummy = new THREE.Object3D();
    spots.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      const s = .045 + (i % 3) * .016;
      dummy.scale.set(s, s * .8, s);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colors[i % colors.length]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.root.add(mesh);
  }

  private buildBench() {
    const group = new THREE.Group();
    group.position.set(4.4, 0, 14.6);
    group.rotation.y = .18;
    const wood = new THREE.MeshStandardMaterial({ color: gardenPalette.fence, roughness: .9 });
    const dark = new THREE.MeshStandardMaterial({ color: gardenPalette.fenceDark, roughness: .9 });
    const add = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
    };
    for (let i = 0; i < 3; i++) add(0, .43, -.16 + i * .16, 1.55, .06, .11, wood);
    for (let i = 0; i < 2; i++) add(0, .69 + i * .17, -.28, 1.55, .12, .06, wood);
    for (const x of [-.65, .65]) add(x, .21, 0, .09, .42, .44, dark);
    this.root.add(group);
    this.obstacles.push({ x: 4400, z: 14600, r: 720 });
  }

  setWeather(category: string) {
    const snow = category === 'snow';
    const wet = category === 'rain' || category === 'drizzle' || category === 'thunder';
    this.snowTarget = snow ? .92 : 0;
    this.lawnMaterial.color.set(wet ? '#d0d1c5' : '#ffffff');
    this.lawnMaterial.roughness = wet ? .82 : 1;
  }

  update(dt: number, time: number, wind: number) {
    this.snowOpacity = THREE.MathUtils.damp(this.snowOpacity, this.snowTarget, 2.2, dt);
    this.snowMaterial.opacity = this.snowOpacity;
    const sway = Math.min(14, Math.abs(wind)) * .0075;
    for (const c of this.crowns) {
      c.group.rotation.z = Math.sin(time * .63 + c.phase) * sway;
      c.group.rotation.x = Math.cos(time * .47 + c.phase) * sway * .52;
    }
  }
}
