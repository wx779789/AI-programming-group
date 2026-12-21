import * as T from 'three'
import { mesh, oval, type Palette } from './materials'
import type { Face } from './poses'

// 头壳由额头、颧骨、下颌和下巴的水平轮廓构成，鼻唇区保留可变形的开口。
const rowCount=136
const columns=200
const pi=Math.PI, sin=Math.sin, cos=Math.cos, abs=Math.abs
const left=80,right=120,low=10,high=50
const n=2*((right-left)+(high-low))
const xAngle=(i:number)=>(i/columns-.5)*2*pi
const yAt=(j:number)=>-.77+1.54*j/rowCount
const g=(x:number,r:number)=>Math.exp(-((x/r)**2))
const sat=(v:number)=>Math.max(0,Math.min(1,v))

function section(y:number){
  const base=Math.max(.00001,1-(y/.771)**2)
  const radius=.632*Math.pow(base,.425)*(1-.071*g(y+.42,.284)+.016*g(y-.26,.28))
  const offset=.165*g(y+.69,.26)-.037*g(y-.24,.4)
  const depth=.649*Math.pow(base,.42)
  return {radius,depth,offset}
}

export function surface(x:number,y:number){
  const {radius,depth,offset}=section(y)
  const ax=abs(x), f=Math.sqrt(Math.max(0,1-(x/radius)**2))
  const sockets=-.089*g(ax-.26,.157)*g(y-.008,.134)
  const ridge=.048*g(ax-.235,.214)*g(y-.183,.076)
  const cheek=.064*g(ax-.332,.174)*g(y+.206,.13)
  const muzzle=.062*g(x,.315)*g(y+.354,.169)
  const chin=.077*g(x,.241)*g(y+.592,.137)
  const bridge=.069*g(x,.058)*g(y+.048,.156)
  const tip=.173*g(x,.096)*g(y+.152,.077)
  const wing=.063*g(ax-.089,.047)*g(y+.186,.041)
  const fold=-.017*g(ax-.139+.42*(y+.218),.026)*g(y+.247,.068)
  return offset+depth*f+(sockets+ridge+cheek+muzzle+chin+bridge+tip+wing+fold)*sat(f*2.8)
}

function headPoint(i:number,j:number){
  const a=xAngle(i),y=yAt(j),{radius,depth,offset}=section(y)
  const x=radius*sin(a),z=cos(a)>0?surface(x,y):offset+depth*cos(a)
  return new T.Vector3(x,y,z)
}

// 用线性色彩在眼窝、唇下、两颊和发际线烘入局部遮蔽，保留灯光的高光。
function skin(x:number,y:number,z:number) {
  const ax=abs(x)
  const cheek=g(ax-.349,.18)*g(y+.22,.124)
  const blush=cheek*.71+.5*g(x,.134)*g(y+.155,.084)
  const inner=g(ax-.25,.213)*g(y-.012,.158)
  const mask=1-.53*inner-.26*g(x,.15)*g(y+.229,.03)-.32*g(y-.574,.155)-.14*g(y+.75,.11)
  const ao=sat(z*3)*mask+(1-sat(z*3))*.84
  return new T.Color(1,.509-.24*blush,.286-.107*blush).multiplyScalar(ao)
}

function quad(arr:number[],a:number,b:number,c:number,d:number){
  arr.push(a,b,c,a,c,d)
}

function patch(parent:T.Group,mat:T.Material,count:number,faces:number[]){
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(count*3),3)
  const colors=new T.BufferAttribute(new Float32Array(count*3),3)
  geo.setAttribute('position',pos)
  geo.setAttribute('color',colors)
  geo.setIndex(faces)
  const m=mesh(parent,geo,mat)
  m.frustumCulled=false
  function point(index:number,p:T.Vector3,color:T.Color){
    pos.setXYZ(index,p.x,p.y,p.z)
    colors.setXYZ(index,color.r,color.g,color.b)
  }
  function finish(){
    pos.needsUpdate=colors.needsUpdate=true
    geo.computeVertexNormals()
  }
  return {point,finish,m}
}

