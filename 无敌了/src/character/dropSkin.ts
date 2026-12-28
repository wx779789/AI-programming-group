import {MathUtils as M,type SkinnedMesh} from 'three'

// Work in the authored T pose (metres), before the proportion pass.
// Separate connected trouser islands below the crotch. The inside seams
// cross x=0, so choosing a side per vertex would tear the same triangle.
export function tailor(mesh:SkinnedMesh){
 const g=mesh.geometry,{position:p,skinIndex:index,skinWeight:weight}=g.attributes
 const names=mesh.skeleton.bones.map(b=>b.name.replace(/^mixamorig/,''))
 function joint(name:string){
  const n=names.indexOf(name)
  if(n<0)throw Error('Missing Qban joint '+name)
  return n
 }
 const sides=['Right','Left'].map(s=>({
  thigh:joint(s+'UpLeg'),shin:joint(s+'Leg'),shoe:joint(s+'Foot'),
  clavicle:joint(s+'Shoulder'),arm:joint(s+'Arm'),fore:joint(s+'ForeArm')
 }))
 const chest=joint('Spine2'),spine=joint('Spine1'),hips=joint('Hips')
 const parent=Int32Array.from({length:p.count},(_,i)=>i)
 function root(i:number){while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
 const faces=g.index!
 for(let i=0;i<faces.count;i+=3){
  const a=faces.getX(i),b=faces.getX(i+1),c=faces.getX(i+2)
  if(Math.max(p.getY(a),p.getY(b),p.getY(c))>.41)continue
  parent[root(b)]=root(a);parent[root(c)]=root(a)
 }
 const side=new Float32Array(p.count)
 for(let i=0;i<p.count;i++)if(p.getY(i)<.41)side[root(i)]+=p.getX(i)
 function bind(i:number,amount:number,...pairs:[number,number][]){
  const map=new Map<number,number>()
  function add(n:number,w:number){if(w>0)map.set(n,(map.get(n)??0)+w)}
  for(let j=0;j<4;j++)add(index.getComponent(i,j),weight.getComponent(i,j)*(1-amount))
  for(const [n,w] of pairs)add(n,w*amount)
  const top=[...map].sort((a,b)=>b[1]-a[1]).slice(0,4)
  const sum=top.reduce((s,v)=>s+v[1],0)
  for(let j=0;j<4;j++){
   index.setComponent(i,j,top[j]?.[0]??0)
   weight.setComponent(i,j,(top[j]?.[1]??0)/sum)
  }
 }
 const smooth=M.smoothstep
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),x=p.getX(i),r=Math.abs(x),z=p.getZ(i)
  const s=sides[Number((y<.41?side[root(i)]:x)>0)]
  if(y<.54){
   const pelvis=smooth(y,.405,.57)*(1-.7*smooth(r,.012,.097))
   const thigh=smooth(y,.204,.385)
   const shoe=1-smooth(y,.123,.185)
   bind(i,1-smooth(y,.442,.54),[s.shoe,shoe],[s.shin,(1-shoe)*(1-thigh)],
    [s.thigh,thigh*(1-pelvis)],[hips,pelvis])
  }else if(y>.74&&y<1.16&&r>.06&&r<.44){
   // Broad gradients through the underarm and cuff. Keep the collar and
   // neck out of the sleeve mask, including the back of the jaw.
   const mask=smooth(y,.74,.81)*(1-smooth(y,1.064,1.132))*smooth(r,.06,.121)
    *(1-smooth(r,.37,.44))*(1-smooth(z,.165,.215))
   if(!mask)continue
   const sleeve=smooth(r,.104,.226)*smooth(y,.878,.95)
   const clavicle=smooth(r,.078,.158)*smooth(y,.854,1.025)*(1-sleeve)
   const fore=smooth(r,.259,.397)
   const trunk=1-sleeve-clavicle
   const high=smooth(y,.795,.949)
   bind(i,mask,[spine,trunk*(1-high)],[chest,trunk*high],[s.clavicle,clavicle],
    [s.arm,sleeve*(1-fore)],[s.fore,sleeve*fore])
  }
 }
}
