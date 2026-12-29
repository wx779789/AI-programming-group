import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Furniture } from '../state/model';
import { metres as m, radians } from '../state/units';
import { Materials } from './materials';
import { palette } from '../theme';
import {addDiningDecor,addWallClock} from './diningDecor';
import {bedroomArt,catArt,cornerShelf,entryCabinetDecor,galleryWallArt,brunchPosterArt} from './wallDecor';
import { portfolioScreen } from './portfolioScreen';
import { juteTexture, wickerTexture } from './textileTextures';
import { addBathtub } from './bathDecor';
import { monstera } from './monstera';
import { hallSign } from './hallSign';
import { studyChair, studyComboBoard, studyDesk, studyShelving } from './studyDecor';
import { acrylicTable, guestBed, masterBed } from './bedroomDecor';

const boxes = new Map<string, THREE.BufferGeometry>();
function applyBoxUVs(geo: THREE.BufferGeometry, material: THREE.Material, scale: number) {
  const materialMap = (material as THREE.MeshStandardMaterial).map;
  if (!materialMap) return geo;
  const out = geo.clone();
  const uv = out.getAttribute('uv'), pos = out.getAttribute('position'), normal = out.getAttribute('normal');
  if (!uv || !pos || !normal) return out;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i));
    const u = nx > .6 ? pos.getZ(i) : pos.getX(i), v = ny > .6 ? pos.getZ(i) : pos.getY(i);
    // Orient the veneer along the longest side of a shelf or upright.
    const dims=(geo as THREE.BoxGeometry).parameters
    const upright=dims&&dims.height>dims.width&&dims.height>dims.depth&&ny<.6
    uv.setXY(i,(upright?v:u)/scale,(upright?u:v)/scale);
  }
  return out;
}
const cylinder = new THREE.CylinderGeometry(1,1,1,20);
const sphere = new THREE.SphereGeometry(1,16,12);
/** Round wooden tabletop with a soft bullnose edge and planar top grain. */
function roundTopGeo(radiusMM:number,y0MM:number,y1MM:number,bevelMM=15,segments=72){
  const r=m(radiusMM),y0=m(y0MM),y1=m(y1MM),b=m(Math.min(bevelMM,(y1MM-y0MM)/2,radiusMM/4));
  const p=[
    new THREE.Vector2(0,y0),new THREE.Vector2(r-b,y0),
    new THREE.Vector2(r-b*.3,y0+b*.25),new THREE.Vector2(r,y0+b),
    new THREE.Vector2(r,y1-b),new THREE.Vector2(r-b*.3,y1-b*.25),
    new THREE.Vector2(r-b,y1),new THREE.Vector2(0,y1)
  ];
  const geo=new THREE.LatheGeometry(p,segments);
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++) if(pos.getY(i)>y1-b*.4) uv.setXY(i,pos.getX(i)/.3,pos.getZ(i)/.3);
  geo.computeVertexNormals();
  return geo;
}
/** Light-oak pedestal with vertical fluting, matching the reference coffee table. */
function flutedPedestalGeo(radiusMM:number,heightMM:number,flutes:number){
  const r=m(radiusMM),h=m(heightMM),seg=flutes*4;
  const geo=new THREE.CylinderGeometry(r,r*1.015,h,seg,1,true);
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),d=Math.hypot(x,z);
    if(d>0){const k=(d+m(5.5)*Math.cos(Math.atan2(z,x)*flutes))/d;pos.setX(i,x*k);pos.setZ(i,z*k);}
    uv.setXY(i,uv.getX(i)*(2*Math.PI*r/.3),uv.getY(i)*(h/.3));
  }
  geo.computeVertexNormals();
  return geo;
}
export interface TakeableItem {
  id: string; name: string; category: 'meat' | 'drink' | 'vegetable' | 'tool' | 'misc';
  color: string; shape: string; object: THREE.Group;
}
export function makeFurniture(f: Furniture, mats: Materials): THREE.Group {
  const g = new THREE.Group();
  g.userData.furnitureId=f.id;
  const w=f.size.w, d=f.size.d, h=f.size.h, color=f.color;
  const wood=palette.wood, dark=palette.ink, cream=palette.cream, olive=palette.olive, orange='#b26a32', metal='#b38b50';
  const fabricType=['bed','sofa','armchair','chair','bench','rug'].includes(f.type);
  const woodColors=new Set<string>([palette.wood,palette.woodDeep,palette.woodLight,'#7a5633','#e2d0ae','#b98a4f','#3d2e21','#8f5a2d']);
  const mat=(c: string) => {
    if(c===metal) return mats.metal(c);
    if(c==='#fdf6e9')return mats.get(c,.29);
    if(woodColors.has(c)||c===color&&['nightstand','bookcase','dining-table','desk','coffee-table','wardrobe','entry-cabinet'].includes(f.type)) return mats.wood(c);
    if((f.type==='sofa'||f.type==='armchair')&&c===color) return mats.leather(c);
    return fabricType ? mats.fabric(c,f.type==='rug') : mats.get(c);
  };
  function mesh(geo: THREE.BufferGeometry, material: THREE.Material, x: number,y: number,z: number) {
    const obj=new THREE.Mesh(geo,material); obj.position.set(m(x),m(y),m(z));
    obj.castShadow=true; obj.receiveShadow=true; g.add(obj); return obj;
  }
  function box(x: number,y: number,z: number,a: number,b: number,c: number,col: string, round=0) {
    if (a<=0||b<=0||c<=0) return;
    const key=[a,b,c,round].join(',');
    let geo=boxes.get(key);
    if (!geo) {
      geo=round>0 ? new RoundedBoxGeometry(m(a),m(b),m(c),2,m(Math.min(round,a/2,b/2,c/2)))
        : new THREE.BoxGeometry(m(a),m(b),m(c));
      boxes.set(key,geo);
    }
    const material=mat(col);
    geo=applyBoxUVs(geo,material,f.type==='rug'?.6:.3);
    return mesh(geo,material,x,y+b/2,z);
  }
  function ball(x: number,y: number,z: number,a: number,b: number,c: number,col: string) {
    const o=mesh(sphere,mat(col),x,y,z); o.scale.set(m(a),m(b),m(c)); return o;
  }
  function cyl(x: number,y: number,z: number,r: number,hh: number,col: string,rz=r) {
    const o=mesh(cylinder,mat(col),x,y+hh/2,z); o.scale.set(m(r),m(hh),m(rz)); return o;
  }
  const shade:THREE.BufferGeometry[]=[];
  function contact(x:number,z:number,w:number,d:number){
    shade.push(new THREE.PlaneGeometry(m(w),m(d)).rotateX(-Math.PI/2).translate(m(x),.002,m(z)));
  }
  function legs(ww: number,dd: number,hh: number,col: string=wood) {
    for (const x of [-ww/2+90,ww/2-90]) for (const z of [-dd/2+90,dd/2-90])
      {box(x,0,z,55,hh,55,col,12);contact(x,z,215,215);}
  }
  function pillow(x: number,y: number,z: number,ww: number,hh: number,dd: number,col: string,tilt=0) {
    const o=box(x,y,z,ww,hh,dd,col,Math.min(hh,dd)*.32);
    if(o){
      o.rotation.z=tilt;o.name='pillow';
      const geo=o.geometry=o.geometry.clone(),p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)*2000/ww,v=p.getZ(i)*2000/dd;
        p.setY(i,p.getY(i)*(1+.18*(1-u*u)*(1-v*v)+.024*Math.cos(9*u+v)));
      }
      geo.computeVertexNormals();
    }
  }
  const items: TakeableItem[] = [];
  function addItem(category: TakeableItem['category'], label: string, color: string, shape: string, x: number, y: number, z: number,
    build: (part: (geo: THREE.BufferGeometry, col: string, px: number, py: number, pz: number, rx?: number, ry?: number, rz?: number) => THREE.Mesh) => void) {
    const group = new THREE.Group();
    group.name = 'item:' + items.length;
    group.position.set(m(x), m(y), m(z));
    const part = (geo: THREE.BufferGeometry, col: string, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, mat(col));
      mesh.position.set(m(px), m(py), m(pz));
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    build(part);
    g.add(group);
    items.push({ id: group.name, name: label, category, color, shape, object: group });
  }
  function frameArt() {
    box(0,0,0,w,h,d,wood,8);
    box(0,24,d/2+4,w-48,h-48,12,'#f8ecd6');
    box(0,55,d/2+12,w-110,h-110,8,'#d9c39a');
    const z=d/2+19, iw=w-130, ih=h-130;
    box(-iw*.21,65,z,iw*.32,ih*.50,5,olive,5);
    box(iw*.18,65,z+2,iw*.35,ih*.32,5,'#a8632c',5);
    const sun=ball(iw*.18,65+ih*.68,z+4,iw*.13,ih*.14,5,palette.gold);
    sun.castShadow=false;
  }
  const z0Hanging=(depth: number) => -depth * .08;
  function hingedDoor(hingeX: number, y0: number, z0: number, width: number, height: number, side: -1 | 1, col: string, louvered = false) {
    // A door leaf is kept as its own Group so the interaction runtime can swing it open.
    const group = new THREE.Group();
    group.position.set(m(hingeX), m(y0), m(z0));
    const leafMat = mat(col);
    const leafGeo = applyBoxUVs(new RoundedBoxGeometry(m(width), m(height), m(18), 2, m(6)), leafMat, .3);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(m(-side * width / 2), m(height / 2), 0);
    leaf.castShadow = true; leaf.receiveShadow = true;
    group.add(leaf);
    if (louvered) {
      const slatMat = mats.wood('#6b452a'), slats = Math.max(8, Math.floor((height - 110) / 55));
      const slatGeo = new THREE.BoxGeometry(m(width - 34), m(9), m(7));
      for (let i = 0; i < slats; i++) {
        const slat = new THREE.Mesh(slatGeo, slatMat);
        slat.position.set(m(-side * width / 2), m(55 + i * (height - 110) / (slats - 1)), m(11));
        slat.castShadow = true; slat.receiveShadow = true;
        group.add(slat);
      }
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(m(16), m(16), m(16), 14), slatMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(m(-side * (width - 52)), m(height * .5), m(18));
      knob.castShadow = true;
      group.add(knob);
    } else {
      const handle = new THREE.Mesh(new RoundedBoxGeometry(m(22), m(105), m(28), 2, m(8)), mats.metal(metal));
      handle.position.set(m(-side * (width - 52)), m(height * .46), m(10));
      handle.castShadow = true; handle.receiveShadow = true;
      group.add(handle);
    }
    group.userData.openSign = side;
    g.add(group);
    return group;
  }
  switch(f.type) {
    case 'bed': {
      if(f.id==='F01'){g.add(masterBed(w,d,h,mats));break;}
      if(f.id==='F05'){g.add(guestBed(w,d,h,mats));break;}
      legs(w-90,d-80,180);
      box(0,130,0,w,310,d,color,65);
      box(0,210,-d/2+65,w, h-210,130,olive,55);
      box(0,410,0,w-80,270,d-80,'#f8ecd6',90);
      box(0,650,d*.15,w-60,155,d*.66,color,75);
      box(0,794,d*.31,w-55,28,d*.14,'#b98a4f',12);
      for(let i=0;i<5;i++) box(0,806,d*(.04+i*.047),w-100,5,9,'#f4e0bb',2);
      for (const x of [-w*.24,w*.24]) pillow(x,670,-d*.32,w*.42,190,d*.20,'#f6ead7');
      pillow(w*.27,800,d*.05,w*.20,125,d*.12,orange,-.08);
      break;
    }
    case 'sofa': case 'armchair': case 'chair': {
    if (f.id==='F13') { g.add(studyChair(w,d,h,mats)); break; }
    if (f.id==='F18'||f.id==='F19') {
      const single=f.id==='F19', frame='#7a4f2e', armW=single?165:290, count=single?1:3;
      const legX=single?w/2-105:w/2-140, legZ=single?d/2-105:d/2-120;
      for (const x of [-legX,legX]) for (const z of [-legZ,legZ])
        box(x,0,z,75,115,75,frame,10);
      box(0,115,0,w-80,60,d-90,frame,10);
      box(0,175,0,w-40,150,d-40,color,26);
      box(0,175,-d/2+30,w-40,h-175,120,color,32);
      for (const s of [-1,1]) {
        box(s*(w/2-armW/2),175,0,armW,410,d-20,color,55);
        box(s*(w/2-12),175,0,18,290,d-70,frame,5);
      }
      const cw=(w-armW*2-20)/count;
      for (let i=0;i<count;i++) {
        const x=-w/2+armW+10+cw*(i+.5);
        box(x,320,75,cw-16,185,d-165,color,55);
        box(x,470,-d/2+175,cw-16,360,195,color,60);
        box(x,498,d/2-118,cw-120,4,4,'#332f2b');
      }
      break;
    }
    if (f.type==='chair') {
        legs(w,d,h*.47,wood);
        box(0,h*.42,0,w,h*.13,d,color,45);
        box(0,h*.48,-d/2+45,w,h*.52,85,color,40);
        break;
      }
      legs(w-80,d-70,150,dark);
      box(0,120,0,w,h*.26,d,color,55);
      box(0,h*.28,-d/2+100,w,h*.72,200,color,75);
      for (const x of [-w/2+95,w/2-95])
        box(x,h*.27,0,190,h*.53,d,color,65);
      const count=f.type==='sofa'?3:1, cw=(w-380)/count;
      for(let i=0;i<count;i++)
        {const pad=box(-w/2+190+cw*(i+.5),h*.46,d*.10,cw-12,h*.19,d*.68,'#e5d0a6',55);if(pad)pad.name='seat'+i;}
      pillow(-w*.27,h*.61,-d*.19,Math.min(340,w*.34),h*.35,115,orange,.12);
      if(f.type==='sofa'||f.type==='armchair') {
        for(let i=0;i<count;i++) box(-w/2+190+cw*(i+.5),h*.46,d*.42,cw-35,12,12,'#a8632c',5);
      }
      if(count===3){
        const fold=mats.fabric('#b1774a');
        for(let i=0;i<5;i++){
          const z=d*(.05+i*.044),x=-w/2+98;
          const drape=box(x,h*.793+Math.sin(i*2)*4,z,228,23,d*.052,orange,10);
          if(drape)drape.material=fold;
          const end=box(x-109,h*.495,z,22,h*.315,d*.052,orange,9);
          if(end)end.material=fold;
        }
      }
      if(count===3) pillow(w*.30,h*.61,-d*.18,300,h*.35,110,palette.blue,-.12);
      break;
    }
    case 'desk': case 'dining-table': case 'coffee-table': case 'side-table': case 'bench': case 'shoe-bench': {
      if(f.id==='F12'){g.add(studyDesk(w,d,h,mats));break;}
      if(f.id==='F04'){g.add(acrylicTable(w,d,h,mats));break;}
      const top=f.type==='bench'||f.type==='shoe-bench'?color:(f.type==='side-table'?'#e2d0ae':color);
      if(f.id==='F20'||f.id==='F21'){
        const big=f.id==='F20',rad=Math.min(w,d)/2,topTh=big?78:56,pedH=h-topTh;
        const baseRad=big?rad*.35:rad*.32,walnut='#6b4327',oak='#d9b98d';
        mesh(flutedPedestalGeo(baseRad,pedH,big?36:24),mats.wood(oak),0,pedH/2,0);
        cyl(0,0,0,baseRad*.96,9,'#c29b6c');
        mesh(roundTopGeo(rad,pedH,h,big?16:12),mats.wood(walnut),0,0,0);
        if(big){
          const inlay=rad*.56;
          mesh(roundTopGeo(inlay,h-2,h+5,3,64),mats.wood(oak),0,0,0);
          const ring=new THREE.Mesh(new THREE.TorusGeometry(m(inlay),m(2.5),6,64),mats.wood('#8c5b34'));
          ring.rotation.x=Math.PI/2;ring.position.y=m(h+5);ring.castShadow=true;g.add(ring);
          // Woven rattan tissue box resting on the light-oak inlay.
          const wicker=new THREE.MeshStandardMaterial({map:wickerTexture(),color:'#e6bd86',roughness:.88});
          mesh(new RoundedBoxGeometry(m(275),m(112),m(158),2,m(14)),wicker,0,h+61,0);
          box(0,h+111,0,282,11,164,'#a87945',4);
          box(0,h+120,0,108,4,26,'#5c3d22');
          const tissueMat=new THREE.MeshBasicMaterial({color:'#fffef9',side:THREE.DoubleSide});
          for(const [sx,sz,rx,ry,rz] of [[-18,-6,-.42,.28,.40],[20,8,-.22,-.34,-.36],[2,2,-.55,.06,-.12]]){
            const sheet=new THREE.Mesh(new THREE.PlaneGeometry(m(78),m(52)),tissueMat);
            sheet.position.set(m(sx),m(h+142),m(sz));
            sheet.rotation.set(rx,ry,rz);g.add(sheet);
          }
        }else{
          // Iced coffee cup with straw, as on the smaller companion table.
          const cy=h+3;
          const cup=new THREE.Mesh(new THREE.CylinderGeometry(m(38),m(29),m(115),28,1,true),
            new THREE.MeshPhysicalMaterial({color:'#ffffff',transparent:true,opacity:.32,roughness:.12,depthWrite:false}));
          cup.position.set(0,m(cy+58),0);g.add(cup);
          const coffee=new THREE.Mesh(new THREE.CylinderGeometry(m(34),m(26),m(86),24),mats.get('#7a4a28',.35));
          coffee.position.set(0,m(cy+45),0);coffee.castShadow=true;g.add(coffee);
          const foam=new THREE.Mesh(new THREE.CylinderGeometry(m(34),m(34),m(4),24),mats.get('#dfc3a2',.6));
          foam.position.set(0,m(cy+89),0);g.add(foam);
          for(let i=0;i<3;i++){
            const ice=new THREE.Mesh(new THREE.BoxGeometry(m(17),m(17),m(17)),mats.get('#f4f7f5',.2));
            ice.position.set(m((i-1)*14),m(cy+86+(i%2)*8),m((i%2?1:-1)*9));
            ice.rotation.set(.3*i,.5*i,.2);g.add(ice);
          }
          const lid=new THREE.Mesh(new THREE.CylinderGeometry(m(41),m(39),m(8),28),mats.get('#fbf7f0',.45));
          lid.position.set(0,m(cy+117),0);lid.castShadow=true;g.add(lid);
          const straw=new THREE.Mesh(new THREE.CylinderGeometry(m(4.5),m(4.5),m(165),10),mats.get('#f7f0e4',.5));
          straw.position.set(m(12),m(cy+165),0);straw.rotation.z=-.14;straw.castShadow=true;g.add(straw);
        }
        break;
      }
      if(f.type==='dining-table'){
        legs(w*.54,d*.66,h-52);
        box(0,h-56,0,w,56,d,top,22);
        addDiningDecor(g,w,d,h,mats);
        // Pendant with a recessed opal diffuser.
        cyl(0,2030,0,5,565,dark);
        mesh(new THREE.CylinderGeometry(.081,.216,.153,36),mats.metal(metal),0,1980,0);
        ball(0,1904,0,175,32,175,'#fdf6e9').material=mats.get('#fff6de',.6);
        break;
      }
      if(f.type==='coffee-table'){
        cyl(-w*.035,h,-d*.23,43,79,'#fdf6e9');
        for(let i=0;i<7;i++){
          const a=i*2.4;
          const leaf=ball(-w*.035+Math.cos(a)*27,h+111,-d*.23+Math.sin(a)*27,13,49,20,i%2?'#85924f':'#586937');
          leaf.rotation.set(Math.sin(a)*.85,0,-Math.cos(a)*.85);
        }
        box(-w*.27,h,0,245,29,176,olive,7);
        box(-w*.27,h+5,0,247,19,172,cream,2);
        cyl(w*.25,h,0,70,7,wood);
        cyl(w*.25,h+7,0,46,86,'#fdf6e9');
        cyl(w*.25,h+93,0,40,1,'#492818');
        mesh(new THREE.TorusGeometry(.028,.007,8,24),mat('#fdf6e9'),w*.25+45,h+51,0);
      }
      if(f.type==='desk'){
        box(0,h,d*.27,394,14,136,dark,6);
        for(let i=0;i<14;i++)for(let j=0;j<5;j++)
          box((i-6.5)*26,h+14,d*.27+(j-2)*24,23,4,20,'#d8cabc',2);
        ball(275,h+14,d*.25,32,21,55,cream);
      }
      legs(w-40,d-40,h-80);
      box(0,h-95,0,w,95,d,top, f.type==='bench'?55:30);
      break;
    }
    case 'wardrobe': {
      box(0,0,0,w*.9,80,d*.88,wood,12);
      // Hollow shell so opened doors reveal shelves and hanging clothes.
      box(0,65,-d/2+22,w-16,h-90,26,'#3d2e21',10);
      box(-w/2+20,65,0,40,h-90,d,color,14);
      box(w/2-20,65,0,40,h-90,d,color,14);
      box(0,h-30,0,w,30,d,color,14);
      box(0,65,0,w-30,20,d*.9,wood,6);
      box(0,430,0,w-100,20,d*.8,wood,6);
      box(0,900,0,w-100,20,d*.8,wood,6);
      const rodY=h*.80;
      box(0,rodY,0,w-110,18,18,metal,6);
      const clothes:[number,number,string][]=[
        [-w*.31,560,'#b26a32'],[-w*.16,640,'#5b6023'],[-w*.02,600,'#f1e4cd'],
        [w*.13,700,palette.blue],[w*.28,540,'#cc5a03'],
      ];
      for(const [x,hh,cc] of clothes) box(x,rodY-hh,z0Hanging(d),w*.12,hh,d*.14,cc,18);
      for(const x of [-w*.26,0,w*.24]) {
        box(x,920,0,w*.20,55,d*.42,'#f1e4cd',12);
        box(x,978,0,w*.17,22,d*.35,['#b26a32','#5b6023','#265866'][Math.round((x/w+.5)*2)]||'#d2b487',8);
      }
      for(const x of [-w*.22,w*.22]) box(x,452,0,w*.22,48,d*.34,wood,10);
      const doorW=(w-28)/2, doorH=h-125;
      g.userData.doors=[
        hingedDoor(-w/2+10,95,d/2+10,doorW,doorH,-1,color),
        hingedDoor(w/2-10,95,d/2+10,doorW,doorH,1,color),
      ];
      break;
    }
    case 'fridge': {
      box(0,0,0,w*.9,80,d*.88,wood,12);
      box(0,65,-d/2+20,w-16,h-90,26,'#e9e4d8',10);
      box(-w/2+20,65,0,40,h-90,d,color,14);
      box(w/2-20,65,0,40,h-90,d,color,14);
      box(0,h-30,0,w,30,d,color,14);
      box(0,80,0,w-40,20,d*.84,'#e9e4d8',8);
      box(0,h-90,-d/2+45,w-120,12,30,'#e9f6ff',4);
      for(const y of [590,1010,1430]) {
        box(0,y,0,w-80,14,d*.72,'#d6d2c8',4);
      }
      box(0,440,d*.28,w-110,155,18,'#e4e0d4',8);
      // Keep the can at the front of the reachable shelf.
      addItem('drink','可乐','#c33d2e','can',167,1024,d*.36-43,p=>{
        p(new THREE.CylinderGeometry(m(32),m(32),m(120),14),'#c33d2e',0,60,0);
        p(new THREE.CylinderGeometry(m(30),m(30),m(8),14),'#d9d9d9',0,124,0);
      });
      addItem('drink','牛奶','#f2efe4','carton',-65,1444,50,p=>{
        p(new THREE.BoxGeometry(m(82),m(145),m(82)),'#f2efe4',0,72,0);
        p(new THREE.BoxGeometry(m(84),m(34),m(84)),'#5b8ab5',0,112,0);
      });
      addItem('drink','橙汁','#e58b28','bottle',70,1444,55,p=>{
        p(new THREE.CylinderGeometry(m(36),m(38),m(145),14),'#e58b28',0,72,0);
        p(new THREE.CylinderGeometry(m(18),m(22),m(35),12),'#e58b28',0,162,0);
        p(new THREE.CylinderGeometry(m(15),m(15),m(12),12),'#d05d26',0,184,0);
      });
      addItem('drink','绿茶','#7d9a44','bottle',195,1444,60,p=>{
        p(new THREE.CylinderGeometry(m(30),m(32),m(150),14),'#7d9a44',0,75,0);
        p(new THREE.CylinderGeometry(m(13),m(16),m(28),12),'#7d9a44',0,164,0);
        p(new THREE.CylinderGeometry(m(14),m(14),m(10),12),'#e2d8a8',0,182,0);
      });
      // Middle shelf: meat and eggs.
      addItem('meat','牛肉','#a53933','meat',-190,1024,55,p=>{
        p(new THREE.BoxGeometry(m(120),m(70),m(95)),'#a53933',0,35,0);
        p(new THREE.BoxGeometry(m(122),m(14),m(96)),'#eed7c6',0,68,0);
      });
      addItem('meat','猪排','#d47a78','meat',-50,1024,60,p=>{
        p(new THREE.BoxGeometry(m(118),m(36),m(105)),'#d47a78',0,18,0);
        p(new THREE.BoxGeometry(m(120),m(9),m(107)),'#f2ddd2',0,36,0);
      });
      addItem('meat','香肠','#9c4a35','sausage',85,1024,55,p=>{
        p(new THREE.CylinderGeometry(m(20),m(20),m(65),12),'#9c4a35',-32,22,0,0,0,Math.PI/2);
        p(new THREE.CylinderGeometry(m(20),m(20),m(65),12),'#a8553c',32,22,0,0,0,Math.PI/2);
      });
      addItem('meat','鸡蛋','#e7d5ad','eggs',205,1024,55,p=>{
        p(new THREE.BoxGeometry(m(110),m(34),m(90)),'#cbb389',0,17,0);
        for(const [ex,ez] of [[-28,-20],[28,-20],[-28,20],[28,20]])
          p(new THREE.SphereGeometry(m(17),10,8),'#f4e6cf',ex,40,ez).scale.y=.85;
      });
      // Bottom shelf: vegetables.
      addItem('vegetable','番茄','#cb3f2d','round',-195,604,60,p=>{
        p(new THREE.SphereGeometry(m(46),12,10),'#cb3f2d',0,46,0).scale.y=.88;
        p(new THREE.CylinderGeometry(m(5),m(5),m(14),6),'#54703a',0,88,0);
      });
      addItem('vegetable','胡萝卜','#df7a29','carrot',-60,604,55,p=>{
        p(new THREE.ConeGeometry(m(21),m(125),10),'#df7a29',0,23,0,0,0,Math.PI/2);
        p(new THREE.SphereGeometry(m(16),8,6),'#5b7b3c',-66,23,0).scale.set(1.2,.6,.6);
      });
      addItem('vegetable','西兰花','#557a3a','round',75,604,55,p=>{
        p(new THREE.CylinderGeometry(m(14),m(18),m(55),10),'#9bb473',0,28,0);
        p(new THREE.SphereGeometry(m(48),12,10),'#557a3a',0,72,0).scale.y=.8;
      });
      addItem('vegetable','青菜','#396b36','leafy',200,604,55,p=>{
        for(let i=0;i<4;i++) p(new THREE.SphereGeometry(m(28),8,6),i%2?'#4b843e':'#396b36',(i-1.5)*18,42+(i%2)*8,(i%2)*14).scale.set(.8,1.5,.55);
        p(new THREE.CylinderGeometry(m(9),m(11),m(40),8),'#b8cf9a',0,20,0);
      });
      const doorH=h-125, doorW=w-30;
      g.userData.doors=[hingedDoor(w/2-10,95,d/2+10,doorW,doorH,1,color)];
      break;
    }
    case 'entry-cabinet': {
      // Hollow shoe cabinet: hinged leaves reveal two shelves with takeable items.
      box(0,0,0,w*.9,80,d*.88,wood,12);
      box(0,65,-d/2+22,w-16,h-90,26,'#3d2e21',10);
      box(-w/2+20,65,0,40,h-90,d,color,14);
      box(w/2-20,65,0,40,h-90,d,color,14);
      box(0,h-30,0,w,30,d,color,14);
      for(const y of [380,720]) box(0,y,0,w-80,18,d*.8,wood,6);
      addItem('misc','钥匙','#c9a227','key',-520,400,60,p=>{
        p(new THREE.SphereGeometry(m(22),10,8),'#c9a227',0,22,0);
        p(new THREE.BoxGeometry(m(12),m(58),m(12)),'#c9a227',0,-18,0);
        p(new THREE.BoxGeometry(m(30),m(10),m(10)),'#c9a227',14,-40,0);
      });
      addItem('misc','棒球帽','#a8632c','hat',-140,400,60,p=>{
        p(new THREE.SphereGeometry(m(90),12,10),'#a8632c',0,38,0).scale.set(1,.55,1);
        p(new THREE.CylinderGeometry(m(120),m(120),m(12),14),'#8a4a24',0,14,26);
      });
      addItem('misc','围巾','#b26a32','scarf',220,400,60,p=>{
        p(new THREE.TorusGeometry(m(55),m(20),8,16),'#b26a32',0,32,0,Math.PI/2);
        p(new THREE.BoxGeometry(m(22),m(80),m(18)),'#c77a3c',48,0,12);
      });
      addItem('misc','运动鞋','#f1e4cd','shoe',560,400,60,p=>{
        for(const z of [-38,38]) {
          p(new THREE.BoxGeometry(m(150),m(58),m(70)),'#f1e4cd',0,28,z);
          p(new THREE.BoxGeometry(m(152),m(16),m(72)),'#d9d2c2',0,10,z);
        }
      });
      addItem('misc','雨伞','#3c6b8a','umbrella',-420,740,60,p=>{
        p(new THREE.CylinderGeometry(m(9),m(9),m(260),8),'#8c5a34',0,10,0,Math.PI/2);
        p(new THREE.SphereGeometry(m(70),10,8),'#3c6b8a',0,80,0).scale.set(1,.45,.6);
      });
      addItem('misc','手提包','#7a5633','bag',180,740,60,p=>{
        p(new THREE.BoxGeometry(m(220),m(160),m(90)),'#7a5633',0,82,0);
        p(new THREE.TorusGeometry(m(52),m(10),8,16,Math.PI),'#4a3625',0,178,0);
      });
      const panels=Math.max(2,Math.round(w/600)),pw=w/panels;
      g.userData.doors=Array.from({length:panels},(_,i)=>
        hingedDoor(-w/2+10+i*pw,95,d/2+10,pw-14,h-125,-1,color,true));
      g.add(entryCabinetDecor(w,d,h,mats));
      break;
    }
    case 'nightstand': case 'bookcase': case 'counter': case 'vanity': {
      if(f.id==='F14'){g.add(studyShelving(w,d,h,mats));break;}
      if(f.type==='nightstand'){
        cyl(-w*.2,h,-35,81,18,metal);cyl(-w*.2,h+18,-35,10,224,metal);
        mesh(new THREE.CylinderGeometry(.075,.112,.146,32),mats.fabric('#ffdfad'),-w*.2,h+230,-35);
        box(w*.21,h,58,142,27,202,olive,5);
        box(w*.21,h+27,58,146,18,203,orange,4);
        const dial=mesh(new THREE.CylinderGeometry(.055,.055,.038,32),mat(metal),w*.21,h+100,58)
        dial.rotation.x=Math.PI/2
        const face=mesh(new THREE.CircleGeometry(.047,32),mat('#fdf6e9'),w*.21,h+100,78)
        face.castShadow=false
        box(w*.21+11,h+99,80,25,4,3,dark)
        box(w*.21,h+100,80,4,31,3,dark)
      }
      box(0,65,0,w,h-(f.type==='counter'||f.type==='vanity'?100:65),d,color,25);
      box(0,0,0,w*.9,80,d*.88,wood,12);
      const panels=f.type==='counter'?Math.max(2,Math.round(w/600)):1;
      for(let i=0;i<panels;i++) {
        const x=-w/2+(i+.5)*w/panels;
        box(x,95,d/2+7,w/panels-14,h-125,18,color,7);
        box(x+w/panels*.27,h*.48,d/2+25,22,105,28,metal,8);
      }
      if(f.type==='bookcase') {
        for(let row=0;row<4;row++) {
          box(0,130+row*(h-220)/4,d/2+20,w-45,40,100,wood);
          for(let j=0;j<9;j++) {
            const x=-w/2+90+j*(w-150)/9;
            box(x,170+row*(h-220)/4,d/2+55,(w-180)/12,180+(j%3)*30,65,
              ['#a8632c','#5b6023','#d3b583','#8a4a24'][j%4],3);
          }
        }
      }
      if(f.type==='counter'||f.type==='vanity') {
        box(0,h-35,0,w+20,35,d+20,'#f8ecd6',12);
        const bw=f.type==='counter'?500:w*.68;
        box(-w*.14,h+1,0,bw,12,d*.65,'#3c352d',10);
        box(-w*.14,h+12,0,bw*.80,9,d*.48,'#e6d5b5',12);
        cyl(-w*.14,h+10,-d*.33,22,160,metal);
        box(-w*.14,h+145,-d*.24,35,32,140,metal,12);
      }
      if(f.type==='counter') {
        // Gas hob, wok, stockpot and utensils.
        box(w*.15,h,-d*.06,620,20,430,'#2c2722',12);
        for(const [sx,sz] of [[-160,-105],[160,-105],[-160,105],[160,105]])
          cyl(w*.15+sx,h+20,-d*.06+sz,64,8,'#575047');
        cyl(w*.15-160,h+30,-d*.06-105,132,86,'#3b3835',112);
        box(w*.15+10,h+95,-d*.06-105,180,18,26,'#4a3625',8);
        cyl(w*.15+160,h+30,-d*.06+105,108,125,metal);
        ball(w*.15+160,h+155,-d*.06+105,108,18,108,metal);
        ball(w*.15+160,h+173,-d*.06+105,16,13,16,dark);
        // Chopping board, knife and seasoning jars.
        box(w*.41,h+2,d*.16,300,22,220,'#c69a63',10);
        box(w*.41-60,h+30,d*.16,150,6,55,'#d8d5cd',2);
        box(w*.41-135,h+30,d*.16,65,20,24,'#4a3625',6);
        for(const [i,cc] of ['#9e4a26','#d9c089','#5b6f3c'].entries())
          cyl(w*.26+i*62,h+10,-d*.36,18,90,cc);
        // Stacked bowls, hanging utensils and range hood.
        for(let i=0;i<3;i++) cyl(-w*.45,h+4+i*26,-d*.28,66,24,'#f0e6d2');
        box(w*.15,h+690,-d*.42,900,16,24,metal,6);
        for(const [i,cc] of ['#4a453f','#8c5a34','#c0b49c'].entries())
          box(w*.15-250+i*180,h+470,-d*.40,22,220,14,cc,5);
        box(w*.15,h+620,-d*.36,840,120,340,'#9c988f',14);
        box(w*.15,h+740,-d*.34,260,180,240,'#9c988f',8);
        // Small items on the counter that can be picked up.
        addItem('tool','汤勺','#b38b50','tool',-w*.44,h+8,d*.26,p=>{
          p(new THREE.CylinderGeometry(m(8),m(8),m(210),8),'#8c5a34',0,105,0);
          p(new THREE.SphereGeometry(m(28),10,8),'#b38b50',0,220,0).scale.set(1,.55,.8);
        });
        addItem('drink','玻璃杯','#9ec8d4','cup',-w*.38,h+8,d*.26,p=>{
          p(new THREE.CylinderGeometry(m(32),m(26),m(95),14),'#9ec8d4',0,48,0);
        });
        addItem('vegetable','苹果','#c94432','round',-w*.33,h+8,d*.26,p=>{
          p(new THREE.SphereGeometry(m(38),12,10),'#c94432',0,38,0).scale.y=.92;
          p(new THREE.CylinderGeometry(m(4),m(4),m(16),6),'#5b4a2e',0,76,0);
        });
      }
      break;
    }
    case 'bathtub': {
      addBathtub(g,mats,w,d,h,color);
      break;
    }
    case 'shower': {
      box(0,0,0,w,55,d,'#b9a17f',15);
      box(w*.25,55,-d*.27,100,8,100,dark,8);
      const glass=new THREE.MeshPhysicalMaterial({color:'#e2d2b3',transparent:true,opacity:.22,roughness:.15,side:THREE.DoubleSide,depthWrite:false});
      const pane=mesh(new THREE.BoxGeometry(m(w),m(h-70),m(12)),glass,0,(h+70)/2,-d/2+12);
      pane.castShadow=false;
      const side=mesh(new THREE.BoxGeometry(m(12),m(h-70),m(d)),glass,-w/2+12,(h+70)/2,0);
      side.castShadow=false;
      for (const x of [-w/2,w/2]) box(x,45,-d/2,22,h-45,22,metal);
      box(0,h-20,-d/2,w,20,22,metal);
      cyl(-w*.25,850,-d/2+45,22,1150,metal);
      cyl(-w*.25,1850,-d/2+150,115,30,metal);
      break;
    }
    case 'toilet': {
      box(0,0,d*.06,w*.60,h*.22,d*.58,'#f4ead7',75);
      ball(0,h*.38,d*.12,w*.43,h*.20,d*.40,'#fbf3e4');
      ball(0,h*.53,d*.13,w*.36,h*.055,d*.32,'#e7dac2');
      box(0,h*.22,-d*.34,w*.87,h*.78,d*.27,'#f4ead7',45);
      break;
    }
    case 'rug': {
      if (f.id==='F17'||w>=2500) {
        box(0,0,0,w,h,d,color,8);
        const weave=new THREE.Mesh(new THREE.PlaneGeometry(m(w-4),m(d-4)),
          new THREE.MeshStandardMaterial({map:juteTexture(),roughness:1,side:THREE.DoubleSide}));
        weave.rotation.x=-Math.PI/2;weave.position.y=m(h+.4);weave.receiveShadow=true;g.add(weave);
        const fringe=mat('#cbbca0'),step=78,len=95;
        for (let x=-w/2+30;x<=w/2-30;x+=step) for (const s of [-1,1]) {
          const t=new THREE.Mesh(new THREE.BoxGeometry(m(9),m(4),m(len)),fringe);
          t.position.set(m(x),m(3),m(s*(d/2+len/2-6)));
          t.rotation.y=((Math.round(x)%5)-2)*.015;
          t.castShadow=true;g.add(t);
        }
        for (let z=-d/2+30;z<=d/2-30;z+=step) for (const s of [-1,1]) {
          const t=new THREE.Mesh(new THREE.BoxGeometry(m(len),m(4),m(9)),fringe);
          t.position.set(m(s*(w/2+len/2-6)),m(3),m(z));
          t.castShadow=true;g.add(t);
        }
        break;
      }
      box(0,0,0,w,h,d,color,12);
      for(let i=0;i<3;i++) {
        const inset=45+i*32;
        const cc=i%2?olive:'#f0d49f';
        for(const z of [-d/2+inset,d/2-inset]) box(0,h,z,w-2*inset,2,9,cc);
        for(const x of [-w/2+inset,w/2-inset]) box(x,h,0,9,2,d-2*inset,cc);
      }
      break;
    }
    case 'plant': {
      if(f.id==='F22'){ monstera(g,w,d,h,mats); break; }
      cyl(0,0,0,w*.31,h*.25,'#9b6a3e');
      cyl(0,h*.24,0,w*.34,h*.04,'#7a4f2d');
      cyl(0,h*.28,0,w*.28,h*.01,'#3e3225');
      for(let i=0;i<25;i++) {
        const angle=i*2.39996,reach=w*(.18+(i%5)*.07),hh=h*(.38+(i%4)*.095);
        const width=w*(.12+(i%3)*.025),vertices:number[]=[],uvs:number[]=[],indices:number[]=[];
        for(let row=0;row<=8;row++) {
          const t=row/8,spread=Math.sin(Math.PI*t)**.72*width/2;
          for(let col=0;col<=2;col++) {
            const side=col-1;
            vertices.push(m(side*spread),m(hh*t),m(reach*t*t+(1-Math.abs(side))*spread*.24));
            uvs.push(col/2,t);
          }
        }
        for(let row=0;row<8;row++)for(let col=0;col<2;col++) {
          const n=row*3+col;indices.push(n,n+3,n+1,n+1,n+3,n+4);
        }
        const geo=new THREE.BufferGeometry();geo.setIndex(indices);
        geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
        geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.computeVertexNormals();
        const leafMat=mat(['#4f5a34','#667244','#7c8550','#3e4829'][i%4]);leafMat.side=THREE.DoubleSide;
        const leaf=mesh(geo,leafMat,0,h*.27,0);leaf.rotation.y=angle;leaf.castShadow=false;
      }
      break;
    }
    case 'floor-lamp': case 'desk-lamp': {
      cyl(0,0,0,w*.42,35,metal);
      cyl(0,35,0,Math.max(12,w*.055),h*.72,metal);
      const shade=new THREE.CylinderGeometry(m(w*.23),m(w*.48),m(h*.24),24);
      mesh(shade,mat('#f0d09a'),0,h*.86,0);
      ball(0,h*.76,0,w*.13,h*.035,w*.13,'#fff1c7');
      break;
    }
    case 'wall-art':
      if(f.id==='F39')g.add(bedroomArt('boat',w,d,h,mats));
      else if(f.id==='F41')g.add(bedroomArt('butterfly',w,d,h,mats));
      else if(f.id==='F40')g.add(bedroomArt('rabbit',w,d,h,mats));
      else if(f.id==='F44')g.add(catArt(w,d,h,mats));
      else if(f.id==='F43')g.add(brunchPosterArt(w,d,h,mats));
      else if(f.id==='HALL-STONE-SIGN')g.add(hallSign(w,d,h,mats));
      else if(f.id==='F42')g.add(studyComboBoard(w,d,h,mats));
      else frameArt();
      break;
    case 'corner-shelf': cornerShelf(g,w,d,h,mats); break;
    case 'wall-clock': addWallClock(g,w,d,h,mats); break;
    case 'full-length-mirror': {
      box(0,0,0,w,h,d,wood,18);
      const o=box(0,25,d/2+6,w-50,h-50,14,'#b7a383',12);
      if(o) o.material=mats.get('#b7a383',.20,.35);
      box(-w*.30,80,d/2+16,12,h-160,3,'#f5e7cb');
      break;
    }
    case 'beach-gallery-art': {
      g.add(galleryWallArt(w,d,h,mats));
      break;
    }
    case 'portfolio-tv': {
      // A low media console and a thin display, facing the sofa (+Z).
      legs(w*.92,d*.87,130,wood);
      box(0,115,0,w,330,d,color,24);
      box(0,438,0,w+35,38,d+20,wood,12);
      for(const x of [-w*.33,0,w*.33]){
        box(x,155,d/2+5,w*.32,245,15,'#7a5633',8);
        box(x,335,d/2+17,105,14,15,metal,6);
      }
      box(0,477,0,w*.35,22,d*.65,dark,10);
      box(0,495,-d*.08,w*.07,180,55,dark,10);
      const sw=w*.96, sh=sw*9/16, bottom=h-sh;
      box(0,bottom,0,sw+30,sh+18,65,'#242521',16);
      const screen=portfolioScreen(m(sw-24),m(sw-24)*9/16);
      screen.position.set(0,m(bottom+sh/2+8),m(35));
      screen.name='portfolio-display';g.add(screen);
      const led=new THREE.Mesh(new THREE.SphereGeometry(.0045,12,8),new THREE.MeshBasicMaterial({color:0xca5739}));
      led.position.set(m(sw*.42),m(bottom+10),.034);
      led.name='tv-led';g.add(led);
      for(let j=0;j<3;j++)box(-w*.403,476+j*23,60,202-j*11,22,135,['#917052','#44574e','#d5be98'][j],5);
      break;
    }
    case 'monitor': {
      box(0,0,0,w*.35,20,d,'#2c2620',10);
      box(0,15,-d*.10,w*.08,h*.32,d*.23,dark,8);
      box(0,h*.22,0,w,h*.78,d*.25,dark,20);
      box(0,h*.27,d*.14,w*.93,h*.66,8,'#3d4d4a',5);
      break;
    }
    case 'books': {
      for(let i=0;i<3;i++) {
        box(i*7-7,i*h/3,0,w,h/3,d,['#a8632c','#5b6023','#265866'][i],5);
        box(i*7-7,i*h/3+6,d/2+2,w*.91,h/3-12,5,cream);
      }
      break;
    }
    default: box(0,0,0,w,h,d,color,20);
  }
  // Batch the static pieces of each item by material while keeping the item selectable.
  const batches=new Map<string, { material: THREE.Material; shadow: boolean; meshes: THREE.Mesh[] }>();
  for(const child of [...g.children]) {
    if(child.name || !(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
    const key=child.material.uuid+'|'+child.castShadow;
    const batch=batches.get(key) ?? {material:child.material,shadow:child.castShadow,meshes:[] as THREE.Mesh[]};
    batch.meshes.push(child); batches.set(key,batch);
  }
  for(const batch of batches.values()) {
    if(batch.meshes.length<2) continue;
    const geos=batch.meshes.map(obj=>{
      obj.updateMatrix();
      const geo=obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      return geo.applyMatrix4(obj.matrix);
    });
    const merged=mergeGeometries(geos,false);
    geos.forEach(geo=>geo.dispose());
    if(!merged) continue;
    batch.meshes.forEach(obj=>g.remove(obj));
    const obj=new THREE.Mesh(merged,batch.material);
    obj.castShadow=batch.shadow; obj.receiveShadow=true; g.add(obj);
  }
  if(shade.length){
    contact(0,0,w*1.34,d*1.44);
    const ao=new THREE.Mesh(mergeGeometries(shade),mats.contact());
    ao.name="footprint";ao.raycast=()=>{};g.add(ao);shade.forEach(x=>x.dispose());
  }
  g.userData.items=items;
  g.position.set(m(f.position[0]),m(f.elevation),m(f.position[1]));
  g.rotation.y=-radians(f.rotation);
  return g;
}
