import * as T from 'three'
import { buildTongue } from './portraitTongue'
import { buildEyes } from './portraitEyes'
import { refineSurface } from './portraitSurface'
import type { Face } from './poses'

// 绝对时间取样。帧率变化、暂停和房间时间轴回放都不累积定时器。
const {smoothstep:s,clamp}=T.MathUtils
function random(k:number){
  const n=Math.sin(k*91.617+1.29)*43758.5453
  return n-Math.floor(n)
}
function blinkAt(t:number){
  return s(t,0,.078)*(1-s(t,.107,.264))
}
export function blinkWeight(time:number){
  const cycle=Math.floor(time/4.5)
  let value=0
  for(let k=cycle-1;k<=cycle;k++){
    if(k<0)continue
    const t=time-(k+1)*4.5+1.46*random(k)
    value=Math.max(value,blinkAt(t),random(k+102)<.16?blinkAt(t-.335):0)
  }
  return value
}
export function portraitMotion(mesh:T.SkinnedMesh,head:T.Bone){
  const weights=mesh.morphTargetInfluences!,index=mesh.morphTargetDictionary!
  if(!weights || !index || ['blink','lookX','lookY','browR','browL','smile','skew','close','round','pucker','puff'].some(key=>index[key]===undefined))throw Error('Missing portrait morphs')
  refineSurface(mesh)
  const relax={value:0}
  const eyes=buildEyes(head),tongue=buildTongue(head)
  let x=0,y=0,smile=0
  function blink(value:number){
    weights[index.blink]=value
    eyes(x,y,value,smile)
  }
  function move(f:Face,time:number,animated:boolean){
    const t=animated?time:0
    const k=Math.floor(t/1.67),phase=t-k*1.67
    const scan=s(phase,.24,.362)*(1-s(phase,.79,1.07))
    x=clamp(f.gaze[0]+scan*.035*(random(k)-.5),-1,1)
    y=clamp(f.gaze[1]+scan*.029*(random(k+20)-.5),-1,1)
    const lift=Math.sin(1.81*t)*.026+Math.sin(3.31*t)*.009
    smile=clamp(f.smile+lift,0,1)
    weights[index.lookX]=x
    weights[index.lookY]=y
    weights[index.browR]=f.brow[0]-.48+lift+.08*Math.max(0,-x)
    weights[index.browL]=f.brow[1]-.53+lift+.08*Math.max(0,x)
    weights[index.smile]=clamp((f.smile-.91)*.62+.43*(f.pucker+f.puff)+lift,-.89,.22)
    weights[index.skew]=f.skew*.69+lift
    const closure=clamp(1-f.jaw/.61+.015*f.bite-.25*f.tongue,0,1)
    relax.value=s(closure,.42,.94)
    // 只在放松的微笑附近应用修形。咬牙、鼓腮、嘟嘴和舌头保留各自的空间。
    const free=1-Math.max(f.round,f.bite,f.pucker,f.puff,f.tongue)
    weights[index.softSmile]=free*s(f.smile,.05,.6)*(1-s(f.jaw,.28,.67))
    weights[index.close]=closure
    weights[index.lipContact]=closure*s(closure,.32,.85)
    weights[index.cheekJoin]=weights[index.softSmile]*(1-weights[index.lipContact])
    tongue(f)
    weights[index.lipRest]=s(f.jaw,.04,.56)*(1-s(f.jaw,.605,.78))*(1-f.bite)*(1-f.round)
    weights[index.round]=f.round
    weights[index.pucker]=f.pucker
    weights[index.puff]=f.puff
    blink(animated?blinkWeight(time):0)
  }
  return {move,blink,relax}
}
