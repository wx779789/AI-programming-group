import seed from '../data/room.json';
export interface Wall {
  id:string; start:number[]; end:number[]; thickness:number; height:number; cutHeight:number;
  kind:string; material:string; baseHeight?:number; railColor?:string; tileSize?:number[]; textureRotation?:number;
}
export interface Opening {
  id:string; wallId:string; offset:number; width:number; height:number;
  sill?:number; type?:string; renderLeaf?:boolean;
}
export interface Furniture {
  id:string; roomId:string; type:string; position:number[]; size:{w:number;d:number;h:number};
  rotation:number; color:string; elevation:number; wallMount?:{wallId:string;side:string};
}
export interface Room {
  id:string; name:string; polygon:number[][]; floorMaterial:string; tileSize?:number[]; textureRotation?:number;
}
export interface MaterialDef {
  name:string; color:string; tileSize:number[]; rotation:number; surface:string; texture?:string; category?:string;
}
export interface RoomData {
  schemaVersion:number; units:string; portfolioTvInstalled?:boolean; diningDecorInstalled?:boolean; wallDecorInstalled?:boolean; rooms:Room[]; walls:Wall[]; doors:Opening[]; windows:Opening[];
  furniture:Furniture[]; materials:Record<string,MaterialDef>;
  avatar:{mode:string;modelUrl:string|null;scale:number;yawOffset:number;height:number;
    clips:{idle:string;walk:string};firstPersonVisibility:boolean;shadow:boolean};
}
export const initial=seed as RoomData;
/** The apartment plan was enlarged after the first saved plans were made. */
const PLAN_SCALE=1.25;
function scalePoint(p:number[]):number[] {return [Math.round(p[0]*PLAN_SCALE),Math.round(p[1]*PLAN_SCALE)];}
function wallAxes(w:{start:number[];end:number[];thickness:number}) {
  const dx=w.end[0]-w.start[0],dz=w.end[1]-w.start[1],length=Math.hypot(dx,dz);
  return {x:w.start[0],z:w.start[1],ux:dx/length,uz:dz/length,length};
}
/**
 * v2 plans were laid out on a 12 × 10 m footprint. v3 keeps furniture, doors,
 * windows and wall heights in real-world millimetres but gives the plan 25%
 * more floor space, and applies the resume palette to old saves.
 */
function upgradeV2Plan(d:Record<string,any>) {
  const walls:any[]=Array.isArray(d.walls)?d.walls:[];
  const oldWalls=new Map<string,{start:number[];end:number[];thickness:number}>(
    walls.map(w=>[w.id,{start:[...w.start],end:[...w.end],thickness:w.thickness}]));
  const mounts=new Map<string,{wallId:string;along:number;side:string}>();
  for(const f of (Array.isArray(d.furniture)?d.furniture:[])) {
    if(!f.wallMount) continue;
    const old=oldWalls.get(f.wallMount.wallId); if(!old) continue;
    const a=wallAxes(old);
    mounts.set(f.id,{wallId:f.wallMount.wallId,side:f.wallMount.side,
      along:(f.position[0]-a.x)*a.ux+(f.position[1]-a.z)*a.uz});
  }
  for(const w of walls) {w.start=scalePoint(w.start);w.end=scalePoint(w.end);}
  for(const r of (Array.isArray(d.rooms)?d.rooms:[])) {
    if(Array.isArray(r.polygon)) r.polygon=r.polygon.map(scalePoint);
  }
  for(const o of [...(Array.isArray(d.doors)?d.doors:[]),...(Array.isArray(d.windows)?d.windows:[])]) {
    if(typeof o.offset==='number') o.offset=Math.round(o.offset*PLAN_SCALE);
  }
  for(const f of (Array.isArray(d.furniture)?d.furniture:[])) {
    if(!f.wallMount) {f.position=scalePoint(f.position);continue;}
    const m=mounts.get(f.id); if(!m) {f.position=scalePoint(f.position);continue;}
    const w=walls.find((x:any)=>x.id===m.wallId); if(!w) continue;
    const a=wallAxes(w), sign=m.side==='right'?1:-1;
    const t=w.thickness/2+f.size.d/2;
    f.position=[Math.round(a.x+a.ux*m.along*PLAN_SCALE-a.uz*sign*t),
                Math.round(a.z+a.uz*m.along*PLAN_SCALE+a.ux*sign*t)];
  }
  // Replace the known material definitions while keeping the user's choices of
  // which material is applied to each room and wall.
  for(const id of Object.keys(d.materials ?? {})) {
    if(initial.materials[id]) d.materials[id]=copy(initial.materials[id]);
  }
  // Re-theme furniture colours. Seed pieces keep their per-piece variant colour;
  // user-added pieces take the palette colour of the same furniture type.
  const byId=new Map(initial.furniture.map(f=>[f.id,f]));
  const byType=new Map<string,Furniture>();
  for(const f of initial.furniture) if(!byType.has(f.type)) byType.set(f.type,f);
  for(const f of (Array.isArray(d.furniture)?d.furniture:[])) {
    const target=byId.get(f.id) ?? byType.get(f.type);
    if(target) f.color=target.color;
  }
  d.schemaVersion=3;
}
const copy=<T>(value:T):T=>structuredClone(value);
const finite=(n:unknown):n is number=>typeof n==='number' && Number.isFinite(n);
const pair=(v:unknown):v is number[]=>Array.isArray(v)&&v.length===2&&v.every(finite);
const positive=(v:unknown)=>finite(v)&&v>0;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);

