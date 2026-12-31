import {audio} from './audio/mixer'
import { gsap } from 'gsap'
import { progressAt, type BiographyProgress } from './biography'
import { chapterLayer, chapterSeconds, chapterStops, easeRange, offsetAt, pageAt, swipeTravel, wheelStop, type Range } from './chapters'

type WheelStep = {dir:number; overExperience:boolean}

export function chapterScroll(sections:HTMLElement[], progress:BiographyProgress,
                              update:(active:number,record:number)=>void) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const controller = new AbortController()
  const passive = {passive:true,signal:controller.signal}
  const panel=sections[1].querySelector<HTMLElement>('.resume')!
  let count=panel.querySelectorAll('.bio-entry').length
  let ranges:Range[]=[]
  let stops:ReturnType<typeof chapterStops>
  let page=0, previous=scrollY, direction=0, timer=0, holding=false
  let tween:gsap.core.Tween | undefined
  let entrance:Animation | undefined
  let catchingUp=0, last=0, selected=0, moving=0
  let queued:WheelStep | undefined

  function measure(){
    count=panel.querySelectorAll('.bio-entry').length
    selected=Math.min(selected,Math.max(0,count-1))
    const limit=Math.max(0,document.documentElement.scrollHeight-innerHeight)
    ranges=sections.map((el,i)=>{
      const top=Math.min(el.offsetTop,limit)
      const travel=Math.max(0,el.offsetHeight-(i===1 ? panel.offsetHeight : innerHeight))
      return {top,end:Math.min(limit,top+travel)}
    })
    stops=chapterStops(ranges,count)
  }
  function paint(next:number,record?:number){
    page=next
    const y=scrollY, bio=ranges[1], compact=innerWidth<=760 && innerWidth<=innerHeight*1.2
    const entry=record ?? progressAt(y,bio.top,bio.end-bio.top,count).entry
    if(page===1) selected=Math.round(entry)
    const cover=Math.min(1,page)
    Object.assign(progress,{page,cover,entry})
    const active=Math.round(page)
    // 滚动停稳后才更新当前记录。保留来源参数和画廊选择，详情页单独维护返回点。
    if(innerWidth>760 && !tween && page===active && !location.hash.startsWith('#works/')){
      const hash='#'+sections[active].id
      if(location.hash!==hash && (location.hash || active!==0))history.replaceState(history.state,'',hash)
    }
    sections.forEach((el,i)=>{
      const {top,end}=ranges[i]
      const distance=i-page
      const {alpha,shift}=chapterLayer(distance,compact)
      // 抵消文档位移后再加少量进退距离。履历内保留原生 sticky 和翻页。
      const drift=y-Math.min(end,Math.max(top,y))
      const dy=alpha>0 && !reduced.matches ? drift+shift*innerHeight : 0
      el.style.setProperty('--chapter-y',dy+'px')
      el.style.setProperty('--chapter-alpha',String(reduced.matches ? 1 : alpha))
      el.inert=!reduced.matches && i!==active
    })
    sections[0].style.setProperty('--cover-note',String(reduced.matches ? 1 : 1-easeRange(cover,.1,.46)))
    sections[1].style.setProperty('--bio-detail',String(reduced.matches ? 1 : easeRange(cover,.42,.78)))
    update(active,Math.round(entry))
  }
  function clearSwipe(){
    if(!progress.swipe)return
    delete progress.swipe
    panel.querySelectorAll<HTMLElement>('[data-swiping]').forEach(el=>{
      delete el.dataset.swiping
      el.style.removeProperty('--swipe')
    })
  }
  function cancel(){
    clearSwipe()
    clearTimeout(timer)
    cancelAnimationFrame(catchingUp)
    catchingUp=moving=0
    queued=undefined
    tween?.kill()
    tween=undefined
    entrance?.cancel()
  }
  function refresh(){
    const old=ranges[page]
    measure()
    // 滚动期间 ScrollTrigger 可能推迟刷新，先让下一帧直接使用新尺寸。
    if(tween){
      // 动画途中切换系统设置时直接完成当前手势，不能把半页位置当成新的落点。
      if(reduced.matches){
        queued=undefined
        tween.progress(1)
      }
      return
    }
    const current=ranges[page]
    if(old && (old.top!==current.top || old.end!==current.end)){
      const ratio=old.end===old.top ? 0 : Math.max(0,Math.min(1,(previous-old.top)/(old.end-old.top)))
      window.scrollTo({top:current.top+ratio*(current.end-current.top),behavior:'instant'})
    }
    cancel()
    paint(pageAt(scrollY,ranges))
    settle()
  }
  const speed=()=>Number(document.documentElement.style.getPropertyValue('--tempo'))||1
  function go(to:number, destination:number, focus=false){
    cancel()
    const from=page, distance=Math.abs(to-from)
    const startY=scrollY
    const range=ranges[to]
    const fraction=range.end>range.top ? (destination-range.top)/(range.end-range.top) : 0
    const landing=()=>ranges[to].top+fraction*(ranges[to].end-ranges[to].top)
    const scroll=(top:number)=>window.scrollTo({top,behavior:'instant'})
    if (reduced.matches || distance>1.01 || (distance<.002 && Math.abs(startY-destination)<2)){
      scroll(destination)
      paint(to)
      if(focus)sections[to].focus({preventScroll:true})
      if (!reduced.matches && distance>1.01){
        // 跨章直达只显示目标页，角色从当前骨骼姿势直接过渡到目标姿势。
        entrance=sections[to].animate([{opacity:0,transform:'translateY('+Math.sign(to-from)*8+'svh)'},{opacity:1,transform:'none'}],
          {duration:chapterSeconds*1000/speed(),easing:'cubic-bezier(.22,.62,.3,1)'})
      }
      return
    }
    const position={t:0}
    const within=distance<.002
    const record=to===1 ? fraction*Math.max(0,count-1) : progress.entry
    const origin=progress.entry, target=Math.round(record)
    const swipe=within && to===1 && target!==selected
    const rows=swipe?panel.querySelectorAll<HTMLElement>('.bio-entry'):null
    const leaving=rows?.[selected],entering=rows?.[target]
    if(swipe)progress.swipe={target,seconds:0}
    moving=Math.sign(destination-startY)
    // 相邻章节共用线性时间轴，人物、镜头和文字分别只做一次缓动。
    tween=gsap.to(position,{
      t:1,duration:(swipe ? .89 : within ? .32 : Math.max(.18,chapterSeconds*distance))/speed(),
      ease:within && !swipe ? 'power1.inOut' : 'none',
      onUpdate:()=>{
        let t=position.t
        if(swipe && progress.swipe){
          if(progress.swipe.seconds<.32&&t*.89>=.32)audio.ui("tap")
          if(progress.swipe.seconds<.43&&t*.89>=.43)audio.ui("slide")
          progress.swipe.seconds=t*.89
          t=swipeTravel(progress.swipe.seconds)
          // 按住时只移动两段正文。进度条和翻页按钮留在原位。
          if(leaving && entering){
            leaving.dataset.swiping=entering.dataset.swiping=''
            leaving.style.setProperty('--swipe',String(-moving*t))
            entering.style.setProperty('--swipe',String(moving*(1-t)))
          }
        }
        const at=from+(to-from)*t
        if(swipe){
          // sticky 区内只拖动正文。避免频繁滚动整个文档造成固定画布错一帧。
          paint(at,origin+(record-origin)*t)
        }else{
          scroll(within ? startY+(landing()-startY)*t : t===1 ? landing() : offsetAt(at,ranges))
          paint(at,within ? undefined : record)
        }
      },
      onComplete:()=>{
        if(swipe)scroll(landing())
        tween=undefined
        clearSwipe()
        moving=0
        paint(to)
        if(focus)sections[to].focus({preventScroll:true})
        const next=queued
        queued=undefined
        if (next && !document.querySelector('dialog[open]')) step(next)
      },
    })
  }
  function step({dir,overExperience}:WheelStep){
    const target=wheelStop(stops,scrollY,dir,overExperience,selected)
    if (target) go(target.page,target.y)
  }
  // 触控板的一次滑动会产生一串惯性事件。只响应开头，反向可从当前帧折返。
  let wheelTime=-Infinity, wheelDirection=0, accumulated=0
  function wheel(event:WheelEvent){
    const contacts=event.target instanceof Element && event.target.closest('.contacts')
    if(contacts && contacts.scrollHeight>contacts.clientHeight)return
    if(document.body.dataset.world && document.body.dataset.world!=="resume")return
    if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
       !event.deltaY || Math.abs(event.deltaX)>Math.abs(event.deltaY) || document.querySelector('dialog[open]'))return
    event.preventDefault()
    if(document.querySelector('.file-picker[data-mode=open]'))return
    const now=performance.now(), dir=Math.sign(event.deltaY)
    if(now-wheelTime>170 || dir!==wheelDirection) accumulated=0
    wheelTime=now
    wheelDirection=dir
    if(accumulated>=3)return
    accumulated+=Math.abs(event.deltaY)*(event.deltaMode===0 ? 1 : 16)
    if(accumulated<3)return
    // 排队时保留这次手势的起点，避免鼠标移开后误翻章节。
    const overExperience=count>1 && event.target instanceof Element && !!event.target.closest('.bio-copy')
    const request={dir,overExperience}
    if(progress.swipe && dir!==moving){
      // 反向滚轮交给当前目标条目处理，不能从旧文档坐标越过一条经历。
      const back=progress.swipe.target+dir
      const range=ranges[1]
      if(back>=0 && back<count && count>1)go(1,range.top+(range.end-range.top)*back/(count-1))
      return
    }
    if(tween && dir===moving) queued=request
    else step(request)
  }
  // 触摸拖动、滚动条和键盘仍可连续浏览，松手后补齐剩余距离。
  function settle(){
    clearTimeout(timer)
    if (tween || holding || reduced.matches) return
    const at=pageAt(scrollY,ranges)
    if (Number.isInteger(at)) return
    const part=at%1, index=Math.floor(at)
    const forward=part>.88 || (part>=.12 && direction>0)
    timer=window.setTimeout(()=>{
      if (forward) go(index+1,ranges[index+1].top)
      else go(index,ranges[index].end)
    },90)
  }
  function follow(now:number){
    catchingUp=0
    const target=pageAt(scrollY,ranges)
    const dt=Math.min(.05,Math.max(0,(now-last)/1000))
    last=now
    const delta=target-page
    const step=dt*speed()/chapterSeconds
    if (Math.abs(delta)<=step || Math.abs(delta)>1.05 || reduced.matches) {
      paint(target)
    } else {
      paint(page+Math.sign(delta)*step)
      catchingUp=requestAnimationFrame(follow)
    }
  }
  function sync(){
    if(scrollY!==previous) direction=Math.sign(scrollY-previous)
    previous=scrollY
    if(tween)return
    if(!catchingUp) {
      last=performance.now()-16
      follow(performance.now())
    } else paint(page)
    settle()
  }
  function jump(event:MouseEvent){
    if(event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return
    const link=event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href^="#"]')
    if(!link)return
    const index=sections.findIndex(el=>'#'+el.id===link.hash)
    if(index<0)return
    event.preventDefault()
    if(location.hash!==link.hash){
      const galleryId=history.state?.galleryId
      history.pushState(galleryId ? {galleryId} : null,'',link.hash)
    }
    go(index,ranges[index].top,link.classList.contains('category-card') || !!link.closest('.exit-links'))
  }
  measure()
  function restoreGallery(){
    if(location.hash!=='#works' && !location.hash.startsWith('#works/'))return false
    cancel()
    const {top,end}=ranges[3]
    const offset=Number(history.state?.galleryOffset) || 0
    window.scrollTo({top:Math.min(end,top+Math.max(0,offset)),behavior:'instant'})
    paint(3)
    return true
  }
  const initial=sections.findIndex(el=>'#'+el.id===location.hash)
  if(!restoreGallery() && initial>=0)window.scrollTo({top:ranges[initial].top,behavior:'instant'})
  paint(pageAt(scrollY,ranges))
  window.addEventListener('popstate',restoreGallery,passive)
  panel.addEventListener('experience-step',event=>{
    const index=(event as CustomEvent<number>).detail
    if(index>=0 && index<count && count>1)go(1,ranges[1].top+(ranges[1].end-ranges[1].top)*index/(count-1))
  },passive)
  document.addEventListener('click',jump,{signal:controller.signal})
  window.addEventListener('resize',refresh,passive)
  window.addEventListener('scroll',sync,passive)
  window.addEventListener('wheel',wheel,{passive:false,signal:controller.signal})
  window.addEventListener('pointerdown',e=>{
    holding=true
    if(e.pointerType==='touch' || e.clientX>=document.documentElement.clientWidth)cancel()
  },passive)
  const release=()=>{holding=false;settle()}
  window.addEventListener('pointerup',release,passive)
  window.addEventListener('pointercancel',release,passive)
  window.addEventListener('blur',release,passive)
  window.addEventListener('keydown',e=>{
    if(document.body.dataset.world && document.body.dataset.world!=="resume")return
    if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown',' '].includes(e.key) && !document.querySelector('dialog[open]')){
      cancel()
      settle()
    }
  },passive)
  reduced.addEventListener('change',refresh,passive)
  return {refresh,dispose(){cancel();controller.abort()}}
}
