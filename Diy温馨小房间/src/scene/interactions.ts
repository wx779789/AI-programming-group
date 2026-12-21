import type { Furniture, RoomData } from '../state/model';
import { radians } from '../state/units';

export type InteractionAction = 'sleep' | 'sit';
export interface InteractionCandidate {
  action: InteractionAction;
  furniture: Furniture;
  seatTop?: number;
  label: string;
}

const SEATS = new Set(['chair','armchair','sofa','bench','shoe-bench']);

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

/** Find the closest bed or seat interaction around a walking position. */
export function findInteraction(data: RoomData, x: number, z: number): InteractionCandidate | null {
  let best: {action:InteractionAction; f:Furniture; distance:number} | null = null;
  for(const f of data.furniture) {
    let action: InteractionAction | null = null, margin = 600;
    if(f.type==='bed') {action='sleep';margin=700;}
    else if(SEATS.has(f.type)) {action='sit';margin=600;}
    if(!action) continue;
    const distance=distanceToFurniture(x,z,f);
    if(distance<=margin && (!best || distance<best.distance)) best={action,f,distance};
  }
  if(!best) return null;
  if(best.action==='sleep') return {action:'sleep',furniture:best.f,label:'睡觉'};
  const seatTop=seatTopOf(best.f)!;
  return {action:'sit',furniture:best.f,seatTop,label:'坐下'};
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
