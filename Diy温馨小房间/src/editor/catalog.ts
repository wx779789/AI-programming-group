import * as THREE from 'three';
import type { Furniture,RoomData } from '../state/model';
import { Materials } from '../scene/materials';
import { makeFurniture } from '../scene/furniture';
export interface CatalogItem {type:string; name:string; category:string; size:{w:number;d:number;h:number}; color:string}
const item=(type:string,name:string,category:string,w:number,d:number,h:number,color:string):CatalogItem=>({type,name,category,size:{w,d,h},color});
export const catalog:CatalogItem[]=[
  item('bed','软包双人床','卧室',1800,2000,950,'#e1ded2'),
  item('nightstand','床头柜','卧室',520,500,520,'#94613e'),
  item('wardrobe','双开衣柜','收纳',1500,550,2200,'#996945'),
  item('bookcase','书柜','收纳',1600,400,1900,'#845536'),
  item('entry-cabinet','玄关柜','收纳',1600,480,1100,'#996945'),
  item('sofa','三人布艺沙发','客厅',2800,950,850,'#629998'),
  item('armchair','休闲单椅','客厅',850,850,850,'#6d9e9b'),
  item('coffee-table','木质茶几','客厅',1150,650,450,'#a67147'),
  item('side-table','圆边几','客厅',480,480,500,'#d4c5a9'),
  item('rug','织纹地毯','软装',3200,2300,20,'#b8b5a1'),
  item('plant','盆栽绿植','软装',500,500,1100,'#56784f'),
  item('wall-art','装饰画','软装',700,35,550,'#b18960'),
  item('floor-lamp','落地灯','灯具',380,380,1600,'#d4bd93'),
  item('desk-lamp','台灯','灯具',220,220,420,'#c29452'),
  item('desk','书桌','桌椅',1500,700,760,'#ab784c'),
  item('chair','橙色餐椅','桌椅',480,480,850,'#c8743c'),
  item('dining-table','餐桌','桌椅',1700,900,750,'#ad7749'),
  item('bench','软包长凳','桌椅',1500,450,420,'#789086'),
  item('vanity','洗手台','卫浴',850,450,850,'#a77a54'),
  item('toilet','马桶','卫浴',650,750,800,'#e9e5dc'),
  item('shower','淋浴间','卫浴',1000,1000,2100,'#b8c6c4'),
  item('fridge','冰箱','厨房',650,650,1850,'#d2d0c4'),
  item('counter','厨房台面','厨房',2200,600,900,'#a87950')
];
export const categories=['全部',...new Set(catalog.map(i=>i.category))];
export async function previews(data:RoomData):Promise<Map<string,string>> {
  const manager=new THREE.LoadingManager();
  const ready=new Promise<void>(resolve=>{manager.onLoad=()=>resolve();manager.onError=()=>resolve();});
  const mats=new Materials(data,manager);
  const groups=catalog.map(i=>makeFurniture({...i,id:i.type,roomId:'',position:[0,0],rotation:0,elevation:0},mats));
  await ready;
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  renderer.setSize(240,150);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight('#fff5e7','#cfc0ac',2.2));
  const light=new THREE.DirectionalLight('#ffe9d0',2.2);light.position.set(-3,6,4);scene.add(light);
  const camera=new THREE.PerspectiveCamera(32,1.6,.01,100);
  const result=new Map<string,string>();
  groups.forEach((g,index)=>{
    scene.add(g);
    const bounds=new THREE.Box3().setFromObject(g),centre=bounds.getCenter(new THREE.Vector3());
    const size=bounds.getSize(new THREE.Vector3()),radius=Math.max(size.length()/2,.2);
    camera.position.copy(centre).add(new THREE.Vector3(1.2,1.0,1.6).normalize().multiplyScalar(radius*4.1));
    camera.lookAt(centre);renderer.render(scene,camera);
    result.set(catalog[index].type,renderer.domElement.toDataURL('image/png'));scene.remove(g);
  });
  renderer.dispose();renderer.forceContextLoss();mats.dispose();return result;
}
