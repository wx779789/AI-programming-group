import {audio} from '../audio/mixer'
import {distanceToFurniture,pulledChair} from './scene/interactions';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomStore,type RoomData,type Furniture } from './state/model';
import { metres as m,millimetres as mm } from './state/units';
import { RoomScene,type Mode,type Target } from './scene/roomScene';
import { Walker } from './scene/walker';

import { EditorUi } from './ui/editorUi';
import { catalog } from './editor/catalog';
import { moveTo,mountNear,placeNear,roomAt,validPlacement } from './editor/placement';
import { palette } from './theme';
import { Garden } from './scene/garden';
import { WeatherScene } from './weather/scene';
import { WeatherRuntime } from './weather/runtime';
import { WeatherWidget } from './ui/weatherWidget';
import { findInteraction,sitPose,diningTableFor,type InteractionCandidate } from './scene/interactions';
import { FurnitureRuntime } from './scene/furnitureRuntime';
import './style.css';
import './fusion.css';
type ActiveInteraction =
 | {type:'sit';furniture:Furniture;seat:ReturnType<typeof sitPose>;returnTo:{x:number;z:number;yaw:number;pitch:number}}
 | {type:'sleep';furniture:Furniture};

export function studio(renderer:THREE.WebGLRenderer){
document.querySelectorAll('#app').forEach(el=>el.remove())
const app=document.createElement('div');app.id='app';document.body.append(app)
let enabled=false

const preferences={avatar:'f2516649',speed:1,brightness:1,distance:2.97}
const archive:{save?:()=>Promise<boolean>;download?:()=>void;importPlan?:(raw:string)=>void}={}
const store=new RoomStore(),scene=new THREE.Scene();
scene.background=new THREE.Color(palette.backdrop);
function dataBounds() {
 const xs:number[]=[],zs:number[]=[];
 for(const w of store.data.walls) for(const p of [w.start,w.end]) {xs.push(p[0]);zs.push(p[1]);}
 for(const r of store.data.rooms) for(const p of r.polygon) {xs.push(p[0]);zs.push(p[1]);}
 return {minX:Math.min(...xs)-100,maxX:Math.max(...xs)+100,minZ:Math.min(...zs)-100,maxZ:Math.max(...zs)+100};
}
const planBounds=dataBounds(),roomCenter=new THREE.Vector3(m((planBounds.minX+planBounds.maxX)/2),0,m((planBounds.minZ+planBounds.maxZ)/2));
const camera=new THREE.PerspectiveCamera(30,1,.05,180);
const hemi=new THREE.HemisphereLight('#f8e6c8','#7a6043',2.0);
scene.add(hemi);
const sun=new THREE.DirectionalLight('#ffd39a',1.8);
sun.position.copy(roomCenter).add(new THREE.Vector3(-15,17,-13));sun.target.position.copy(roomCenter);scene.add(sun,sun.target);
sun.castShadow=true;sun.shadow.mapSize.set(innerWidth<=760?1536:3072,innerWidth<=760?1536:3072);
// The sun shadow covers the whole apartment and garden. Keep it cached and only
// refresh it when the plan, mode or interaction changes instead of every frame.
sun.shadow.camera.layers.set(2);sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;
const shadowExtent=Math.max(planBounds.maxX-planBounds.minX,planBounds.maxZ-planBounds.minZ)/2+7;
Object.assign(sun.shadow.camera,{left:-shadowExtent,right:shadowExtent,top:shadowExtent,bottom:-shadowExtent,near:1,far:75});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00009;sun.shadow.normalBias=.009;sun.shadow.radius=2;
const garden=new Garden(scene,store.data);
const weatherScene=new WeatherScene(scene,sun,hemi,garden);
const room=new RoomScene(scene,store.data),walker=new Walker(store.data);
walker.setBounds(garden.bounds);
walker.setObstacles(garden.obstacles);
let mode:Mode='edit',target:Target|null=null,interaction:ActiveInteraction|null=null,nearby:InteractionCandidate|null=null;
const guest=(location.pathname.endsWith('/account.html') || new URLSearchParams(location.search).has('guest'));
const EDIT_LOCK_KEY='cozy-room-edit-lock';
let editUnlocked=true;
if(!guest)try {editUnlocked=localStorage.getItem(EDIT_LOCK_KEY)!=='1';} catch { /* Storage unavailable. */ }
const ui=new EditorUi(app,store.data,{action,field}, renderer);
const furnitureRuntime=new FurnitureRuntime(room,()=>store.data,text=>ui.message(text),()=>interaction?.type==='sit',()=>interaction?.type==='sit'?interaction.furniture:null);
const viewport=document.querySelector<HTMLElement>('#viewport')!;
let weatherRuntime:WeatherRuntime;
const weatherWidget=new WeatherWidget(viewport,()=>weatherRuntime?.retry());
weatherRuntime=new WeatherRuntime(state=>{
 weatherWidget.update(state);
 if(state.data) weatherScene.applyWeather(state.data);
 else if(state.phase==='error') weatherScene.applyFallback();
 sun.shadow.needsUpdate=true;
});
// 游客演示不读取设备位置，也不发起 IP 定位。
if(!guest)weatherRuntime.start();
const orbit=new OrbitControls(camera,renderer.domElement);
orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.maxPolarAngle=Math.PI*.48;orbit.minDistance=3;orbit.maxDistance=55;
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),floorPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function referenceCamera() {
 camera.fov=30;camera.updateProjectionMatrix();
 const bounds=dataBounds(),dir=new THREE.Vector3(-.20,1.4,1.12).normalize(),points:THREE.Vector3[]=[];
 for(const x of [bounds.minX,bounds.maxX])for(const z of [bounds.minZ,bounds.maxZ])points.push(new THREE.Vector3(m(x),0,m(z)));
 for(const w of store.data.walls)for(const p of [w.start,w.end])points.push(new THREE.Vector3(m(p[0]),m(w.cutHeight),m(p[1])));
 const centre=new THREE.Vector3(m((bounds.minX+bounds.maxX)/2),.8,m((bounds.minZ+bounds.maxZ)/2));
 function fit(distance:number) {
  const t=centre.clone();
  for(let k=0;k<4;k++) {
   camera.position.copy(t).addScaledVector(dir,distance);camera.lookAt(t);camera.updateMatrixWorld();
   const p=points.map(v=>v.clone().project(camera)),right=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0),
    up=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,1);
   const half=distance*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
   t.addScaledVector(right,(Math.min(...p.map(v=>v.x))+Math.max(...p.map(v=>v.x)))*.5*half*camera.aspect);
   t.addScaledVector(up,(Math.min(...p.map(v=>v.y))+Math.max(...p.map(v=>v.y)))*.5*half);
  }
  camera.position.copy(t).addScaledVector(dir,distance);camera.lookAt(t);camera.updateMatrixWorld();
  return {t,fits:points.every(v=>{const p=v.clone().project(camera);return Math.abs(p.x)<.96&&Math.abs(p.y)<.94;})};
 }
 let lo=6,hi=70;
 for(let i=0;i<18;i++){const mid=(lo+hi)/2;if(fit(mid).fits)hi=mid;else lo=mid;}
 orbit.target.copy(fit(hi).t);orbit.update();
}
function resize() {
 const w=innerWidth,h=innerHeight;if(!w||!h)return;
 camera.aspect=w/h;camera.updateProjectionMatrix();if(mode==='edit')referenceCamera();
}
function refresh() {
 if(target) {
  const list=target.kind==='furniture'?store.data.furniture:target.kind==='wall'?store.data.walls:store.data.rooms;
  if(!list.some(x=>x.id===target!.id))target=null;
 }
 room.selectTarget(target);ui.update(store.data,target,mode,store.canUndo,store.canRedo,editUnlocked);
}
function select(t:Target|null) {target=t;refresh();}
function sync() {
 room.sync(store.data);walker.sync(store.data);sun.shadow.needsUpdate=true;refresh();
}
function change(fn:()=>boolean) {
 try {if(fn()){sync();return true;}}catch(e){ui.message(e instanceof Error?e.message:'修改失败');}
 return false;
}
function restoreSpace(){
 for(let radius=100;radius<=15000;radius+=100){
  for(let i=0;i<24;i++){
   const x=walker.x+radius*Math.cos(i*Math.PI/12), z=walker.z+radius*Math.sin(i*Math.PI/12)
   if(roomAt(store.data,[x,z])&&!walker.blocked(x,z)){walker.x=x;walker.z=z;return}
  }
 }
}
function setMode(next:Mode) {
 if(mode===next)return;
 endDrag(true);
 furnitureRuntime.cancelTimed();cancelAutoEat();
 const editingChanged=mode==='edit'||next==='edit';
 if(editingChanged){
  if(interaction)endInteraction();
  if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();
  if(next!=='edit' && walker.blocked(walker.x,walker.z))restoreSpace();
  room.setMode(next);sun.shadow.needsUpdate=true;
  ui.setInteractPrompt(null);ui.setSleeping(false);
 }
 walker.clear();mode=next;target=null;
 orbit.enabled=enabled&&mode==='edit';
 if(mode==='edit')referenceCamera();
 refresh();
}
function startSleep(candidate:InteractionCandidate) {
 if(furnitureRuntime.held()){ui.message('请先放下手里的物品再睡觉');return;}
 const bed=candidate.furniture, a=bed.rotation*Math.PI/180;
 const x=(walker.x-bed.position[0])*Math.cos(a)+(walker.z-bed.position[1])*Math.sin(a);
 const z=(walker.z-bed.position[1])*Math.cos(a)-(walker.x-bed.position[0])*Math.sin(a);
 if(Math.abs(x)<bed.size.w/2||Math.abs(z)>bed.size.d*.41){ui.message('请走到床的长边再坐下');return;}
 interaction={type:'sleep',furniture:candidate.furniture};nearby=null;walker.clear();sun.shadow.needsUpdate=true;
 ui.setSleeping(true);ui.setInteractPrompt(null);
}
let pendingEat:Furniture|null=null;
function cancelAutoEat(){pendingEat=null;}
/** Called by the cinema loop once the sitting animation has fully settled. */
function consumeAutoEat():boolean {
 const table=pendingEat;pendingEat=null;
 if(!table||interaction?.type!=='sit'||furnitureRuntime.isBusy()||furnitureRuntime.held())return false;
 furnitureRuntime.perform({action:'eat',furniture:table,label:'吃饭'});
 sun.shadow.needsUpdate=true;refreshNearby();
 return true;
}
function startSit(candidate:InteractionCandidate) {
 if(candidate.action!=='sit'||candidate.seatTop===undefined) return;
 const chair=candidate.furniture;
 if(chair.type==='chair'&&!validPlacement(store.data,pulledChair(chair))){
  ui.message('椅背后空间不足，请先把椅子向前挪一点');return;
 }
 if(chair.type==='chair'&&store.data.furniture.some(table=>table.type==='dining-table'&&distanceToFurniture(chair.position[0],chair.position[1],table)<290)){
  ui.message('请先将椅子向外移一点，给腿留出空间');return;
 }
 const seat=sitPose(candidate.furniture,candidate.seatTop),returnTo={x:walker.x,z:walker.z,yaw:walker.yaw,pitch:walker.pitch};
 walker.clear();
 interaction={type:'sit',furniture:candidate.furniture,seat,returnTo};nearby=null;sun.shadow.needsUpdate=true;
 ui.setSleeping(false);ui.setInteractPrompt('起身');
 // 落座动画完成后自动开饭（由 cinema 的 amount 驱动，不按墙钟时间抢跑）。
 const table=diningTableFor(store.data,candidate.furniture);
 pendingEat=table&&!furnitureRuntime.held()?table:null;
}
function endInteraction() {
 cancelAutoEat();
 if(!interaction) {ui.setSleeping(false);return;}
 const current=interaction;interaction=null;nearby=null;
 if(current.type==='sit') {walker.x=current.returnTo.x;walker.z=current.returnTo.z;walker.face(current.returnTo.yaw);walker.pitch=current.returnTo.pitch;}
 if(current.type==='sleep') ui.setSleeping(false);
 walker.clear();sun.shadow.needsUpdate=true;ui.setInteractPrompt(null);
}
function refreshNearby() {
 if(mode==='edit') {ui.setInteractPrompt(null);return;}
 if(furnitureRuntime.isBusy()) {nearby=null;ui.setInteractPrompt(furnitureRuntime.busyLabel(),false);return;}
 if(interaction?.type==='sit') {
  const table=diningTableFor(store.data,interaction.furniture);
  if(table){
   nearby={action:'eat',furniture:table,label:'吃饭'};
   ui.setInteractPrompt(furnitureRuntime.label(nearby)+(furnitureRuntime.held()?'':' · F 喝可乐')+' · 空格起身');
  }else{
   nearby=null;ui.setInteractPrompt('起身');
  }
  return;
 }
 if(interaction?.type==='sleep') {ui.setInteractPrompt(null);return;}
 nearby=findInteraction(store.data,walker.x,walker.z);
 ui.setInteractPrompt(nearby?furnitureRuntime.label(nearby):null);
}
function setEditing(next:boolean) {
 if(editUnlocked===next) {if(next&&mode!=='edit')setMode('edit');refresh();return;}
 editUnlocked=next;
 if(!guest)try {if(editUnlocked)localStorage.removeItem(EDIT_LOCK_KEY);else localStorage.setItem(EDIT_LOCK_KEY,'1');} catch { /* Storage unavailable. */ }
 if(editUnlocked) {if(mode!=='edit')setMode('edit');target=null;}
 else target=null;
 refresh();
}
function id() {return 'F-'+crypto.randomUUID();}
function add(type:string,origin?:[number,number]) {
 const item=catalog.find(c=>c.type===type);if(!item)return;
 const r=target?.kind==='room'?store.data.rooms.find(r=>r.id===target!.id):store.data.rooms.find(r=>r.id==='living');
 const center=r?r.polygon.reduce((a,p)=>[a[0]+p[0]/r.polygon.length,a[1]+p[1]/r.polygon.length],[0,0]):[6000,5000];
 const p=origin??center as [number,number];
 const f:Furniture={id:id(),type:item.type,roomId:r?.id??'living',position:p,size:{...item.size},color:item.color,rotation:0,elevation:type==='wall-art'||type==='wall-clock'?1300:0};
 const placed=(type==='wall-art'||type==='wall-clock')?mountNear(store.data,f,p):placeNear(store.data,f,p);
 if(!placed){ui.message('附近没有足够空间');return;}
 if(change(()=>store.transact(d=>d.furniture.push(placed)))) {select({kind:'furniture',id:placed.id});ui.message('已添加家具');}
}
function action(a:string,arg:string) {
 if(a.startsWith('mode-')){setMode(a.slice(5) as Mode);return;}
 if(a==='edit-plan'){setEditing(true);ui.message('编辑模式：可以增删、移动家具');return;}
 if(a==='save-plan'&&archive.save){
  void archive.save().then(ok=>{if(ok){audio.ui('success');ui.message('已保存到我的账户')}})
  return
 }
 if(a==='export'&&archive.download){archive.download();return}
 if(a==='import-data'&&archive.importPlan){archive.importPlan(arg);return}
 if(a==='save-plan'){if(guest){ui.message('当前布置仅本次有效，可在方案中导出 JSON');return;}if(!editUnlocked){ui.message('家具已锁定，点击编辑后可继续修改');return;}store.saveNow();audio.ui('success');setEditing(false);ui.message('已保存，家具位置已锁定');return;}
 if(!editUnlocked&&['undo','redo','add','materials','import','import-data','apply-material','delete','duplicate','rotate'].includes(a)){ui.message('家具已锁定，点击「编辑」后可继续修改');return;}
 if(a==='reset'){referenceCamera();return;}
 if(a==='undo'){change(()=>store.undo());return;}
 if(a==='redo'){change(()=>store.redo());return;}
 if(a==='deselect'){select(null);return;}
 if(a==='add'){add(arg);return;}
 if(a==='materials'){ui.openMaterials();return;}
 if(a==='export'){
  const url=URL.createObjectURL(new Blob([store.export()],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='room-plan.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
 }
 if(a==='import'){ui.openImport();return;}
 if(a==='import-data'){if(change(()=>store.import(arg))){select(null);ui.message('方案已导入');}return;}
 if(a==='tint'&&editUnlocked&&target&&/^#[0-9a-f]{6}$/i.test(arg)){
  const t=target
  change(()=>store.transact(d=>{
   if(t.kind==='furniture')d.furniture.find(f=>f.id===t.id)!.color=arg
   else{
    const key=t.kind==='room'?d.rooms.find(r=>r.id===t.id)!.floorMaterial:d.walls.find(w=>w.id===t.id)!.material
    d.materials[key].color=arg
   }
  }))
  return
 }
 if(a==='apply-material') {
  if(!target||target.kind==='furniture'){ui.message('请先选择房间地面或墙面');return;}
  const def=store.data.materials[arg];if(!def||def.surface!==(target.kind==='room'?'floor':'wall'))return;
  const t=target;
  if(change(()=>store.transact(d=>{
   if(t.kind==='room'){const r=d.rooms.find(r=>r.id===t.id)!;r.floorMaterial=arg;delete r.tileSize;delete r.textureRotation;}
   else {const w=d.walls.find(w=>w.id===t.id)!;w.material=arg;delete w.tileSize;delete w.textureRotation;}
  })))ui.message('材质已应用');
  return;
 }
 if(!target||target.kind!=='furniture')return;
 const f=store.data.furniture.find(f=>f.id===target!.id);if(!f)return;
 if(a==='delete'){change(()=>store.remove(f.id));return;}
 if(a==='duplicate') {
  const clone=structuredClone(f);clone.id=id();
  const p:[number,number]=[f.position[0]+300,f.position[1]+300];
  const placed=f.wallMount?mountNear(store.data,clone,p):placeNear(store.data,clone,p);
  if(!placed){ui.message('附近没有足够空间');return;}
  if(change(()=>store.transact(d=>d.furniture.push(placed)))) select({kind:'furniture',id:placed.id});
 }
 if(a==='rotate')field('rotation',(f.rotation+90)%360);
}
function field(name:string,value:number) {
 if(!editUnlocked||!target||!Number.isFinite(value))return;
 const t=target;
 if(t.kind==='furniture') {
  const f=store.data.furniture.find(f=>f.id===t.id);if(!f)return;
  let n=structuredClone(f);
  if(name==='w'||name==='d'||name==='h')n.size[name]=Math.round(value);
  else if(name==='rotation') {
   if(f.wallMount){ui.message('墙挂物朝向由墙面决定');refresh();return;}
   n.rotation=((Math.round(value)%360)+360)%360;
  } else if(name==='x'||name==='z')n.position[name==='x'?0:1]=Math.round(value);
  else if(name==='elevation')n.elevation=Math.round(value);
  else return;
  if(n.wallMount) {
   const mounted=moveTo(store.data,n,n.position as [number,number]);if(!mounted){ui.message('墙挂位置无效');refresh();return;}n=mounted;
  } else {
   const r=roomAt(store.data,n.position as [number,number]);if(r)n.roomId=r.id;
  }
  if(!validPlacement(store.data,n)){ui.message('尺寸或位置与墙体、家具冲突');refresh();return;}
  change(()=>store.transact(d=>{d.furniture=d.furniture.map(o=>o.id===n.id?n:o);}));
 } else {
  const obj=t.kind==='room'?store.data.rooms.find(r=>r.id===t.id):store.data.walls.find(w=>w.id===t.id);
  if(!obj)return;
  const matId='floorMaterial' in obj?obj.floorMaterial:obj.material;
  const size=[...(obj.tileSize??store.data.materials[matId].tileSize)];
  if(name==='tile-x'||name==='tile-y'){if(value<20||value>10000){refresh();return;}size[name==='tile-x'?0:1]=value;}
  change(()=>store.transact(d=>{
   const o=t.kind==='room'?d.rooms.find(r=>r.id===t.id)!:d.walls.find(w=>w.id===t.id)!;
   if(name==='texture-rotation')o.textureRotation=((value%360)+360)%360;else o.tileSize=size;
  }));
 }
}
function setRay(x:number,y:number) {
 const r=renderer.domElement.getBoundingClientRect();
 pointer.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);
}
function floorAt(x:number,y:number):[number,number]|null {
 setRay(x,y);const p=ray.ray.intersectPlane(floorPlane,new THREE.Vector3());
 return p?[mm(p.x),mm(p.z)]:null;
}
type Drag={id:string;startX:number;startY:number;offset:[number,number];next:Furniture;changed:boolean};
let dragging:Drag|null=null,down:[number,number]|null=null;
const controller=new AbortController(),signal=controller.signal
const canvas=renderer.domElement
const locked=()=>document.pointerLockElement===canvas
let requesting=false
function release(){
 walker.clear()
 if(locked())document.exitPointerLock()
}
async function capture(){
 if(requesting||document.pointerLockElement||!canvas.requestPointerLock)return
 requesting=true
 try{
  await canvas.requestPointerLock()
  if(!enabled||mode==='edit')release()
 }catch{
  // 浏览器刚刚响应 Esc 时可能暂时拒绝再次捕获。等待下一次用户点击。
  ui.syncPointer()
 }finally{requesting=false}
}
function endDrag(cancel=false) {
 if(!dragging)return;
 const d=dragging;dragging=null;down=null;
 orbit.enabled=enabled&&mode==='edit';
 if(cancel) {
  const f=store.data.furniture.find(f=>f.id===d.id);
  if(f){room.preview(f);sun.shadow.needsUpdate=true;}
 } else if(d.changed) {
  change(()=>store.transact(s=>{s.furniture=s.furniture.map(f=>f.id===d.id?d.next:f);}));
 }
}
// Capture phase so OrbitControls (bubble phase) never starts a camera rotation
// when the pointer goes down on a piece of furniture in the decorating view.
renderer.domElement.addEventListener('pointerdown',e=>{
 if(!enabled||mode!=='edit'||!editUnlocked||e.button!==0)return;
 down=[e.clientX,e.clientY];setRay(e.clientX,e.clientY);
 const hit=room.pickTarget(ray);
 if(hit?.kind==='furniture') {
  const f=store.data.furniture.find(f=>f.id===hit.id),p=floorAt(e.clientX,e.clientY);
  if(f&&p) {
   select(hit);dragging={id:f.id,startX:e.clientX,startY:e.clientY,offset:[f.position[0]-p[0],f.position[1]-p[1]],next:structuredClone(f),changed:false};
   orbit.enabled=false;
   renderer.domElement.setPointerCapture(e.pointerId);
   e.stopImmediatePropagation();e.preventDefault();
  }
 }
},{signal,capture:true});
renderer.domElement.addEventListener('pointerdown',e=>{
 if(!enabled||mode==='edit'||e.button!==0)return;
 if(e.isPrimary && e.pointerType==='mouse')void capture()
},{signal});
renderer.domElement.addEventListener('wheel',e=>{
 if(dragging){e.stopImmediatePropagation();e.preventDefault();}
},{signal,capture:true,passive:false});
window.addEventListener('pointermove',e=>{
 if(!enabled)return;
 if((mode==='first'||mode==='follow')&&document.pointerLockElement===renderer.domElement){walker.look(e.movementX,e.movementY);return;}
 if(!dragging||mode!=='edit')return;
 if(Math.hypot(e.clientX-dragging.startX,e.clientY-dragging.startY)<4&&!dragging.changed)return;
 const p=floorAt(e.clientX,e.clientY),f=store.data.furniture.find(f=>f.id===dragging!.id);
 if(!p||!f)return;
 const next=moveTo(store.data,f,[p[0]+dragging.offset[0],p[1]+dragging.offset[1]]);
 if(next){dragging.next=next;dragging.changed=true;room.preview(next);sun.shadow.needsUpdate=true;}
},{signal});
window.addEventListener('pointerup',e=>{
 if(dragging) {endDrag();return;}
 if(mode==='edit'&&editUnlocked&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5) {
  setRay(e.clientX,e.clientY);select(room.pickTarget(ray));
 }
 down=null;
},{signal});
window.addEventListener('pointercancel',()=>{endDrag(true);down=null;},{signal});
renderer.domElement.addEventListener('dragover',e=>{if(mode==='edit'){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy';}},{signal});
renderer.domElement.addEventListener('drop',e=>{
 if(mode!=='edit'||!editUnlocked)return;e.preventDefault();
 const type=e.dataTransfer?.getData('text/plain'),p=floorAt(e.clientX,e.clientY);if(type&&p)add(type,p);
},{signal});
const editing=(t:EventTarget|null)=>t instanceof HTMLElement && (!!t.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')||t.isContentEditable);
window.addEventListener('keydown',e=>{
 if(!enabled)return;
 if(document.querySelector('.room-sheet[open],.sound-sheet[open]')){walker.clear();return}
 if(mode!=='edit'&&e.key==='Escape'){
  release()
  return
 }
 if(editing(e.target)){walker.clear();return;}
 if((e.metaKey||e.ctrlKey)&&e.code==='KeyZ'){e.preventDefault();if(!editUnlocked)return;action(e.shiftKey?'redo':'undo','');return;}
 if(mode==='edit') {
  if(!editUnlocked)return;
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();action('delete','');}
  if((e.metaKey||e.ctrlKey)&&e.code==='KeyD'){e.preventDefault();action('duplicate','');}
  return;
 }
 const moveCodes=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
 if(e.repeat && (moveCodes.includes(e.code)||e.code.startsWith('Shift')))return;
 if(furnitureRuntime.isBusy()) {
  if(moveCodes.includes(e.code)||e.code==='KeyE'||e.code==='Space')e.preventDefault();
  return;
 }
 if(e.code==='KeyF'&&!e.repeat&&interaction?.type==='sit'){
  const table=diningTableFor(store.data,interaction.furniture);
  if(table){e.preventDefault();cancelAutoEat();furnitureRuntime.drink(table);refreshNearby()}
  return;
 }
 if(e.code==='KeyE'&&!e.repeat) {
  e.preventDefault();
  if(interaction?.type==='sit'){
   const table=diningTableFor(store.data,interaction.furniture);
   if(table){
    furnitureRuntime.perform({action:'eat',furniture:table,label:'吃饭'});
    sun.shadow.needsUpdate=true;walker.clear();refreshNearby();
    return;
   }
   endInteraction();return;
  }
  if(interaction){endInteraction();return;}
  const near=findInteraction(store.data,walker.x,walker.z);
  if(!near)return;
  if(near.action==='sit')startSit(near);
  else if(near.action==='sleep')startSleep(near);
  else {
   furnitureRuntime.perform(near);
   sun.shadow.needsUpdate=true;
   walker.clear();
   refreshNearby();
  }
  return;
 }
 if(interaction) {
  if(e.code==='Space'){e.preventDefault();endInteraction();return;}
  if(!moveCodes.includes(e.code))return;
  endInteraction();
 }
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
 walker.key(e.code,true);
},{signal});
window.addEventListener('keyup',e=>walker.key(e.code,false),{signal});
window.addEventListener('focusin',e=>{if(editing(e.target))walker.clear();},{signal});
window.addEventListener('blur',()=>{endDrag(true);release();down=null;},{signal});
document.addEventListener('pointerlockchange',()=>{
 if(!locked())walker.clear()
 else if(!enabled||mode==='edit')release()
 ui.syncPointer()
},{signal});

resize();refresh();setMode('follow')
function restorePlan(data:RoomData){
 if(interaction)endInteraction()
 furnitureRuntime.cancelTimed()
 walker.clear();target=null
 store.loadSnapshot(data)
 sync()
}
function restoreView(v:{x:number;z:number;yaw:number;pitch:number;mode:'first'|'follow'}){
 const b=garden.bounds
 walker.x=THREE.MathUtils.clamp(v.x,b.minX+290,b.maxX-290)
 walker.z=THREE.MathUtils.clamp(v.z,b.minZ+290,b.maxZ-290)
 walker.face(v.yaw);walker.pitch=THREE.MathUtils.clamp(v.pitch,-.78,.55)
 if(walker.blocked(walker.x,walker.z))restoreSpace()
 setMode(v.mode)
}
const api={preferences,archive,restorePlan,restoreView,room,scene,camera,store,walker,orbit,ui,resize,setMode,refreshNearby,sun,garden,weatherScene,weather:weatherRuntime,furnitureRuntime,
 getFurnitureState:(id:string)=>furnitureRuntime.state(id),
 dispose(){
  controller.abort();release();weatherRuntime.stop();orbit.dispose();room.dispose()
  scene.traverse(item=>{
   if(item instanceof THREE.Mesh || item instanceof THREE.Points){
    item.geometry.dispose()
    for(const material of [item.material].flat())material.dispose()
    if(item instanceof THREE.InstancedMesh)item.dispose()
   }
   if(item instanceof THREE.DirectionalLight)item.shadow.dispose()
  })
 },
 enable(on:boolean){enabled=on;orbit.enabled=on&&mode==='edit';if(!on){endDrag(true);release()}},
 get mode(){return mode},get interaction(){return interaction},
 interact(){window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}))},
 consumeAutoEat,
 getData:()=>structuredClone(store.data),getMode:()=>mode,getTarget:()=>target,isEditing:()=>editUnlocked,
 getInteraction:()=>interaction?{type:interaction.type,id:interaction.furniture.id}:null}
return api
}
