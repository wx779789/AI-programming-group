import {setScreenPortfolio} from './room/scene/portfolioScreen'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Character, PosePreview } from './character/Character'
import { chapters as chapterPoses } from './character/poses'
import { Arrow, Figure } from './art'
import { Folder, type FolderMode } from './Folder'
import { categoriesFor, type Profile } from './content'
import { ProfileContext, useProfile } from './profile'
import { Contacts } from './Contacts'
import { initialId, local, original, repo } from './profileStorage'
import { Editor } from './Editor'
import { Notes } from './Notes'


import { chapterScroll } from './chapterScroll'
import { Resume } from './Resume'
import { Works } from './Works'
import type { Selection } from './gallery'
import './style.css'
import './works.css'
import './personal.css'

gsap.registerPlugin(ScrollTrigger)

const chapters = [
  ['intro', '初次见面'], ['resume', '个人履历'], ['portfolio', '作品目录'],
  ['works', '案例浏览'], ['contact', '联系我'],
] as const
const pad = (n: number) => String(n).padStart(2, '0')


function useChapter() {
  const [active, setActive] = useState(0)
  const [record, setRecord] = useState(0)
  const biography = useRef({cover:0, entry:0}).current
  useEffect(() => {
    const sections = chapters.map(([id]) => document.getElementById(id)!)
    const timeline = chapterScroll(sections,biography,(chapter,index)=>{
      setActive(chapter)
      setRecord(index)
    })
    const trigger = ScrollTrigger.create({start:0,end:'max',onRefresh:timeline.refresh})
    document.fonts.ready.then(()=>ScrollTrigger.refresh())
    return () => {
      timeline.dispose()
      trigger.kill()
    }
  }, [biography])
  return { active, record, biography }
}

