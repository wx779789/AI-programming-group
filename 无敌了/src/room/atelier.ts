import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const V=T.Vector3
export function fabric(size:number,paint:(c:CanvasRenderingContext2D,s:number)=>void){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size
 paint(canvas.getContext('2d')!,size)
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
 return t
}
export const halo=()=>fabric(128,c=>{
 const g=c.createRadialGradient(64,64,0,64,64,64)
 for(const [i,color] of ['#fff','#ffffff68','#ffffff1c','#ffffff06','#ffffff00'].entries())g.addColorStop([0,.15,.42,.75,1][i],color)
 c.fillStyle=g;c.fillRect(0,0,128,128)
})
export function atelier(){
 const root=new T.Group(),glow=halo()
 let seed=81
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const batches=new Map<string,T.BufferGeometry[]>()
 function add(color:string,g:T.BufferGeometry,x:number,y:number,z:number){
  if(!batches.has(color))batches.set(color,[])
  batches.get(color)!.push(g.translate(x,y,z))
 }
 const box=(color:string,x:number,y:number,z:number,w:number,h:number,d:number)=>add(color,new T.BoxGeometry(w,h,d),x,y,z)
 const wood='#562f26',trim='#a66637',brass='#dda557',ink='#203043'
 // Window bay, distant pines and a suspended orrery.
 const sky=fabric(1024,(c,s)=>{
  const grad=c.createLinearGradient(0,0,0,s)
  grad.addColorStop(0,'#0c1838');grad.addColorStop(.65,'#385479');grad.addColorStop(1,'#be8777')
  c.fillStyle=grad;c.fillRect(0,0,s,s)
  for(let j=0;j<500;j++){c.fillStyle='rgba(255,239,196,'+rand()+')';c.fillRect(rand()*s,rand()*s,2,2)}
  const h=c.createRadialGradient(660,370,22,660,370,148)
  h.addColorStop(0,'#ffe7ae88');h.addColorStop(1,'#fff2c000');c.fillStyle=h;c.fillRect(0,0,s,s)
  c.fillStyle='#fff0c4';c.beginPath();c.arc(660,370,42,0,7);c.fill()
 })
 const night=new T.Mesh(new T.PlaneGeometry(13,8),new T.MeshBasicMaterial({map:sky}))
 night.position.set(0,1.88,-7);root.add(night)
 for(let i=0;i<42;i++){
  const h=1+rand()*2.1
  for(let k=0;k<3;k++)add(i%2?'!#16293c':'!#203449',new T.ConeGeometry((.5-k*.09)*h*.43,h*.56,8),i*.25-5,(.16+k*.22)*h-.6,-5.7+i%2*.4)
 }
 const floor=fabric(1024,(c,s)=>{
  c.fillStyle='#382220';c.fillRect(0,0,s,s)
  for(let i=0;i<24;i++){
   c.fillStyle='hsl('+(20+rand()*6)+' 38% '+(28+rand()*9)+'%)';c.fillRect(0,i*43,s,42)
   for(let k=0;k<110;k++){c.fillStyle=rand()>.5?'#ffb1600c':'#170f100e';c.fillRect(rand()*s,i*43+rand()*42,180*rand(),1)}
  }
 })
 const deck=new T.Mesh(new T.PlaneGeometry(13,9).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:floor}))
 deck.receiveShadow=true;root.add(deck)
 for(const side of [-1,1]){
  box(ink,side*4,2,-3.75,4.54,5,.22)
  for(let i=0;i<22;i++)box(wood,side*(1.78+i*.205),2,-3.605,.04,5,.05)
  for(const x of [1.73,1.81,.89])box(trim,x*side,1.92,-3.59,.065,3.84,.14)
  for(const y of [.5,2.8,3.4])box(trim,side*.88,y,-3.59,1.76,.055,.14)
  // Shelves, cloth-bound books, lamp shades and brass feet
  for(const y of [.22,.72,1.22,1.72,2.22,2.72]){
   box(wood,side*3,y,-3.22,1.5,.065,.6)
   box(trim,side*3,y,-2.916,1.5,.022,.01)
   for(let j=0;j<13;j++){
    if(j>8&&y>1)break
    const h=.21+.21*rand(),x=side*(2.36+j*.1)
    box(['#98563f','#22434a','#bc874a','#587269','#703935'][Math.floor(rand()*5)],x,y+h*.5+.034,-3.19,.09,h,.38)
    box(brass,x,y+.11,-2.995,.08,.009,.006)
   }
  }
  const x=side*2.06
  add(brass,new T.CylinderGeometry(.021,.03,1.56),x,.78,-1.6)
  add(trim,new T.CylinderGeometry(.19,.25,.08),x,.04,-1.6)
  add('!#ffd18b',new T.CylinderGeometry(.17,.29,.39,24),x,1.59,-1.6)
  const s=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xffa338,opacity:.55,blending:T.AdditiveBlending,depthWrite:false}))
  s.position.set(x,1.6,-1.26);s.scale.setScalar(1.8);root.add(s)
  const lamp=new T.PointLight(0xffad57,5,4);lamp.position.set(x,1.56,-1.62);root.add(lamp)
  for(let i=0;i<6;i++){
   const a=side*(.53+i*.46),y=2.5+rand()*.7
   box(brass,a,y+.85,-2.64,.006,1.7,.006)
   add('!#ffe5a5',new T.SphereGeometry(.024+rand()*.03,12,8),a,y,-2.64)
   add(brass,new T.TorusGeometry(.086,.006,6,32),a,y,-2.64)
  }
 }
 box(wood,0,.23,-3.67,3.6,.51,.25);box(trim,0,.51,-3.56,3.8,.08,.3)
 box(wood,0,4,-3.68,4,1,.2)
 box(wood,0,2,-3.52,.07,4,.1)
 for(const [key,list] of batches){
  const mesh=new T.Mesh(mergeGeometries(list),key.startsWith('!')?new T.MeshBasicMaterial({color:key.slice(1)}):new T.MeshStandardMaterial({color:key,roughness:.78}))
  root.add(mesh);list.forEach(g=>g.dispose())
 }
 const rug=fabric(1024,c=>{
  c.fillStyle='#733134';c.fillRect(0,0,1024,1024);c.translate(512,512)
  for(const r of [505,498,462,451,368,364,102]){
   c.beginPath();c.arc(0,0,r,0,7);c.strokeStyle='#e8b873';c.lineWidth=3;c.stroke()
  }
  for(let j=0;j<64;j++){
   c.rotate(Math.PI/32);c.fillStyle=j%2?'#d09e56':'#b57542'
   c.beginPath();c.moveTo(0,375);c.lineTo(11,410);c.lineTo(0,442);c.lineTo(-11,410);c.fill()
   c.fillRect(0,469,3,20)
  }
  for(let i=0;i<120000;i++){c.fillStyle=rand()>.5?'#fff2':'#0002';c.fillRect(rand()*1024-512,rand()*1024-512,1,2)}
 })
 const carpet=new T.Mesh(new T.CircleGeometry(1.67,100).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:rug}))
 carpet.position.y=.004;carpet.receiveShadow=true;root.add(carpet)
 const shade=new T.Mesh(new T.PlaneGeometry(1.55,.86).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x120809,map:glow,transparent:true,depthWrite:false}))
 shade.position.y=.009;root.add(shade)
 const particles=new T.BufferGeometry().setFromPoints(Array.from({length:185},()=>new V(rand()*8-4,rand()*4,rand()*4-3.5)))
 const dust=new T.Points(particles,new T.PointsMaterial({size:.039,map:glow,transparent:true,depthWrite:false,color:0xffd690,blending:T.AdditiveBlending}))
 root.add(dust)
 const stool=new T.Group()
 for(const [radius,y,h,color] of [[.29,.18,.36,0x703d2d],[.324,.413,.106,0xc18043]]){
  const part=new T.Mesh(new T.CylinderGeometry(radius,radius*.96,h,48),new T.MeshStandardMaterial({color,roughness:.86}))
  part.position.y=y;part.castShadow=true;stool.add(part)
 }
 stool.scale.y=.63;stool.position.set(0,-.55,-.055);root.add(stool)
 return {root,shade,dust,stool}
}
