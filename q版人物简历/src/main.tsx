import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Character, PosePreview } from './character/Character'
import { chapters as chapterPoses } from './character/poses'
import { Arrow, Figure } from './art'
import { Folder, type FolderMode } from './Folder'
import { profile } from './content'
import { readEntry } from './entry'
import { chapterScroll } from './chapterScroll'
import { Resume } from './Resume'
import { Works, groups } from './Works'
import type { Selection } from './gallery'
import './style.css'
import './works.css'

gsap.registerPlugin(ScrollTrigger)
const entry = readEntry(new URL(window.location.href))
const chapters = [
  ['intro', '初次见面'], ['resume', '个人履历'], ['portfolio', '作品目录'],
  ['works', '案例浏览'], ['contact', '联系我'],
] as const
const pad = (n: number) => String(n).padStart(2, '0')
const fullName = profile.name ? profile.name + '，' : ''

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

function BackLink() {
  if (!entry) return null
  return <a className="back-link" href={entry.back}
    title={entry.simulated ? '返回模拟人物互动' : '返回人物互动'}>
    <Arrow direction="left"/> 返回互动
  </a>
}

function Navigation({ active }: { active: number }) {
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
          aria-current={index === active ? 'location' : undefined} onClick={() => setMenu(false)}>{label}</a>)}
      </nav>
      <div className="signature">
        {entry ? <BackLink/> : <span className="micro">{profile.field}</span>}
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

function Intro({look}: {look:string}) {
  return <section id="intro" className="chapter intro" aria-label="初次见面" tabIndex={-1}>
    <Figure pose="face"/>
    <div className="intro-left">
      <span className="micro">01 &nbsp;/&nbsp; INTRO</span>
      <h1 className="display">HELLO,<br/> WORLD.</h1>
      <p><span>你好，我是{fullName}一名{profile.role}。</span><span>{profile.intro}</span></p>
      <a className="pill" href="#resume">查看履历 <Arrow/></a>
    </div>
    <aside className="note">
      <h2 className="display">A LITTLE NOTE.</h2>
      <blockquote>{profile.quote.lines.map(line => <span key={line}>{line}</span>)}</blockquote>
      <cite>—— {profile.quote.author}<span>{profile.quote.source}</span></cite>
    </aside>
    <a className="welcome" href="#portfolio" aria-label="查看作品目录" data-looking={!!look}>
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
  const contacts=profile.contacts.map(link => <a className="text-action" key={link.href} href={link.href}>{link.label} <Arrow/></a>)
  return <section id="contact" className="chapter contact" aria-label="联系我">
    <Figure pose="float"/>
    <div className="goodbye">
      <span className="micro">05 &nbsp;/&nbsp; CONTACT</span>
      <h2 className="display">LET’S TALK.</h2><p>{profile.closing}</p>
    </div>
    <div className="contact-actions">
      {contacts}
      <div className="exit-links"><BackLink/><a href="#intro" className="pill">回到封面 <Arrow direction="up"/></a></div>
    </div>
  </section>
}

function App() {
  const { active, record, biography } = useChapter()
  const [look, setLook] = useState('')
  const [folder,setFolder] = useState<FolderMode>('closed')
  const [selection, setSelection] = useState<Selection>({category:0,index:groups[0]?.projects.length > 1 ? 1 : 0})
  const select = (category:number,index:number) => setSelection({category,index})
  return <>
    <Character pose={chapterPoses[active]} slot={active} onLook={setLook} biography={biography} folder={folder}/>
    <Navigation active={active}/>
    <main>
      <Intro look={look}/><Resume selected={record}/>
      <Portfolio active={active===2} select={select} mode={folder} setMode={setFolder}/>
      <Works active={active===3} selection={selection} setSelection={setSelection}/>
      <Contact/>
    </main>
  </>
}

const preview = new URLSearchParams(location.search).get('poses')
createRoot(document.getElementById('root')!).render(preview ? <PosePreview initial={preview}/> : <App/>)