// 鼓气时只撑开两颊，脸壳、唇周补面与雀斑共用相同的位移，边界保持贴合。
export function cheekOffset({x,y,z}:T.Vector3) {
  const a=abs(x)
  const k=g(y+.375,.217)*g(a-.429,.289)*g(z-.398,.44)*ease((a-.138)/.242)
  return new T.Vector3(Math.sign(x)*.167*k,(y+.375)*.41*k,.165*k)
}

function skull(parent:T.Group,c:Palette){
  const faces:number[]=[]
  const stride=columns+1
  for(let j=0;j<rowCount;j++)for(let i=0;i<columns;i++){
    if(i>=left && i<right && j>=low && j<high)continue
    const a=j*stride+i
    quad(faces,a,a+1,a+1+stride,a+stride)
  }
  const head=patch(parent,c.face,stride*(rowCount+1),faces)
  head.m.name='cheeks-and-brow'
  for(let j=0;j<=rowCount;j++)for(let i=0;i<=columns;i++){
    const p=headPoint(i,j)
    head.point(j*stride+i,p,skin(p.x,p.y,p.z))
  }
  head.finish()
  const geometry=head.m.geometry
  const inflated=geometry.clone()
  const points=inflated.getAttribute('position')
  const v=new T.Vector3()
  for(let i=0;i<points.count;i++){
    v.fromBufferAttribute(points,i)
    v.add(cheekOffset(v))
    points.setXYZ(i,v.x,v.y,v.z)
  }
  inflated.computeVertexNormals()
  geometry.morphAttributes.position=[points]
  geometry.morphAttributes.normal=[inflated.getAttribute('normal')]
  head.m.updateMorphTargets()
  const border:T.Vector3[]=[]
  // 从右下角逆时针绕开口一圈，与脸的边界共用精确的位置。
  for(let j=low;j<high;j++)border.push(headPoint(right,j))
  for(let i=right;i>left;i--)border.push(headPoint(i,high))
  for(let j=high;j>low;j--)border.push(headPoint(left,j))
  for(let i=left;i<right;i++)border.push(headPoint(i,low))
  return {border,setPuff(amount:number){head.m.morphTargetInfluences![0]=amount}}
}

const lipTint=new T.Color('#b24d39')
const coral=new T.Color('#dd7852'),cavity=new T.Color('#310f11')
const gum=new T.Color('#6a281d'),ivory=new T.Color('#fff3d6')
const edge=new T.Color('#c88a6b')

type Opening={center:number;aperture:number;upperEdge:number;lowerEdge:number}
function ease(value:number){
  const t=sat(value)
  return t*t*(3-2*t)
}

