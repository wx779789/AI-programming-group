import { armchair } from './upholstery'
import * as T from 'three'
import { box,joint,lathe,mesh,oval,paint,rad,tube,type Palette } from './materials'
import type { Pose } from './poses'

function computer(parent:T.Group,c:Palette){
  const laptop=joint(parent,'computer')
  box(laptop,c.metal,[0,-.009,0],[1.49,.058,.99],.028)
  box(laptop,c.edge,[0,.019,0],[1.5,.031,.996],.015)
  box(laptop,c.keys,[0,.035,.448],[1.31,.031,.072],.015)
  box(laptop,c.metal,[0,.034,-.344],[.62,.006,.261],.003)
  for(const s of [-1,1]){
    for(const z of [.184,.302])box(laptop,c.keys,[s*.748,.016,z],[.009,.025,.077],.004)
    oval(laptop,c.keys,[s*.747,.008,-.224],[.006,.014,.014])
    for(const z of [-.37,.37])oval(laptop,c.keys,[s*.644,-.037,z],[.051,.009,.051])
  }
  box(laptop,c.keys,[0,.037,.09],[1.455,.012,.574],.006)
  const keyGeometry = new T.BoxGeometry(.091,.02,.082)
  const keys=new T.InstancedMesh(keyGeometry,c.keycap,65)
  laptop.add(keys)
  for(let i=0;i<65;i++)keys.setMatrixAt(i,new T.Matrix4().makeTranslation((i%13-6)*.109,.048,Math.floor(i/13)*.112-.135))
  const hinge=joint(laptop,'hinge',[0,.026,.466])
  hinge.rotation.x=.28
  const lid=joint(hinge,'lid',[0,.451,0])
  const shell=new T.Shape()
  shell.moveTo(-.675,-.45)
  shell.lineTo(.675,-.45)
  shell.quadraticCurveTo(.75,-.45,.75,-.375)
  shell.lineTo(.75,.375)
  shell.quadraticCurveTo(.75,.45,.675,.45)
  shell.lineTo(-.675,.45)
  shell.quadraticCurveTo(-.75,.45,-.75,.375)
  shell.lineTo(-.75,-.375)
  shell.quadraticCurveTo(-.75,-.45,-.675,-.45)
  const casing=new T.ExtrudeGeometry(shell,{depth:.026,bevelSegments:4,bevelSize:.01,bevelThickness:.011})
  // 背板用同一组 UV，让拉丝和反光从顶边连续过渡到转轴。
  const uv=casing.getAttribute('uv'),pos=casing.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    uv.setXY(i,.5+pos.getX(i)/1.54,.5+pos.getY(i)/.93)
  }
  mesh(lid,casing,c.metal,[0,0,-.013])
  mesh(lid,new T.ExtrudeGeometry(shell,{depth:.004,bevelSize:.013,bevelThickness:.005,bevelSegments:3}),c.edge,[0,0,-.009])
  box(lid,c.keys,[0,0,-.028],[1.438,.855,.018],.008)
  box(lid,c.screen,[0,.004,-.038],[1.393,.793,.006],.003)
  oval(lid,c.frame,[0,.417,-.038],[.011,.011,.004])
  // 透光标志与背板共享一个局部中心。材质本身发光，无额外照亮场景的光源。
  const symbol=paint(256,ctx=>{
    ctx.fillStyle='#fff1d7'
    ctx.shadowColor='#ffda9fb0'
    ctx.shadowBlur=24
    ctx.fill(new Path2D('M128 98 C76 73 60 125 92 168 C104 184 111 169 128 169 C148 169 151 184 165 167 Q174 155 177 143 C154 132 153 114 170 104 Q155 86 128 98 M128 91 Q126 68 152 60 Q153 83 128 91'))
  })
  const emblem=mesh(lid,new T.PlaneGeometry(.503,.503),new T.MeshBasicMaterial({
    map:symbol,transparent:true,depthWrite:false,toneMapped:false,
  }),[0,0,.027])
  emblem.castShadow=false
  emblem.name='apple'
  return laptop
}

export function createProps(parent:T.Group,c:Palette){
  const chair=armchair(parent,c)
  const laptop=computer(parent,c)
  const mug=joint(parent,'mug')
  lathe(mug,c.white,[[0,-.205],[.155,-.2],[.19,-.145],[.21,.22],[.196,.233],[.175,.21],[.146,-.136],[0,-.145]])
  tube(mug,c.white,[[.18,.143,0],[.319,.112,0],[.332,-.047,0],[.177,-.109,0]],.032)
  return (p:Pose,time:number)=>{
    const f=p.floating, seat=p.seated, a=seat+f
    const drift=Math.sin(time*1.4)
    chair.visible=laptop.visible=a>.01
    chair.scale.setScalar(seat+f*.42)
    chair.position.set(-1.67*f,-1.65*f-(1-a)*1.6,-.22*f)
    chair.rotation.set(-.25*f,(-34*seat+30*f)*rad,f*(.28-drift*.04))
    laptop.scale.setScalar(a)
    const angle=-34*rad
    laptop.position.set(Math.sin(angle)*1.025*seat+1.72*f,.35*seat+(-.81+.08*drift)*f,Math.cos(angle)*1.025*seat+f*.47)
    laptop.rotation.set(.12*f,angle*seat+f*.54,-.26*f,'YXZ')
    mug.visible=f>.01
    mug.scale.setScalar(f)
    mug.position.set(-1.78,2.23+.108*drift,.14)
    mug.rotation.set(.32,.38,-.51-.07*drift)
  }
}
