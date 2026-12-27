import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { Arrow } from './art'
import type { Project } from './content'
import { wrapIndex } from './gallery'

export function Artwork({ project }: { project: Project }) {
  if(project.image)return <img className="artwork custom-art" alt="" draggable={false} src={project.image}/>
  return <span aria-hidden="true" className="artwork cover-text">{project.subtitle||project.name}</span>
}

type Props = {
  projects: Project[]
  category: number
  position: number
  move: (offset:number) => void
  open: (project:Project) => void
}

export function Carousel({projects, category, position, move, open}: Props) {
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{id:number;x:number;y:number;active:boolean} | null>(null)
  const consumed = useRef(false)
  const previous = useRef(category)
  const multiple = projects.length > 1

  useLayoutEffect(()=>{
    const el=root.current!
    if(el.querySelector('.cover:focus')){
      el.querySelector<HTMLButtonElement>('.cover.current')?.focus({preventScroll:true})
    }
  },[position])

  useLayoutEffect(() => {
    const direction = Math.sign(category-previous.current)
    previous.current=category
    const container=root.current!
    if (direction && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const animation=container.animate([
        {translate:direction*16+'% 0', opacity:0},
        {translate:'0% 0',opacity:1},
      ],{duration:460,easing:'cubic-bezier(.2,.75,.23,1)'})
      return ()=>animation.cancel()
    }
  },[category])

  function start(event:PointerEvent<HTMLDivElement>) {
    consumed.current=false
    if (!multiple || !event.isPrimary || event.button!==0 ||
        (event.target as Element).closest('.turn')) return
    drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,active:false}
  }
  function slide(event:PointerEvent<HTMLDivElement>) {
    const touch=drag.current
    if (!touch || touch.id!==event.pointerId) return
    const el=event.currentTarget
    const dx=event.clientX-touch.x, dy=event.clientY-touch.y
    if (!touch.active) {
      if (Math.max(Math.abs(dx),Math.abs(dy))<7) return
      if (Math.abs(dx)<=Math.abs(dy)) { drag.current=null;return }
      touch.active=true
      consumed.current=true
      el.setPointerCapture(touch.id)
      el.dataset.dragging='true'
    }
    const limit=el.clientWidth*.24
    el.style.setProperty('--drag',String(Math.max(-limit,Math.min(limit,dx*.8)))+'px')
  }
  function finish(event:PointerEvent<HTMLDivElement>) {
    const touch=drag.current
    if (!touch || touch.id!==event.pointerId) return
    drag.current=null
    const el=event.currentTarget
    delete el.dataset.dragging
    el.style.removeProperty('--drag')
    const dx=event.clientX-touch.x
    if (touch.active && event.type==='pointerup' && Math.abs(dx)>Math.min(el.clientWidth*.1,60)) {
      move(dx<0 ? 1 : -1)
    }
  }

  return <div className="carousel" role="group" aria-label="案例封面" ref={root}
    onPointerDown={start} onPointerMove={slide} onPointerUp={finish} onPointerCancel={finish}
    onLostPointerCapture={e=>{if(e.target===e.currentTarget)finish(e)}}
    onClickCapture={e=>{if(consumed.current && e.detail>0)e.stopPropagation()}}
    onKeyDown={e=>{
      if (!multiple || e.altKey || e.metaKey || e.ctrlKey || !['ArrowLeft','ArrowRight'].includes(e.key)) return
      e.preventDefault()
      move(e.key==='ArrowLeft' ? -1 : 1)
    }}>
    {multiple && <button className="turn prev" aria-label="上一件" onClick={()=>move(-1)}><Arrow direction="left"/></button>}
    {/* 键按连续位置生成，仅取图时循环。两侧各预留一张，首尾切换时原图继续滑动。 */}
    {(multiple ? [-2,-1,0,1,2] : [0]).map(offset=>{
      const slot=position+offset
      const project=projects[wrapIndex(slot,projects.length)]
      const hidden=Math.abs(offset)>1
      return <button key={category+':'+slot} className={'cover '+['far-left','before','current','after','far-right'][offset+2]}
        inert={hidden} aria-hidden={hidden} tabIndex={hidden ? -1 : 0}
        data-edit={offset?undefined:'4'} data-prop="image" data-record={project.id}
        aria-haspopup={offset ? undefined : 'dialog'} aria-label={(offset ? '切换到' : '查看')+project.name}
        onClick={()=>offset ? move(offset) : open(project)}>
        <Artwork project={project}/>
        <span className="caption"><b data-edit="4" data-prop="name" data-record={project.id}>{project.name}</b><span data-edit="4" data-prop="summary" data-record={project.id}>{project.summary}</span></span>
      </button>
    })}
    {multiple && <button className="turn next" aria-label="下一件" onClick={()=>move(1)}><Arrow direction="right"/></button>}
  </div>
}