function Navigation({ active,edit,editable }: { editable:boolean; active: number;edit:()=>void }) {
  const profile=useProfile()
  const [menu, setMenu] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu) {
        setMenu(false)
        toggle.current?.focus()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menu])
  return <>
    <header className={'topbar' + (menu ? ' expanded' : '')}>
      <a className="brand" aria-label="返回封面" href="#intro" onClick={() => setMenu(false)}>HELLO.</a>
      <nav id="chapters" aria-label="章节导航">
        {chapters.map(([id, label], index) => <a key={id} href={'#' + id}
          aria-current={index === active ? 'location' : undefined} onClick={() => setMenu(false)}>{profile.nav?.[index]||label}</a>)}
      </nav>
      <div className="signature">
        <span data-edit="0" data-prop="field" className="micro">{profile.field}</span>
        {editable && <button type="button" className="edit-trigger" aria-label="编辑个人主页" title="编辑个人主页" onClick={()=>{setMenu(false);edit()}}>
          {profile.photo?<img src={profile.photo} alt=""/>:<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.65" strokeLinecap="round"><path d="M3 6h8m4 0h6M3 12h3m4 0h11M3 18h11m4 0h3"/><circle cx="13" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/></svg>}</button>}
        <button className="menu-toggle" type="button" ref={toggle} aria-label={menu ? '关闭章节' : '打开章节'}
          aria-expanded={menu} aria-controls="chapters" onClick={() => setMenu(!menu)}>
          {menu ? '×' : <><i/><i/></>}
        </button>
      </div>
    </header>
    {menu && <button className="scrim" type="button" aria-label="收起菜单" onClick={() => setMenu(false)} />}
    <div className="progress">
      <span className="micro">{pad(active + 1)} / {pad(chapters.length)}</span>
      <div className="track"><i style={{left: (active * 100 / (chapters.length - 1)) + '%'}}/></div>
      <a className="step-link" href={'#' + chapters[(active+1)%chapters.length][0]}
        aria-label={active === 4 ? '回到首页' : '下一章 ' + chapters[active+1][1]}>
        <Arrow direction={active === 4 ? 'up' : 'down'}/>
      </a>
    </div>
  </>
}

function Intro({look,active}: {look:string;active:boolean}) {
  const profile=useProfile()
  return <section id="intro" className="chapter intro" aria-label="初次见面" tabIndex={-1}>
    <Figure pose="face"/>
    <div className="intro-left">
      <span className="micro">01 &nbsp;/&nbsp; HELLO, WORLD.</span>
      <h1 data-edit="8" data-prop="title" className="display">{profile.title}</h1>
      <p hidden={profile.hideIntro}><span data-edit="0" data-prop="name">{profile.name?'你好，我是'+profile.name+'。':'你好。'}</span><span data-edit="8" data-prop="intro">{profile.intro}</span></p>
      <a className="pill" href="#resume">查看履历 <Arrow/></a>
    </div>
    {!profile.hideNotes&&<Notes active={active} key={profile.profileId}/>}    <a className="welcome" href="#portfolio" aria-label="查看作品目录" data-looking={!!look}>
      <span className="invitation"><strong>要看看我的作品吗？</strong>
        <span className="micro">View portfolio <Arrow/></span>
      </span>
      <span className="reaction" aria-hidden="true"><strong>看见你了！</strong>
        <span className="micro">Looking {look}</span>
      </span>
    </a>
    <a className="intro-scroll micro" href="#resume">Scroll to explore</a>
  </section>
}

function Portfolio({active,select,mode,setMode}:{
  active:boolean; select:(category:number,index:number)=>void
  mode:FolderMode; setMode:(mode:FolderMode)=>void
}) {
  const groups=categoriesFor(useProfile().projects,useProfile().categoryNames)
  return <section id="portfolio" className="chapter portfolio" aria-label="作品目录">
    <Figure pose="seated"/>
    <div className="portfolio-heading">
      <span className="micro">03 &nbsp;/&nbsp; WORKS</span>
      <div><h2 className="display">MY PORTFOLIO.</h2><p>这里装着我写过的代码和小小的灵感。</p></div>
    </div>
    {groups.length ? <Folder groups={groups} active={active} mode={mode} setMode={setMode} select={select}/>
      : <p className="empty">作品整理中</p>}
  </section>
}

function Contact() {
  const profile=useProfile()
  return <section id="contact" className="chapter contact" aria-label="联系我">
    <Figure pose="float"/>
    <div className="goodbye">
      <span className="micro">05 &nbsp;/&nbsp; CONTACT</span>
      <h2 className="display">LET’S TALK.</h2><p data-edit="8" data-prop="closing">{profile.closing}</p><Contacts/>
    </div>
    <div className="contact-actions">
      <div className="exit-links"><a href="#intro" className="pill">回到封面 <Arrow direction="up"/></a></div>
    </div>
  </section>
}

export function App({displayName,remote}:{displayName?:string;remote?:{profile:Profile|null;save:(data:Profile)=>Promise<void>}}){
  const [id,changeId]=useState(initialId)
  const [saved,setSaved]=useState<Profile>(()=>original(id))
  const [draft,preview]=useState<Profile>()
  const [ready,setReady]=useState(false)
  const [initialized,start]=useState(false)
  const template=displayName?{...saved,profileId:'account',name:displayName}:saved
  const current=remote?.profile??template
  const profile=draft||current
  const [message,notify]=useState('')
  useEffect(()=>{setScreenPortfolio(profile.projects);return ()=>setScreenPortfolio([])},[profile.projects])
  useEffect(()=>{
    if(!message)return
    const timer=setTimeout(()=>notify(''),2700)
    return ()=>clearTimeout(timer)
  },[message])
  useEffect(()=>{
    let live=true
    setReady(false)
    repo.load(id).then(data=>{if(live)setSaved(data)}).catch(()=>{
      if(live){setSaved(original(id));alert('本机资料读取失败，当前显示默认内容。')}
    }).finally(()=>{if(live){setReady(true);start(true)}})
    return ()=>{live=false}
  },[id])
  useEffect(()=>{
    const root=document.documentElement
    root.style.setProperty('--paper',profile.theme)
    root.style.setProperty('--tint',profile.background==='#433f34'?'transparent':profile.background+'82')
    root.style.setProperty('--tempo',String(profile.speed))
    root.dataset.font=profile.font||'default'
    root.dataset.texture=profile.texture||'original'
    root.dataset.gaze=String(profile.effects?profile.sensitivity:0)
    root.dataset.ripple=String(profile.effects?profile.ripple:0)
  },[profile])
  function switchMember(next:string){
    const url=new URL(location.href)
    url.searchParams.set('profileId',next)
    if(url.hash.startsWith('#works/'))url.hash='#works'
    history.replaceState(null,'',url)
    try{localStorage.setItem('resume:member',next)}catch{/* URL 仍保留所选主页 */}
    preview(undefined)
    setSaved(original(next))
    changeId(next)
  }
  if(!initialized)return null
  return <ProfileContext.Provider value={profile}>
    <Pages editable={local||!!remote} edit={()=>{if(ready&&!draft)preview(current)}}/>
    {message&&<div className="resume-edit" role="status">{message}</div>}
    {draft&&<Editor saveRemote={remote?.save} template={template} preview={preview} commit={data=>{if(!remote)setSaved(data);notify("✓ 已保存");preview(undefined)}} switchMember={switchMember}/>}
  </ProfileContext.Provider>
}
function Pages({edit,editable}:{editable:boolean;edit:()=>void}) {
  const profile=useProfile()
  useEffect(()=>{ScrollTrigger.refresh()},[profile.experiences.length,profile.experiences.filter(e=>e.visible).length])
  const { active, record, biography } = useChapter()
  const [look, setLook] = useState('')
  const [folder,setFolder] = useState<FolderMode>('closed')
  const [selection, setSelection] = useState<Selection>({category:0,index:0})
  const lastProfile=useRef(profile.profileId)
  useEffect(()=>{
    if(lastProfile.current!==profile.profileId){
      lastProfile.current=profile.profileId
      setSelection({category:0,index:0})
      setFolder("closed")
    }
  },[profile.profileId])
  const select = (category:number,index:number) => setSelection({category,index})
  return <>
    <Character pose={chapterPoses[active]} slot={active} onLook={setLook} biography={biography} folder={folder}/>
    <Navigation editable={editable} active={active} edit={edit}/>
    <main>
      <Intro look={look} active={active===0}/><Resume selected={record}/>
      <Portfolio active={active===2} select={select} mode={folder} setMode={setFolder}/>
      <Works active={active===3} selection={selection} setSelection={setSelection}/>
      <Contact/>
    </main>
  </>
}

const preview = new URLSearchParams(location.search).get('poses')
if(import.meta.env.DEV&&new URLSearchParams(location.search).get('animationDebug')==='1')void import('./character/debug').then(m=>m.debugActor())
else if(!document.getElementById('account'))createRoot(document.getElementById('root')!).render(preview ? <PosePreview initial={preview}/> : <App/>)
