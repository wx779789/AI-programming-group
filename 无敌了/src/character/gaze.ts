import {blendExpression,expressions} from './expressions'
import type { Pair, Pose } from './poses'

type WindowFrame = { x:number; y:number; size:number }
type PointerEffects = {
  disturb(x:number,y:number,click:boolean,now:number):void
  clear():void
}
type Target = { x:number; y:number }
export type LookNotice = (direction:string) => void

// 正视时，两眼中点在近景画布内的高度。替换人物时只需对齐此处和近景镜头。
const eyeLine = .428
const clamp = (value:number) => Math.max(-1, Math.min(1,value))
function axis(value:number, origin:number, length:number) {
  const delta = value-origin
  const radius = Math.max(1,delta<0 ? origin : length-origin)
  // 留出对视区，越靠近边缘越缓，避免转到极限时突然停住。
  const rest = Math.min(.18,Math.max(.055,(length*.5-origin)*Math.sign(delta)/radius))
  const t = Math.max(0, (Math.abs(clamp(delta/radius))-rest)/(1-rest))
  return Math.sign(delta)*t*(1.52-.52*t)
}

export function aimAt(clientX:number,clientY:number,frame:WindowFrame, width:number,height:number):Target {
  return {
    x:axis(clientX,frame.x+frame.size*.5,width),
    y:-axis(clientY,frame.y+frame.size*eyeLine,height),
  }
}

function direction({x,y}:Target) {
  const horizontal = x<-.26 ? 'LEFT' : x>.26 ? 'RIGHT' : ''
  const vertical = y<-.26 ? 'DOWN' : y>.26 ? 'UP' : ''
  return [vertical,horizontal].filter(Boolean).join(' ') || 'AT YOU'
}

function ramp(value:number,start:number,end:number) {
  const t=Math.min(1,Math.max(0,(value-start)/(end-start)))
  return t*t*(3-2*t)
}

// 两级阻尼的解析解。眼睛先动，头部追随眼睛，刷新率变化不改变响应时间。
function follow([eye,head]:Pair, target:number, dt:number):Pair {
  const a=Math.exp(-24*dt), b=Math.exp(-11.5*dt)
  const nextEye=target+(eye-target)*a
  const nextHead=target+(head-target)*b+(eye-target)*11.5*(b-a)/(24-11.5)
  if (Math.abs(nextHead-target)+Math.abs(nextEye-target)<.0005) return [target,target]
  return [nextEye,nextHead]
}

// 首页和姿势预览共用同一组表情，按画面方向区分嘟嘴和鼓气。
export function sideExpression(x:number) {
  const left=x<0
  const brow:Pair=left ? [.19,.79] : [-.36,-.19]
  return {
    brow, smile:0, jaw:0, skew:0, bite:0, round:0,
    pucker:left?1:0, puff:left?0:1, tongue:0, tongueSide:0, tongueUp:0,
  }
}

