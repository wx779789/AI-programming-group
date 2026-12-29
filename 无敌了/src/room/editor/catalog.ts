import * as THREE from 'three';
import type { RoomData } from '../state/model';
import { Materials } from '../scene/materials';
import { makeFurniture } from '../scene/furniture';
import { palette } from '../theme';
export interface CatalogItem {type:string; name:string; category:string; size:{w:number;d:number;h:number}; color:string}
const item=(type:string,name:string,category:string,w:number,d:number,h:number,color:string):CatalogItem=>({type,name,category,size:{w,d,h},color});
export const catalog:CatalogItem[]=[
  item('bed','软包双人床','卧室',1800,2000,950,'#f1e4cd'),
  item('nightstand','床头柜','卧室',520,500,520,'#6d4f35'),
  item('wardrobe','双开衣柜','收纳',1500,550,2200,'#6d4f35'),
  item('bookcase','灯带书架墙','收纳',3200,400,2100,'#5b3b27'),
  item('entry-cabinet','玄关柜','收纳',1600,480,1100,'#7a5633'),
  item('portfolio-tv','作品集电视','客厅',1900,430,1550,'#6d4f35'),
  item('sofa','三人皮革沙发','客厅',2800,950,850,'#1b1a19'),
  item('armchair','黑色皮革单椅','客厅',850,850,850,'#1b1a19'),
  item('coffee-table','圆形胡桃木茶几','客厅',1200,1200,400,'#6b4327'),
  item('side-table','圆形胡桃木边几','客厅',520,520,480,'#6b4327'),
  item('rug','剑麻流苏地毯','软装',3200,2300,20,'#d9cbb4'),
  item('plant','盆栽绿植','软装',500,500,1100,'#58623d'),
  item('corner-shelf','转角展示柜','软装',900,730,1150,'#65442f'),
  item('wall-clock','木艺挂钟','软装',580,85,620,'#704a32'),
  item('wall-art','装饰画','软装',700,35,550,'#b07a3d'),
  item('beach-gallery-art','海滩山脉装饰画','软装',1014,40,1454,'#e8e4dc'),
  item('floor-lamp','落地灯','灯具',380,380,1600,'#d8b981'),
  item('desk-lamp','台灯','灯具',220,220,420,'#c49a55'),
  item('desk','胡桃木书桌','桌椅',3000,700,760,'#5b3b27'),
  item('chair','橙色餐椅','桌椅',480,480,850,'#a8632c'),
  item('dining-table','餐桌','桌椅',1700,900,750,'#7a5633'),
  item('bench','软包长凳','桌椅',1500,450,420,'#5b6023'),
  item('vanity','洗手台','卫浴',850,450,850,'#6d4f35'),
  item('toilet','马桶','卫浴',650,750,800,'#f4ead7'),
  item('bathtub','独立式浴缸','卫浴',1650,820,600,'#f7f3ea'),
  item('fridge','冰箱','厨房',650,650,1850,'#e8ddc7'),
  item('counter','厨房台面','厨房',2200,600,900,'#6d4f35')
];
export const categories=['全部',...new Set(catalog.map(i=>i.category))];
export async function previews(data:RoomData,renderer:THREE.WebGLRenderer):Promise<Map<string,string>> {
  const manager=new THREE.LoadingManager();
  const ready=new Promise<void>(resolve=>{manager.onLoad=()=>resolve();manager.onError=()=>resolve();});
  const mats=new Materials(data,manager);
  const groups=catalog.map(i=>makeFurniture({...i,id:i.type,roomId:'',position:[0,0],rotation:0,elevation:0},mats));
  await ready;
  // 复用主渲染器。目录只需离屏缩略图，不再为每个网站实例占用第二个 WebGL 上下文。
  const canvas=document.createElement('canvas');canvas.width=240;canvas.height=150
  const ctx=canvas.getContext('2d')!,image=ctx.createImageData(240,150)
  const target=new THREE.WebGLRenderTarget(240,150,{colorSpace:THREE.SRGBColorSpace,samples:2})
  const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
  const pixels=new Uint8Array(image.data.length)
  renderer.setRenderTarget(target);renderer.setClearAlpha(0)
  try{
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(palette.paper,'#7a6043',2.1));
  const light=new THREE.DirectionalLight('#ffd9a3',2.2);light.position.set(-3,6,4);scene.add(light);
  const camera=new THREE.PerspectiveCamera(32,1.6,.01,100);
  const result=new Map<string,string>();
  groups.forEach((g,index)=>{
    scene.add(g);
    const bounds=new THREE.Box3().setFromObject(g),centre=bounds.getCenter(new THREE.Vector3());
    const size=bounds.getSize(new THREE.Vector3()),radius=Math.max(size.length()/2,.2);
    camera.position.copy(centre).add(new THREE.Vector3(1.2,1.0,1.6).normalize().multiplyScalar(radius*4.1));
    camera.lookAt(centre);renderer.render(scene,camera);
    renderer.readRenderTargetPixels(target,0,0,240,150,pixels)
    for(let r=0;r<150;r++)image.data.set(pixels.subarray(r*960,(r+1)*960),(149-r)*960)
    ctx.putImageData(image,0,0)
    result.set(catalog[index].type,canvas.toDataURL());scene.remove(g);
  });
  return result
  }finally{
    renderer.setClearAlpha(alpha);renderer.setRenderTarget(previous);target.dispose();mats.dispose()
    for(const g of groups)g.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()})
  }
}
