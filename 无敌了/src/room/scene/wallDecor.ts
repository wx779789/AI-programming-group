import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type {Materials} from './materials'

let portrait:T.MeshStandardMaterial|undefined
export function catArt(w:number,d:number,h:number,mats:Materials){
 const group=new T.Group(),wood=mats.wood('#704a32'),paper=mats.get('#eee0c5')
 const box=(x:number,y:number,z:number,a:number,b:number,c:number,m:T.Material)=>{
  const mesh=new T.Mesh(new T.BoxGeometry(a,b,c),m)
  mesh.position.set(x,y,z);mesh.castShadow=true;group.add(mesh)
 }
 w/=1000;d/=1000;h/=1000
 box(0,h/2,0,w,h,d*.55,wood)
 box(0,h/2,d*.30,w-.025,h-.025,.008,paper)
 const rim=.021
 for(const x of [-w/2+rim/2,w/2-rim/2])box(x,h/2,d*.38,rim,h,d*.28,wood)
 for(const y of [rim/2,h-rim/2])box(0,y,d*.38,w,rim,d*.28,wood)
 if(!portrait){
  const tex=new T.TextureLoader().load(new URL('./cat-portrait.webp',import.meta.url).href)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  portrait=new T.MeshStandardMaterial({map:tex,roughness:.88})
 }
 const image=new T.Mesh(new T.PlaneGeometry(w-.075,h-.075),portrait)
 image.position.set(0,h/2,d*.46);group.add(image)
 return group
}

/** Three illuminated L-shaped display frames, built around an inside corner. */
export function cornerShelf(parent:T.Group,w:number,d:number,h:number,mats:Materials){
 const group=new T.Group()
 group.position.set(-w/2000,0,-d/2000)
 group.scale.set(w/900,h/1150,d/730);parent.add(group)
 const pieces=new Map<T.Material,T.BufferGeometry[]>()
 const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
 const add=(geo:T.BufferGeometry,mat:T.Material,pos:T.Vector3,scale=v(1,1,1))=>{
  geo.applyMatrix4(new T.Matrix4().compose(pos,new T.Quaternion(),scale))
  const non=geo.index?geo.toNonIndexed():geo
  if(non!==geo)geo.dispose()
  const list=pieces.get(mat)??[];list.push(non);pieces.set(mat,list)
 }
 const wood=mats.wood('#65442f'),dark=mats.wood('#493124')
 const warm=new T.MeshStandardMaterial({color:0xffdc94,emissive:0xffb94e,emissiveIntensity:1.7})
 const box=(x:number,y:number,z:number,a:number,b:number,c:number,mat:T.Material)=>
  add(new T.BoxGeometry(a,b,c),mat,v(x,y,z))
 const ball=(x:number,y:number,z:number,a:number,b:number,c:number,mat:T.Material)=>
  add(new T.SphereGeometry(1,10,7),mat,v(x,y,z),v(a,b,c))
 const colors=['#bd8054','#d7b796','#82946c','#b66f62','#e6cfaa','#657a88'].map(c=>mats.get(c))
 const eyes=mats.get('#30271f')
 function figure(x:number,y:number,z:number,i:number){
  const c=colors[i%colors.length],cream=colors[4]
  add(new T.CylinderGeometry(.034,.039,.012,14),dark,v(x,y+.006,z))
  ball(x,y+.05,z,.023,.035,.022,c)
  ball(x,y+.091,z,.038,.033,.03,c)
  const rabbit=i%3===0
  for(const s of [-1,1]){
   ball(x+s*.023,y+.12,z,.012,rabbit?.036:.014,.011,c)
   ball(x+s*.013,y+.095,z+.027,.004,.005,.003,eyes)
   ball(x+s*.016,y+.025,z+.009,.012,.009,.015,c)
  }
  ball(x,y+.08,z+.027,.012,.009,.008,cream)
 }
 const tiers=[{a:.70,b:.65},{a:.88,b:.53},{a:.78,b:.70}]
 tiers.forEach(({a,b},i)=>{
  const y=i*.38, depth=.135, thick=.024, height=.27
  for(const yy of [y,y+height]){
   box(a/2,yy+thick/2,depth/2,a,thick,depth,wood)
   box(depth/2,yy+thick/2,(b+depth)/2,depth,thick,b-depth,wood)
  }
  box(a-thick/2,y+height/2,depth/2,thick,height,depth,wood)
  box(depth/2,y+height/2,b-thick/2,depth,height,thick,wood)
  box(a*.58,y+height-.004,depth*.60,a*.48,.009,.017,warm)
  box(depth*.60,y+height-.004,b*.65,.017,.009,b*.43,warm)
  for(let j=0;j<3;j++)figure(.19+j*(a-.28)/2,y+thick,depth*.70,i*5+j)
  figure(depth*.70,y+thick,b*.78,i*5+3)
  const light=new T.PointLight(0xffc477,.48,.75,2)
  light.position.set(a*.50,y+height-.035,depth+.07);group.add(light)
 })
 for(const [material,geos] of pieces){
  const merged=mergeGeometries(geos,false)
  if(merged){const mesh=new T.Mesh(merged,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh)}
  geos.forEach(g=>g.dispose())
 }
}

