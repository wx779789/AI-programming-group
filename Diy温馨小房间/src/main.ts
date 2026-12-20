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
import './style.css';

const app=document.querySelector<HTMLDivElement>('#app')!;
const store=new RoomStore(),scene=new THREE.Scene();
scene.background=new THREE.Color('#f2e9dc');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
const camera=new THREE.PerspectiveCamera(30,1,.05,180);
scene.add(new THREE.HemisphereLight('#fff5e7','#e4d6c4',2.05));
const sun=new THREE.DirectionalLight('#ffe9d0',1.65);
sun.position.set(-9,17,-8);sun.target.position.set(6,0,5);scene.add(sun,sun.target);
sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:65});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.018;sun.shadow.radius=3;
const ground=new THREE.Mesh(new THREE.PlaneGeometry(150,150),new THREE.MeshStandardMaterial({color:'#f3e9d9',roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.20;ground.receiveShadow=true;scene.add(ground);
const room=new RoomScene(scene,store.data),walker=new Walker(store.data);
let mode:Mode='edit',target:Target|null=null;
const ui=new EditorUi(app,store.data,{action,field});
const viewport=document.querySelector<HTMLElement>('#viewport')!;
const avatar=new AvatarRuntime(store.data.avatar,message=>ui.message(message),()=>{renderer.shadowMap.needsUpdate=true;});
scene.add(avatar.root);avatar.root.visible=false;
viewport.prepend(renderer.domElement);renderer.domElement.className='canvas';
const orbit=new OrbitControls(camera,renderer.domElement);
orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.maxPolarAngle=Math.PI*.48;orbit.minDistance=3;orbit.maxDistance=55;
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),floorPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function referenceCamera() {
 camera.fov=30;camera.updateProjectionMatrix();
 const dir=new THREE.Vector3(-.20,1.4,1.12).normalize(),points:THREE.Vector3[]=[];
 for(const x of [-.10,12.10])for(const z of [-.10,10.10])points.push(new THREE.Vector3(x,0,z));
 for(const w of store.data.walls)for(const p of [w.start,w.end])points.push(new THREE.Vector3(m(p[0]),m(w.cutHeight),m(p[1])));
 const centre=new THREE.Vector3(6,.8,5);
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
 room.selectTarget(target);ui.update(store.data,target,mode,store.canUndo,store.canRedo);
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
 if(document.pointerLockElement)document.exitPointerLock();
 walker.clear();mode=next;target=null;room.setMode(mode);renderer.shadowMap.needsUpdate=true;
 orbit.enabled=mode==='edit';avatar.root.visible=mode==='follow';
 if(mode==='edit')referenceCamera();else {camera.fov=mode==='first'?65:55;camera.updateProjectionMatrix();}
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
 if(!target||!Number.isFinite(value))return;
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
let dragging:Drag|null=null,down:[number,number]|null=null,lookDrag=false,lastX=0,lastY=0;
renderer.domElement.addEventListener('pointerdown',e=>{
 if(mode==='first') {const p=renderer.domElement.requestPointerLock();if(p&&typeof p.catch==='function')p.catch(()=>{});return;}
 if(mode==='follow'){lookDrag=true;lastX=e.clientX;lastY=e.clientY;return;}
 if(e.button!==0)return;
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
 if(mode==='first'&&document.pointerLockElement===renderer.domElement){walker.look(e.movementX,e.movementY);return;}
 if(mode==='follow'&&lookDrag){walker.look(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY;return;}
 if(!dragging||mode!=='edit')return;
 if(Math.hypot(e.clientX-dragging.startX,e.clientY-dragging.startY)<4&&!dragging.changed)return;
 const p=floorAt(e.clientX,e.clientY),f=store.data.furniture.find(f=>f.id===dragging!.id);
 if(!p||!f)return;
 const next=moveTo(store.data,f,[p[0]+dragging.offset[0],p[1]+dragging.offset[1]]);
 if(next){dragging.next=next;dragging.changed=true;room.preview(next);}
});
window.addEventListener('pointerup',e=>{
 lookDrag=false;
 if(dragging) {
  const d=dragging;dragging=null;down=null;
  if(d.changed)change(()=>store.transact(s=>{s.furniture=s.furniture.map(f=>f.id===d.id?d.next:f);}));
  return;
 }
 if(mode==='edit'&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5) {
  setRay(e.clientX,e.clientY);select(room.pickTarget(ray));
 }
 down=null;
});
window.addEventListener('pointercancel',()=>{if(dragging){room.preview(store.data.furniture.find(f=>f.id===dragging!.id)!);dragging=null;}down=null;lookDrag=false;});
renderer.domElement.addEventListener('dragover',e=>{if(mode==='edit'){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy';}});
renderer.domElement.addEventListener('drop',e=>{
 if(mode!=='edit')return;e.preventDefault();
 const type=e.dataTransfer?.getData('text/plain'),p=floorAt(e.clientX,e.clientY);if(type&&p)add(type,p);
});
const editing=(t:EventTarget|null)=>t instanceof HTMLElement && (!!t.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')||t.isContentEditable);
window.addEventListener('keydown',e=>{
 if(editing(e.target)){walker.clear();return;}
 if((e.metaKey||e.ctrlKey)&&e.code==='KeyZ'){e.preventDefault();action(e.shiftKey?'redo':'undo','');return;}
 if(mode==='edit') {
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();action('delete','');}
  if((e.metaKey||e.ctrlKey)&&e.code==='KeyD'){e.preventDefault();action('duplicate','');}
  return;
 }
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
 walker.key(e.code,true);
});
window.addEventListener('keyup',e=>walker.key(e.code,false));
window.addEventListener('focusin',e=>{if(editing(e.target))walker.clear();});
window.addEventListener('blur',()=>{walker.clear();lookDrag=false;down=null;});
document.addEventListener('pointerlockchange',refresh);
function updateWalker(dt:number) {
 const moving=walker.update(dt);
 avatar.root.position.copy(walker.position(0));avatar.root.rotation.y=walker.yaw;avatar.update(dt,moving);
 if(mode==='follow'&&moving)renderer.shadowMap.needsUpdate=true;
 const dir=walker.direction();
 if(mode==='first'){camera.position.copy(walker.position(1600));camera.lookAt(camera.position.clone().add(dir));}
 else {
  const focus=walker.position(1220),horizontal=new THREE.Vector3(Math.sin(walker.yaw),0,Math.cos(walker.yaw));
  const desired=focus.clone().addScaledVector(horizontal,-3.1);desired.y=1.95;
  const delta=desired.clone().sub(focus),length=delta.length();ray.set(focus,delta.normalize());ray.far=length;
  const hit=ray.intersectObject(room.wallsForCamera,true)[0];ray.far=Infinity;
  if(hit)desired.copy(focus).addScaledVector(delta,Math.max(.2,hit.distance-.20));
  camera.position.copy(desired);camera.lookAt(focus.clone().addScaledVector(dir,.9));
 }
}
let last=performance.now();
function animate(now:number) {
 const dt=Math.min((now-last)/1000,.05);last=now;
 if(mode==='edit')orbit.update();else updateWalker(dt);
 renderer.render(scene,camera);requestAnimationFrame(animate);
}
new ResizeObserver(resize).observe(viewport);resize();refresh();requestAnimationFrame(animate);
Object.assign(window,{roomStudio:{setMode,referenceCamera,getMode:()=>mode,walker,renderer,scene,camera,avatar,
 getData:()=>structuredClone(store.data),getTarget:()=>target}});
