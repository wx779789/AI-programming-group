import {hair,glasses,features} from './styling'
import * as T from 'three'
import { joint, mesh, oval, rad, tube, type Palette } from './materials'
import type { Face } from './poses'

// 跟随头部曲面的嘴。轮廓、牙齿和舌头随张口、歪嘴与笑容连续变化。
function mouth(parent:T.Group, c:Palette) {
  const steps=40
  function strip(mat:T.Material) {
    const positions=new T.BufferAttribute(new Float32Array((steps+1)*6),3)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',positions)
    const indices:number[]=[]
    for(let i=0;i<steps;i++){
      const n=i*2
      indices.push(n,n+1,n+2,n+2,n+1,n+3)
    }
    geo.setIndex(indices)
    const part=mesh(parent,geo,mat)
    part.frustumCulled=false
    part.castShadow=false
    return {positions,geo}
  }
  const lips=strip(c.dark), teeth=strip(c.white)
  const tongue=oval(parent,c.red,[0,0,0],[.08,.12,.045])
  const depth=(x:number,y:number)=>.656*Math.sqrt(Math.max(.01,1-(x/.666)**2-(y/.77)**2))
  return ({smile,jaw,skew,tongue:out}:Face)=>{
    const width=.103+.148*Math.abs(smile)
    const center=-.377
    for(let i=0;i<=steps;i++){
      const t=i/steps*2-1
      const x=width*t
      const y=center+smile*(t*t-.44)*.098+skew*t*.069
      const gap=(.016+.113*jaw)*Math.sqrt(1-t*t)*(1+skew*t*.46)
      const top=y+gap, bottom=y-gap
      lips.positions.setXYZ(i*2,x,top,depth(x,top)+.007)
      lips.positions.setXYZ(i*2+1,x,bottom,depth(x,bottom)+.007)
      const show=Math.min(1,Math.abs(smile)*1.4)
      const end=top-(top-bottom)*Math.min(.9,smile<0?.83:.61)*show
      teeth.positions.setXYZ(i*2,x*.947,top-.007,depth(x*.947,top-.007)+.011)
      teeth.positions.setXYZ(i*2+1,x*.947,Math.min(top-.007,end+.002),depth(x*.947,Math.min(top-.007,end+.002))+.011)
    }
    for(const strip of [lips,teeth]){
      strip.positions.needsUpdate=true
      strip.geo.computeVertexNormals()
    }
    tongue.visible=out>.01
    tongue.scale.set(.068*out,.093*out,.06*out)
    tongue.position.set(.134,center-.075,depth(.134,center-.075)+.012)
    tongue.rotation.set(-.5,0,.5)
  }
}

export function buildHead(parent:T.Group,c:Palette){
  const skull=mesh(parent,new T.SphereGeometry(1,60,44),c.face)
  skull.scale.set(.666,.77,.638)
  hair(parent,c)
  features(parent,c)
  glasses(parent,c)
  const mouthPose=mouth(parent,c)
  const eyes=[-1,1].map(side=>{
    const ear=joint(parent,'ear',[side*.644,-.074,-.015])
    ear.rotation.y=side*.45
    oval(ear,c.skin,[0,0,0],[.151,.185,.117])
    oval(ear,c.ear,[side*.03,-.008,.084],[.079,.107,.034])
    oval(ear,c.skin,[-side*.036,-.037,.11],[.06,.064,.041])
    if(side===1){
      oval(ear,c.brass,[.041,-.132,.087],[.033,.033,.026])
      oval(ear,c.white,[.035,-.121,.107],[.01,.01,.009])
    }
    const eye=joint(parent,side===-1?'rightEye':'leftEye',[side*.255,.008,.509])
    eye.rotation.y=side*.32
    oval(eye,c.white,[0,0,0],[.197,.168,.137])
    oval(eye,c.ear,[0,0,-.033],[.214,.18,.138])
    // 上眼睑跟随眨眼收合。
    tube(eye,c.dark,[[-.157,.069,.065],[-.103,.126,.064],[0,.155,.056],[.103,.126,.064],[.157,.069,.065]],.012)
    const aim=joint(eye,'gaze')
    oval(aim,c.iris,[0,0,0],[.091,.096,.024])
    oval(aim,c.pupil,[0,.004,.016],[.074,.081,.021])
    oval(aim,c.glint,[-.026,.045,.034],[.021,.021,.011]).castShadow=false
    oval(aim,c.glint,[.031,-.029,.036],[.008,.008,.006]).castShadow=false
    const brow=joint(parent,side===-1?'rightBrow':'leftBrow')
    const arch=joint(brow,'arc')
    arch.scale.x=side
    tube(arch,c.hair,[[-.146,-.02,0],[-.07,.022,.015],[.04,.051,.018],[.12,.036,0],[.166,.01,-.02]],.031)
    oval(arch,c.dark,[-.146,-.02,0],[.032,.032,.032])
    oval(arch,c.dark,[.166,.01,-.02],[.031,.031,.031])
    return {eye,aim,brow,side}
  })
  return (face:Face,blink:number)=>{
    eyes.forEach(({eye,aim,brow,side},i)=>{
      const [x,y]=face.gaze
      const dx=.073*x-side*.012
      const dy=.065*y-.005
      const dz=.139*Math.sqrt(Math.max(.04,1-(dx/.199)**2-(dy/.168)**2))
      aim.position.set(dx,dy,dz)
      aim.rotation.set(-dy*3.1,dx*3.75,0)
      eye.scale.y=1-.96*blink
      const lift=face.brow[i]
      const h=.316+.064*lift
      brow.position.set(side*.248,h,.638*Math.sqrt(1-(.248/.666)**2-(h/.77)**2)+.032)
      brow.rotation.set(-h*.87,side*.38,side*(-14*lift+4)*rad,'YXZ')
    })
    mouthPose(face)
  }
}
