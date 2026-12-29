import type { Furniture, RoomData } from '../state/model';
import { radians } from '../state/units';
import { roomAt } from '../editor/placement';

export type InteractionAction = 'sleep' | 'sit' | 'wardrobe' | 'fridge' | 'cabinet' | 'faucet' | 'wash' | 'eat';
export interface InteractionCandidate {
  action: InteractionAction;
  furniture: Furniture;
  seatTop?: number;
  label: string;
}

const SEATS = new Set(['chair','armchair','sofa','bench','shoe-bench']);
const DOORS = new Set(['wardrobe','fridge']);

/**
 * The lawn bench is built procedurally by Garden.buildBench(), so it is not part
 * of the editable room plan. Expose it as a virtual seat for walk-mode only;
 * nothing here is persisted, edited or archived.
 */
export function gardenBench(): Furniture {
  return {
    id: 'GARDEN-BENCH', type: 'bench', roomId: 'garden',
    position: [4400, 14600], size: {w: 1550, d: 440, h: 430},
    color: '#b98a4f', rotation: -10.31, elevation: 0,
  };
}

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
  // Outside the house the only interactive object is the lawn bench.
  if(!room) {
    const bench=gardenBench();
    if(distanceToFurniture(x,z,bench)>1000) return null;
    return {action:'sit',furniture:bench,seatTop:seatTopOf(bench)!,label:'坐下休息'};
  }
  let best: {action:InteractionAction; f:Furniture; distance:number} | null = null;
  for(const f of data.furniture) {
    if(f.roomId && f.roomId!==room.id) continue;
    let action: InteractionAction | null = null, margin = 600;
    if(f.type==='bed') {action='sleep';margin=700;}
    else if(SEATS.has(f.type)) {action='sit';margin=600;}
    else if(f.type==='entry-cabinet') {action='cabinet';margin=720;}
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
  if(best.action==='eat') {
    // 吃饭必须先落座：站在餐桌旁时引导到最近的餐椅，而不是直接开饭。
    const chair=seatsForTable(data,f,x,z);
    if(chair) return {action:'sit',furniture:chair,seatTop:seatTopOf(chair)!,label:'坐下吃饭'};
    return {action:'eat',furniture:f,label:'先坐下才能吃饭'};
  }
  if(best.action==='sleep') return {action:'sleep',furniture:f,label:'睡觉'};
  if(best.action==='sit') return {action:'sit',furniture:f,seatTop:seatTopOf(f)!,label:'坐下'};
  if(best.action==='wardrobe') return {action:'wardrobe',furniture:f,label:'打开衣柜'};
  if(best.action==='fridge') return {action:'fridge',furniture:f,label:'打开冰箱'};
  if(best.action==='cabinet') return {action:'cabinet',furniture:f,label:'打开玄关柜'};
  if(best.action==='faucet') return {action:'faucet',furniture:f,label:'洗手'};
  return {action:'wash',furniture:f,label:'洗手'};
}

/** Nearest seat belonging to a dining table, used to seat the character before eating. */
export function seatsForTable(data: RoomData, table: Furniture, x: number, z: number) {
  let best: Furniture | null = null, distance = Infinity;
  for(const f of data.furniture) {
    if(!SEATS.has(f.type)) continue;
    if(f.roomId && table.roomId && f.roomId !== table.roomId) continue;
    if(diningTableFor(data,f)!==table) continue;
    const d=Math.hypot(f.position[0]-x, f.position[1]-z);
    if(d<distance) {distance=d; best=f;}
  }
  return best;
}

/** Dining table within reach of a seated furniture piece. */
export function diningTableFor(data: RoomData, seat: Furniture) {
  let best: Furniture | null = null, distance = Infinity;
  for(const f of data.furniture) {
    if(f.type!=='dining-table') continue;
    if(f.roomId && seat.roomId && f.roomId !== seat.roomId) continue;
    const d=distanceToFurniture(seat.position[0], seat.position[1], f);
    const yaw=-radians(seat.rotation);
    const ahead=distanceToFurniture(seat.position[0]+180*Math.sin(yaw),seat.position[1]+180*Math.cos(yaw),f);
    const clearance=f.size.h+f.elevation-(seatTopOf(seat)??0);
    if(d>=290 && d<=485 && ahead<d-153 && clearance>=236 && clearance<=370 && d<distance) {distance=d; best=f;}
  }
  return best;
}

/** Seat edge behind the thigh crease. All offsets in plan millimetres. */
export function pulledChair(f:Furniture):Furniture {
  const d=Math.max(0,f.size.d/2-174),yaw=-radians(f.rotation)
  return {...f,position:[f.position[0]-d*Math.sin(yaw),f.position[1]-d*Math.cos(yaw)]}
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
