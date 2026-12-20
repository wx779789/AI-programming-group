import type { Furniture,RoomData,Room } from '../state/model';
import { radians } from '../state/units';
import { wallFrame,wallPieces } from '../scene/wallMath';
type Point=[number,number];
export function corners(f:Furniture):Point[] {
  const a=radians(f.rotation),c=Math.cos(a),s=Math.sin(a),w=f.size.w/2,d=f.size.d/2;
  return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,z])=>[f.position[0]+c*x-s*z,f.position[1]+s*x+c*z]);
}
function inside(p:Point,poly:number[][]) {
  let result=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const a=poly[i],b=poly[j];
    const cross=(p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]);
    if(Math.abs(cross)<.01 && p[0]>=Math.min(a[0],b[0])-.01 && p[0]<=Math.max(a[0],b[0])+.01 &&
      p[1]>=Math.min(a[1],b[1])-.01 && p[1]<=Math.max(a[1],b[1])+.01)return true;
    if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;
  }
  return result;
}
function overlap(a:Point[],b:Point[]) {
  for(const poly of [a,b]) for(let i=0;i<poly.length;i++) {
    const p=poly[i],q=poly[(i+1)%poly.length],axis=[p[1]-q[1],q[0]-p[0]];
    const proj=(v:Point[])=>v.map(x=>x[0]*axis[0]+x[1]*axis[1]);
    const x=proj(a),y=proj(b);
    if(Math.min(Math.max(...x),Math.max(...y))-Math.max(Math.min(...x),Math.min(...y))<=.1*Math.hypot(...axis))return false;
  }
  return true;
}
export function roomAt(data:RoomData,p:Point):Room|undefined {return data.rooms.find(r=>inside(p,r.polygon));}
export function validPlacement(data:RoomData,f:Furniture):boolean {
  if([f.size.w,f.size.d,f.size.h].some(v=>!Number.isFinite(v)||v<20)||f.elevation<0)return false;
  const r=roomAt(data,f.position as Point),fp=corners(f);
  if(!r||!fp.every(p=>inside(p,r.polygon)))return false;
  if(f.wallMount) {
    const wall=data.walls.find(w=>w.id===f.wallMount!.wallId);
    if(!wall||f.elevation+f.size.h>wall.cutHeight)return false;
    const {x,z,ux,uz,length}=wallFrame(wall);
    const along=(f.position[0]-x)*ux+(f.position[1]-z)*uz;
    if(along-f.size.w/2<0||along+f.size.w/2>length)return false;
    for(const o of [...data.doors,...data.windows].filter(o=>o.wallId===wall.id)) {
      const bottom=o.sill??0;
      if(along+f.size.w/2>o.offset-o.width/2 && along-f.size.w/2<o.offset+o.width/2 &&
        f.elevation<bottom+o.height && f.elevation+f.size.h>bottom)return false;
    }
    return true;
  }
  if(f.type==='rug')return true;
  for(const w of data.walls) {
    const {x,z,ux,uz}=wallFrame(w);
    const at=(s:number,t:number):Point=>[x+ux*s-uz*t,z+uz*s+ux*t];
    for(const p of wallPieces(w,[...data.doors,...data.windows],w.height)) {
      if(f.elevation>=p.top||f.elevation+f.size.h<=p.bottom)continue;
      const t=w.thickness/2,strip=[at(p.lo,-t),at(p.hi,-t),at(p.hi,t),at(p.lo,t)];
      if(overlap(fp,strip))return false;
    }
  }
  for(const other of data.furniture) {
    if(other.id===f.id||other.type==='rug'||other.wallMount||f.elevation>=other.elevation+other.size.h||
      f.elevation+f.size.h<=other.elevation)continue;
    if(overlap(fp,corners(other)))return false;
  }
  return true;
}
export function placeNear(data:RoomData,f:Furniture,origin:Point):Furniture|null {
  for(let ring=0;ring<35;ring++) {
    const steps=ring?Math.max(8,ring*8):1;
    for(let j=0;j<steps;j++) {
      const a=j/steps*Math.PI*2;
      const pos:Point=[Math.round(origin[0]+Math.cos(a)*ring*150),Math.round(origin[1]+Math.sin(a)*ring*150)];
      const r=roomAt(data,pos);if(!r)continue;
      const candidate={...f,position:pos,roomId:r.id};
      if(validPlacement(data,candidate))return candidate;
    }
  }
  return null;
}
export function moveTo(data:RoomData,f:Furniture,p:Point):Furniture|null {
  let next={...f,position:[Math.round(p[0]),Math.round(p[1])]};
  if(f.wallMount) {
    const w=data.walls.find(w=>w.id===f.wallMount!.wallId);if(!w)return null;
    const {x,z,ux,uz,length}=wallFrame(w);
    const along=Math.max(f.size.w/2,Math.min(length-f.size.w/2,(p[0]-x)*ux+(p[1]-z)*uz));
    const sign=f.wallMount.side==='right'?1:-1,t=sign*(w.thickness/2+f.size.d/2);
    next.position=[Math.round(x+ux*along-uz*t),Math.round(z+uz*along+ux*t)];
  } else {
    const r=roomAt(data,next.position as Point);if(!r)return null;next.roomId=r.id;
  }
  return validPlacement(data,next)?next:null;
}

export function mountNear(data:RoomData,f:Furniture,p:Point):Furniture|null {
  const candidates=data.walls.filter(w=>w.kind!=='railing').map(w=>{
    const {x,z,ux,uz,length}=wallFrame(w);
    const along=Math.max(f.size.w/2,Math.min(length-f.size.w/2,(p[0]-x)*ux+(p[1]-z)*uz));
    const bx=x+ux*along,bz=z+uz*along;
    return {w,ux,uz,bx,bz,d:Math.hypot(p[0]-bx,p[1]-bz)};
  }).sort((a,b)=>a.d-b.d);
  for(const c of candidates)for(const side of ['left','right']) {
    const sign=side==='right'?1:-1,nx=-c.uz*sign,nz=c.ux*sign,t=c.w.thickness/2+f.size.d/2+1;
    const position=[Math.round(c.bx+nx*t),Math.round(c.bz+nz*t)];
    const room=roomAt(data,position as Point);if(!room)continue;
    const candidate={...f,position,roomId:room.id,rotation:(Math.round(Math.atan2(-nx,nz)*180/Math.PI)+360)%360,
      wallMount:{wallId:c.w.id,side}};
    if(validPlacement(data,candidate))return candidate;
  }
  return null;
}