// 舌根留在口底。舌尖沿嘴角处的齿间通道向外滑，越过唇缘后才卷起。
function buildTongue(parent:T.Group,c:Palette){
  const sections=32,sides=32
  const faces:number[]=[]
  for(let i=0;i<sections;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides
    quad(faces,a,b,b+sides,a+sides)
  }
  const tongue=patch(parent,c.tongue,(sections+1)*sides,faces)
  tongue.m.name='tongue'
  const root=new T.Color('#a83942'),tip=new T.Color('#fa7772')
  return (sectionAt:(t:number)=>Opening,width:number,out:number,side:number,up:number,round:number,bite:number)=>{
    const lift=ease(out/.37)
    const travel=ease((out-.16)/.84)
    const offset=side*lift*.605*width
    const radius=.055
    const turn=.084
    const corner=sectionAt(offset/width)
    const baseline=Math.max(corner.center-corner.aperture+.009,corner.lowerEdge+.013)
    const centerY=baseline+Math.min(.04,(corner.upperEdge-.013-baseline)*.5)
    for(let i=0;i<=sections;i++){
      const t=i/sections
      const distance=(.201+.067*up)*travel-.365*(1-t)
      // 舌根在口腔内先靠向嘴角，出唇后沿同一段圆弧抬起，不在舌尖反向折回。
      const bend=Math.max(0,distance-turn)
      const angle=Math.min(pi/2,bend/radius)
      const curl=(2*up-1)*(radius*(1-cos(angle))+Math.max(0,bend-radius*pi/2))
      const z=.564+Math.min(turn,distance)+radius*sin(angle)
      const rise=ease((z-.489)/.085)
      const x=offset*ease((z-.457)/.104)
      const sweep=side*width*.348*ease(bend/.19)
      const free=ease(bend/.092)
      const tilt=side*up*.27*free
      const cap=Math.sqrt(Math.max(0,1-sat((t-.782)/.218)**2))
      const span=Math.min(.145-.086*lift*rise-.044*round,.88*width-abs(x))*cap
      const depth=(.052-.022*lift)*cap
      const color=(1-lift)*(.07+.41*t+.44*rise)+lift*(.03+.26*t+.69*ease((z-.548)/.149))
      const shade=1-.43*lift*(1-ease((z-.539)/.121))
      const tint=root.clone().lerp(tip,color).multiplyScalar(shade)
      for(let j=0;j<sides;j++){
        const a=2*pi*j/sides
        const lateral=cos(a)*span
        const px=x+lateral*cos(tilt)
        const {center,aperture,upperEdge,lowerEdge}=sectionAt(px/width)
        // 每个横截面按实际牙沿留缝，不让舌头穿过门牙。舌根未出时藏在下牙后。
        const floor=center-aperture
        const low=Math.max(floor+.009,lowerEdge+.013)
        const high=upperEdge-.013
        const space=Math.max(0,high-low)
        const groove=g(cos(a),.16)*sat(sin(a))*g(t-.69,.23)
        const thickness=Math.min(depth,space*.45)
        const yIn=floor-.006-.035*bite+sin(a)*depth
        // 离开牙列后截面沿弧线转动，宽度和厚度不再受各颗牙齿的高度牵扯。
        const mid=low+Math.min(.04,space*.5)
        const h=(sin(a)-.14*groove)*(thickness+(depth-thickness)*free)
        const yOut=mid+(centerY-mid)*free+curl+h*cos(angle)-lateral*sin(tilt)
        const py=yIn+(yOut-yIn)*lift*rise
        const pz=z+(1-2*up)*h*sin(angle)*lift
        tongue.point(i*sides+j,new T.Vector3(px+sweep,py,pz),tint.clone().multiplyScalar(1-.22*groove))
      }
    }
    tongue.finish()
  }
}

