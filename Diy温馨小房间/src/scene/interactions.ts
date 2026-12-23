import type { Furniture, RoomData } from '../state/model';
import { radians } from '../state/units';
import { roomAt } from '../editor/placement';

export type InteractionAction = 'sleep' | 'sit' | 'wardrobe' | 'fridge' | 'faucet' | 'wash' | 'eat';
export interface InteractionCandidate {
  action: InteractionAction;
  furniture: Furniture;
  seatTop?: number;
  label: string;
}

const SEATS = new Set(['chair','armchair','sofa','bench','shoe-bench']);
const DOORS = new Set(['wardrobe','fridge']);

/** Distance from a plan point to the furniture's footprint, in millimetres. */
export function distanceToFurniture(x: number, z: number, f: Furniture) {
  const a=radians(f.rotation), c=Math.cos(a), s=Math.sin(a);
  const dx=x-f.position[0], dz=z-f.position[1];
  const lx=c*dx+s*dz, lz=-s*dx+c*dz;
  const ex=Math.max(Math.abs(lx)-f.size.w/2,0), ez=Math.max(Math.abs(lz)-f.size.d/2,0);
  return Math.hypot(ex,ez);
}

/** The seat surface height (mm) for the procedural seat geometry. */
export function seatTopOf(f: Furniture) {
  if(!SEATS.has(f.type)) return null;
  const h=f.size.h;
  if(f.type==='chair') return f.elevation+h*.55;
  if(f.type==='armchair'||f.type==='sofa') return f.elevation+h*.65;
  return f.elevation+h;
}

/** Find the closest contextual interaction around a walking position. */
export function findInteraction(data: RoomData, x: number, z: number): InteractionCandidate | null {
  const room=roomAt(data,[x,z]);
  if(!room) return null;
  let best: {action:InteractionAction; f:Furniture; distance:number} | null = null;
  for(const f of data.furniture) {
    if(f.roomId && f.roomId!==room.id) continue;
    let action: InteractionAction | null = null, margin = 600;
    if(f.type==='bed') {action='sleep';margin=700;}
    else if(SEATS.has(f.type)) {action='sit';margin=600;}
    else if(DOORS.has(f.type)) {action=f.type==='wardrobe'?'wardrobe':'fridge';margin=720;}
    else if(f.type==='dining-table') {action='eat';margin=700;}
    else if(f.type==='vanity') {action='wash';margin=650;}
    else if(f.type==='counter') {action='faucet';margin=650;}
    if(!action) continue;
    const distance=distanceToFurniture(x,z,f);
    if(distance<=margin && (!best || distance<best.distance)) best={action,f,distance};
  }
  if(!best) return null;
  const f=best.f;
  if(best.action==='sleep') return {action:'sleep',furniture:f,label:'睡觉'};
  if(best.action==='sit') return {action:'sit',furniture:f,seatTop:seatTopOf(f)!,label:'坐下'};
  if(best.action==='wardrobe') return {action:'wardrobe',furniture:f,label:'打开衣柜'};
  if(best.action==='fridge') return {action:'fridge',furniture:f,label:'打开冰箱'};
  if(best.action==='faucet') return {action:'faucet',furniture:f,label:'打开水龙头'};
  if(best.action==='wash') return {action:'wash',furniture:f,label:'洗手'};
  return {action:'eat',furniture:f,label:'吃饭'};
}

/** Pose/camera data for sitting on a seat (all values in mm / radians). */
export function sitPose(f: Furniture, seatTop: number) {
  return {
    x:f.position[0],
    z:f.position[1],
    yaw:-radians(f.rotation),
    seatTop,
    eyeHeight:seatTop+680,
    rootOffset:Math.max(-550,seatTop-830),
    focusHeight:seatTop+420,
    cameraHeight:seatTop+420+730,
  };
}
