import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Arrow, Figure } from './art'
import { Artwork, Carousel } from './Carousel'
import { categories, profile, type Project } from './content'
import { Dialog } from './Dialog'
import { detailHash, enterDetail, readGallery, wrapIndex, type Selection } from './gallery'

export const groups=categories.filter(group=>group.projects.length)
const all=groups.flatMap((group,category)=>group.projects.map((project,index)=>({project,selection:{category,index}})))
const pad=(n:number)=>String(n).padStart(2,'0')
const desktop=matchMedia('(min-width:761px)')

type Props = {
  active:boolean
  selection:Selection
  setSelection:Dispatch<SetStateAction<Selection>>
}

export function Works({active,selection,setSelection}:Props) {
  const {category,index:position}=selection
  const group=groups[category]
  const size=group?.projects.length || 0
  const index=wrapIndex(position,size)
  const selectedId=group?.projects[index]?.id
  const root=useRef<HTMLElement>(null)
  const [detail,setDetail]=useState<Selection>()
  const [compactProject,setCompactProject]=useState<Project>()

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
    if(desktop.matches)read()
    window.addEventListener('popstate',read)
    return ()=>{
      cancelAnimationFrame(focusFrame)
      window.removeEventListener('popstate',read)
    }
  },[setSelection])

  // 只记录当前作品的稳定编号。翻看详情时，保留打开详情前的那张封面。
  useEffect(()=>{
    if(!desktop.matches || !active || !selectedId || detail || history.state?.detail)return
    if(history.state?.galleryId!==selectedId)history.replaceState({...history.state,galleryId:selectedId},'')
  },[active,selectedId,detail])

  function open(project:Project){
    if(!desktop.matches){setCompactProject(project);return}
    enterDetail(history,project,scrollY-root.current!.offsetTop)
    setDetail({category,index})
  }
  function move(offset:number){
    setSelection(current=>({...current,index:current.index+offset}))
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
      <b className="micro">{pad(groups.length)} 类　/　{pad(all.length)} 件{profile.sample?'示例':''}作品</b>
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
        <div><strong>{group.english} / {group.name}</strong>
          <p><span className="compact-sample">{profile.sample?'示例作品 · ':''}</span>点击封面查看详情 ↗</p>
        </div>
        <div role="status" className="counter" aria-atomic="true">
          <span className="sr-only">{group.projects[index].name}，</span>
          <b className="display">{pad(index+1)}</b> / {pad(size)}
        </div>
      </div>
    </> : <p className="empty">作品整理中</p>}
    {compactProject && <Dialog title={compactProject.name} close={()=>setCompactProject(undefined)}>
      <p>{group.name}{profile.sample && ' · 示例作品'}</p>
      <div className="detail-art"><Artwork project={compactProject}/></div>
      <p>{compactProject.detail}</p>
      {compactProject.url && <a className="text-action" href={compactProject.url}>查看项目 <Arrow/></a>}
    </Dialog>}
    {detail && <ProjectDetail selected={detail} change={setDetail}/>}
  </section>
}

function ProjectDetail({selected,change}:{selected:Selection;change:(next:Selection)=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const group=groups[selected.category]
  const project=group.projects[selected.index]
  const current=all.findIndex(item=>item.project===project)
  const adjacent=(step:number)=>all[wrapIndex(current+step,all.length)]
  const [copyState,setCopyState]=useState<'idle'|'copied'|'manual'>('idle')
  const shareUrl=location.origin+location.pathname+detailHash(project)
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
      setCopyState('copied')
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
        <span>{group.name}{profile.sample?'　·　示例作品':''}</span>
        <button type="button" className="copy-link" onClick={copy}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M10 13.8a4.8 4.8 0 0 0 6.8 0l3-3A4.8 4.8 0 0 0 13 4l-1.4 1.4M14 10.2a4.8 4.8 0 0 0-6.8 0l-3 3A4.8 4.8 0 0 0 11 20l1.4-1.4"/></svg>
          <span role="status">{copyState==='copied'?'链接已复制':copyState==='manual'?'请手动复制':'复制链接'}</span>
        </button>
        <button type="button" onClick={close} className="case-close" aria-label="关闭详情">×</button>
      </header>
      {copyState==='manual' && <input className="share-url" aria-label="作品链接" value={shareUrl} readOnly
        autoFocus onFocus={event=>event.currentTarget.select()} onClick={event=>event.currentTarget.select()}/>}
      <div className="case-main" key={project.id} data-back={direction.current<0}>
        <div className="case-media" role="img" aria-label={project.name+'作品大图'}><Artwork project={project}/></div>
        <div className="case-text">
          <h2 id="case-name" aria-live="polite">{project.name}</h2>
          <p>{project.detail}</p>
          <dl>
            {project.role && <><dt>我的职责</dt><dd>{project.role}</dd></>}
            {!!project.tech?.length && <><dt>使用技术</dt><dd className="case-tech">{project.tech.map(t=><span key={t}>{t}</span>)}</dd></>}
            {project.challenge && <><dt>项目难点</dt><dd>{project.challenge}</dd></>}
            {project.result && <><dt>实现结果</dt><dd>{project.result}</dd></>}
          </dl>
          {project.url && <a className="text-action" href={project.url} target="_blank" rel="noopener noreferrer">查看项目 <Arrow/></a>}
        </div>
      </div>
      {all.length>1 && <footer className="case-nav">
        <button type="button" onClick={()=>turn(-1)}><Arrow direction="left"/> 上一件 <span>{adjacent(-1).project.name}</span></button>
        <span role="status" className="micro">全部案例　{pad(current+1)} / {pad(all.length)}</span>
        <button type="button" onClick={()=>turn(1)}><span>{adjacent(1).project.name}</span> 下一件 <Arrow direction="right"/></button>
      </footer>}
    </article>
  </dialog>
}
