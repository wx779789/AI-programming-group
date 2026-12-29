import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoomData, Wall, Furniture } from '../state/model';
import { metres as m, planPoint } from '../state/units';
import { Materials } from './materials';
import { makeFurniture } from './furniture';
import { wallFrame, wallPieces } from './wallMath';
import { palette } from '../theme';
import { guestRoom, masterRoom } from './bedroomDecor';

export type Mode = 'edit' | 'first' | 'follow';
export type Target = {kind:'furniture'|'room'|'wall'; id:string};
export class RoomScene {
  readonly root=new THREE.Group();
  readonly architecture=new THREE.Group();
  readonly furnishings=new THREE.Group();
  readonly floors=new THREE.Group();
  readonly ceiling=new THREE.Group();
  readonly objects=new Map<string,THREE.Group>();
  readonly wallsForCamera=new THREE.Group();
  private bedroomDecor=new THREE.Group();
  private mats: Materials;
  private selection: THREE.BoxHelper | null=null;
  private scene: THREE.Scene;
  private data: RoomData;
  private mode:Mode='edit';
  private architectureKey='';
  private furnitureKeys=new Map<string,string>();
  constructor(scene: THREE.Scene, data: RoomData) {
    this.scene=scene; this.data=data; this.mats=new Materials(data);
    scene.add(this.root); this.root.add(this.architecture,this.furnishings,this.floors,this.ceiling,this.wallsForCamera,this.bedroomDecor);
    this.buildBedroomDecor();
    this.buildFloor(); this.buildFurniture(); this.setMode('edit');
  }
  private buildBedroomDecor() {
    this.bedroomDecor.clear();
    this.bedroomDecor.add(masterRoom(this.mats), guestRoom(this.mats));
    this.bedroomDecor.traverse(o=>{ if(o instanceof THREE.Mesh) o.raycast=()=>{}; });
  }
  private solid(parent: THREE.Group, x: number,y: number,z: number, sx: number,sy: number,sz: number, material: THREE.Material) {
    const obj=new THREE.Mesh(new THREE.BoxGeometry(m(sx),m(sy),m(sz)),material);
    if(material instanceof THREE.MeshStandardMaterial && material.map) {
      const uv=obj.geometry.getAttribute('uv'),pos=obj.geometry.getAttribute('position'),normal=obj.geometry.getAttribute('normal');
      for(let i=0;i<pos.count;i++) {
        const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i));
        const u=nx>.5?pos.getZ(i):pos.getX(i);
        const v=ny>.5?pos.getZ(i):pos.getY(i);
        uv.setXY(i,u,v);
      }
    }
    obj.position.set(m(x),m(y+sy/2),m(z)); obj.castShadow=true; obj.receiveShadow=true; parent.add(obj); return obj;
  }
  private buildFloor() {
    const base=this.mats.get(palette.woodDeep);
    this.solid(this.root,7500,-175,6250,15200,150,12700,base);
    this.solid(this.root,7500,-220,6250,15220,45,12720,this.mats.get(palette.ink));
    this.buildRoomFloors();
    const ceiling=this.solid(this.ceiling,7500,2700,6250,15000,65,12500,this.mats.surface('plaster'));
    ceiling.castShadow=false;
    const ceilingMat=this.mats.surface('plaster');
    ceiling.material=ceilingMat.clone();
    (ceiling.material as THREE.MeshStandardMaterial).emissive.set('#c29a5c');
    (ceiling.material as THREE.MeshStandardMaterial).emissiveIntensity=.18;
  }
  private buildRoomFloors() {
    this.floors.clear();
    for(const r of this.data.rooms) {
      const shape=new THREE.Shape();
      r.polygon.forEach(([x,z],i)=>i?shape.lineTo(m(x),-m(z)):shape.moveTo(m(x),-m(z)));
      shape.closePath();
      const geo=new THREE.ShapeGeometry(shape);
      const pos=geo.getAttribute('position'), uv=geo.getAttribute('uv');
      const scale=r.tileSize?r.tileSize.map(m):this.mats.scale(r.floorMaterial);
      const [sx,sz]=scale, a=THREE.MathUtils.degToRad(r.textureRotation??0);
      for(let i=0;i<pos.count;i++) {
        const x=pos.getX(i),z=-pos.getY(i);
        uv.setXY(i,(x*Math.cos(a)-z*Math.sin(a))/sx,(x*Math.sin(a)+z*Math.cos(a))/sz);
      }
      geo.rotateX(-Math.PI/2);
      const floor=new THREE.Mesh(geo,this.mats.surface(r.floorMaterial));
      floor.receiveShadow=true; floor.position.y=0; floor.userData.roomId=r.id; this.floors.add(floor);
    }
  }
  footShadow(){
    const pad=new THREE.Mesh(new THREE.PlaneGeometry(.78,.58),this.mats.contact());
    pad.rotation.x=-Math.PI/2;pad.raycast=()=>{};this.root.add(pad);return pad;
  }
  private buildFurniture() {
    const ids=new Set(this.data.furniture.map(f=>f.id));
    for(const [id,obj] of this.objects) if(!ids.has(id)) {
      this.furnishings.remove(obj);this.objects.delete(id);this.furnitureKeys.delete(id);
    }
    for(const f of this.data.furniture) {
      const key=JSON.stringify(f);
      if(this.furnitureKeys.get(f.id)===key) continue;
      const old=this.objects.get(f.id);if(old)this.furnishings.remove(old);
      const obj=makeFurniture(f,this.mats);
      this.objects.set(f.id,obj);this.furnitureKeys.set(f.id,key);this.furnishings.add(obj);
    }
    // Project the contact patches onto rugs as well as bare floors.
    const rugs=this.data.furniture.filter(f=>f.type==='rug')
    for(const object of this.objects.values()){
      const ao=object.getObjectByName('footprint')
      if(!ao)continue
      ao.position.y=0
      for(const rug of rugs){
        const local=this.objects.get(rug.id)!.worldToLocal(object.position.clone())
        if(Math.abs(local.x)<m(rug.size.w/2)&&Math.abs(local.z)<m(rug.size.d/2))
          ao.position.y=Math.max(ao.position.y,m(rug.size.h)-local.y)
      }
    }
    // Keep wardrobes visible even if a cutaway hid a preceding instance.
    for(const f of this.data.furniture)if(f.type==='wardrobe'){
     const obj=this.objects.get(f.id);if(obj)obj.visible=true;
    }
  }
  sync(data:RoomData) {
    const key=JSON.stringify([data.rooms,data.walls,data.doors,data.windows,data.materials]);
    const materialChanged=JSON.stringify(data.materials)!==JSON.stringify(this.data.materials);
    this.data=data;
    if(materialChanged) {this.mats.update(data);this.furnitureKeys.clear();}
    if(key!==this.architectureKey) {
      this.architectureKey=key;this.buildRoomFloors();this.setMode(this.mode);
    }
    this.buildFurniture();
  }
  preview(f:Furniture) {
    const obj=this.objects.get(f.id);
    if(obj) {obj.position.set(m(f.position[0]),m(f.elevation),m(f.position[1]));obj.rotation.y=-THREE.MathUtils.degToRad(f.rotation);this.selection?.update();}
  }
  setMode(mode: Mode) {
    this.mode=mode;
    for(const layer of [this.architecture,this.wallsForCamera])layer.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()})
    this.architecture.clear(); this.wallsForCamera.clear();
    this.ceiling.visible=mode!=='edit';
    for(const w of this.data.walls){
      this.buildWall(w,mode);
      // The editor cuts the walls down for visibility. Retain the full upper
      // masonry in the sun pass so changing modes cannot move window light.
      if(mode==='edit'&&w.kind!=='railing'&&w.height>w.cutHeight){
        const wall=this.architecture.children.at(-1)!;
        const group=new THREE.Group();wall.add(group);
        for(const p of wallPieces(w,[...this.data.doors,...this.data.windows],w.height)){
          const y=Math.max(p.bottom,w.cutHeight);
          if(p.top>y)this.solid(group,(p.lo+p.hi)/2,y,0,p.hi-p.lo,p.top-y,w.thickness,this.mats.get('#ecd8b6')).layers.set(2);
        }
      }
    }
  }
  private batchWall(group:THREE.Group) {
    const batches=new Map<string,{material:THREE.Material;cast:boolean;meshes:THREE.Mesh[]}>();
    for(const child of group.children) {
      if(!(child instanceof THREE.Mesh)||Array.isArray(child.material))continue;
      const key=child.material.uuid+'|'+child.castShadow;
      const b=batches.get(key)??{material:child.material,cast:child.castShadow,meshes:[] as THREE.Mesh[]};
      b.meshes.push(child);batches.set(key,b);
    }
    for(const b of batches.values()) {
      if(b.meshes.length<2)continue;
      const geos=b.meshes.map(o=>{o.updateMatrix();const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();return g.applyMatrix4(o.matrix);});
      const merged=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());
      if(!merged)continue;
      b.meshes.forEach(o=>{group.remove(o);o.geometry.dispose();});
      const mesh=new THREE.Mesh(merged,b.material);mesh.castShadow=b.cast;mesh.receiveShadow=true;group.add(mesh);
    }
  }
  private buildWall(w: Wall, mode: Mode) {
    const {x,z,ux,uz,length}=wallFrame(w);
    const height=w.kind==='railing'?w.height:(mode==='edit'?w.cutHeight:w.height);
    const group=new THREE.Group(); group.position.copy(planPoint([x,z]));
    group.rotation.y=-Math.atan2(uz,ux); group.userData.wallId=w.id; this.architecture.add(group);
    const plaster=this.mats.surface(w.material);
    const dark=this.mats.get(w.railColor ?? palette.ink,.48,.35);
    const trim=this.mats.get('#ecd8b6');
    if(w.kind==='railing') {
      const base=w.baseHeight ?? 600;
      this.solid(group,length/2,0,0,length,base,w.thickness,plaster);
      this.solid(group,length/2,base,0,length,35,w.thickness+12,trim);
      this.solid(group,length/2,height-35,0,length,35,48,dark);
      this.solid(group,length/2,base+110,0,length,22,25,dark);
      const count=Math.ceil(length/170);
      for(let i=0;i<=count;i++) this.solid(group,length*i/count,base,0,24,height-base,24,dark);
      this.batchWall(group);this.cameraWall(w,height);
      return;
    }
    // Reserve the casing in the visible plaster only. Coplanar jamb/reveal
    // faces flicker at grazing angles. Collision keeps the clear opening.
    const trimWidth=32;
    const doors=this.data.doors.filter(o=>o.wallId===w.id);
    const openings=[
      ...doors.map(o=>({...o,width:o.width+2*trimWidth,height:o.height+trimWidth})),
      ...this.data.windows
    ];
    for(const p of wallPieces(w,openings,height)) {
      const piece=this.solid(group,(p.lo+p.hi)/2,p.bottom,0,p.hi-p.lo,p.top-p.bottom,w.thickness,plaster);
      const tile=w.tileSize??this.data.materials[w.material].tileSize;
      if(plaster.map) {
        const uv=piece.geometry.getAttribute('uv'),a=THREE.MathUtils.degToRad(w.textureRotation??0);
        for(let i=0;i<uv.count;i++) {
          const u=uv.getX(i),v=uv.getY(i);
          uv.setXY(i,(u*Math.cos(a)-v*Math.sin(a))/m(tile[0]),(u*Math.sin(a)+v*Math.cos(a))/m(tile[1]));
        }
      }
      if(p.bottom===0 && p.top>100) {
        for(const side of [-1,1])
          this.solid(group,(p.lo+p.hi)/2,28,side*(w.thickness/2+7),p.hi-p.lo,65,14,trim);
      }
    }
    for(const o of doors) {
      const jambHeight=Math.min(height,o.height);
      for(const side of [-1,1])
        this.solid(group,o.offset+side*(o.width+trimWidth)/2,0,0,trimWidth,jambHeight,w.thickness+18,trim);
      const capHeight=Math.min(trimWidth,height-o.height);
      if(capHeight>0)
        this.solid(group,o.offset,o.height,0,o.width+2*trimWidth,capHeight,w.thickness+18,trim);
    }
    // Thin window frames stay within the visible wall height.
    const glass=new THREE.MeshPhysicalMaterial({color:'#e2d2b3',transparent:true,opacity:.12,
      roughness:.12,metalness:.12,side:THREE.DoubleSide,depthWrite:false});
    for(const o of this.data.windows.filter(o=>o.wallId===w.id)) {
      const bottom=o.sill ?? 0, top=Math.min(bottom+o.height,height);
      if(top<=bottom) continue;
      const frame=this.mats.get('#8a6b45',.55,.08), hh=top-bottom;
      this.solid(group,o.offset,bottom-24,0,o.width+58,24,w.thickness+70,this.mats.wood('#a98460'));
      if(o.id.startsWith('w-bed-')&&w.id==='north'){
        const fabric=this.mats.fabric('#eacfa7')
        this.solid(group,o.offset,top+32,w.thickness/2+96,o.width+350,18,18,this.mats.metal('#977555'))
        for(const side of [-1,1]){
          const cloth=new THREE.PlaneGeometry(.34,m(hh+150),48,10)
          const p=cloth.attributes.position
          for(let i=0;i<p.count;i++){
            const x=p.getX(i),t=cloth.attributes.uv.getY(i)
            p.setXYZ(i,x*(1.12-.22*t),p.getY(i)+.009*Math.cos(x*74)*(1-t),.039*Math.cos(x*72+.54*t))
          }
          cloth.computeVertexNormals()
          const panel=new THREE.Mesh(cloth,fabric)
          panel.position.set(m(o.offset+side*(o.width/2-36)),m(top-hh/2-43),m(w.thickness/2+96))
          panel.receiveShadow=panel.castShadow=true;group.add(panel)
        }
      }
      const pane=this.solid(group,o.offset,bottom,0,o.width,hh,10,glass);
      pane.castShadow=false;
      if(o.id==='w-bath-a'){
        // Light oak valance and white horizontal Venetian blinds above the soaking tub.
        const blindZ=w.thickness/2+70, slat=this.mats.get('#fbf8f1',.92)
        const diffuser=new THREE.Mesh(new THREE.PlaneGeometry(m(o.width-12),m(hh-12)),
          new THREE.MeshBasicMaterial({color:'#fffdf6',transparent:true,opacity:.78,side:THREE.DoubleSide,depthWrite:false}))
        diffuser.position.set(m(o.offset),m(bottom+hh/2),m(36));diffuser.castShadow=false;group.add(diffuser)
        this.solid(group,o.offset,top+10,blindZ,o.width+90,26,44,this.mats.wood('#d4b18a'))
        for(let i=0;i<22;i++){
          const y=bottom+24+(hh-48)*i/21
          const piece=this.solid(group,o.offset,y,blindZ,o.width-8,8,42,slat)
          piece.rotation.x=.10
        }
        for(const dx of [-o.width*.34,o.width*.34])
          this.solid(group,o.offset+dx,bottom,blindZ-24,3,hh,3,slat)
      }
      for(const xx of [o.offset-o.width/2+20,o.offset,o.offset+o.width/2-20])
        this.solid(group,xx,bottom,0,35,hh,55,frame);
      for(const yy of [bottom,top-35]) this.solid(group,o.offset,yy,0,o.width,35,65,frame);
    }
    this.batchWall(group);this.cameraWall(w,height);
  }
  private cameraWall(w: Wall,height: number) {
    // Invisible collision meshes for the follow camera, using the same openings.
    const {x,z,ux,uz}=wallFrame(w);
    const g=new THREE.Group(); g.position.copy(planPoint([x,z])); g.rotation.y=-Math.atan2(uz,ux);
    this.wallsForCamera.add(g);
    const invisible=new THREE.MeshBasicMaterial({visible:false});
    for(const p of wallPieces(w,[...this.data.doors,...this.data.windows],height)) {
      const box=this.solid(g,(p.lo+p.hi)/2,p.bottom,0,p.hi-p.lo,p.top-p.bottom,w.thickness,invisible);
      box.castShadow=false;
    }
  }
  dispose(){
    this.select(null);this.mats.dispose()
  }
  select(id: string | null) {
    if(this.selection) { this.scene.remove(this.selection); this.selection.dispose(); this.selection=null; }
    const obj=id?this.objects.get(id):null;
    if(obj) {
      this.selection=new THREE.BoxHelper(obj,0xb98543);
      this.scene.add(this.selection);
    }
  }
  pickTarget(ray:THREE.Raycaster):Target|null {
    const hits=ray.intersectObjects([this.furnishings,this.architecture,this.floors],true);
    for(const hit of hits) {
      let obj:THREE.Object3D|null=hit.object;
      while(obj) {
        if(obj.userData.furnitureId) return {kind:'furniture',id:obj.userData.furnitureId};
        if(obj.userData.wallId) return {kind:'wall',id:obj.userData.wallId};
        if(obj.userData.roomId) return {kind:'room',id:obj.userData.roomId};
        obj=obj.parent;
      }
    }
    return null;
  }
  selectTarget(target:Target|null) {
    this.select(null);
    if(!target)return;
    if(target.kind==='furniture') {this.select(target.id);return;}
    const root=target.kind==='wall'?this.architecture:this.floors;
    const key=target.kind==='wall'?'wallId':'roomId';
    let found:THREE.Object3D|undefined;
    root.traverse(o=>{if(o.userData[key]===target.id)found=o;});
    if(found) {this.selection=new THREE.BoxHelper(found,0xb98543);this.scene.add(this.selection);}
  }
}