let posterTex:T.Texture|undefined,flowerTex:T.CanvasTexture|undefined
function entryTexture(kind:'poster'|'flower'){
 if(kind==='poster'){
  if(!posterTex){
   posterTex=new T.TextureLoader().load(new URL('./entry-poster.webp',import.meta.url).href)
   posterTex.colorSpace=T.SRGBColorSpace;posterTex.anisotropy=8
  }
  return posterTex
 }
 if(!flowerTex){
  const c=document.createElement('canvas');c.width=256;c.height=96
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#f7efe0';ctx.fillRect(0,0,256,96)
  ctx.fillStyle='#8b6247';ctx.font='italic 46px Georgia, serif';ctx.textAlign='center'
  ctx.fillText('Flower',128,64)
  flowerTex=new T.CanvasTexture(c);flowerTex.colorSpace=T.SRGBColorSpace
 }
 return flowerTex
}

/** Warm entryway shelf, hooks and tabletop trinkets inspired by the reference photo. */
export function entryCabinetDecor(w:number,d:number,h:number,mats:Materials){
 const g=new T.Group(),mm=(v:number)=>v/1000
 const wood=mats.wood('#925f3a'),darkWood=mats.wood('#6b452a'),cream=mats.get('#f7efe0'),
  metal=mats.metal('#b39c78'),dark=mats.get('#302822'),blush=mats.get('#f7b9c2'),
  yellow=mats.get('#ffd35e'),orange=mats.get('#ee8e3c'),
  rose=mats.get('#e28aa2'),leaf=mats.get('#5f8b52'),blue=mats.get('#a8c1d6'),
  white=mats.get('#fffaf2'),tan=mats.get('#c59a6b'),red=mats.get('#d94032'),
  charcoal=mats.get('#302822'),softRose=mats.get('#f2b0c1'),deepRose=mats.get('#e088a0')
 const shelfW=Math.min(1180,w*.78)
 const add=(o:T.Object3D)=>{o.traverse(c=>{if(c instanceof T.Mesh){c.castShadow=true;c.receiveShadow=true}});g.add(o);return o}
 const box=(x:number,y:number,z:number,a:number,b:number,c:number,m:T.Material,round=0)=>{
  const geo=round>0?new RoundedBoxGeometry(mm(a),mm(b),mm(c),2,mm(Math.min(round,a/2,b/2,c/2)))
   :new T.BoxGeometry(mm(a),mm(b),mm(c))
  const o=new T.Mesh(geo,m);o.position.set(mm(x),mm(y+b/2),mm(z));return add(o)
 }
 const ball=(x:number,y:number,z:number,a:number,b:number,c:number,m:T.Material)=>{
  const o=new T.Mesh(new T.SphereGeometry(1,12,9),m)
  o.position.set(mm(x),mm(y),mm(z));o.scale.set(mm(a),mm(b),mm(c));return add(o)
 }
 const cyl=(x:number,y:number,z:number,r:number,hh:number,m:T.Material,rz=r)=>{
  const o=new T.Mesh(new T.CylinderGeometry(1,1,1,16),m)
  o.position.set(mm(x),mm(y+hh/2),mm(z));o.scale.set(mm(r),mm(hh),mm(rz));return add(o)
 }
 const taper=(x:number,y:number,z:number,rt:number,rb:number,hh:number,m:T.Material)=>{
  const o=new T.Mesh(new T.CylinderGeometry(mm(rt),mm(rb),mm(hh),18),m)
  o.position.set(mm(x),mm(y+hh/2),mm(z));return add(o)
 }
 const ring=(x:number,y:number,z:number,r:number,t:number,m:T.Material,ry=0,arc=Math.PI*2)=>{
  const o=new T.Mesh(new T.TorusGeometry(mm(r),mm(t),8,18,arc),m)
  o.position.set(mm(x),mm(y),mm(z));o.rotation.y=ry;return add(o)
 }
 const plane=(x:number,y:number,z:number,a:number,b:number,tex:T.Texture)=>{
  const o=new T.Mesh(new T.PlaneGeometry(mm(a),mm(b)),new T.MeshStandardMaterial({map:tex,roughness:.86}))
  o.position.set(mm(x),mm(y),mm(z));return add(o)
 }
 const zWall=-d/2-80,shelfY=h+460,topY=shelfY+36

 // Wall-mounted wooden shelf with two uprights and a rail for hooks.
 box(0,shelfY,zWall+95,shelfW,36,190,wood,7)
 box(0,shelfY+33,zWall+187,shelfW,5,10,darkWood,2)
 for(const x of [-(shelfW/2-100),shelfW/2-100]){
  box(x,h+295,zWall+82,44,shelfY-h-295,164,darkWood,6)
  box(x,h+295,zWall+158,44,shelfY-h-295,14,wood,4)
 }
 box(0,h+315,zWall+145,shelfW-120,48,42,wood,6)
 const hookX=[-420,-210,0,210,420]
 for(const x of hookX){
  ball(x,h+339,zWall+170,8,8,8,metal)
  cyl(x,h+300,zWall+170,5,38,metal)
  const tip=ball(x,h+300,zWall+192,6,6,6,metal);tip.castShadow=true
 }
 // Hanging charms from the hooks (kept above the cabinet top).
 // Flower keyring
 ring(-420,h+258,zWall+182,48,10,white)
 for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ball(-420+Math.cos(a)*42,h+258+Math.sin(a)*42,zWall+182,22,22,16,yellow)}
 ball(-420,h+258,zWall+192,17,17,9,orange)
 cyl(-420,h+290,zWall+182,3,32,metal)
 // Little blue-white cat charm
 cyl(-210,h+262,zWall+182,2.5,38,metal)
 ball(-210,h+222,zWall+182,52,56,36,white)
 ball(-210,h+252,zWall+182,50,25,35,blue)
 for(const s of [-1,1]){
  ball(-210+s*30,h+268,zWall+182,16,20,12,blue)
  ball(-210+s*17,h+226,zWall+216,5,5,4,dark)
 }
 ball(-210,h+214,zWall+218,7,5,4,blush)
 // Leather key fob
 cyl(0,h+265,zWall+182,2.5,35,metal)
 ring(0,h+228,zWall+182,24,5,tan)
 box(0,h+120,zWall+182,34,82,10,tan,8)
 box(16,h+132,zWall+182,24,7,8,metal,2)
 box(20,h+158,zWall+182,20,7,8,metal,2)
 // Beige bear charm
 cyl(210,h+265,zWall+182,2.5,36,metal)
 ball(210,h+214,zWall+182,46,50,34,cream)
 for(const s of [-1,1]){
  ball(210+s*30,h+250,zWall+182,16,16,12,cream)
  ball(210+s*15,h+220,zWall+214,5,5,4,dark)
 }
 ball(210,h+206,zWall+216,11,8,6,blush)
 // Small star charm
 cyl(420,h+265,zWall+182,2.5,36,metal)
 const star=new T.Mesh(new T.OctahedronGeometry(mm(36),0),yellow)
 star.position.set(mm(420),mm(h+215),mm(zWall+182));add(star)

 // Shelf decor: flower bucket, red trinket and framed kawaii poster.
 taper(-400,topY,zWall+95,80,62,165,cream)
 box(-400,topY+62,zWall+172,112,56,5,new T.MeshStandardMaterial({map:entryTexture('flower'),roughness:.9}))
 for(let i=0;i<8;i++){
  const a=i*Math.PI*2/8,r=i%2?30:50,fx=-400+Math.cos(a)*r,fz=zWall+95+Math.sin(a)*r
  const fh=95+(i%3)*32
  const stem=new T.Mesh(new T.CylinderGeometry(mm(4),mm(4),mm(fh),6),leaf)
  stem.position.set(mm(fx),mm(topY+150+fh/2),mm(fz));stem.rotation.z=(fx+400)*.0015;add(stem)
  ball(fx,topY+155+fh,fz,28,26,26,i%2?white:rose)
  ball(fx,topY+155+fh,fz+16,13,12,10,yellow)
  const lf=ball(fx+16,topY+125+fh*.5,fz+10,26,9,13,leaf);lf.rotation.z=.5
 }
 box(-140,topY,zWall+95,104,126,96,red,12)
 ball(-140,topY+130,zWall+95,54,52,50,white)
 box(-140,topY+172,zWall+95,90,14,84,charcoal,5)
 ball(-140,topY+196,zWall+95,28,24,26,red)
 for(const s of [-1,1])ball(-140+s*17,topY+132,zWall+142,6,6,5,dark)
 ball(-140,topY+118,zWall+144,10,7,5,blush)
 const fW=330,fH=420,fx=230,fz=zWall+26
 box(fx,topY,fz,fW,fH,20,darkWood,4)
 box(fx,topY+16,fz+11,fW-28,fH-28,4,white,2)
 plane(fx,topY+fH/2,fz+15,fW-48,fH-48,entryTexture('poster'))

 // Cabinet top: tissue box, patterned handbag with a plush charm, and smiling flower vase.
 box(-520,h,0,240,18,160,blush,8)
 box(-520,h+18,0,220,140,145,yellow,32)
 box(-520,h+158,0,110,16,58,white,6)
 const tissue=box(-520,h+166,-8,92,44,9,white,4);tissue.rotation.x=-.18
 for(const s of [-1,1])ball(-520+s*34,h+95,74,11,11,7,dark)
 for(const s of [-1,1])ball(-520+s*58,h+72,74,13,8,5,blush)
 // Dark olive-green glass vase with airy, spreading green foliage.
 const vx=-20,vz=15
 const vaseMat=new T.MeshPhysicalMaterial({color:0x1e321b,roughness:.13,metalness:.06,clearcoat:1,clearcoatRoughness:.08})
 const profile=[[0,0],[60,0],[78,20],[88,58],[86,108],[72,158],[46,198],[29,228],[25,250],[31,262],[26,266],[21,258]]
  .map(([r,y])=>new T.Vector2(mm(r),mm(y)))
 const vase=new T.Mesh(new T.LatheGeometry(profile,28),vaseMat)
 vase.position.set(mm(vx),mm(h),mm(vz));add(vase)
 const shine=ball(vx-46,h+112,vz+58,8,64,4,new T.MeshBasicMaterial({color:0xd2ecc3,transparent:true,opacity:.16,depthWrite:false}))
 shine.rotation.z=.28;shine.rotation.y=-.35
 const twigMat=mats.get('#566b30',.85)
 const greens=['#5e9530','#79b43c','#3f7226','#8cc44d','#6aa333'].map(c=>new T.MeshStandardMaterial({color:c,roughness:.62,side:T.DoubleSide}))
 const leafShape=new T.Shape()
 leafShape.moveTo(0,0)
 leafShape.bezierCurveTo(.19,.28,.20,.72,0,1)
 leafShape.bezierCurveTo(-.20,.72,-.19,.28,0,0)
 const leafGeo=new T.ShapeGeometry(leafShape,6)
 const lp=leafGeo.attributes.position
 for(let i=0;i<lp.count;i++){const yy=lp.getY(i);lp.setZ(i,Math.sin(yy*Math.PI)*.07)}
 leafGeo.computeVertexNormals()
 const branches=[
  {dx:-320,dy:230,dz:55},{dx:-245,dy:340,dz:105},{dx:-120,dy:385,dz:140},
  {dx:25,dy:415,dz:85},{dx:170,dy:355,dz:115},{dx:290,dy:255,dz:65},
  {dx:330,dy:180,dz:30},{dx:-65,dy:290,dz:-55},{dx:135,dy:245,dz:-50}
 ]
 const upAxis=new T.Vector3(0,1,0)
 branches.forEach((b,bi)=>{
  const start=new T.Vector3(mm(vx),mm(h+248),mm(vz))
  const mid=new T.Vector3(mm(vx+b.dx*.42),mm(h+250+b.dy*.62),mm(vz+b.dz*.5))
  const end=new T.Vector3(mm(vx+b.dx),mm(h+250+b.dy),mm(vz+b.dz))
  const curve=new T.CatmullRomCurve3([start,mid,end])
  add(new T.Mesh(new T.TubeGeometry(curve,10,mm(3.2),5,false),twigMat))
  const n=6+(bi%3)
  for(let i=0;i<n;i++){
   const t=.22+i*(.76/(n-1)),side=i%2?1:-1
   const out=new T.Vector3(side*(.7+((i+bi)%3)*.15),.42,.25+(((i+bi)%4)-1.5)*.12).normalize()
   const leaf=new T.Mesh(leafGeo,greens[(i+bi*2)%greens.length])
   leaf.position.copy(curve.getPoint(t))
   leaf.quaternion.setFromUnitVectors(upAxis,out)
   const s=.8+((i*7+bi*3)%5)*.09
   leaf.scale.set(mm(42*s),mm(88*s),mm(42*s));add(leaf)
  }
  const tip=new T.Mesh(leafGeo,greens[(bi+1)%greens.length])
  tip.position.copy(end)
  tip.quaternion.setFromUnitVectors(upAxis,new T.Vector3(b.dx,b.dy*.6,b.dz).normalize())
  tip.scale.set(mm(34),mm(76),mm(34));add(tip)
 })
 // Smiling yellow vase with pink roses
 taper(510,h,0,62,80,175,yellow)
 for(const s of [-1,1])ball(510+s*28,h+105,66,9,12,7,dark)
 for(const s of [-1,1])ball(510+s*52,h+6,42,24,14,22,orange)
 for(let i=0;i<5;i++){
  const a=i*Math.PI*2/5,fx=510+Math.cos(a)*34,fz=Math.sin(a)*30,fh=110+(i%2)*40
  const stem=new T.Mesh(new T.CylinderGeometry(mm(4),mm(4),mm(fh),6),leaf)
  stem.position.set(mm(fx),mm(h+165+fh/2),mm(fz));stem.rotation.z=Math.cos(a)*.16;add(stem)
  ball(fx,h+170+fh,fz,38,34,36,rose)
  ball(fx,h+172+fh,fz+18,24,22,20,softRose)
  ball(fx,h+175+fh,fz+28,12,12,10,deepRose)
  const lf=ball(fx+24,h+130+fh*.5,fz+12,30,10,15,leaf);lf.rotation.z=-.4
 }
 return g
}

