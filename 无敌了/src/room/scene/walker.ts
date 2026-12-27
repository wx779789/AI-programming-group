import * as THREE from 'three';
import type { RoomData } from '../state/model';
import { metres as m, millimetres as mm, radians } from '../state/units';
import { wallFrame, wallPieces } from './wallMath';

export class Walker {
  x=13500; z=10812; yaw=-Math.PI/2; pitch=-.04;
  /** Last actual movement direction, used by the visible avatar to face where it walks. */
  facingYaw=-Math.PI/2;
  private data: RoomData;
  private keys=new Set<string>();
  private bounds: {minX:number;maxX:number;minZ:number;maxZ:number}|null=null;
  private obstacles: {x:number;z:number;r:number}[]=[];
  constructor(data: RoomData) { this.data=data; }
  sync(data: RoomData) { this.data=data; }
  /** Keep the walker inside the fenced garden (coordinates in mm). */
  setBounds(bounds: {minX:number;maxX:number;minZ:number;maxZ:number}|null) { this.bounds=bounds; }
  setObstacles(obstacles: {x:number;z:number;r:number}[]) { this.obstacles=obstacles; }
  key(key: string, down: boolean) { if(down) this.keys.add(key); else this.keys.delete(key); }
  clear() { this.keys.clear(); }
  look(dx: number,dy: number) {
    this.yaw-=dx*.0025;
    this.pitch=THREE.MathUtils.clamp(this.pitch-dy*.0025,-1.35,1.35);
  }
  direction() { return new THREE.Vector3(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch)); }
  position(y=0) { return new THREE.Vector3(m(this.x),m(y),m(this.z)); }
  blocked(x: number,z: number) {
    const radius=260;
    const openings=[...this.data.doors,...this.data.windows];
    for(const w of this.data.walls) {
      const {x:ox,z:oz,ux,uz}=wallFrame(w);
      const along=(x-ox)*ux+(z-oz)*uz, across=-(x-ox)*uz+(z-oz)*ux;
      for(const p of wallPieces(w,openings,w.height)) {
        if(p.bottom>=1700 || p.top<=0) continue;
        const nearest=THREE.MathUtils.clamp(along,p.lo,p.hi);
        const side=THREE.MathUtils.clamp(across,-w.thickness/2,w.thickness/2);
        if(Math.hypot(along-nearest,across-side)<radius) return true;
      }
    }
    for(const o of this.obstacles) {
      if(Math.hypot(x-o.x,z-o.z)<o.r+radius) return true;
    }
    for(const f of this.data.furniture) {
      if(f.elevation>0 || f.wallMount || f.type==='rug') continue;
      const a=radians(f.rotation), c=Math.cos(a), s=Math.sin(a);
      const dx=x-f.position[0], dz=z-f.position[1];
      const lx=c*dx+s*dz, lz=-s*dx+c*dz;
      const nx=THREE.MathUtils.clamp(lx,-f.size.w/2,f.size.w/2);
      const nz=THREE.MathUtils.clamp(lz,-f.size.d/2,f.size.d/2);
      if(Math.hypot(lx-nx,lz-nz)<radius) return true;
    }
    return false;
  }
  update(dt: number, pace=1) {
    const forward=Number(this.keys.has('KeyW')||this.keys.has('ArrowUp'))-Number(this.keys.has('KeyS')||this.keys.has('ArrowDown'));
    const right=Number(this.keys.has('KeyD')||this.keys.has('ArrowRight'))-Number(this.keys.has('KeyA')||this.keys.has('ArrowLeft'));
    if(!forward&&!right) return false;
    const norm=Math.hypot(forward,right), speed=(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'))?3.5:2.1;
    const step=mm(Math.min(dt,.05)*speed*pace)/norm;
    const dx=(Math.sin(this.yaw)*forward-Math.cos(this.yaw)*right)*step;
    const dz=(Math.cos(this.yaw)*forward+Math.sin(this.yaw)*right)*step;
    const beforeX=this.x,beforeZ=this.z;
    let moved=false;
    if(!this.blocked(this.x+dx,this.z)) { this.x+=dx; moved=true; }
    if(!this.blocked(this.x,this.z+dz)) { this.z+=dz; moved=true; }
    if(this.bounds) {
      const margin=260;
      const clampedX=THREE.MathUtils.clamp(this.x,this.bounds.minX+margin,this.bounds.maxX-margin);
      const clampedZ=THREE.MathUtils.clamp(this.z,this.bounds.minZ+margin,this.bounds.maxZ-margin);
      if(clampedX!==this.x||clampedZ!==this.z) { this.x=clampedX; this.z=clampedZ; moved=true; }
    }
    const movedX=this.x-beforeX,movedZ=this.z-beforeZ;
    if(moved && Math.hypot(movedX,movedZ)>1) this.facingYaw=Math.atan2(movedX,movedZ);
    return moved;
  }
}