export function migrate(input:unknown):RoomData {
  if(!object(input)) throw new Error('方案必须是 JSON 对象');
  const d=copy(input) as Record<string,any>;
  const version=d.schemaVersion??1;
  if(version!==1&&version!==2&&version!==3) throw new Error('不支持的方案版本 '+String(version));
  if(version===1) {
    d.schemaVersion=2; d.units=d.units??'mm'; d.furniture=d.furniture??[];
    const oldMaterials=object(d.materials)?d.materials:{};
    d.materials=copy(initial.materials);
    for(const [id,value] of Object.entries(oldMaterials)) {
      if(!object(value))continue;
      const base=d.materials[id];
      d.materials[id]={...base,...value};
      if(base && !value.texture) {
        d.materials[id].texture=base.texture;
        d.materials[id].tileSize=copy(base.tileSize);
        if((id==='oak'&&value.color==='#b78354')||(id==='tile'&&value.color==='#c9c5ba'))d.materials[id].color=base.color;
      }
    }
    // Upgrade the original camera cuts and artwork locations when they still match the seed.
    const legacyCuts:Record<string,number>={north:2400,west:750,east:2100,south:650,
      'north-div-a':2100,'north-div-b':2100,'north-hall':1100,'study-hall':1950,
      'dining-foyer':1950,'kitchen-front':2000};
    if(Array.isArray(d.walls)) for(const w of d.walls) {
      const seedWall=initial.walls.find(s=>s.id===w?.id);
      if(seedWall&&legacyCuts[w.id]===w.cutHeight)w.cutHeight=seedWall.cutHeight;
    }
    if(Array.isArray(d.furniture))for(const f of d.furniture) {
      const seedArt=initial.furniture.find(s=>s.id===f?.id);
      if(seedArt&&['F39','F41'].includes(f.id)&&f.wallMount?.wallId==='north-div-a'&&
        Array.isArray(f.position)&&f.position[0]===4623&&f.position[1]===seedArt.position[1]) {
        f.position=copy(seedArt.position);f.rotation=seedArt.rotation;f.wallMount=copy(seedArt.wallMount);
      }
    }
    d.avatar=d.avatar??copy(initial.avatar);
    if(Array.isArray(d.furniture)) for(const f of d.furniture) if(object(f)) f.elevation=f.elevation??0;
  }
  if(version!==3) upgradeV2Plan(d);
  // Add the living room display once to older plans, without overwriting edits.
  if(!d.portfolioTvInstalled){
    const sofa=Array.isArray(d.furniture)&&d.furniture.find((f:any)=>f.id==='F18'&&f.type==='sofa');
    if(sofa && Math.abs(sofa.position[0]-3250)<100 && Math.abs(sofa.position[1]-11750)<100 &&
      !d.furniture.some((f:any)=>f.type==='portfolio-tv'||f.id==='LIVING-TV') &&
      d.rooms?.some((r:any)=>r.id==='living')){
      d.furniture.push({id:'LIVING-TV',roomId:'living',type:'portfolio-tv',position:[3250,8500],
        size:{w:1900,d:430,h:1550},rotation:0,color:'#6d4f35',elevation:0});
    }
    d.portfolioTvInstalled=true;
  }
  if(!d.diningDecorInstalled){
    const table=Array.isArray(d.furniture)&&d.furniture.find((f:any)=>f.id==='F23'&&f.type==='dining-table');
    if(table && Math.abs(table.position[0]-9125)<100 && Math.abs(table.position[1]-10500)<100 &&
      d.rooms?.some((r:any)=>r.id==='dining') && d.walls?.some((w:any)=>w.id==='dining-foyer') &&
      !d.furniture.some((f:any)=>f.id==='DINING-CLOCK'||f.type==='wall-clock')){
      d.furniture.push({id:'DINING-CLOCK',roomId:'dining',type:'wall-clock',position:[11648,9100],
        size:{w:580,d:85,h:620},rotation:90,color:'#704a32',elevation:1300,
        wallMount:{wallId:'dining-foyer',side:'right'}});
    }
    d.diningDecorInstalled=true;
  }
  if(!d.wallDecorInstalled){
    const art=Array.isArray(d.furniture)&&d.furniture.find((f:any)=>f.id==='F44'&&f.type==='wall-art');
    if(art && art.wallMount?.wallId==='kitchen-front' &&
      Math.abs(art.position[0]-13125)<100 && Math.abs(art.position[1]-8078)<100){
      art.position=[13200,8078];art.size={w:510,d:35,h:680};art.elevation=1280;
      if(d.rooms?.some((r:any)=>r.id==='foyer') &&
        !d.furniture.some((f:any)=>f.id==='FOYER-CORNER-SHELF'||f.type==='corner-shelf')){
        d.furniture.push({id:'FOYER-CORNER-SHELF',roomId:'foyer',type:'corner-shelf',
          position:[12280,8430],size:{w:900,d:730,h:1150},rotation:0,color:'#65442f',elevation:1120});
      }
    }
    const clock=Array.isArray(d.furniture)&&d.furniture.find((f:any)=>f.id==='DINING-CLOCK'&&f.type==='wall-clock');
    if(clock && clock.wallMount?.wallId==='dining-foyer' &&
      Math.abs(clock.position[0]-11648)<100 && Math.abs(clock.position[1]-9100)<100){
      clock.position=[10800,12378];clock.rotation=180;clock.wallMount={wallId:'south',side:'left'};
    }
    d.wallDecorInstalled=true;
  }
  return d as RoomData;
}
export function validate(input:unknown):RoomData {
  const d=migrate(input);
  if(d.units!=='mm'||!Array.isArray(d.rooms)||!d.rooms.length||!Array.isArray(d.walls)||
    !Array.isArray(d.doors)||!Array.isArray(d.windows)||!Array.isArray(d.furniture)||!object(d.materials)||!object(d.avatar))
    throw new Error('缺少房间、墙体或方案字段');
  const unique=(list:{id:string}[],name:string)=>{
    if(list.some(v=>!object(v)||typeof v.id!=='string'||!v.id)||new Set(list.map(v=>v.id)).size!==list.length)
      throw new Error(name+' ID 无效或重复');
  };
  unique(d.rooms,'房间'); unique(d.walls,'墙体'); unique(d.furniture,'家具');
  unique([...d.doors,...d.windows],'门窗');
  if(!d.walls.length)throw new Error('缺少墙体');
  const roomIds=new Set(d.rooms.map(r=>r.id)),walls=new Map(d.walls.map(w=>[w.id,w]));
  for(const [id,m] of Object.entries(d.materials)) {
    if(!object(m)||typeof m.color!=='string'||typeof m.name!=='string'||!pair(m.tileSize)||!m.tileSize.every(positive)||
      !finite(m.rotation)|| (m.category!==undefined && typeof m.category!=='string') ||
      (m.texture!==undefined && !['wood_floor','white_plaster_02','rough_linen','terlenka','dirty_carpet','tiled_floor_001'].includes(m.texture)))
      throw new Error('材质无效 '+id);
  }
  for(const r of d.rooms) {
    if(!Array.isArray(r.polygon)||r.polygon.length<3||!r.polygon.every(pair)||!d.materials[r.floorMaterial])
      throw new Error('房间无效 '+r.id);
    if(r.tileSize&&(!pair(r.tileSize)||!r.tileSize.every(positive))) throw new Error('铺装尺寸无效');
  }
  for(const w of d.walls) {
    if(!pair(w.start)||!pair(w.end)||Math.hypot(w.end[0]-w.start[0],w.end[1]-w.start[1])<1||
      !positive(w.thickness)||!positive(w.height)||!positive(w.cutHeight)||w.cutHeight>w.height||!d.materials[w.material])
      throw new Error('墙体无效 '+w.id);
    if(w.tileSize&&(!pair(w.tileSize)||!w.tileSize.every(positive))) throw new Error('墙面尺寸无效');
  }
  for(const o of [...d.doors,...d.windows]) {
    const w=walls.get(o.wallId);
    if(!w||!positive(o.width)||!positive(o.height)||!finite(o.offset)||!finite(o.sill??0))
      throw new Error('门窗无效 '+o.id);
    const len=Math.hypot(w.end[0]-w.start[0],w.end[1]-w.start[1]);
    if(o.offset-o.width/2<0||o.offset+o.width/2>len||(o.sill??0)<0||(o.sill??0)+o.height>w.height)
      throw new Error('门窗越界 '+o.id);
  }
  for(const f of d.furniture) {
    if(!roomIds.has(f.roomId)||!pair(f.position)||!object(f.size)||![f.size.w,f.size.d,f.size.h].every(positive)||
      !finite(f.rotation)||!finite(f.elevation)||f.elevation<0||typeof f.type!=='string'||typeof f.color!=='string'||!/^#[0-9a-f]{6}$/i.test(f.color)||
      (f.wallMount&&(!walls.has(f.wallMount.wallId)||!['left','right'].includes(f.wallMount.side)))) throw new Error('家具无效 '+f.id);
  }
  return d;
}
export class RoomStore {
  data:RoomData;
  private past:RoomData[]=[];
  private future:RoomData[]=[];
  private guest=typeof location!=='undefined' && (location.pathname.endsWith('/account.html') || new URLSearchParams(location.search).has('guest'));
  private key='cozy-room-v1';
  constructor() {
    this.data=validate(copy(initial));
    if(this.guest)return;
    try {
      const raw=localStorage.getItem(this.key);
      if(raw) {
        const saved=validate(JSON.parse(raw));
        // The avatar asset is application configuration, not user plan data.
        // Older saves (made before a model was available) should pick up the seed avatar.
        if(!saved.avatar.modelUrl&&initial.avatar.modelUrl) saved.avatar=structuredClone(initial.avatar);
        this.data=saved;
      }
    } catch { /* Keep seed. */ }
  }
  private save() {if(this.guest)return;try {localStorage.setItem(this.key,JSON.stringify(this.data));} catch { /* Storage unavailable. */ }}
  saveNow() {this.save();}
  // 拉取账户快照不能把登录前的展示模板加入撤销记录。
  loadSnapshot(data:RoomData) {
    this.data=validate(data);
    this.past=[];this.future=[];
  }
  transact(change:(draft:RoomData)=>void) {
    const next=copy(this.data);change(next);validate(next);
    if(JSON.stringify(next)===JSON.stringify(this.data)) return false;
    this.past.push(copy(this.data));if(this.past.length>50)this.past.shift();
    this.data=next;this.future=[];this.save();return true;
  }
  import(raw:string) {
    const next=validate(JSON.parse(raw));
    return this.transact(d=>Object.assign(d,next));
  }
  export() {return JSON.stringify(this.data,null,2);}
  remove(id:string) {return this.transact(d=>{d.furniture=d.furniture.filter(f=>f.id!==id);});}
  undo() {const d=this.past.pop();if(!d)return false;this.future.push(copy(this.data));this.data=d;this.save();return true;}
  redo() {const d=this.future.pop();if(!d)return false;this.past.push(copy(this.data));this.data=d;this.save();return true;}
  get canUndo(){return this.past.length>0;}
  get canRedo(){return this.future.length>0;}
}