export function sculptFace(parent:T.Group,c:Palette) {
  const {border,setPuff}=skull(parent,c)
  const faces:number[]=[]
  const rings=[0,.05,.13,.22,.32,.42,.52,.60,.68,.74,.81,.87,.915,.962,1]
  const walls=rings.length+3
  for(let k=0;k<walls-1;k++)for(let i=0;i<n;i++){
    const a=k*n+i,b=k*n+(i+1)%n
    quad(faces,a,b,b+n,a+n)
  }
  const lips=patch(parent,c.face,walls*n,faces)
  lips.m.name='lips-and-mouth'
  const groove=oval(parent,c.mouth,[0,-.42,.42],[.25,.14,.122])
  const tongue=buildTongue(parent,c)
  const teethFaces:number[]=[]
  const segments=80
  for(let i=0;i<segments;i++)for(let j=0;j<4;j++){
    const a=i*5+j
    quad(teethFaces,a,a+5,a+6,a+1)
  }
  const upper=patch(parent,c.enamel,5*(segments+1),teethFaces)
  const lower=patch(parent,c.enamel,5*(segments+1),teethFaces)
  upper.m.name='upper-teeth'
  lower.m.name='lower-teeth'
  upper.m.castShadow=lower.m.castShadow=false
  let old=''
  return ({smile,jaw,skew,round,pucker,puff,bite:clench,tongue:out,tongueSide,tongueUp}:Face)=>{
    const key=[smile,jaw,skew,round,pucker,puff,clench,out,tongueSide,tongueUp].join()
    // 先合唇再鼓起脸颊，避免换表情时鼓着腮帮露齿。
    const air=ease((puff-.28)/.72)
    if(old===key)return air
    old=key
    setPuff(air)
    const press=pucker+puff
    const seal=ease(press/.75)
    const width=(.246+.017*smile+.018*clench-.141*round)*(1-press)+.079*pucker+.134*puff
    const half=(.018+.133*jaw)*(1-seal)+.002*seal
    const y0=-.392-.033*jaw+.012*pucker
    const open=ease(out/.44)
    const contour=(t:number):Opening=>{
      const height=Math.pow(Math.max(0,1-t*t),.49-.23*clench)
      const arch=smile*(t*t-.36)*(.106-.057*clench)+skew*t*.046
      const bow=pucker*(.006*g(abs(t)-.42,.27)-.012*t*t)-puff*.014*t*t
      const center=y0+arch+.011*clench*cos(t*4.3)+bow
      const channel=open*g(t-.62*tongueSide,.51)
      const aperture=(half+.024*channel)*height*(1+skew*t*.26)*(1-.15*clench*g(t,.46))
      const enamel=Math.min(.085,aperture*(.75+.19*clench))*(1-.37*round-.19*channel)
      const upperEdge=center+aperture-enamel+.017*seal
      const floor=center-aperture
      // 下颌先降，舌头伸出时保留开口，收舌后再咬合。
      const closed=Math.max(floor-.012,upperEdge-.009-.148*channel)
      const lowerEdge=floor-.016+clench*(closed-floor+.016)
      return {center,aperture,upperEdge,lowerEdge}
    }
    for(let i=0;i<n;i++){
      const p=border[i],a=2*pi*i/n-pi/4
      const t=cos(a), upper=sin(a)>0
      const x=t*width,{center,aperture}=contour(t)
      const y=center+(upper?1:-1)*aperture
      const corner=Math.pow(abs(t),8)
      const depth=surface(x,y)+.022-.024*corner
      rings.forEach((r,k)=>{
        const px=p.x+(x-p.x)*r,py=p.y+(y-p.y)*r
        const ridge=g(r-.87,.096)*(upper?.022:.035)*(1-.74*corner)
        const crease=(.021*corner*g(r-.91,.21)+.014*g(r-.57,.22)*(!upper?1:0))*Math.abs(smile)
        const purse=.123*g(px,.13)*g(py-y0,.086)+.037*g(r-.917,.093)*(1-.6*corner)
        const bulge=(round*.056*g(r-1,.356)+pucker*purse+puff*.017*g(r-.96,.17))*r
        const z=surface(px,py)+ridge-crease+bulge
        const tone=skin(px,py,z).lerp(coral,.53*g(r-.96,.14)).multiplyScalar(1-.36*corner*g(r-.94,.23))
        tone.lerp(lipTint,(pucker*.89+puff*.42)*g(r-.924,.112))
        if(k===rings.length-1)tone.lerp(gum,.52)
        const point=new T.Vector3(px,py,z)
        if(air)point.addScaledVector(cheekOffset(point),air)
        lips.point(k*n+i,point,tone)
      })
      const b=n*rings.length+i
      lips.point(b,new T.Vector3(x*.985,y,depth-.049),gum)
      // 下牙后面留出舌根的位置，保持外唇边界不动。
      const recess=upper ? 0 : .084*(1-corner)
      lips.point(b+n,new T.Vector3(x*.963,y-recess,depth-.108),cavity)
      lips.point(b+2*n,new T.Vector3(x*.79,y0+(y-y0)*.7,.394),cavity)
    }
    lips.finish()
    for(let i=0;i<=segments;i++){
      const t=i/segments*2-1,x=t*width
      const {center,aperture,upperEdge,lowerEdge}=contour(t)
      const top=center+aperture,bottom=center-aperture
      const seam=g(Math.sin(t*pi*3.5),.19)
      const shade=1-.38*Math.pow(abs(t),3)-.08*seam
      for(let j=0;j<5;j++){
        const v=j/4
        const toothCurve=.003*seam
        const yTop=(upperEdge+toothCurve)*(1-v)+(top+.014)*v
        const yBottom=(bottom-.034)*(1-v)+(lowerEdge-toothCurve)*v
        const z=surface(x,center)-.046-.008*seam+.01*sin(v*pi)-.032*Math.pow(abs(t),6)
        upper.point(i*5+j,new T.Vector3(x,yTop,z),ivory.clone().lerp(edge,v*v*.78).multiplyScalar(shade))
        lower.point(i*5+j,new T.Vector3(x,yBottom,Math.min(z-.006,surface(x,yBottom)-.044)),ivory.clone().lerp(edge,(1-v)**2*.77).multiplyScalar(shade*.87))
      }
    }
    upper.finish()
    lower.finish()
    groove.position.y=y0
    groove.scale.set(width*1.04,.109+half,.105)
    tongue(contour,width,out,tongueSide,tongueUp,round,clench)
    return air
  }
}
