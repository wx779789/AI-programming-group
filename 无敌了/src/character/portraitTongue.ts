import * as T from 'three'
import type { Face } from './poses'

// 原 GLB 没有独立舌头。打字表情从牙弓外侧的口角探出，弧长随权重连续变化。
// 路径由口腔内到下唇外缘，伸出后才抬起舌尖，不跨越门牙。
export function buildTongue(head:T.Bone){
  const g=new T.BufferGeometry(),rows=29,cols=24
  const points=new T.BufferAttribute(new Float32Array(rows*cols*3),3)
  const color=new T.BufferAttribute(new Float32Array(points.array.length),3)
  const indices:number[]=[]
  const base=new T.Color(0x8f3f3a),tip=new T.Color(0xd67b70),c=new T.Color()
  for(let i=0;i<rows;i++){
    for(let j=0;j<cols;j++){
      const k=i*cols+j,next=i*cols+(j+1)%cols
      if(i)indices.push(k-cols,next-cols,k,next-cols,next,k)
      c.copy(base).lerp(tip,T.MathUtils.smoothstep(i/(rows-1),.16,.94))
      color.setXYZ(k,c.r,c.g,c.b)
    }
  }
  g.setIndex(indices);g.setAttribute('position',points.setUsage(T.DynamicDrawUsage))
  g.setAttribute('color',color)
  const tongue=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.58,side:T.DoubleSide}))
  tongue.name='Tongue'
  tongue.frustumCulled=false
  tongue.receiveShadow=true
  head.add(tongue)
  const s=T.MathUtils.smoothstep
  return (f:Face)=>{
    const reach=s(f.tongue,0,1)*s(f.jaw,.08,.3)
    tongue.visible=reach>.001
    if(!tongue.visible)return
    const side=f.tongueSide<0?-1:1
    for(let row=0;row<rows;row++){
      const t=row/(rows-1),u=t*reach,curve=s(u,.6,1)
      const w=.019*Math.sqrt(1-s(t,.62,1))
      for(let j=0;j<cols;j++){
        const a=j*2*Math.PI/cols,lateral=w*Math.cos(a)
        const x=.132-.018*u+.018*curve+lateral
        const y=.012-.013*u+.020*curve*f.tongueUp+.27*lateral+.36*w*Math.sin(a)
        const z=.368+.123*u-.012*curve-.49*lateral
        points.setXYZ(row*cols+j,side*x,y,z)
      }
    }
    points.needsUpdate=true
    g.computeVertexNormals()
  }
}
