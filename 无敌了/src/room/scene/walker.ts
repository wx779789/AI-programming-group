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
  speed=0; height=0; private jumpTime=-1;
  get jumping(){return this.jumpTime>=0}
  get sample(){
    const t=this.jumpTime
    return t<.22?t/.22*.72:t<.88?.72+(t-.22)/.66*.60:1.32+(t-.88)*2.6
  }
  key(key: string, down: boolean) { if(down&&key==='Space'&&!this.jumping&&!this.keys.has(key))this.jumpTime=0
    if(down) this.keys.add(key); else this.keys.delete(key); }
  clear() { this.keys.clear();this.speed=this.height=0;this.jumpTime=-1; }
  /** Set both camera look yaw and avatar facing yaw together (loading, respawn, restore). */
  face(yaw: number) { this.yaw=yaw; this.facingYaw=yaw; }
  look(dx: number,dy: number) {
    this.yaw-=dx*.0025;
    this.pitch=THREE.MathUtils.clamp(this.pitch-dy*.0025,-.78,.55);
  }
  private turnToward(target:number,rate:number,dt:number) {
    const diff=Math.atan2(Math.sin(target-this.facingYaw),Math.cos(target-this.facingYaw));
    const step=Math.min(Math.abs(diff),Math.min(dt,.05)*rate);
    this.facingYaw=Math.atan2(Math.sin(this.facingYaw+Math.sign(diff)*step),Math.cos(this.facingYaw+Math.sign(diff)*step));
    return Math.abs(diff)-step;
  }
  direction() { return new THREE.Vector3(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch)); }
  position(y=0) { return new THREE.Vector3(m(this.x),m(y),m(this.z)); }
  /** Distance (mm) to the nearest collider; negative inside an obstacle. */
  private clearance(x: number,z: number) {
    const openings=[...this.data.doors,...this.data.windows];
    let best=Infinity;
    for(const w of this.data.walls) {
      const {x:ox,z:oz,ux,uz}=wallFrame(w);
      const along=(x-ox)*ux+(z-oz)*uz, across=-(x-ox)*uz+(z-oz)*ux;
      for(const p of wallPieces(w,openings,w.height)) {
        if(p.bottom>=1720+this.height*1000 || p.top<=0) continue;
        const nearest=THREE.MathUtils.clamp(along,p.lo,p.hi);
        const side=THREE.MathUtils.clamp(across,-w.thickness/2,w.thickness/2);
        best=Math.min(best,Math.hypot(along-nearest,across-side));
      }
    }
    for(const o of this.obstacles) best=Math.min(best,Math.hypot(x-o.x,z-o.z)-o.r);
    for(const f of this.data.furniture) {
      if(f.elevation>1720+this.height*1000 || f.wallMount || f.type==='rug') continue;
      const a=radians(f.rotation), c=Math.cos(a), s=Math.sin(a);
      const dx=x-f.position[0], dz=z-f.position[1];
      const lx=c*dx+s*dz, lz=-s*dx+c*dz;
      const nx=THREE.MathUtils.clamp(lx,-f.size.w/2,f.size.w/2);
      const nz=THREE.MathUtils.clamp(lz,-f.size.d/2,f.size.d/2);
      best=Math.min(best,Math.hypot(lx-nx,lz-nz));
    }
    return best;
  }
  blocked(x: number,z: number) { return this.clearance(x,z)<290; }
  get running(){return this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')}
  update(dt: number, pace=1) {
    const forward=Number(this.keys.has('KeyW')||this.keys.has('ArrowUp'))-Number(this.keys.has('KeyS')||this.keys.has('ArrowDown'));
    const right=Number(this.keys.has('KeyD')||this.keys.has('ArrowRight'))-Number(this.keys.has('KeyA')||this.keys.has('ArrowLeft'));
    dt=Math.min(dt,.075)
    if(this.jumping){
      this.jumpTime+=dt
      const flight=THREE.MathUtils.clamp(this.jumpTime-.22,0,.66)
      const rise=4.9*flight*(.66-flight)
      // 起跳点可能就在门楣或吊柜下，按头顶余量截断上升。
      let lo=0,hi=rise
      this.height=hi
      if(this.blocked(this.x,this.z)){
        for(let i=0;i<8;i++){
          this.height=(lo+hi)*.5
          if(this.blocked(this.x,this.z))hi=this.height
          else lo=this.height
        }
        this.height=lo
      }
      if(this.jumpTime>=1.18){this.jumpTime=-1;this.height=0}
    }
    this.speed=0
    const startX=this.x,startZ=this.z
    const speed=this.running?2.8:1.4;
    if(!forward&&!right) {
      // 停下后保持当前朝向，不再慢慢转回镜头方向；下次起步仍从当前朝向开始转身。
      return false;
    }
    const norm=Math.hypot(forward,right);
    const wishX=(Math.sin(this.yaw)*forward-Math.cos(this.yaw)*right)/norm;
    const wishZ=(Math.cos(this.yaw)*forward+Math.sin(this.yaw)*right)/norm;
    const desired=Math.atan2(wishX,wishZ);
    // 先转身再迈步：朝向接近目标方向后才开始位移，横移时不再「侧着滑行」。
    const remaining=this.turnToward(desired,7.4,dt);
    if(remaining>.30) return false;
    // 交互/存档偶尔会把人留在碰撞半径内。此时放宽判定并加大步长，
    // 允许朝「不更靠近障碍」的方向脱困，避免整个人卡死动不了。
    const stuck=this.blocked(this.x,this.z);
    const before=stuck?this.clearance(this.x,this.z):Infinity;
    const step=mm(Math.min(dt,.05)*speed*pace)*(stuck?2.2:1);
    const dx=Math.sin(this.facingYaw)*step;
    const dz=Math.cos(this.facingYaw)*step;
    const passable=(x:number,z:number)=>!this.blocked(x,z)||
      (stuck&&this.clearance(x,z)>=before-1);
    let moved=false;
    if(passable(this.x+dx,this.z)) { this.x+=dx; moved=true; }
    if(passable(this.x,this.z+dz)) { this.z+=dz; moved=true; }
    if(this.bounds) {
      const margin=290;
      const clampedX=THREE.MathUtils.clamp(this.x,this.bounds.minX+margin,this.bounds.maxX-margin);
      const clampedZ=THREE.MathUtils.clamp(this.z,this.bounds.minZ+margin,this.bounds.maxZ-margin);
      if(clampedX!==this.x||clampedZ!==this.z) { this.x=clampedX; this.z=clampedZ; moved=true; }
    }
    this.speed=Math.hypot(this.x-startX,this.z-startZ)/1000/Math.max(dt,.001)
    return moved&&this.speed>.001;
  }
}