/** Large sunset-mountain & beach oil painting for the hallway gallery wall. */
let beachTex:T.Texture|undefined
export function galleryWallArt(w:number,d:number,h:number,mats:Materials){
 const g=new T.Group(),mm=(v:number)=>v/1000
 const zWall=mm(-d/2+8), iw=mm(w-34), ih=mm(h-34)
 const frame=mats.get('#e8e4dc')
 const box=(x:number,y:number,z:number,a:number,b:number,c:number,m:T.Material)=>{
  const o=new T.Mesh(new T.BoxGeometry(a,b,c),m)
  o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o
 }
 box(0,mm(h/2),zWall,mm(w),mm(h),mm(22),frame)
 if(!beachTex){
  beachTex=new T.TextureLoader().load(new URL('./hall-beach-art.webp',import.meta.url).href)
  beachTex.colorSpace=T.SRGBColorSpace;beachTex.anisotropy=8
 }
 const art=new T.Mesh(new T.PlaneGeometry(iw,ih),new T.MeshStandardMaterial({map:beachTex,roughness:.82}))
 art.position.set(0,mm(h/2),zWall+mm(16));g.add(art)
 // Recessed ceiling spotlight above the artwork.
 const dark=mats.get('#262420')
 const can=new T.Mesh(new T.CylinderGeometry(mm(42),mm(48),mm(34),20),dark)
 can.position.set(0,mm(2670-860),zWall+mm(320));g.add(can)
 const glow=new T.Mesh(new T.CircleGeometry(mm(32),20),new T.MeshBasicMaterial({color:0xffe8c0}))
 glow.rotation.x=Math.PI/2;glow.position.set(0,mm(2651-860),zWall+mm(320));g.add(glow)
 return g
}

