import { useEffect, useRef, useState } from 'react'
import type { Category } from './content'

// 用原版构图作为共享画布的定位参照，同时提供 WebGL 不可用时的静态后备。
export function Figure({ pose }: { pose: 'face' | 'present' | 'seated' | 'float' }) {
  return <div data-actor-slot className={'figure ' + pose} aria-hidden="true" />
}

export function Arrow({ direction = 'up-right' }: { direction?: 'up-right' | 'right' | 'left' | 'down' | 'up' }) {
  return <svg className={'arrow ' + direction} aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none">
    <path d="M4 12h16m-7-7 7 7-7 7" />
  </svg>
}

export function Folder({groups,active,select}:{
  groups:Category[]
  active:boolean
  select:(category:number,index:number)=>void
}){
  const [mode,setMode]=useState<'closed'|'preview'|'open'>('closed')
  const hoverTimer=useRef<number | undefined>(undefined)
  const open=active && mode!=='closed'
  const root=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  function close(restore=false){
    window.clearTimeout(hoverTimer.current)
    setMode('closed')
    if(restore)trigger.current?.focus({preventScroll:true})
  }
  useEffect(()=>()=>window.clearTimeout(hoverTimer.current),[])
  useEffect(()=>{
    if(!active)close()
    if(!open)return
    function outside(e:PointerEvent){
      if(!root.current?.contains(e.target as Node))close()
    }
    function escape(e:KeyboardEvent){
      if(e.key==='Escape')close(true)
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('keydown',escape)
    }
  },[active,open])

  return <div className="file-picker" data-open={open} ref={root}
    onPointerEnter={e=>{
      if(active && e.pointerType==='mouse' && !open){
        hoverTimer.current=window.setTimeout(()=>setMode('preview'),90)
      }
    }}
    onPointerLeave={()=>{
      window.clearTimeout(hoverTimer.current)
      if(mode==='preview' && !root.current?.querySelector('.category-card:focus,.fold-close:focus'))close()
    }}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}>
    <button className="folder" type="button" ref={trigger} aria-expanded={open}
      aria-controls="category-cards" aria-label={mode==='open'?'收起作品夹':'打开作品夹'}
      onClick={()=>{
        window.clearTimeout(hoverTimer.current)
        if(mode==='open')close()
        else setMode('open')
      }}>
      <span className="folder-art" aria-hidden="true">
        <span className="folder-eyes"><i/><i/></span>
        <span className="folder-back"/>
        <span className="pages"/>
        <span className="tabs">{groups.slice(0,3).map(g => <span key={g.name}>{g.name}</span>)}</span>
        <span className="folder-front">
          <strong>Portfolio</strong>
          <span className="round-arrow"><Arrow direction="right"/></span>
        </span>
        <span className="hands">{[0,1].map(key => <span key={key}><i/><i/><i/></span>)}</span>
      </span>
      <span className="hint">{mode==='open'?'收起作品夹':'打开作品夹'}</span>
    </button>
    <div className="category-cards" id="category-cards" inert={!open}>
      {groups.slice(0,3).map((group,i)=>{
        const featured=group.featured !== undefined && group.projects[group.featured] ? group.featured : 0
        const project=group.projects[featured]
        return <a key={group.name} className="category-card" href="#works"
          aria-label={'查看'+group.name+'作品'}
          onClick={()=>{
            select(i,featured)
            close()
            document.getElementById('works')?.focus({preventScroll:true})
          }}>
          <span className="print"><span className={'artwork '+project.cover}/></span>
          <strong>{group.name}</strong>
          <span className="description">{group.description}</span>
          <span className="card-caption">{group.english}　/　{String(group.projects.length).padStart(2,'0')} <Arrow/></span>
        </a>
      })}
    </div>
    {open && <button className="fold-close" type="button" onClick={()=>close(true)}>收起文件夹 <span>×</span></button>}
  </div>
}
