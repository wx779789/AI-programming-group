import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Furniture } from '../state/model';
import { metres as m, radians } from '../state/units';
import { Materials } from './materials';

const boxes = new Map<string, THREE.BufferGeometry>();
const cylinder = new THREE.CylinderGeometry(1,1,1,20);
const sphere = new THREE.SphereGeometry(1,16,12);
export function makeFurniture(f: Furniture, mats: Materials): THREE.Group {
  const g = new THREE.Group();
  g.userData.furnitureId=f.id;
  const w=f.size.w, d=f.size.d, h=f.size.h, color=f.color;
  const wood='#946440', dark='#373632', cream='#e9dfcb', teal='#598c89', orange='#c87940', metal='#a68a5c';
  const textile=new Set([color,'#e8e2d5','#8da6a0','#e9dfcb','#c87940','#75a3a0','#d69a61']);
  const fabricType=['bed','sofa','armchair','chair','bench','rug'].includes(f.type);
  const mat=(c: string) => fabricType && textile.has(c) ? mats.fabric(c,f.type==='rug') : mats.get(c);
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
    if(material.map) {
      geo=geo.clone();
      const uv=geo.getAttribute('uv'),pos=geo.getAttribute('position'),normal=geo.getAttribute('normal');
      for(let i=0;i<pos.count;i++) {
        const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i));
        const u=nx>.6?pos.getZ(i):pos.getX(i),v=ny>.6?pos.getZ(i):pos.getY(i);
        const scale=f.type==='rug'?.6:.3;
        uv.setXY(i,u/scale,v/scale);
      }
    }
    return mesh(geo,material,x,y+b/2,z);
  }
  function ball(x: number,y: number,z: number,a: number,b: number,c: number,col: string) {
    const o=mesh(sphere,mat(col),x,y,z); o.scale.set(m(a),m(b),m(c)); return o;
  }
  function cyl(x: number,y: number,z: number,r: number,hh: number,col: string,rz=r) {
    const o=mesh(cylinder,mat(col),x,y+hh/2,z); o.scale.set(m(r),m(hh),m(rz)); return o;
  }
  function legs(ww: number,dd: number,hh: number,col=wood) {
    for (const x of [-ww/2+90,ww/2-90]) for (const z of [-dd/2+90,dd/2-90])
      box(x,0,z,55,hh,55,col,12);
  }
  function pillow(x: number,y: number,z: number,ww: number,hh: number,dd: number,col: string,tilt=0) {
    const o=box(x,y,z,ww,hh,dd,col,Math.min(hh,dd)*.32);
    if(o) o.rotation.z=tilt;
  }
  function frameArt() {
    box(0,0,0,w,h,d,wood,8);
    box(0,24,d/2+4,w-48,h-48,12,'#ede4ce');
    box(0,55,d/2+12,w-110,h-110,8,'#cbb99a');
    const z=d/2+19, iw=w-130, ih=h-130;
    box(-iw*.21,65,z,iw*.32,ih*.50,5,'#718e84',5);
    box(iw*.18,65,z+2,iw*.35,ih*.32,5,'#bc7951',5);
    const sun=ball(iw*.18,65+ih*.68,z+4,iw*.13,ih*.14,5,'#dfb570');
    sun.castShadow=false;
  }
  switch(f.type) {
    case 'bed': {
      legs(w-90,d-80,180);
      box(0,130,0,w,310,d,color,65);
      box(0,210,-d/2+65,w, h-210,130,teal,55);
      box(0,410,0,w-80,270,d-80,'#e8e2d5',90);
      box(0,650,d*.15,w-60,155,d*.66,color,75);
      box(0,794,d*.31,w-55,28,d*.14,'#8da6a0',12);
      for(let i=0;i<5;i++) box(0,806,d*(.04+i*.047),w-100,5,9,'#d2d5c9',2);
      for (const x of [-w*.24,w*.24]) pillow(x,670,-d*.32,w*.42,190,d*.20,'#e9dfcb');
      pillow(w*.22,800,-d*.12,w*.20,125,d*.12,orange,-.08);
      break;
    }
    case 'sofa': case 'armchair': case 'chair': {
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
        box(-w/2+190+cw*(i+.5),h*.46,d*.10,cw-12,h*.19,d*.68,'#75a3a0',55);
      pillow(-w*.27,h*.61,-d*.19,Math.min(340,w*.34),h*.35,115,orange,.12);
      if(f.type==='sofa'||f.type==='armchair') {
        for(let i=0;i<count;i++) box(-w/2+190+cw*(i+.5),h*.46,d*.42,cw-35,12,12,'#547c78',5);
      }
      if(count===3) pillow(w*.30,h*.61,-d*.18,300,h*.35,110,'#d69a61',-.12);
      break;
    }
    case 'desk': case 'dining-table': case 'coffee-table': case 'side-table': case 'bench': case 'shoe-bench': {
      const top=f.type==='bench'||f.type==='shoe-bench'?color:(f.type==='side-table'?'#d4c5a9':color);
      legs(w-40,d-40,h-80);
      box(0,h-95,0,w,95,d,top, f.type==='bench'?55:30);
      break;
    }
    case 'nightstand': case 'wardrobe': case 'bookcase': case 'entry-cabinet': case 'counter': case 'fridge': case 'vanity': {
      box(0,65,0,w,h-(f.type==='counter'||f.type==='vanity'?100:65),d,color,25);
      box(0,0,0,w*.9,80,d*.88,wood,12);
      const panels=f.type==='wardrobe'||f.type==='counter'||f.type==='entry-cabinet'?Math.max(2,Math.round(w/600)):1;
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
              ['#b47649','#72908a','#d3bd94','#99634c'][j%4],3);
          }
        }
      }
      if(f.type==='counter'||f.type==='vanity') {
        box(0,h-35,0,w+20,35,d+20,'#e3d8c4',12);
        const bw=f.type==='counter'?500:w*.68;
        box(-w*.14,h+1,0,bw,12,d*.65,'#807e76',10);
        box(-w*.14,h+12,0,bw*.80,9,d*.48,'#c6c9c1',12);
        cyl(-w*.14,h+10,-d*.33,22,160,metal);
        box(-w*.14,h+145,-d*.24,35,32,140,metal,12);
      }
      break;
    }
    case 'shower': {
      box(0,0,0,w,55,d,'#c7c4ba',15);
      box(w*.25,55,-d*.27,100,8,100,dark,8);
      const glass=new THREE.MeshPhysicalMaterial({color:'#a8c5c2',transparent:true,opacity:.25,roughness:.15,side:THREE.DoubleSide,depthWrite:false});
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
      box(0,0,d*.06,w*.60,h*.22,d*.58,'#e9e6dc',75);
      ball(0,h*.38,d*.12,w*.43,h*.20,d*.40,'#eeeae1');
      ball(0,h*.53,d*.13,w*.36,h*.055,d*.32,'#d4d4ca');
      box(0,h*.22,-d*.34,w*.87,h*.78,d*.27,'#e9e6dc',45);
      break;
    }
    case 'rug': {
      box(0,0,0,w,h,d,color,12);
      for(let i=0;i<3;i++) {
        const inset=45+i*32;
        const cc=i%2?'#9e9a84':'#d0c6ab';
        for(const z of [-d/2+inset,d/2-inset]) box(0,h,z,w-2*inset,2,9,cc);
        for(const x of [-w/2+inset,w/2-inset]) box(x,h,0,9,2,d-2*inset,cc);
      }
      break;
    }
    case 'plant': {
      cyl(0,0,0,w*.31,h*.25,'#b8916c');
      cyl(0,h*.24,0,w*.34,h*.04,'#987555');
      cyl(0,h*.28,0,w*.28,h*.01,'#554b36');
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
        const leafMat=mat(['#507443','#688653','#78935b','#456e47'][i%4]);leafMat.side=THREE.DoubleSide;
        const leaf=mesh(geo,leafMat,0,h*.27,0);leaf.rotation.y=angle;
      }
      break;
    }
    case 'floor-lamp': case 'desk-lamp': {
      cyl(0,0,0,w*.42,35,metal);
      cyl(0,35,0,Math.max(12,w*.055),h*.72,metal);
      const shade=new THREE.CylinderGeometry(m(w*.23),m(w*.48),m(h*.24),24);
      mesh(shade,mat('#d9bd88'),0,h*.86,0);
      ball(0,h*.76,0,w*.13,h*.035,w*.13,'#fff0c7');
      break;
    }
    case 'wall-art': frameArt(); break;
    case 'full-length-mirror': {
      box(0,0,0,w,h,d,wood,18);
      const o=box(0,25,d/2+6,w-50,h-50,14,'#adbfba',12);
      if(o) o.material=mats.get('#a9beb9',.20,.35);
      box(-w*.30,80,d/2+16,12,h-160,3,'#d9e1d5');
      break;
    }
    case 'monitor': {
      box(0,0,0,w*.35,20,d,'#59564e',10);
      box(0,15,-d*.10,w*.08,h*.32,d*.23,dark,8);
      box(0,h*.22,0,w,h*.78,d*.25,dark,20);
      box(0,h*.27,d*.14,w*.93,h*.66,8,'#586c69',5);
      break;
    }
    case 'books': {
      for(let i=0;i<3;i++) {
        box(i*7-7,i*h/3,0,w,h/3,d,['#ab7347','#789189','#c9995d'][i],5);
        box(i*7-7,i*h/3+6,d/2+2,w*.91,h/3-12,5,cream);
      }
      break;
    }
    default: box(0,0,0,w,h,d,color,20);
  }
  // Batch the static pieces of each item by material while keeping the item selectable.
  const batches=new Map<string, { material: THREE.Material; shadow: boolean; meshes: THREE.Mesh[] }>();
  for(const child of [...g.children]) {
    if(!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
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
  g.position.set(m(f.position[0]),m(f.elevation),m(f.position[1]));
  g.rotation.y=-radians(f.rotation);
  return g;
}