export function createGazeMotion() {
  let chest=0,lumbar=0,pitch=0
  let horizontal:Pair=[0,0], vertical:Pair=[0,0]
  return {
    movingTo({x,y}:Target){
      return Math.abs(chest-x)>.001 || Math.abs(lumbar-x)>.001 || Math.abs(pitch-y)>.001 || horizontal[0]!==x || horizontal[1]!==x || vertical[0]!==y || vertical[1]!==y
    },
    reset(){ chest=lumbar=pitch=0;horizontal=[0,0]; vertical=[0,0] },
    apply(pose:Pose, target:Target, dt:number):Pose {
      horizontal=follow(horizontal,target.x,dt)
      vertical=follow(vertical,target.y,dt)
      const [eyeX,x]=horizontal, [eyeY,y]=vertical
      chest+=(x-chest)*(1-Math.exp(-dt*12))
      lumbar+=(chest-lumbar)*(1-Math.exp(-dt*12))
      pitch+=(y-pitch)*(1-Math.exp(-dt*9))
      const up=Math.max(0,y), down=Math.max(0,-y), side=Math.abs(x)
      const {face}=pose
      if (!x && !y && !eyeX && !eyeY && Math.max(Math.abs(chest),Math.abs(lumbar),Math.abs(pitch))<.004) return pose
      // 随头部转动渐变，经过正面时放松双唇，明显抬头或低头时保留俯仰表情。
      const weight=ramp(side,.1,.8)*(1-ramp(Math.abs(y),.24,.98))
      const sideFace=sideExpression(x)
      const blend=(a:number,b:number)=>a+(b-a)*weight
      const brow=(i:number)=>blend(face.brow[i]*(1-up-down)+.98*up-.66*down,sideFace.brow[i])
      // 胸椎和腰部保留独立的延时，骨盆不参与。
      return {
        ...pose,
        head:[16*down-12*up,24*x,1.7*x],
        follow:[chest*ramp(Math.abs(chest),.12,.82),lumbar*ramp(Math.abs(lumbar),.15,.88),pitch],
        face:{
          ...face,
          gaze:[clamp(.98*eyeX-(.28-.16*weight)*x),clamp(.97*eyeY-.23*y)],
          brow:[brow(0),brow(1)],
          smile:blend(face.smile*(1-up-down)+.06*up-.88*down,sideFace.smile),
          jaw:blend(face.jaw*(1-up-down)+.85*up+.41*down,sideFace.jaw),
          round:up*(1-weight), bite:down*(1-weight),
          pucker:sideFace.pucker*weight, puff:sideFace.puff*weight,
          tongue:0, tongueSide:0, tongueUp:0,
          skew:blend(face.skew*(1-up-down),sideFace.skew),
        },
      }
    },
  }
}

