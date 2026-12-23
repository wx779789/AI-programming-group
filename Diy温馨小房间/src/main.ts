import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomStore,type Furniture } from './state/model';
import { metres as m,millimetres as mm } from './state/units';
import { RoomScene,type Mode,type Target } from './scene/roomScene';
import { Walker } from './scene/walker';
import { AvatarRuntime } from './avatar/runtime';
import { EditorUi } from './ui/editorUi';
import { catalog } from './editor/catalog';
import { moveTo,mountNear,placeNear,roomAt,validPlacement } from './editor/placement';
import { palette } from './theme';
import { Garden } from './scene/garden';
import { WeatherScene } from './weather/scene';
import { WeatherRuntime } from './weather/runtime';
import { WeatherWidget } from './ui/weatherWidget';
import { findInteraction,sitPose,type InteractionCandidate } from './scene/interactions';
import { FurnitureRuntime } from './scene/furnitureRuntime';
import './style.css';
type ActiveInteraction =
 | {type:'sit';furniture:Furniture;seat:ReturnType<typeof sitPose>;returnTo:{x:number;z:number;yaw:number;pitch:number}}
 | {type:'sleep';furniture:Furniture};

const app=document.querySelector<HTMLDivElement>('#app')!;
const store=new RoomStore(),scene=new THREE.Scene();
scene.background=new THREE.Color(palette.backdrop);
function dataBounds() {
 const xs:number[]=[],zs:number[]=[];
 for(const w of store.data.walls) for(const p of [w.start,w.end]) {xs.push(p[0]);zs.push(p[1]);}
 for(const r of store.data.rooms) for(const p of r.polygon) {xs.push(p[0]);zs.push(p[1]);}
 return {minX:Math.min(...xs)-100,maxX:Math.max(...xs)+100,minZ:Math.min(...zs)-100,maxZ:Math.max(...zs)+100};
}
const planBounds=dataBounds(),roomCenter=new THREE.Vector3(m((planBounds.minX+planBounds.maxX)/2),0,m((planBounds.minZ+planBounds.maxZ)/2));
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
const camera=new THREE.PerspectiveCamera(30,1,.05,180);
const hemi=new THREE.HemisphereLight('#f8e6c8','#7a6043',2.0);
scene.add(hemi);
const sun=new THREE.DirectionalLight('#ffd39a',1.8);
sun.position.copy(roomCenter).add(new THREE.Vector3(-15,17,-13));sun.target.position.copy(roomCenter);scene.add(sun,sun.target);
sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
const shadowExtent=Math.max(planBounds.maxX-planBounds.minX,planBounds.maxZ-planBounds.minZ)/2+7;
Object.assign(sun.shadow.camera,{left:-shadowExtent,right:shadowExtent,top:shadowExtent,bottom:-shadowExtent,near:1,far:75});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.018;sun.shadow.radius=3;
const garden=new Garden(scene,store.data);
const weatherScene=new WeatherScene(scene,sun,hemi,garden);
const room=new RoomScene(scene,store.data),walker=new Walker(store.data);
walker.setBounds(garden.bounds);
walker.setObstacles(garden.obstacles);
let mode:Mode='edit',target:Target|null=null,interaction:ActiveInteraction|null=null,nearby:InteractionCandidate|null=null;
const EDIT_LOCK_KEY='cozy-room-edit-lock';
let editUnlocked=true;
try {editUnlocked=localStorage.getItem(EDIT_LOCK_KEY)!=='1';} catch { /* Storage unavailable. */ }
const ui=new EditorUi(app,store.data,{action,field});
const furnitureRuntime=new FurnitureRuntime(room,()=>store.data,text=>ui.message(text));
const viewport=document.querySelector<HTMLElement>('#viewport')!;
let weatherRuntime:WeatherRuntime;
const weatherWidget=new WeatherWidget(viewport,()=>weatherRuntime?.retry());
weatherRuntime=new WeatherRuntime(state=>{
 weatherWidget.update(state);
 if(state.data) weatherScene.applyWeather(state.data);
 else if(state.phase==='error') weatherScene.applyFallback();
});
weatherRuntime.start();
const avatar=new AvatarRuntime(store.data.avatar,message=>ui.message(message),()=>{renderer.shadowMap.needsUpdate=true;});
scene.add(avatar.root);avatar.root.visible=false;
let avatarFacing=walker.facingYaw,avatarFacingTarget:number|null=null,shadowHoldUntil=0;
function holdAvatarShadows(ms=900){shadowHoldUntil=Math.max(shadowHoldUntil,performance.now()+ms);}
function faceTowardFurniture(f:Furniture){avatarFacingTarget=Math.atan2(f.position[0]-walker.x,f.position[1]-walker.z);}
viewport.prepend(renderer.domElement);renderer.domElement.className='canvas';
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
 const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;
 renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();if(mode==='edit')referenceCamera();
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
 room.sync(store.data);walker.sync(store.data);avatar.sync(store.data.avatar);renderer.shadowMap.needsUpdate=true;refresh();
}
function change(fn:()=>boolean) {
 try {if(fn()){sync();return true;}}catch(e){ui.message(e instanceof Error?e.message:'修改失败');}
 return false;
}
function setMode(next:Mode) {
 if(mode===next)return;
 furnitureRuntime.cancelTimed();
 if(interaction) endInteraction();
 if(document.pointerLockElement)document.exitPointerLock();
 walker.clear();mode=next;target=null;avatarFacingTarget=null;holdAvatarShadows(650);room.setMode(mode);renderer.shadowMap.needsUpdate=true;
 orbit.enabled=mode==='edit';avatar.root.visible=mode==='follow';
 if(mode==='edit')referenceCamera();else {camera.fov=mode==='first'?65:55;camera.updateProjectionMatrix();}
 ui.setInteractPrompt(null);ui.setSleeping(false);
 refresh();
}
function startSleep(candidate:InteractionCandidate) {
 interaction={type:'sleep',furniture:candidate.furniture};nearby=null;walker.clear();renderer.shadowMap.needsUpdate=true;holdAvatarShadows(700);
 ui.setSleeping(true);ui.setInteractPrompt(null);
}
function startSit(candidate:InteractionCandidate) {
 if(candidate.action!=='sit'||candidate.seatTop===undefined) return;
 const seat=sitPose(candidate.furniture,candidate.seatTop),returnTo={x:walker.x,z:walker.z,yaw:walker.yaw,pitch:walker.pitch};
 walker.clear();walker.x=seat.x;walker.z=seat.z;walker.yaw=seat.yaw;walker.pitch=0;
 interaction={type:'sit',furniture:candidate.furniture,seat,returnTo};nearby=null;avatarFacingTarget=seat.yaw;renderer.shadowMap.needsUpdate=true;holdAvatarShadows(1000);
 ui.setSleeping(false);ui.setInteractPrompt('起身');
}
function endInteraction() {
 if(!interaction) {ui.setSleeping(false);return;}
 const current=interaction;interaction=null;nearby=null;
 if(current.type==='sit') {walker.x=current.returnTo.x;walker.z=current.returnTo.z;walker.yaw=current.returnTo.yaw;walker.pitch=current.returnTo.pitch;}
 if(current.type==='sleep') ui.setSleeping(false);
 walker.clear();avatarFacingTarget=null;renderer.shadowMap.needsUpdate=true;holdAvatarShadows(800);ui.setInteractPrompt(null);
}
function insideHouse() {
 return walker.x>=planBounds.minX&&walker.x<=planBounds.maxX&&walker.z>=planBounds.minZ&&walker.z<=planBounds.maxZ;
}
function refreshNearby() {
 if(mode==='edit') {ui.setInteractPrompt(null);return;}
 if(!insideHouse()) {nearby=null;ui.setInteractPrompt(null);return;}
 if(interaction?.type==='sit') {ui.setInteractPrompt('起身');return;}
 if(interaction?.type==='sleep') {ui.setInteractPrompt(null);return;}
 if(furnitureRuntime.isBusy()) {nearby=null;ui.setInteractPrompt(furnitureRuntime.busyLabel(),false);return;}
 nearby=findInteraction(store.data,walker.x,walker.z);
 ui.setInteractPrompt(nearby?furnitureRuntime.label(nearby):null);
}
function setEditing(next:boolean) {
 if(editUnlocked===next) {if(next&&mode!=='edit')setMode('edit');refresh();return;}
 editUnlocked=next;
 try {if(editUnlocked)localStorage.removeItem(EDIT_LOCK_KEY);else localStorage.setItem(EDIT_LOCK_KEY,'1');} catch { /* Storage unavailable. */ }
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
 const f:Furniture={id:id(),type:item.type,roomId:r?.id??'living',position:p,size:{...item.size},color:item.color,rotation:0,elevation:type==='wall-art'?1300:0};
 const placed=type==='wall-art'?mountNear(store.data,f,p):placeNear(store.data,f,p);
 if(!placed){ui.message('附近没有足够空间');return;}
 if(change(()=>store.transact(d=>d.furniture.push(placed)))) {select({kind:'furniture',id:placed.id});ui.message('已添加家具');}
}
function action(a:string,arg:string) {
 if(a.startsWith('mode-')){setMode(a.slice(5) as Mode);return;}
 if(a==='edit-plan'){setEditing(true);ui.message('编辑模式：可以增删、移动家具');return;}
 if(a==='save-plan'){if(!editUnlocked){ui.message('家具已锁定，点击编辑后可继续修改');return;}store.saveNow();setEditing(false);ui.message('已保存，家具位置已锁定');return;}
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
renderer.domElement.addEventListener('pointerdown',e=>{
 if(mode==='first'||mode==='follow') {const p=renderer.domElement.requestPointerLock();if(p&&typeof p.catch==='function')p.catch(()=>{});return;}
 if(!editUnlocked||e.button!==0)return;
 down=[e.clientX,e.clientY];setRay(e.clientX,e.clientY);
 const hit=room.pickTarget(ray);
 if(hit?.kind==='furniture') {
  const f=store.data.furniture.find(f=>f.id===hit.id),p=floorAt(e.clientX,e.clientY);
  if(f&&p) {
   select(hit);dragging={id:f.id,startX:e.clientX,startY:e.clientY,offset:[f.position[0]-p[0],f.position[1]-p[1]],next:structuredClone(f),changed:false};
   renderer.domElement.setPointerCapture(e.pointerId);e.stopImmediatePropagation();
  }
 }
},true);
window.addEventListener('pointermove',e=>{
 if((mode==='first'||mode==='follow')&&document.pointerLockElement===renderer.domElement){walker.look(e.movementX,e.movementY);return;}
 if(!dragging||mode!=='edit')return;
 if(Math.hypot(e.clientX-dragging.startX,e.clientY-dragging.startY)<4&&!dragging.changed)return;
 const p=floorAt(e.clientX,e.clientY),f=store.data.furniture.find(f=>f.id===dragging!.id);
 if(!p||!f)return;
 const next=moveTo(store.data,f,[p[0]+dragging.offset[0],p[1]+dragging.offset[1]]);
 if(next){dragging.next=next;dragging.changed=true;room.preview(next);}
});
window.addEventListener('pointerup',e=>{
 if(dragging) {
  const d=dragging;dragging=null;down=null;
  if(d.changed)change(()=>store.transact(s=>{s.furniture=s.furniture.map(f=>f.id===d.id?d.next:f);}));
  return;
 }
 if(mode==='edit'&&editUnlocked&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5) {
  setRay(e.clientX,e.clientY);select(room.pickTarget(ray));
 }
 down=null;
});
window.addEventListener('pointercancel',()=>{if(dragging){room.preview(store.data.furniture.find(f=>f.id===dragging!.id)!);dragging=null;}down=null;});
renderer.domElement.addEventListener('dragover',e=>{if(mode==='edit'){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy';}});
renderer.domElement.addEventListener('drop',e=>{
 if(mode!=='edit'||!editUnlocked)return;e.preventDefault();
 const type=e.dataTransfer?.getData('text/plain'),p=floorAt(e.clientX,e.clientY);if(type&&p)add(type,p);
});
const editing=(t:EventTarget|null)=>t instanceof HTMLElement && (!!t.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')||t.isContentEditable);
window.addEventListener('keydown',e=>{
 if(editing(e.target)){walker.clear();return;}
 if((e.metaKey||e.ctrlKey)&&e.code==='KeyZ'){e.preventDefault();if(!editUnlocked)return;action(e.shiftKey?'redo':'undo','');return;}
 if(mode==='edit') {
  if(!editUnlocked)return;
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();action('delete','');}
  if((e.metaKey||e.ctrlKey)&&e.code==='KeyD'){e.preventDefault();action('duplicate','');}
  return;
 }
 const moveCodes=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
 if(furnitureRuntime.isBusy()) {
  if(moveCodes.includes(e.code)||e.code==='KeyE'||e.code==='Space')e.preventDefault();
  return;
 }
 if(e.code==='KeyE'&&!e.repeat) {
  e.preventDefault();
  if(interaction){endInteraction();return;}
  if(!insideHouse())return;
  const near=findInteraction(store.data,walker.x,walker.z);
  if(!near)return;
  if(near.action==='sit')startSit(near);
  else if(near.action==='sleep'){faceTowardFurniture(near.furniture);startSleep(near);}
  else {
   faceTowardFurniture(near.furniture);
   holdAvatarShadows(1250);
   furnitureRuntime.perform(near);
   renderer.shadowMap.needsUpdate=true;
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
});
window.addEventListener('keyup',e=>walker.key(e.code,false));
window.addEventListener('focusin',e=>{if(editing(e.target))walker.clear();});
window.addEventListener('blur',()=>{walker.clear();down=null;});
document.addEventListener('pointerlockchange',refresh);
function updateWalker(dt:number) {
 const sitting=interaction?.type==='sit',sleeping=interaction?.type==='sleep',seat=interaction?.type==='sit'?interaction.seat:null;
 const busy=furnitureRuntime.isBusy();
 const moving=sitting||sleeping||busy?false:walker.update(dt);
 if(moving)avatarFacingTarget=null;
 const faceTarget=seat?seat.yaw:(avatarFacingTarget??walker.facingYaw);
 const facingDiff=Math.atan2(Math.sin(faceTarget-avatarFacing),Math.cos(faceTarget-avatarFacing));
 avatarFacing+=facingDiff*(1-Math.exp(-(seat?16:11)*dt));
 avatar.root.position.copy(walker.position(seat?seat.rootOffset:0));
 avatar.root.rotation.y=avatarFacing;
 avatar.root.visible=mode==='follow'&&!sleeping;
 const gesturePose=moving?null:furnitureRuntime.gesturePose();
 const pose=interaction?.type??(furnitureRuntime.isBusy()?furnitureRuntime.busyPose():(gesturePose??'stand'));
 avatar.update(dt,moving,pose);
 if(mode==='follow'&&(moving||performance.now()<shadowHoldUntil||furnitureRuntime.isBusy()))renderer.shadowMap.needsUpdate=true;
 const dir=walker.direction();
 if(mode==='first'){camera.position.copy(walker.position(seat?seat.eyeHeight:1600));camera.lookAt(camera.position.clone().add(dir));}
 else if(seat) {
  // While sitting, try orbit positions around the seat until one has clear wall space.
  // This avoids the old camera collapsing into the chair when a table or wall is behind it.
  const focus=walker.position(seat.focusHeight);
  const camHeight=THREE.MathUtils.clamp(m(seat.cameraHeight)+Math.sin(walker.pitch)*1.0,.85,2.55);
  const behind=walker.yaw+Math.PI,angles=[0,.45,-.45,.9,-.9,1.35,-1.35,1.8,-1.8,2.3,-2.3,Math.PI];
  let placed:THREE.Vector3|null=null;
  for(const off of angles) {
   const ang=behind+off,pos=focus.clone().add(new THREE.Vector3(Math.sin(ang)*2.9,0,Math.cos(ang)*2.9));pos.y=camHeight;
   const delta=pos.clone().sub(focus),length=delta.length();ray.set(focus,delta.normalize());ray.far=length;
   const hit=ray.intersectObject(room.wallsForCamera,true)[0];ray.far=Infinity;
   if(!hit||hit.distance>=length-.05){placed=pos;break;}
  }
  if(!placed) {
   placed=focus.clone().addScaledVector(new THREE.Vector3(Math.sin(walker.yaw),0,Math.cos(walker.yaw)),-1.0);placed.y=camHeight;
  }
  camera.position.copy(placed);camera.lookAt(focus);
 }
 else {
  const focus=walker.position(1220),horizontal=new THREE.Vector3(Math.sin(walker.yaw),0,Math.cos(walker.yaw));
  const desired=focus.clone().addScaledVector(horizontal,-3.1);desired.y=1.95;
  const delta=desired.clone().sub(focus),length=delta.length();ray.set(focus,delta.normalize());ray.far=length;
  const hit=ray.intersectObject(room.wallsForCamera,true)[0];ray.far=Infinity;
  if(hit)desired.copy(focus).addScaledVector(delta,Math.max(.2,hit.distance-.20));
  camera.position.copy(desired);camera.lookAt(focus.clone().addScaledVector(dir,.9));
 }
 refreshNearby();
}
let last=performance.now();
function animate(now:number) {
 const dt=Math.min((now-last)/1000,.05);last=now;
 if(mode==='edit')orbit.update();else updateWalker(dt);
 if(furnitureRuntime.update(dt))renderer.shadowMap.needsUpdate=true;
 if(furnitureRuntime.isBusy())renderer.shadowMap.needsUpdate=true;
 weatherScene.update(dt);
 renderer.render(scene,camera);requestAnimationFrame(animate);
}
new ResizeObserver(resize).observe(viewport);resize();refresh();requestAnimationFrame(animate);
Object.assign(window,{roomStudio:{setMode,referenceCamera,getMode:()=>mode,walker,renderer,scene,camera,avatar,garden,weatherScene,weather:weatherRuntime,
 getData:()=>structuredClone(store.data),getTarget:()=>target,isEditing:()=>editUnlocked,
 getInteraction:()=>interaction?{type:interaction.type,id:interaction.furniture.id}:null,
 furnitureRuntime,getFurnitureState:(id:string)=>furnitureRuntime.state(id),
 faceWalker:(yaw:number)=>{avatarFacingTarget=null;avatarFacing=yaw;walker.facingYaw=yaw;avatar.root.rotation.y=yaw;},
 getAvatarFacing:()=>avatarFacing}});
