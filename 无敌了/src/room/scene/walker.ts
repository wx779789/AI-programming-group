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
  speed=0; height=0; jumpTime=-1; private dx=0; private dz=0;
  private support=0
  get floorOffset(){return this.support}
  private lowTop(x:number,z:number){
    let top=0
    for(const f of this.data.furniture){
      const lip=f.elevation+f.size.h
      if(lip>=320||f.wallMount||f.type==='rug')continue
      const angle=radians(f.rotation),c=Math.cos(angle),s=Math.sin(angle)
      const dx=x-f.position[0],dz=z-f.position[1]
      if(Math.hypot(Math.max(0,Math.abs(c*dx+s*dz)-f.size.w/2),Math.max(0,Math.abs(-s*dx+c*dz)-f.size.d/2))<260)top=Math.max(top,lip/1000)
    }
    return top
  }
  get running(){return this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')}
  get jumping(){return this.jumpTime>=0}
  get sample(){
    const t=this.jumpTime
    return t<.22?t/.22*.72:t<.88?.72+(t-.22)/.66*.60:1.32+(t-.88)*2.6
  }
  key(key: string, down: boolean) { if(down&&key==='Space'&&!this.jumping&&!this.keys.has(key))this.jumpTime=0
    if(down) this.keys.add(key); else this.keys.delete(key); }
  clear() { this.keys.clear();this.dx=this.dz=this.speed=0; }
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
        if(p.bottom>=1720+(this.support+this.height)*1000 || p.top<=0) continue;
        const nearest=THREE.MathUtils.clamp(along,p.lo,p.hi);
        const side=THREE.MathUtils.clamp(across,-w.thickness/2,w.thickness/2);
        if(Math.hypot(along-nearest,across-side)<radius) return true;
      }
    }
    for(const o of this.obstacles) {
      if(Math.hypot(x-o.x,z-o.z)<o.r+radius) return true;
    }
    for(const f of this.data.furniture) {
      if(f.elevation>1720+(this.support+this.height)*1000 || (f.size.h+f.elevation<320 && f.size.h+f.elevation<=(this.support+this.height)*1000+.001) || f.wallMount || f.type==='rug') continue;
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
    const norm=Math.hypot(forward,right)||1, speed=(this.running?2.8:1.4)*pace/norm
    const gain=this.height?5:forward||right?14:23
    this.dx=THREE.MathUtils.damp(this.dx,(Math.sin(this.yaw)*forward-Math.cos(this.yaw)*right)*speed,gain,dt)
    this.dz=THREE.MathUtils.damp(this.dz,(Math.cos(this.yaw)*forward+Math.sin(this.yaw)*right)*speed,gain,dt)
    const beforeX=this.x,beforeZ=this.z
    const steps=Math.max(1,Math.ceil(Math.hypot(this.dx,this.dz)*dt/.045))
    const dx=mm(dt)*this.dx/steps,dz=mm(dt)*this.dz/steps
    let moved=false
    for(let i=0;i<steps;i++){
      if(!this.blocked(this.x+dx,this.z))this.x+=dx
      if(!this.blocked(this.x,this.z+dz))this.z+=dz
    }
    if(this.bounds) {
      const margin=260;
      const clampedX=THREE.MathUtils.clamp(this.x,this.bounds.minX+margin,this.bounds.maxX-margin);
      const clampedZ=THREE.MathUtils.clamp(this.z,this.bounds.minZ+margin,this.bounds.maxZ-margin);
      if(clampedX!==this.x||clampedZ!==this.z) { this.x=clampedX; this.z=clampedZ; moved=true; }
    }
    if(this.jumping||this.support>0){
      const top=this.lowTop(this.x,this.z)
      if(top>this.support&&this.height+this.support<=top+.001){
        this.support=top;this.height=0;this.jumpTime=Math.max(.88,this.jumpTime)
      }else if(top<this.support)this.support=Math.max(top,this.support-dt*1.65)
    }
    const movedX=this.x-beforeX,movedZ=this.z-beforeZ;
    this.speed=Math.hypot(movedX,movedZ)/Math.max(.001,dt)/1000
    moved=this.speed>.06
    if(moved) this.facingYaw=Math.atan2(movedX,movedZ);
    return moved;
  }
}
