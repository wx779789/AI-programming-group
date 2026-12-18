import * as T from 'three'
import {hair,glasses} from './styling'
import {cheekOffset,sculptFace,surface} from './sculpt'
import { joint, mesh, oval, rad, tube, type Palette } from './materials'
import type { Face } from './poses'

function eyeSocket(parent:T.Group,c:Palette,side:number) {
  const eye=joint(parent,side===-1?'rightEye':'leftEye',[side*.251,-.009,.475])
  eye.rotation.y=side*.29
  const ball=joint(eye,'eyeball')
  oval(ball,c.eyes,[0,0,0],[.206,.174,.149])
  const aim=joint(ball,'gaze')
  oval(aim,c.iris,[0,0,0],[.079,.083,.018])
  oval(aim,c.pupil,[0,.003,.012],[.062,.066,.019])
  oval(aim,c.glint,[.019,.039,.031],[.014,.014,.008]).castShadow=false
  oval(aim,c.glint,[-.029,-.021,.029],[.006,.006,.004]).castShadow=false

  // 弧形眼睑从眼球表面过渡到眼眶，保留可独立转动的瞳孔。
  const lids=[-1,1].map(sign=>{
    const lid=joint(eye,'lid')
    const curve=new T.CatmullRomCurve3(Array.from({length:21},(_,i)=>{
      const a=i*Math.PI/20
      return new T.Vector3(.195*Math.cos(a),sign*.151*Math.sin(a),.069+.018*Math.sin(a))
    }))
    const rim=mesh(lid,new T.TubeGeometry(curve,36,sign>0?.019:.022,10),sign>0?c.lid:c.blush)
    rim.castShadow=false
    if(sign>0)mesh(lid,new T.TubeGeometry(curve,36,.011,8),c.dark,[0,-.012,.018])
    return lid
  })
  const brow=joint(parent,side===-1?'rightBrow':'leftBrow')
  const arch=joint(brow,'arch')
  arch.scale.x=side
  const path=new T.CatmullRomCurve3([[-.174,-.045,0],[-.07,.009,.01],[.06,.041,.011],[.13,.03,0],[.187,-.003,-.021]].map(a=>new T.Vector3(...a)))
  const tuft=new T.TubeGeometry(path,24,.041,12)
  const pos=tuft.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const t=Math.floor(i/13)/24,p=path.getPointAt(t)
    const r=Math.pow(.002+Math.sin(t*Math.PI),.32)*(1.28-t*.69)
    pos.setXYZ(i,p.x+(pos.getX(i)-p.x)*r,p.y+(pos.getY(i)-p.y)*r,p.z+(pos.getZ(i)-p.z)*r)
  }
  tuft.computeVertexNormals()
  mesh(arch,tuft,c.deep)
  return (face:Face,blink:number,lift:number)=>{
    const [x,y]=face.gaze
    const {pucker,puff}=face
    const dx=(.104-.011*(pucker+puff))*x-side*(.019+.025*Math.max(0,-y))
    const dy=.076*y-.005
    const dz=.148*Math.sqrt(Math.max(.04,1-(dx/.206)**2-(dy/.174)**2))
    aim.position.set(dx,dy,dz)
    aim.rotation.set(-dy*3.7,dx*4,0)
    aim.scale.setScalar(1-.1*puff+.05*pucker)
    const sneer=face.bite*Math.max(0,-lift)
    const relaxed=1-.13*Math.max(0,-face.smile)-.24*sneer+.055*face.round
    const openness=(1-.958*blink)*(relaxed+.045*puff-.09*pucker)
    ball.scale.y=openness
    lids.forEach(lid=>lid.scale.y=openness)
    const h=.262+.071*lift+.035*puff
    const offset=.255-.013*puff
    brow.position.set(side*offset,h,surface(offset,h)+.036)
    const tilt=-14*lift+4-13*face.smile+9*sneer
    brow.rotation.set(-h*.87,side*.37,side*(tilt-5*puff)*rad,'YXZ')
  }
}

export function buildHead(parent:T.Group,c:Palette){
  const lips=sculptFace(parent,c)
  const freckles:((amount:number)=>void)[]=[]
  hair(parent,c)
  glasses(parent,c)
  const eyes=[-1,1].map(side=>{
    const ear=joint(parent,'ear',[side*.653,-.078,-.017])
    ear.rotation.set(0,side*.58,side*-.35)
    oval(ear,c.skin,[0,0,0],[.144,.196,.091])
    oval(ear,c.ear,[side*.014,.009,.064],[.105,.136,.038])
    tube(ear,c.blush,[[side*-.03,-.112,.074],[side*.038,-.026,.099],[side*.026,.041,.094],[side*-.011,.087,.092]],.022)
    oval(ear,c.skin,[-side*.034,-.044,.09],[.055,.063,.038])
    if(side===1){
      const ring=new T.TorusGeometry(.038,.011,10,24)
      mesh(ear,ring,c.brass,[.012,-.148,.077])
      oval(ear,c.white,[.022,-.113,.091],[.013,.013,.009])
    }
    const x=side*.073,y=-.197
    oval(parent,c.nostril,[x,y,surface(x,y)-.003],[.02,.012,.011])
    for(let i=0;i<3;i++){
      const x=side*(.288+.043*i),y=-.25-.027*(i%2)
      const dot=oval(parent,c.ear,[x,y,surface(x,y)],[.008,.008,.007])
      const rest=dot.position.clone(),delta=cheekOffset(rest)
      freckles.push(amount=>dot.position.copy(rest).addScaledVector(delta,amount))
    }
    return eyeSocket(parent,c,side)
  })
  return (face:Face,blink:number)=>{
    eyes.forEach((eye,i)=>eye(face,blink,face.brow[i]))
    const air=lips(face)
    freckles.forEach(move=>move(air))
  }
}
