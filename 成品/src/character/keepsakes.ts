import * as T from 'three'
import {easeRange} from '../chapters'
import {box,joint,mesh,oval,standard,tube,type Palette} from './materials'
import type {Vec} from './poses'

// 网页开发、界面设计、团队协作。小物件和人偶分开，替换角色时仍可沿用。
export function createKeepsakes(parent:T.Group,c:Palette){
  const root=joint(parent,'skills')
  const teal=standard('#54b8bd',.44)
  const key=joint(root,'code-key')
  box(key,c.brass,[0,0,0],[.86,.67,.26],.115)
  box(key,c.badge,[0,0,.074],[.79,.6,.23],.105)
  for(const side of [-1,1]){
    for(const sign of [-1,1]){
      box(key,c.dark,[side*.209,sign*.056,.191],[.176,.053,.044],.022)
        .rotation.z=-sign*side*.77
    }
  }
  box(key,c.dark,[0,0,.191],[.05,.315,.044],.022).rotation.z=-.53

  const pencil=joint(root,'design-pencil')
  const barrel=(m:T.Material,y:number,top:number,base:number,height:number,faces=24)=>{
    mesh(pencil,new T.CylinderGeometry(top,base,height,faces),m,[0,y,0])
  }
  barrel(teal,.038,.09,.09,.76,6)
  barrel(c.ivory,-.446,.089,.025,.209,6)
  barrel(c.keys,-.581,.026,.004,.064,6)
  barrel(c.brass,.46,.092,.092,.101)
  for(const y of [.43,.49])barrel(c.edge,y,.095,.095,.016)
  barrel(c.red,.557,.082,.082,.1)
  oval(pencil,c.red,[0,.601,0],[.082,.024,.082])

  const branch=joint(root,'collaboration')
  tube(branch,c.white,[[-.18,-.24,0],[-.18,.26,0]],.041)
  tube(branch,c.white,[[-.18,-.18,0],[-.12,-.066,0],[.164,.04,0],[.2,.196,0]],.041)
  for(const [x,y,material] of [[-.18,-.26,teal],[-.18,.26,c.badge],[.2,.196,c.red]] as const){
    mesh(branch,new T.TorusGeometry(.094,.047,12,32),material,[x,y,0])
    oval(branch,c.white,[x,y,0],[.065,.065,.043])
  }

  function drift(item:T.Group,to:Vec,turn:Vec,t:number,phase:number){
    item.visible=t>0
    if(!item.visible)return
    const arc=4*t*(1-t)
    const [x,y,z]=to
    item.position.set(x*t, y*t-.35*(1-t)+.06*Math.sin(phase)*t+.38*arc, z*t-1.2*(1-t))
    item.rotation.set(turn[0]+.1*Math.sin(phase),turn[1]+.9*(1-t),turn[2]+.06*Math.cos(phase)-.8*arc)
    item.scale.setScalar(t)
  }
  return (flight:number,time:number)=>{
    root.visible=flight>.12
    if(!root.visible)return
    drift(key,[-2.85,1.18,.78],[-.24,.33,.24],easeRange(flight,.3,.94),time*1.17)
    drift(pencil,[3.32,1.53,-.3],[.29,-.27,-.54],easeRange(flight,.2,.94),time*1.33+1.8)
    drift(branch,[-.14,-1.51,.3],[.16,-.3,-.3],easeRange(flight,.33,1),time*1.06+3.3)
  }
}
