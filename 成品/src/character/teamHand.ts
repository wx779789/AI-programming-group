import * as T from 'three'

// 在腕骨坐标系中绘制。从袖内到掌骨末端共用一张连续表面。
// +Z 指向指尖，+Y 朝掌心。离线导出和实时关节修正共用截面、三角形及顶点色。
const zAxis=new T.Vector3(0,0,1)
const xAxis=new T.Vector3(1,0,0)
const smooth=T.MathUtils.smoothstep
const lerp=T.MathUtils.lerp
const sides=40
const jointSteps=12
const fingerSides=20
// 腕点前方距离、半宽、半厚、掌心偏移。
const palm=[
  [.095,.128,.066,.004],[.118,.136,.063,.004],
  [.144,.141,.06,.003],[.168,.143,.056,.001],[.185,.141,.052,0],
  [.199,.138,.046,0],[.211,.132,.038,0],[.222,.119,.024,0],
  [.229,.083,.012,0],[.231,.047,.006,0],
]
// 近节、中节与末节分别有收放，指腹比指背饱满。
const phalanx=[
  [-.13,.75],[0,1.02],[.09,1],[.18,.95],[.27,.9],[.34,.89],
  [.395,.92],[.43,.95],[.465,.93],[.50,.89],[.56,.85],[.63,.81],
  [.69,.83],[.72,.85],[.75,.82],[.79,.79],[.83,.78],[.87,.775],
  [.905,.76],[.935,.69],[.962,.56],[.983,.4],[.995,.225],[1,.085],
]
const armRows=8+jointSteps+16+jointSteps+palm.length
const armCount=armRows*sides
const digitCount=phalanx.length*fingerSides
const vertexCount=armCount+5*digitCount

function sectionTopology(){
  const indices:number[]=[]
  function connect(start:number,rows:number,n:number){
    for(let j=1;j<rows;j++){
      const row=start+j*n
      for(let i=0;i<n;i++){
        const p=row+i,q=row+(i+1)%n
        indices.push(p-n,q-n,p,p,q-n,q)
      }
    }
    const end=start+(rows-1)*n
    for(let i=1;i<n-1;i++)indices.push(start,start+i+1,start+i,end,end+i,end+i+1)
  }
  connect(0,armRows,sides)
  for(let i=0;i<5;i++)connect(armCount+i*digitCount,phalanx.length,fingerSides)
  return indices
}

function circle(n:number){
  return Array.from({length:n},(_,i)=>{
    const a=i*2*Math.PI/n
    return {u:Math.cos(a),v:Math.sin(a)}
  })
}
const limbCircle=circle(sides),digitCircle=circle(fingerSides)

