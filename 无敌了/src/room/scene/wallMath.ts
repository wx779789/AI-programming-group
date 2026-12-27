import type { Opening, Wall } from '../state/model';
export interface WallFrame { x: number; z: number; ux: number; uz: number; length: number }
export function wallFrame(w: Wall): WallFrame {
  const dx = w.end[0]-w.start[0], dz = w.end[1]-w.start[1], length = Math.hypot(dx,dz);
  return { x: w.start[0], z: w.start[1], ux: dx/length, uz: dz/length, length };
}
export interface WallPiece { lo: number; hi: number; bottom: number; top: number }
export function wallPieces(w: Wall, openings: Opening[], height: number): WallPiece[] {
  const { length } = wallFrame(w);
  const cuts = openings.filter(o => o.wallId === w.id).sort((a,b) => a.offset-b.offset);
  const pieces: WallPiece[] = [];
  let cursor = 0;
  const add = (lo: number, hi: number, bottom: number, top: number) => {
    if (hi-lo > .01 && top-bottom > .01) pieces.push({lo,hi,bottom,top});
  };
  for (const o of cuts) {
    const lo = Math.max(0,o.offset-o.width/2), hi = Math.min(length,o.offset+o.width/2);
    add(cursor,lo,0,height);
    const sill = o.sill ?? 0;
    add(lo,hi,0,Math.min(sill,height));
    add(lo,hi,sill+o.height,height);
    cursor = hi;
  }
  add(cursor,length,0,height);
  return pieces;
}
