import * as T from 'three'
import {joint,mesh,tube,oval,box,v,type Palette} from './materials'
import type { Vec } from './poses'

// 发束沿三次贝塞尔曲线向发梢渐细，截面随头颅表面转动。
function lock(parent:T.Group,material:T.Material,points:Vec[],width:number,depth:number) {
  const [a,b,c,d]=points.map(v)
  const curve=new T.CubicBezierCurve3(a,b,c,d)
  const positions:number[]=[],indices:number[]=[],uv:number[]=[]
  const sides=16,steps=20
  for(let i=0;i<=steps;i++){
    const t=i/steps
    const p=curve.getPoint(t), tangent=curve.getTangent(t)
    const x=tangent.clone().cross(p).normalize()
    const y=x.clone().cross(tangent).normalize()
    const size=Math.pow(Math.max(.0001,Math.sin(Math.PI*(.14+.86*t))),.72)*(1-.32*t)
    for(let k=0;k<=sides;k++){
      const angle=k*Math.PI*2/sides
      const point=p.clone()
        .addScaledVector(x,width*size*Math.sin(angle))
        .addScaledVector(y,depth*size*Math.cos(angle))
      positions.push(point.x,point.y,point.z)
      uv.push(k/sides,t)
      if(i===steps || k===sides)continue
      const n=i*(sides+1)+k
      indices.push(n,n+1,n+sides+1,n+1,n+sides+2,n+sides+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // 发束的纹理接缝共用法线，避免逆光下出现一条亮线。
  const normal=geometry.getAttribute('normal')
  for(let i=0;i<=steps;i++){
    const a=i*(sides+1), b=a+sides
    const n=new T.Vector3().fromBufferAttribute(normal,a)
    n.add(new T.Vector3().fromBufferAttribute(normal,b)).normalize()
    for(const index of [a,b])normal.setXYZ(index,n.x,n.y,n.z)
  }
  mesh(parent,geometry,material)
}

export function hair(head:T.Group,c:Palette){
  const group=joint(head,'hair')
  const cap=new T.SphereGeometry(1,56,32,0,Math.PI*2,0,Math.PI/2)
  const pos=cap.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i)
    const edge=.06+.49*z+.07*x
    pos.setXYZ(i,.716*x,.855*y+edge*(1-y),.699*z-.034)
  }
  cap.computeVertexNormals()
  mesh(group,cap,c.deep)
  // 头顶的不对称分缝，沿两侧剪出层次和鬓角。
  const locks:[Vec,Vec,Vec,Vec,number,number][]=[
    [[.084,.68,.25],[-.06,.96,.34],[-.361,.876,.315],[-.596,.95,.23],.099,.069],
    [[.04,.731,.19],[-.24,.837,.24],[-.502,.799,.273],[-.669,.808,.175],.101,.072],
    [[.18,.68,.27],[-.07,1.02,.26],[-.52,.86,.24],[-.82,.44,.22],.21,.13],
    [[.23,.71,.26],[.03,.92,.46],[-.44,.86,.44],[-.77,.3,.33],.19,.13],
    [[.12,.67,.43],[-.24,.86,.43],[-.37,.57,.54],[-.74,.46,.37],.17,.106],
    [[.16,.66,.43],[-.08,.78,.6],[-.39,.68,.55],[-.58,.2,.416],.156,.11],
    [[.19,.66,.42],[.03,.73,.63],[-.28,.62,.65],[-.35,.39,.536],.136,.09],
    [[.12,.66,.51],[.016,.636,.639],[-.186,.56,.64],[-.145,.401,.616],.113,.083],
    [[.17,.74,.375],[.064,.68,.56],[.133,.525,.622],[.029,.439,.63],.121,.082],
    [[.153,.695,.37],[.364,.946,.24],[.716,.534,.307],[.803,.357,.18],.182,.128],
    [[.184,.64,.363],[.384,.781,.544],[.631,.601,.34],[.718,.161,.231],.16,.124],
    [[.142,.69,.412],[.277,.7,.539],[.507,.563,.536],[.558,.316,.43],.154,.107],
    [[.149,.67,.445],[.173,.59,.581],[.284,.493,.623],[.231,.345,.591],.105,.076],
    [[.124,.681,.28],[.162,.82,.205],[.278,.943,.157],[.47,.941,.123],.112,.072],
    [[.047,.725,.2],[.04,.963,.163],[-.121,.933,.1],[-.206,1.026,.042],.088,.073],
    [[.155,.727,.458],[.026,.836,.496],[-.124,.81,.569],[-.391,.757,.592],.058,.047],
    [[.211,.713,.412],[.446,.817,.468],[.618,.627,.325],[.765,.606,.174],.073,.048],
    [[-.15,.68,.53],[-.41,.64,.57],[-.535,.515,.46],[-.638,.366,.445],.049,.042],
    [[-.102,.722,.245],[-.28,.932,.168],[-.606,.726,.255],[-.744,.693,.024],.132,.076],
  ]
  locks.forEach(([a,b,d,e,w,h],i)=>lock(group,[c.hair,c.deep,c.hair,c.hair,c.strand,c.hair][i%6],[a,b,d,e],w,h))
  for(const s of [-1,1]){
    for(let j=0;j<6;j++){
      const x=s*(.105+.084*j)
      const z=-Math.sqrt(.73**2-x*x)
      lock(group,j%2?c.hair:c.deep,[[x*.6,.71,-.26],[x,.62,z],[x*1.08,.132,z-.034],[x*.94,-.375+j*.027,z+.012]],.128,.083)
    }
    for(let j=0;j<5;j++){
      const z=.31-j*.162
      const x=s*(.662-.08*j*j/16)
      lock(group,j%2?c.hair:c.deep,[[s*.412,.536,z],[x,.52,z+.05],[x*1.08,.19,z],[x,.008-j*.055,z-.061]],.131,.069)
    }
    lock(group,c.hair,[[s*.5,.453,.267],[s*.644,.33,.321],[s*.682,.13,.174],[s*.626,-.095,.195]],.102,.069)
    lock(group,c.hair,[[s*.325,.59,-.31],[s*.6,.62,-.34],[s*.719,.297,-.25],[s*.81,.182,-.3]],.107,.089)
  }
}

// 眼镜随头部转动，镜框倾角独立，鼻梁和镜腿连接到两耳。
export function glasses(head:T.Group,c:Palette){
  const frame=joint(head,'glasses',[0,.016,.686])
  for(const s of [-1,1]){
    const half=joint(frame,'rim',[s*.287,0,-.074])
    half.rotation.y=s*.321
    const rim=new T.Shape()
    function outline(p:T.Path,w:number,h:number){
      p.moveTo(-w*.56,h)
      p.lineTo(w*.62,h)
      p.bezierCurveTo(w*1.06,h,w*1.058,h*.77,w*.976,h*.115)
      p.bezierCurveTo(w*.872,-h*.822,w*.68,-h,.038,-h)
      p.bezierCurveTo(-w*.7,-h,-w*.95,-h*.832,-w*.985,h*.062)
      p.bezierCurveTo(-w*1.014,h*.795,-w*1.05,h,-w*.56,h)
    }
    outline(rim,.269,.222)
    const hole=new T.Path()
    outline(hole,.235,.187)
    rim.holes.push(hole)
    const shell=new T.ExtrudeGeometry(rim,{curveSegments:12,depth:.039,bevelThickness:.009,bevelSize:.006,bevelSegments:3})
    mesh(half,shell,c.frame)
    box(half,c.frame,[s*.251,.146,.016],[.112,.09,.083],.023)
    oval(half,c.brass,[s*.26,.145,.061],[.022,.008,.006])
    tube(frame,c.frame,[[s*.552,.146,-.131],[s*.608,.159,-.15],[s*.688,.105,-.466],[s*.694,.083,-.684],[s*.691,-.028,-.771]],.03)
    const lens=new T.Shape()
    outline(lens,.236,.19)
    const glass=mesh(half,new T.ShapeGeometry(lens),new T.MeshBasicMaterial({
      color:'#a3c9ee',transparent:true,opacity:.045,depthWrite:false,side:T.DoubleSide,
    }),[0,0,.035])
    glass.castShadow=false
  }
  tube(frame,c.frame,[[-.06,.045,.018],[-.025,.077,.023],[.025,.077,.023],[.06,.045,.018]],.031)
}

export function features(head:T.Group,c:Palette){
  oval(head,c.nose,[0,-.123,.636],[.095,.071,.086])
  for(const s of [-1,1]){
    oval(head,c.ear,[s*.041,-.157,.693],[.014,.008,.008])
    for(let i=0;i<3;i++){
      const x=s*(.272+.055*i),y=-.281-.027*(i%2)
      const z=.638*Math.sqrt(1-(x/.666)**2-(y/.77)**2)
      oval(head,c.ear,[x,y,z],[.011,.011,.011])
    }
  }
  const sparkle=joint(head,'sparkle',[.444,-.32,.407])
  sparkle.rotation.set(.336,.834,-.26,'YXZ')
  const shape=new T.Shape()
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,k=i%2?.041:.078
    const x=Math.sin(a)*k,y=Math.cos(a)*k
    if(i===0)shape.moveTo(x,y)
    else shape.lineTo(x,y)
  }
  shape.closePath()
  mesh(sparkle,new T.ExtrudeGeometry(shape,{depth:.01,bevelSize:.01,bevelThickness:.004,bevelSegments:2}),c.white)
  mesh(sparkle,new T.ExtrudeGeometry(shape,{depth:.006,bevelSize:.002,bevelThickness:.004,bevelSegments:2}),c.badge,[0,0,.015])
  oval(sparkle,c.white,[-.065,.071,0],[.017,.017,.012])
}
