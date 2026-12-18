import {chairFit} from './seat'
import * as T from 'three'
import {joint,lathe,mesh,oval,type Palette} from './materials'
import type { Vec } from './poses'

// 软包用圆角超椭球，靠背向内收腰。顶点颜色加强靠垫交界处的遮蔽。
function cushion(parent:T.Group,c:Palette,center:Vec,radius:Vec,power:number,back=false){
  const surface=new T.SphereGeometry(1,64,44)
  const p=surface.getAttribute('position')
  const colors=new T.BufferAttribute(new Float32Array(3*p.count),3)
  for(let i=0;i<p.count;i++){
    let x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const k=Math.pow(Math.abs(x)**power+Math.abs(y)**power+Math.abs(z)**power,-1/power)
    x*=k; y*=k; z*=k
    let light=.82+.18*y
    if(back && z>0){
      z+=.21*x*x
      for(const sx of [-.71,-.25,.25,.71]){
        const dx=x-sx,dy=y-.39
        const tuft=Math.exp(-55*(dx*dx+dy*dy))
        z-=tuft*.17
        light-=tuft*.32
      }
    }
    p.setXYZ(i,x*radius[0],y*radius[1],z*radius[2])
    colors.setXYZ(i,light,light,light)
  }
  surface.setAttribute('color',colors)
  surface.computeVertexNormals()
  return mesh(parent,surface,c.cushion,center)
}

function piping(parent:T.Group,material:T.Material,rx:number,ry:number,z:number,power:number,r:number){
  const points:T.Vector3[]=[]
  for(let i=0;i<72;i++){
    const angle=i*Math.PI/36
    const x=Math.cos(angle), y=Math.sin(angle)
    const k=Math.pow(Math.abs(x)**power+Math.abs(y)**power,-1/power)
    points.push(new T.Vector3(rx*x*k,ry*y*k,z))
  }
  const curve=new T.CatmullRomCurve3(points,true)
  const cord=mesh(parent,new T.TubeGeometry(curve,96,r,7,true),material)
  cord.castShadow=false
}

export function armchair(parent:T.Group,c:Palette){
  const chair=joint(parent,'chair')
  const back=joint(chair,'back',[0,.33,-.744])
  back.rotation.x=-.124
  cushion(back,c,[0,0,0],[1.39,1.214,.361],4.6,true)
  piping(back,c.cord,1.381,1.204,.169,4.6,.015)
  for(const x of [-.71,-.25,.25,.71]){
    oval(back,c.seam,[x*1.39,.473,.31],[.064,.064,.043])
    oval(back,c.cord,[x*1.39,.473,.33],[.043,.042,.027])
  }
  cushion(chair,c,[0,-.786,-.103],[1.344,.24,.865],6)
  const seat=joint(chair,'cushion',[0,chairFit.seatTop-.216,.017])
  const cushionMesh=cushion(seat,c,[0,0,0],[1.078,.216,.82],4.5)
  const geometry=cushionMesh.geometry
  const positions=geometry.getAttribute('position')
  const colors=geometry.getAttribute('color')
  const rest=positions.clone(), base=colors.clone()
  let previous=-1
  function compress(load:number){
    if(previous===load)return
    previous=load
    for(let i=0;i<rest.count;i++){
      const x=Math.abs(rest.getX(i)),y=rest.getY(i),z=rest.getZ(i)
      if(y<=0)continue
      const weight=(1-T.MathUtils.smoothstep(x,.29,.81))*(1-T.MathUtils.smoothstep(Math.abs(z),.12,.88))
      const press=load*weight*T.MathUtils.smoothstep(y,0,.16)
      positions.setY(i,y-chairFit.compression*press)
      const shade=base.getX(i)*(1-.82*press)
      colors.setXYZ(i,shade,shade,shade)
    }
    positions.needsUpdate=colors.needsUpdate=true
    geometry.computeVertexNormals()
  }
  for(const side of [-1,1]){
    const border=joint(seat,'hem',[0,side*.12,0])
    border.rotation.x=Math.PI/2
    piping(border,c.cord,1.061,.806,0,4.5,.012)
    for(const z of [-.57,.624]){
      const foot=joint(chair,'foot',[side*1.032,-1.085,z])
      foot.rotation.z=side*.16
      lathe(foot,c.dark,[[0,-.213],[.097,-.213],[.14,.19],[0,.19]])
      lathe(foot,c.brass,[[.098,-.203],[.101,-.183],[.098,-.18]])
    }
    const arm=joint(chair,'armrest',[side*1.235,0,.031])
    cushion(arm,c,[0,-.412,0],[.303,.584,.969],5)
    const roll=joint(arm,'roll',[0,.137,.016])
    roll.rotation.x=.065
    const bolster=joint(roll,'bolster')
    bolster.rotation.x=-Math.PI/2
    lathe(bolster,c.seat,[[0,-1.033],[.283,-1.031],[.346,-.965],[.353,-.79],[.33,-.45],[.349,.33],[.341,.76],[.314,.881],[.159,.917],[0,.919]])
    piping(roll,c.seam,.321,.321,1.011,2,.018)
    piping(roll,c.cord,.303,.303,1.026,2,.011)
    oval(roll,c.seat,[0,0,1.019],[.301,.301,.057])
    piping(roll,c.cord,.259,.259,1.047,2,.006)
    const welt=joint(arm,'welt',[0,-.492,.866])
    piping(welt,c.seam,.231,.364,0,4,.012)
  }
  return {chair,compress}
}
