import * as T from 'three'
import {random,tau} from './winter'
import {radius,down,star} from './pine'
import {treeStar,glass} from './jewels'
import {arrive,pop,type Lights} from './score'
const V=T.Vector3
export function ornaments(root:T.Group,lights:Lights){
 const r=random(1204),top=treeStar(root,lights)
 const items:{o:T.Object3D,base:T.Vector3,dest:T.Vector3,a:number,s:number,birth:number,gift:boolean}[]=[]
 const gold=new T.MeshPhongMaterial({color:'#efbc61',specular:'#fff5bb',shininess:29})
 const dark=new T.MeshPhongMaterial({color:'#981027',specular:'#ffe3bd',shininess:45})
 const cream=new T.MeshPhongMaterial({color:'#ffe5b9'})
 const green=new T.MeshPhongMaterial({color:'#096056'})
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,24,18)
 function box(g:T.Group,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
  const obj=new T.Mesh(cube,mat);obj.position.set(x,y,z);obj.scale.set(w,h,d);g.add(obj)
 }
 function present(index:number){
  const g=new T.Group(),paper=[dark,green,cream,dark,green,cream][index%6],tape=paper===cream?dark:gold
  box(g,paper,0,.44,0,1,.88,.86);box(g,paper,0,.84,0,1.06,.19,.92)
  box(g,tape,0,.48,0,.16,.95,.93);box(g,tape,0,.48,0,1.07,.95,.13)
  for(const dir of [-1,1]){
   const pts=[[0,0,0],[.17,.22,.01],[.34,.22,0],[.38,.12,-.02],[.16,.03,.03],[0,0,0]].map(([x,y,z])=>new V(x*dir,y+.96,z))
   const arc=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,.035,6,false),tape);g.add(arc)
  }
  for(const step of [-1,1]){
   box(g,tape,step*.353,.452,.434,.012,.85,.006)
   box(g,tape,0,.8,step*.462,1.055,.018,.002)
  }
  const center=new T.Mesh(sphere,tape);center.position.set(0,1.02,0);center.scale.set(.107,.08,.105);g.add(center)
  return g
 }
 function place(o:T.Object3D,x:number,y:number,z:number,s:number){
  const a=r()*tau,rd=2.5+r()*4.9,gift=y< -2.8
  o.position.set(x,y,z);o.scale.setScalar(s);root.add(o)
  items.push({o,base:o.position.clone(),dest:new V(Math.sin(a)*rd,6*r()-3,Math.cos(a)*rd*.7),a,s,gift,birth:gift ? .93+r()*.38 : arrive(y)+.09+r()*.32})
 }
 ;[[-1.95,-3.03,.4,.6],[-1.43,-3.04,1.12,.47],[-.75,-3,1.6,.51],[.6,-3,1.7,.62],[1.93,-3,.7,.65],[1.47,-3,1.28,.42],[-2.42,-3.04,.85,.34],[.06,-3,1.93,.37]].forEach(([x,y,z,s],i)=>place(present(i),x,y,z,s))
 const red=['#ff9c85','#cf1426','#8c0014','#3c0211','#6d0112','#f12e26','#5e0915']
 const brass=['#fffcc2','#ffde7e','#e5a34b','#693c12','#a4631f','#ffdf84','#a45a10']
 const baubles=[glass(red,false),glass(brass,false),
  glass(['#fffee7','#fffbe2','#f5e9c5','#aa8a64','#edd69f','#fffce0','#c99660'],false),glass(red,true)]
 const bellGeo=new T.LatheGeometry([[0,.82],[.27,.76],[.47,.53],[.52,.1],[.61,-.37],[.84,-.56],[.84,-.66],[.03,-.58]].map(([a,b])=>new T.Vector2(a,b)),24)
 const cap=new T.CylinderGeometry(.21,.285,.26,12)
 const loop=new T.TorusGeometry(.16,.032,4,12)
 for(let i=0;i<99;i++){
  const u=(.047+.905*(i/99)**.74),a=i*2.39996+r()*.18,rd=radius(u)+.125
  const group=new T.Group(),size=(.079+r()*.104)*(.62+u*.56)
  let piece:T.Object3D
  if(i%9===0)piece=star(1.11)
  else if(i%8===1){
   piece=new T.Mesh(bellGeo,baubles[1]);const clapper=new T.Mesh(sphere,gold);clapper.position.y=-.69;clapper.scale.setScalar(.19);piece.add(clapper)
  }else{
   piece=new T.Mesh(sphere,baubles[[0,1,2,1,3,1,0,2,3,0,1][i%11]])
   const knot=new T.Mesh(cap,gold);knot.position.y=1.042;piece.add(knot)
   const eye=new T.Mesh(loop,gold);eye.position.y=1.255;piece.add(eye)
  }
  group.add(piece);place(group,rd*Math.sin(a),down(u),rd*Math.cos(a),size)
 }
 return(t:number,k:number,spread:number,play:number)=>{
  top(t,play)
  for(const {o,base,dest,a,birth,gift,s} of items){
   const b=pop((play-birth)/(gift ? .77 : .56))
   o.visible=b>.002
   if(!o.visible)continue
   o.scale.setScalar(s*b*(1-k*(gift ? .44 : .24)))
   o.position.lerpVectors(base,dest,k)
   o.position.x+=k*dest.x*(spread-1)
   o.position.y+=k*.22*Math.sin(a+t)+(gift?0:(1-b)*.35)
   o.rotation.y=Math.sin(a*51)*.47+k*Math.sin(t*.42+a)*1.62+(1-b)*.7
   o.rotation.z=k*.52*Math.sin(t*.73+a)+(gift?0:.054*Math.sin(t*.93+a))
  }
 }
}
