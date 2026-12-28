import {MathUtils as M,Vector3,type Bone,type Matrix4,type SkinnedMesh} from 'three'

// V11 手指链的原点在腕线附近。按照原始 T 姿势中指缝的走向定位各指节。
const fingers=['Index','Middle','Ring','Pinky']
const end=[.675,.688,.679,.662],base=.587
const line=(i:number,x:number)=>[.173,.142,.113,.087][i]+(x-base)*[.4,.18,.06,.02][i]
export function fitDigits(frames:Map<Bone,Matrix4>){
 for(const [bone,m] of frames){
  const match=bone.name.match(/(Left|Right)Hand(Index|Middle|Ring|Pinky)([1-4])$/)
  if(!match)continue
  const i=fingers.indexOf(match[2]),left=match[1]==='Left'
  const x=M.lerp(base,end[i],[0,.45,.76,1][+match[3]-1])
  m.setPosition(new Vector3(left?x-.014:-x,1.034,line(i,x)))
 }
}
export function bindDigits(mesh:SkinnedMesh){
 const {position:p,skinIndex:index,skinWeight:w}=mesh.geometry.attributes
 const ids=new Map(mesh.skeleton.bones.map((b,i)=>[b.name.replace(/^mixamorig/,''),i]))
 for(let i=0;i<p.count;i++){
  const left=p.getX(i)>0,x=Math.abs(p.getX(i))+(left?.014:0)
  // 原权重在掌背和拇指根仍夹有前臂影响，转腕时会把相邻顶点扯开。
  // 从腕线到掌心平滑卸掉前臂权重，保留指节自己的弯曲区。
  if(x<.576){
   if(x>.488){
    const hand=ids.get((left?'Left':'Right')+'Hand')!
    const keep=1-M.smoothstep(x,.488,.548)
    let total=0,slot=-1
    for(let j=0;j<4;j++){
     if(index.getComponent(i,j)===hand){slot=j;break}
    }
    if(slot>=0){
     for(let j=0;j<4;j++)if(j!==slot){
      const v=w.getComponent(i,j)*keep
      w.setComponent(i,j,v);total+=v
     }
     w.setComponent(i,slot,1-total)
    }
   }
   continue
  }
  const prefix=(left?'Left':'Right')+'Hand',z=p.getZ(i)
  let f=0
  while(f<3&&z<(line(f,x)+line(f+1,x))*.5)f++
  const t=(x-base)/(end[f]-base)
  const a=M.smoothstep(x,.576,.612),b=M.smoothstep(t,.28,.62),c=M.smoothstep(t,.62,.92)
  const key=prefix+fingers[f]
  index.setXYZW(i,ids.get(prefix)!,ids.get(key+1)!,ids.get(key+2)!,ids.get(key+3)!)
  w.setXYZW(i,1-a,a*(1-b),a*(b-c),a*c)
 }
}
