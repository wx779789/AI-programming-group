import {audio} from './audio/mixer'
import { useEffect, useRef, type PointerEvent } from 'react'
import { Arrow } from './art'
import { Artwork } from './Carousel'
import type { Category } from './content'

export type FolderMode='closed'|'preview'|'open'

type Props = {
  groups:Category[]
  active:boolean
  mode:FolderMode
  setMode:(mode:FolderMode)=>void
  select:(category:number,index:number)=>void
}

export function Folder({groups,active,mode,setMode,select}:Props) {
  const root=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const previewTimer=useRef<number | undefined>(undefined)
  const expanded=active && mode==='open'
  const preview=active && mode==='preview'
  const visible=preview || expanded
  const categories=groups.slice(0,3)
  function stopPreview(){
    clearTimeout(previewTimer.current)
    previewTimer.current=undefined
  }
  function reset(){
    stopPreview()
    setMode('closed')
  }
  function close(){
    reset()
    trigger.current?.focus({preventScroll:true})
  }
  function peek(event:PointerEvent<HTMLButtonElement>){
    if(!active || visible || previewTimer.current!==undefined || event.pointerType!=='mouse')return
    previewTimer.current=window.setTimeout(()=>setMode('preview'),90)
  }
  function follow(event:PointerEvent<HTMLDivElement>){
    if(expanded || event.pointerType!=='mouse')return
    const rect=event.currentTarget.getBoundingClientRect()
    const axis=(n:number)=>Math.max(-1,Math.min(1,n))
    event.currentTarget.style.setProperty('--look-x',axis((event.clientX-rect.left)/rect.width*2-1)*1.7+'cqw')
    event.currentTarget.style.setProperty('--look-y',axis((event.clientY-rect.top)/rect.height*2-.35)*1.1+'cqw')
  }
  useEffect(()=>{
    if(!active)setMode('closed')
    return stopPreview
  },[active,setMode])
  useEffect(()=>{
    if(!visible)return
    const el=root.current!
    function outside(e:MouseEvent){
      if(e.target instanceof Element && !el.contains(e.target.closest('a,button')))close()
    }
    function key(e:KeyboardEvent){
      if(document.querySelector("dialog[open]"))return
      if(e.key==='Escape'){
        e.preventDefault()
        close()
      }
      if(!expanded || e.key!=='Tab')return
      const last=el.querySelector<HTMLButtonElement>('.fold-close')!
      if(e.shiftKey && document.activeElement===trigger.current){
        e.preventDefault()
        last.focus({preventScroll:true})
      }else if(!e.shiftKey && document.activeElement===last){
        e.preventDefault()
        trigger.current?.focus({preventScroll:true})
      }
    }
    document.addEventListener('keydown',key)
    document.addEventListener('click',outside)
    return ()=>{
      document.removeEventListener('keydown',key)
      document.removeEventListener('click',outside)
    }
  },[visible,expanded])

  return <>
    <div className="folder-shade" aria-hidden="true"/>
    <div className="file-picker" data-mode={active?mode:'closed'} data-open={visible} ref={root}
      role={expanded?'dialog':'group'} aria-modal={expanded || undefined} aria-label="作品分类"
      onPointerMove={follow}
      onPointerLeave={()=>{
        stopPreview()
        if(preview && !root.current?.querySelector('.category-card:focus'))reset()
      }}
      onBlur={e=>{
        if(preview && !e.currentTarget.contains(e.relatedTarget))reset()
      }}>
      <button className="folder" type="button" ref={trigger} aria-expanded={visible}
        aria-controls="category-cards" aria-label={expanded?'收起作品夹':'打开作品夹'}
        onPointerMove={peek}
        onClick={()=>{
          stopPreview()
          if(expanded)close()
          else {
            trigger.current?.focus({preventScroll:true})
            audio.ui('page');setMode('open')
          }
        }}>
        <span className="folder-art folder-tray" aria-hidden="true">
          <span className="folder-eyes"><i/><i/></span>
          <span className="folder-back"/>
          <span className="pages"/>
          <span className="tabs">{categories.map(g=><span data-edit="4" data-prop={'category'+g.projects[0].category} key={g.projects[0].category}>{g.name}</span>)}</span>
        </span>
        <span className="folder-art folder-lid" aria-hidden="true">
          <span className="folder-front">
            <strong>Portfolio</strong>
            <span className="round-arrow"><Arrow direction="right"/></span>
          </span>
          <span className="hands">{[0,1].map(key=><span key={key}><i/><i/><i/></span>)}</span>
        </span>
        <span className="hint">{expanded?'收起作品夹':preview?'点击展开分类':'打开作品夹'}</span>
      </button>
      <div className="category-cards" id="category-cards" inert={!visible}>
        {categories.map((group,i)=>{
          const featured=group.featured!==undefined && group.projects[group.featured] ? group.featured : 0
          return <a key={group.name} className="category-card" href="#works"
            aria-label={'查看'+group.name+'作品'}
            onClick={e=>{
              if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return
              select(i,featured)
              reset()
            }}>
            <span data-edit="4" data-record={group.projects[featured].id} data-prop="image" className="print"><Artwork project={group.projects[featured]}/></span>
            <strong data-edit="4" data-prop={'category'+group.projects[0].category}>{group.name}</strong>
            <span className="description">{group.description}</span>
            <span className="card-caption">{group.english.toUpperCase()}　/　{String(group.projects.length).padStart(2,'0')} <Arrow/></span>
          </a>
        })}
      </div>
      <button className="fold-close" type="button" inert={!expanded} onClick={close}>
        收起文件夹 <span aria-hidden="true">×</span>
      </button>
    </div>
  </>
}