/** Dark walnut framed "let's brunch!" vintage breakfast poster. */
let brunchTex:T.Texture|undefined
export function brunchPosterArt(w:number,d:number,h:number,mats:Materials){
 const g=new T.Group(),mm=(v:number)=>v/1000
 const W=mm(w),H=mm(h),D=mm(d)
 const wood=mats.wood('#4a2c1a'),lip=mats.get('#b9925e',.55,.25)
 const box=(x:number,y:number,z:number,a:number,b:number,c:number,m:T.Material)=>{
  const o=new T.Mesh(new T.BoxGeometry(a,b,c),m)
  o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o
 }
 box(0,H/2,0,W,H,D,wood)
 const rim=mm(30)
 box(0,H/2,D*.52,W-mm(8),H-mm(8),mm(3),mats.get('#3a2418'))
 // Thin brass inner lip, just inside the timber frame.
 for(const x of [-W/2+rim+mm(4),W/2-rim-mm(4)])
  box(x,H/2,D*.56,mm(4),H-2*rim,mm(3),lip)
 for(const y of [rim+mm(4),H-rim-mm(4)])
  box(0,y,D*.56,W-2*rim,mm(4),mm(3),lip)
 if(!brunchTex){
  brunchTex=new T.TextureLoader().load(new URL('./brunch-poster.webp',import.meta.url).href)
  brunchTex.colorSpace=T.SRGBColorSpace;brunchTex.anisotropy=8
 }
 const art=new T.Mesh(new T.PlaneGeometry(W-2*rim-mm(10),H-2*rim-mm(10)),
  new T.MeshStandardMaterial({map:brunchTex,roughness:.9}))
 art.position.set(0,H/2,D*.56+mm(2));g.add(art)
 // Proud outer rails give the frame a real bevel.
 for(const x of [-W/2+rim/2,W/2-rim/2])
  box(x,H/2,D*.62,rim,H,D*.7,wood)
 for(const y of [rim/2,H-rim/2])
  box(0,y,D*.62,W,rim,D*.7,wood)
 return g
}