export function armSurface(side:number,baked?:T.BufferGeometry){
  const geometry=baked??new T.BufferGeometry()
  if(!baked){
    geometry.setIndex(sectionTopology())
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(vertexCount*3),3))
    geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(vertexCount*3),3))
  }
  const {position,color}=geometry.attributes
  if(position.count!==vertexCount)throw Error('Arm topology mismatch')
  // Meshopt 解码的法线为归一化整数，逐面累加时小三角面的贡献会被舍入为 0。
  geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(vertexCount*3),3).setUsage(T.DynamicDrawUsage))
  if(position instanceof T.BufferAttribute)position.setUsage(T.DynamicDrawUsage)
  const digits=Array.from({length:5},(_,i)=>{
    const thumb=i===4
    const order=thumb?4:side===-1?3-i:i
    const finger=new T.Object3D()
    finger.name=thumb?'thumb':'finger'+i
    finger.position.set(side*[-.1,-.034,.033,.1,.076][order],thumb ? .009 : 0,[.165,.193,.204,.19,.056][order])
    const length=[.179,.224,.245,.226,.188][order]
    const width=[.029,.033,.036,.035,.048][order]
    return {finger,thumb,order,length,width}
  })
  const point=new T.Vector3(),center=new T.Vector3(),elbow=new T.Vector3()
  const u=new T.Vector3(),v=new T.Vector3(),origin=new T.Vector3()
  const foreFrame=new T.Quaternion(),upperFrame=new T.Quaternion()
  const inv=new T.Quaternion(),frame=new T.Quaternion(),turn=new T.Quaternion()
  let index=0
  function ring(width:number,depth:number,shade:number,palmOffset=0){
    for(const {u:x,v:y} of limbCircle){
      // 掌根一侧隆起，在拇指根部形成鱼际，手背平缓。
      const pad=smooth(center.z,.015,.098)*(1-smooth(center.z,.115,.2))
      const padHeight=pad*(.012*side*x+.01*Math.abs(x))*Math.max(0,y)
      point.set(width*x,depth*y+padHeight+palmOffset,0).applyQuaternion(frame).add(center)
      position.setXYZ(index,point.x,point.y,point.z)
      if(!baked)color.setXYZ(index,shade,shade*(1-.025*pad),shade*(1-.018*pad))
      index++
    }
  }
  // 以两段骨骼为切线作圆弧。截面沿切向平行移动，弯肘时内侧不折叠、外侧不被拉细。
  function arc(at:T.Vector3,from:T.Vector3,to:T.Vector3,q0:T.Quaternion,q1:T.Quaternion,
    d:number,elbowJoint:boolean){
    const half=from.angleTo(to)*.5
    const c=Math.cos(half),s=Math.sin(half)
    for(let j=1;j<=jointSteps;j++){
      const t=j/jointSteps,k=1-t
      const f=half<1e-5?t:Math.atan2(t*s,k+t*c)/half
      const a=d/(k*k+2*t*k*c+t*t)
      center.copy(at).addScaledVector(from,-k*k*a).addScaledVector(to,t*t*a)
      frame.slerpQuaternions(q0,q1,f)
      if(elbowJoint){
        const bulge=.003*Math.sin(Math.PI*f)**2
        ring(.122+bulge,.119+bulge,1)
      }else{
        const blend=smooth(f,0,1)
        ring(.088+.031*blend,.074-.005*blend,1,.003*blend)
      }
    }
  }
  function fingers(curl:number,beat:number,typing:number,pointing:number){
    for(const {finger,thumb,order,length,width} of digits){
      const pulse=typing*Math.max(0,Math.sin(beat+order*1.65))*.14
      // order 从小指到拇指。食指单独伸直，其余三指按不同幅度收进掌心。
      const flex=lerp(curl+[.13,.066,.015,0,.045][order]+pulse,[1.53,1.48,1.32,.027,.64][order],pointing)
      const spread=lerp(curl,.87,pointing)
      if(thumb)finger.rotation.set(-.29-spread*.27+.15*typing,side*(.85-spread*.27),side*.57,'YXZ')
      else finger.rotation.set(-.53*flex,side*[-.173,-.052,.031,.141][order]*(1-.66*spread),0)
      center.copy(finger.position)
      let last=0
      for(const [t,r] of phalanx){
        // 沿指骨长度积分，两个关节各自弯曲，不把末节绕第一指节拉长。
        const bend=(thumb ? .46 : .79)*smooth(t,.33,.51)+(thumb ? .25 : .39)*smooth(t,.66,.78)
        turn.setFromAxisAngle(xAxis,-flex*bend)
        frame.multiplyQuaternions(finger.quaternion,turn)
        center.addScaledVector(point.copy(zAxis).applyQuaternion(frame),(t-last)*length)
        last=t
        for(const {u:x,v:y} of digitCircle){
          const nail=smooth(t,.77,.84)*(1-smooth(t,.94,.982))*smooth(-y,.52,.83)
          const radius=width*r*(.66+.34*smooth(t,-.13,.1))
          const depth=radius*(thumb ? .92 : .95)
          point.set(x*radius,depth*y+.004*smooth(t,.68,.94)-nail*.0008,0).applyQuaternion(frame).add(center)
          position.setXYZ(index,point.x,point.y,point.z)
          if(!baked){
            const pink=.05*smooth(t,.48,1)
            color.setXYZ(index,1+pink*.26+.056*nail,1-pink+.29*nail,1-pink*.61+.38*nail)
          }
          index++
        }
      }
    }
  }
  function pose(bend:T.Vector3,forearm:T.Vector3,hand:T.Quaternion,curl:number,beat:number,typing=0,pointing=0){
    index=0
    inv.copy(hand).invert()
    u.copy(bend).normalize().applyQuaternion(inv)
    v.copy(forearm).normalize().applyQuaternion(inv)
    const a=bend.length(),b=forearm.length()
    elbow.copy(v).multiplyScalar(-b)
    foreFrame.setFromUnitVectors(zAxis,v)
    upperFrame.setFromUnitVectors(v,u).multiply(foreFrame)
    const cut=T.MathUtils.clamp(.145*Math.tan(u.angleTo(v)*.5),.07,.31)
    const wrist=.075
    frame.copy(upperFrame)
    for(let i=0;i<8;i++){
      const t=i/7
      center.copy(elbow).addScaledVector(u,lerp(.245-a,-cut,t))
      const bulk=1-smooth(t,.05,1)
      ring(.122+.035*bulk,.119+.03*bulk,.64+.36*smooth(t,0,.66))
    }
    arc(elbow,u,v,upperFrame,foreFrame,cut,true)
    frame.copy(foreFrame)
    for(let i=1;i<=16;i++){
      const t=i/16
      center.copy(v).multiplyScalar(lerp(cut-b,-wrist,t))
      const muscle=Math.sin(Math.PI*t)**2*(1-t)
      const taper=smooth(t,.045,1)
      ring(.122+.01*muscle-.034*taper,.119+.013*muscle-.045*taper,1)
    }
    arc(origin,v,zAxis,foreFrame,turn.identity(),wrist,false)
    frame.identity()
    for(const [z,w,h,y] of palm){
      center.set(0,0,z)
      ring(w,h,1,y)
    }
    fingers(curl,beat,typing,pointing)
    position.needsUpdate=true
    geometry.computeVertexNormals()
  }
  return {geometry,pose,digits}
}

// GLB 中存放有权重的静止手臂。网页以同一张网格做弯曲修正，关节位置仍由统一的 IK 求解。
export function armWeights(i:number){
  const row=Math.floor(i/sides)
  const fore=smooth(row,7,7+jointSteps)
  const hand=smooth(row,7+jointSteps+16,7+jointSteps*2+16)
  return [1-fore,fore-hand,hand,0]
}

