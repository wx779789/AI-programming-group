import {audio} from './audio/mixer'
import {Clip} from './Media'
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Arrow, Figure } from './art'
import { Carousel } from './Carousel'
import { categoriesFor, type Project } from './content'
import { useProfile } from './profile'
import { detailHash, enterDetail, readGallery, wrapIndex, type Selection } from './gallery'

const pad=(n:number)=>String(n).padStart(2,'0')
const desktop=matchMedia('(min-width:761px)')

type Props = {
  active:boolean
  selection:Selection
  setSelection:Dispatch<SetStateAction<Selection>>
}

export function Works({active,selection,setSelection}:Props) {
  const {projects}=useProfile()
  const groups=categoriesFor(projects,useProfile().categoryNames)
  const category=groups[selection.category]?selection.category:0
  const position=selection.index
  const group=groups[category]
  const size=group?.projects.length || 0
  const index=wrapIndex(position,size)
  const selectedId=group?.projects[index]?.id
  const root=useRef<HTMLElement>(null)
  const [detail,setDetail]=useState<Selection>()

  useLayoutEffect(()=>{
    let focusFrame=0
    function read(){
      cancelAnimationFrame(focusFrame)
      // 先抵达画廊，再创建直达详情的返回点，避免浏览器后退时恢复首屏的滚动位置。
      if(location.hash.startsWith('#works/') && !history.state?.detail){
        window.scrollTo({top:root.current!.offsetTop,behavior:'instant'})
      }
      const {gallery,detail}=readGallery(groups,location.hash,history)
      setDetail(detail)
      if(!gallery)return
      // 轮播使用连续序号。回到同一件时保留原节点，不从最后一张倒放到第一张。
      setSelection(current=>current.category===gallery.category &&
        wrapIndex(current.index,groups[current.category].projects.length)===gallery.index ? current : gallery)
      if(!detail && location.hash==='#works')focusFrame=requestAnimationFrame(()=>{
        root.current?.querySelector<HTMLButtonElement>('.cover.current')?.focus({preventScroll:true})
      })
    }
    read()
    window.addEventListener('popstate',read)
    return ()=>{
      cancelAnimationFrame(focusFrame)
      window.removeEventListener('popstate',read)
    }
  },[setSelection,projects])

  // 只记录当前作品的稳定编号。翻看详情时，保留打开详情前的那张封面。
  useEffect(()=>{
    if(!active || !selectedId || detail || history.state?.detail)return
    if(history.state?.galleryId!==selectedId)history.replaceState({...history.state,galleryId:selectedId},'')
  },[active,selectedId,detail])

  function open(project:Project){
    enterDetail(history,project,scrollY-root.current!.offsetTop)
    audio.ui("expand");setDetail({category,index})
  }
  function move(offset:number){
    audio.ui("slide");setSelection(current=>({...current,index:current.index+offset}))
  }
  useEffect(()=>{
    if(!active || detail || size<2)return
    function key(e:KeyboardEvent){
      if(!desktop.matches || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey ||
        document.querySelector('dialog[open]') || !['ArrowLeft','ArrowRight'].includes(e.key))return
      e.preventDefault()
      move(e.key==='ArrowLeft'?-1:1)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[active,detail,size,setSelection])

  return <section id="works" ref={root} tabIndex={-1} className="chapter works" aria-label="案例浏览">
    <Figure pose="seated"/>
    <span className="micro works-mark">04 &nbsp;/&nbsp; WORKS</span>
    {!!size && <div className="works-total">
      <b className="micro">{pad(groups.length)} 类　/　{pad(groups.reduce((n,g)=>n+g.projects.length,0))} 件作品</b>
      {size>1 && <span>左右拖动或按方向键切换</span>}
    </div>}
    <div className="works-heading">
      <h2 className="display">SELECTED WORKS.</h2>
      <div className="filters" role="group" aria-label="作品分类">
        {groups.map((tab,i)=><button type="button" key={tab.name} aria-pressed={category===i}
          onClick={()=>{if(category!==i)setSelection({category:i,index:0})}}>
          {tab.name}<span className="filter-count" aria-hidden="true">{pad(tab.projects.length)}</span>
        </button>)}
      </div>
    </div>
    {size>0 ? <>
      <Carousel projects={group.projects} category={category} position={position} move={move} open={open}/>
      <div className="works-bottom">
        <div><strong>{group.english.toUpperCase()} / {group.name}</strong>
          <p data-edit="4" data-record={group.projects[index].id} data-prop="name">{group.projects[index].name}　·　<span className="view-detail">点击封面查看详情 ↗</span></p>
          <button className="edit-year" data-edit="4" data-record={group.projects[index].id} data-prop="url">编辑访问链接 ↗</button>
        </div>
        <div role="status" className="counter" aria-atomic="true">
          <span className="sr-only">{group.projects[index].name}，</span>
          <b className="display">{pad(index+1)}</b> / {pad(size)}
        </div>
      </div>
    </> : <p className="empty">作品整理中</p>}
    {detail && groups[detail.category]?.projects[detail.index] && <ProjectDetail selected={detail} change={setDetail}/>}
  </section>
}

function ProjectDetail({selected,change}:{selected:Selection;change:(next:Selection)=>void}){
  const groups=categoriesFor(useProfile().projects,useProfile().categoryNames)
  const all=groups.flatMap((group,category)=>group.projects.map((project,index)=>({project,selection:{category,index}})))
  const dialog=useRef<HTMLDialogElement>(null)
  const group=groups[selected.category]
  const project=group.projects[selected.index]
  const current=all.findIndex(item=>item.project===project)
  const adjacent=(step:number)=>all[wrapIndex(current+step,all.length)]
  const [copyState,setCopyState]=useState<'idle'|'copied'|'manual'>('idle')
  const {profileId}=useProfile()
  const shareUrl=location.origin+location.pathname+'?resume&profileId='+encodeURIComponent(profileId)+detailHash(project)
  const direction=useRef(1)
  const closing=useRef(false)
  const title=project.name+' · '+group.name+' | HELLO.'

  useLayoutEffect(()=>{
    const element=dialog.current!
    element.showModal()
    return ()=>element.close()
  },[])
  useLayoutEffect(()=>{
    const previous=document.title
    document.title=title
    dialog.current!.scrollTop=0
    setCopyState('idle')
    return ()=>{document.title=previous}
  },[title])
  function close(){
    if(closing.current)return
    closing.current=true
    history.back()
  }
  function turn(step:number){
    if(all.length<2 || closing.current)return
    const next=adjacent(step)
    direction.current=step
    history.replaceState(history.state,'',detailHash(next.project))
    change(next.selection)
  }
  async function copy(){
    try {
      // 仅分享作品，来源场景和角色标识留在当前窗口。
      await navigator.clipboard.writeText(shareUrl)
      audio.ui('success');setCopyState('copied')
    } catch {
      setCopyState('manual')
    }
  }
  return <dialog className="case-sheet" ref={dialog} aria-labelledby="case-name"
    onClick={e=>{if(e.target===e.currentTarget)close()}}
    onCancel={e=>{e.preventDefault();close()}}
    onKeyDown={e=>{
      if(e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft','ArrowRight'].includes(e.key))return
      e.preventDefault()
      turn(e.key==='ArrowLeft'?-1:1)
    }}>
    <article>
      <header className="case-bar">
        <span className="micro">PROJECT &nbsp;/&nbsp; {group.english}</span>
        <span>{group.name}</span>
        <button type="button" className="copy-link" onClick={copy}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M10 13.8a4.8 4.8 0 0 0 6.8 0l3-3A4.8 4.8 0 0 0 13 4l-1.4 1.4M14 10.2a4.8 4.8 0 0 0-6.8 0l-3 3A4.8 4.8 0 0 0 11 20l1.4-1.4"/></svg>
          <span role="status">{copyState==='copied'?'链接已复制':copyState==='manual'?'请手动复制':'复制链接'}</span>
        </button>
        <button type="button" onClick={close} className="case-close" aria-label="关闭详情">×</button>
      </header>
      {copyState==='manual' && <input className="share-url" aria-label="作品链接" value={shareUrl} readOnly
        autoFocus onFocus={event=>event.currentTarget.select()} onClick={event=>event.currentTarget.select()}/>}
      <div className="case-main" key={project.id} data-back={direction.current<0}>
        <Screens project={project}/>
        <div className="case-text">
          <small className="micro">{project.subtitle}　{project.date}</small>
          <h2 id="case-name" aria-live="polite">{project.name}</h2>
          <p>{project.detail||project.summary}</p>{project.videoId&&<Clip id={project.videoId}/>}
          <dl>
            {project.features && <><dt>核心功能</dt><dd>{project.features}</dd></>}
            {project.role && <><dt>我的职责</dt><dd>{project.role}</dd></>}
            {!!project.tech?.length && <><dt>使用技术</dt><dd className="case-tech">{project.tech.map((t,i)=><span key={i}>{t}</span>)}</dd></>}
            {project.challenge && <><dt>项目难点</dt><dd>{project.challenge}</dd></>}
            {project.solution && <><dt>解决方案</dt><dd>{project.solution}</dd></>}
            {project.result && <><dt>实现结果</dt><dd>{project.result}</dd></>}
          </dl>
        </div>
      </div>
      <div className="case-links">
          <button onClick={close}>← 返回作品集</button>
          {project.github && <a href={project.github} target="_blank" rel="noreferrer">访问 GitHub ↗</a>}
          {project.url && <a className="text-action" href={project.url} target="_blank" rel="noopener noreferrer">查看项目 <Arrow/></a>}
      </div>
      {all.length>1 && <footer className="case-nav">
        <button type="button" onClick={()=>turn(-1)}><Arrow direction="left"/> 上一件 <span>{adjacent(-1).project.name}</span></button>
        <span role="status" className="micro">全部案例　{pad(current+1)} / {pad(all.length)}</span>
        <button type="button" onClick={()=>turn(1)}><span>{adjacent(1).project.name}</span> 下一件 <Arrow direction="right"/></button>
      </footer>}
    </article>
  </dialog>
}

function Screens({project}:{project:Project}){
  const [i,go]=useState(0)
  const zoom=useRef<HTMLDialogElement>(null)
  const x=useRef(0)
  const images=[project.image,...project.shots].filter(Boolean)
  if(!images.length)return <div className="case-media cover-text">{project.subtitle||project.name}</div>
  const step=(delta:number)=>go(wrapIndex(i+delta,images.length))
  const buttons=images.length>1&&<div className="photo-controls">
    <button aria-label="上一张截图" onClick={()=>step(-1)}>←</button>
    <small>{i+1} / {images.length}</small>
    <button aria-label="下一张截图" onClick={()=>step(1)}>→</button>
  </div>
  const media=<img src={images[i]} alt={project.name+' 截图 '+(i+1)}
    onTouchStart={e=>x.current=e.touches[0].clientX}
    onTouchEnd={e=>{const d=x.current-e.changedTouches[0].clientX;if(Math.abs(d)>40)step(Math.sign(d))}}/>
  return <div className="screens" onKeyDown={e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.stopPropagation();e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
  }}>
    <button className="case-media" aria-label="放大查看" onClick={()=>{audio.ui("expand");zoom.current?.showModal()}}>{media}</button>
    {buttons}
    <dialog className="zoom" ref={zoom} aria-label="查看原图" onCancel={e=>e.stopPropagation()}>
      <button className="dismiss" onClick={()=>zoom.current?.close()} aria-label="收起原图">×</button>
      {media}{buttons}
    </dialog>
  </div>
}