// 只在简历首屏接收输入。原始视口坐标与骨骼无关，触屏手势交给浏览器处理。
export function watchIntro(frame:()=>WindowFrame, enabled:()=>boolean, notify:LookNotice, effects?:PointerEffects) {
  const mode=new URLSearchParams(location.search).get('tracking')
  const motion=createGazeMotion()
  const controller=new AbortController()
  const options={passive:true,signal:controller.signal}
  const center={x:0,y:0}
  let target=center, label='', idle=0, leave=0
  let tilt=0
  let responseAt=-Infinity, resumedAt=-Infinity
  let actedAt=performance.now(),lastReaction=-Infinity,gesture='',lastPoint:PointerEvent|undefined
  let pointer:PointerEvent|undefined
  let press:{id:number;x:number;y:number;time:number}|undefined

  function announce(next:string) {
    if (label===next) return
    label=next
    notify(next)
  }
  function release(){
    clearTimeout(idle)
    clearTimeout(leave)
    press=undefined
    target=center
    effects?.clear()
    announce('')
  }
  function reset(){
    release()
    responseAt=resumedAt=-Infinity
    tilt=0
    motion.reset()
  }
  function available(){
    return enabled() && scrollY<=1 && !document.hidden
  }
  function look(e:PointerEvent,click=false,disturb=true){
    const now=performance.now()
    const box=frame()
    const x=(e.clientX-box.x)/box.size-.5,y=(e.clientY-box.y)/box.size
    if(click&&Math.abs(x)<.20&&y>.14&&y<.63){
      gesture=y<.33?'wink':Math.abs(x)<.047?'puff':'shy'
      lastReaction=responseAt=now
    }else if(!click&&lastPoint&&now-lastReaction>3200&&now-lastPoint.timeStamp<94&&Math.hypot(e.clientX-lastPoint.clientX,e.clientY-lastPoint.clientY)>.22*innerWidth){
      gesture='surprise'
      lastReaction=now
    }
    actedAt=now
    lastPoint=e
    if(document.querySelector("dialog[open]"))return
    if(disturb&&document.documentElement.dataset.ripple!=="0")effects?.disturb(e.clientX,e.clientY,click,performance.now())
    target=aimAt(e.clientX,e.clientY,box,innerWidth,innerHeight)
    const sensitivity=Number(document.documentElement.dataset.gaze??1)
    target={x:clamp(target.x*sensitivity),y:clamp(target.y*sensitivity)}
    announce(direction(target))
    clearTimeout(leave)
    clearTimeout(idle)
    idle=window.setTimeout(()=>announce(''),1450)
  }
  window.addEventListener('pointermove',e=>{
    if (e.pointerType==='touch') {
      if (press && (e.pointerId!==press.id || Math.hypot(press.x-e.clientX,press.y-e.clientY)>10)) press=undefined
    } else if(e.isPrimary){
      if(!document.pointerLockElement)pointer=e
      if(available())look(e)
    }
  },options)
  window.addEventListener('pointerdown',e=>{
    press=undefined
    if (!e.isPrimary || e.button!==0 || !available() || (e.target instanceof Element && e.target.closest('a,button,nav,dialog'))) return
    if (e.pointerType!=='touch'){
      look(e,true)
      return
    }
    press={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp}
  },options)
  window.addEventListener('pointerup',e=>{
    if (press?.id!==e.pointerId) return
    const tap=e.timeStamp-press.time<450 && Math.hypot(press.x-e.clientX,press.y-e.clientY)<=10
    press=undefined
    if (tap && available()) {
      look(e,true)
      leave=window.setTimeout(release,1250)
    }
  },options)
  document.documentElement.addEventListener('pointerleave',e=>{
    pointer=undefined
    if (e.pointerType==='touch' || target===center) return
    clearTimeout(leave)
    leave=window.setTimeout(release,300)
  },options)
  window.addEventListener('pointercancel',release,options)
  window.addEventListener('blur',release,options)
  window.addEventListener('resize',release,options)
  window.addEventListener('scroll',()=>{ if (scrollY>1 && (target!==center || press)) release() },options)
  document.addEventListener('visibilitychange',reset,options)
  return {
    reset,
    resume(){
      reset()
      if(!available())return
      resumedAt=performance.now()
      if(pointer)look(pointer,false,false)
    },
    get moving(){ return motion.movingTo(target) },
    apply(pose:Pose,dt:number){
      const weight=ramp((performance.now()-resumedAt)/1000,.05,.91)
      const look=motion.apply(pose,{x:weight*target.x,y:weight*target.y},dt)
      const now=performance.now()
      const [x,y]=look.face.gaze
      let mood='',amount=0
      // 斜向扫过分界线时，连续交叉淡化表情与歪头角度。
      const up=ramp(y,.42,.78),down=ramp(-y,.39,.75)
      const side=ramp(Math.abs(x),.30,.86)*.78*(1-up-down)
      const laugh=ramp(x,.12,.42),shy=ramp(Math.abs(x),.16,.46)
      let face=blendExpression(look.face,x<0?'grumpy':'pout',side)
      face=blendExpression(face,'curious',up*.6*(1-laugh))
      face=blendExpression(face,'laugh',up*.6*laugh)
      face=blendExpression(face,'puff',down*.68*(1-shy))
      face=blendExpression(face,'shy',down*.68*shy)
      const lean=8*up*.6*(1-laugh)-5*down*.68*shy
      if(now-actedAt>21000 && now-actedAt<23300){
        const beat=(now-actedAt-21000)/1000
        mood='yawn';amount=ramp(beat,0,.64)*(1-ramp(beat,1.13,2.3))*.88
      }
      const since=(now-lastReaction)/1000
      if(now-lastReaction>7100&&y>.61&&Math.abs(x)<.2&&Math.sin(now*.0013)>.98){
        gesture='tongue';lastReaction=now
      }else if(now-lastReaction>5900&&y>.36&&x>.40&&Math.sin(now*.0017)>.98){
        gesture='wink';lastReaction=now
      }
      if(since<.83&&gesture){
        mood=gesture
        amount=ramp(since,0,.12)*(1-ramp(since,.28,.83))
      }
      face=blendExpression(face,mood,amount)
      const desired=lean*(1-amount)+(expressions[mood]?.tilt??0)*amount
      tilt+=(desired-tilt)*(1-Math.exp(-14*dt))
      const head:[number,number,number]=[look.head[0],look.head[1],look.head[2]+tilt]
      if(now-responseAt<150)face.wink=Math.max(face.wink??0,.6)
      if(mode==='eyes')return {...pose,head:[0,0,0] as Pose['head'],face:{...pose.face,gaze:look.face.gaze}}
      face.gaze=mode==='head'?[0,0]:look.face.gaze
      return {...look,head,face,follow:mode==='head'||mode==='both'?pose.follow:look.follow}
    },
    dispose(){controller.abort();release()},
  }
}