/** Bedroom prints: a boat on shimmering water, a Dior butterfly scarf, a watercolour rabbit. */
let bedBoatTex:T.Texture|undefined, bedButterflyTex:T.Texture|undefined, bedRabbitTex:T.Texture|undefined
function bedArtTexture(kind:'boat'|'butterfly'|'rabbit'){
 if(kind==='boat'){
  if(!bedBoatTex){
   bedBoatTex=new T.TextureLoader().load(new URL('./bed-a-boat.webp',import.meta.url).href)
   bedBoatTex.colorSpace=T.SRGBColorSpace;bedBoatTex.anisotropy=8
  }
  return bedBoatTex
 }
 if(kind==='butterfly'){
  if(!bedButterflyTex){
   bedButterflyTex=new T.TextureLoader().load(new URL('./bed-a-butterfly.webp',import.meta.url).href)
   bedButterflyTex.colorSpace=T.SRGBColorSpace;bedButterflyTex.anisotropy=8
  }
  return bedButterflyTex
 }
 if(!bedRabbitTex){
  bedRabbitTex=new T.TextureLoader().load(new URL('./bed-b-rabbit.webp',import.meta.url).href)
  bedRabbitTex.colorSpace=T.SRGBColorSpace;bedRabbitTex.anisotropy=8
 }
 return bedRabbitTex
}
export function bedroomArt(kind:'boat'|'butterfly'|'rabbit',w:number,d:number,h:number,mats:Materials){
 const g=new T.Group(),mm=(v:number)=>v/1000
 const W=mm(w),H=mm(h),D=mm(d),boat=kind==='boat',rabbit=kind==='rabbit'
 const frame=rabbit?mats.wood('#7a5236'):mats.get(boat?'#8a6340':'#ddd3c3',.82)
 const lip=rabbit?frame:mats.metal('#b9a48a')
 const box=(x:number,y:number,z:number,a:number,b:number,c:number,m:T.Material)=>{
  const o=new T.Mesh(new T.BoxGeometry(a,b,c),m)
  o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o
 }
 box(0,H/2,0,W,H,D,frame)
 const rim=mm(26)
 box(0,H/2,D*.54,W-mm(6),H-mm(6),mm(4),mats.get(boat?'#eee4d1':'#f5f1e8',.94))
 // Keep the print's own aspect ratio inside a wide mat board.
 const tex=bedArtTexture(kind),aspect=boat?900/1185:rabbit?856/1136:900/822
 const availW=W-2*rim-mm(14),availH=H-2*rim-mm(14)
 let iw=availW,ih=iw/aspect
 if(ih>availH){ih=availH;iw=ih*aspect}
 const art=new T.Mesh(new T.PlaneGeometry(iw,ih),new T.MeshStandardMaterial({
  map:tex,roughness:.9,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:.14}))
 art.position.set(0,H/2,D*.54+mm(3));g.add(art)
 // Slim metal inner lip and proud outer rails.
 for(const x of [-iw/2-mm(6),iw/2+mm(6)])
  box(x,H/2,D*.58,mm(4),ih+mm(12),mm(3),lip)
 for(const y of [H/2-ih/2-mm(6),H/2+ih/2+mm(6)])
  box(0,y,D*.58,iw+mm(12),mm(4),mm(3),lip)
 for(const x of [-W/2+rim/2,W/2-rim/2])
  box(x,H/2,D*.68,rim,H,D*.6,frame)
 for(const y of [rim/2,H-rim/2])
  box(0,y,D*.68,W,rim,D*.6,frame)
 return g
}
