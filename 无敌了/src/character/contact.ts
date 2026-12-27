import * as T from 'three'
import {joint,mesh,paint} from './materials'
import {chairFit} from './seat'
import type {Pose} from './poses'

// 软阴影与椅脚、鞋底同高。透明区域延续墙面，不显示地板边界。
export function chairShadow(parent:T.Group) {
  const root=joint(parent,'seat-shadow')
  const mat=new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,
    map:paint(512,ctx=>{
      const spot=(x:number,y:number,w:number,h:number,opacity:number)=>{
        ctx.save()
        ctx.translate(x,y)
        ctx.scale(w,h)
        const shade=ctx.createRadialGradient(0,0,0,0,0,1)
        shade.addColorStop(0,'rgba(19,10,6,'+opacity+')')
        shade.addColorStop(.64,'rgba(24,14,8,'+(opacity*.46)+')')
        shade.addColorStop(1,'rgba(24,14,8,0)')
        ctx.fillStyle=shade
        ctx.fillRect(-1,-1,2,2)
        ctx.restore()
      }
      spot(250,243,221,175,.63)
      for(const side of [-1,1]){
        for(const y of [153,276])spot(256+side*106,y,52,49,.84)
        spot(256+side*34,355+side*6,44,76,.84)
      }
    }),
  })
  const plane=mesh(root,new T.PlaneGeometry(5,5),mat)
  plane.rotation.x=-Math.PI/2
  plane.castShadow=plane.receiveShadow=false
  root.position.y=-chairFit.floor
  return (p:Pose)=>{
    root.visible=p.seated>.27
    mat.opacity=T.MathUtils.smoothstep(p.seated,.27,.91)
    root.rotation.y=chairFit.yaw*Math.PI/180
  }
}
