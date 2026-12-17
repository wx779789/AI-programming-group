import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Character, PosePreview } from './character/Character'
import { chapters as chapterPoses } from './character/poses'
import { Arrow, Figure, Folder } from './art'
import { categories, profile, type Project } from './content'
import { readEntry } from './entry'
import './style.css'

gsap.registerPlugin(ScrollTrigger)
const entry = readEntry(new URL(window.location.href))
const chapters = [
  ['intro', '初次见面'], ['resume', '个人履历'], ['portfolio', '作品目录'],
  ['works', '案例浏览'], ['contact', '联系我'],
] as const
const pad = (n: number) => String(n).padStart(2, '0')
const fullName = profile.name ? profile.name + '，' : ''
const groups = categories.filter(group => group.projects.length)

function useChapter() {
  const [active, setActive] = useState(0)
  useEffect(() => {
    const sections = chapters.map(([id]) => document.getElementById(id)!)
    const current = () => {
      const center = window.innerHeight / 2
      return sections.reduce((selected, el, i) =>
        el.getBoundingClientRect().top <= center ? i : selected, 0)
    }
    const sync = () => setActive(current())
    const initial = sections.find(el => '#' + el.id === location.hash)
    initial?.scrollIntoView({behavior:'instant'})
    sync()
    const trigger = ScrollTrigger.create({ start:0, end:'max', onUpdate:sync, onRefresh:sync })
    let entrance: Animation | undefined
    // 跨章直达时，直接定位页面，让同一个角色从当前帧转到目标姿势。
    function jump(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href^="#"]')
      if (!link) return
      const index = sections.findIndex(el => '#'+el.id === link.hash)
      if (index < 0 || Math.abs(index-current()) <= 1) return
      event.preventDefault()
      if (location.hash !== link.hash) history.pushState(null,'',link.hash)
      const section = sections[index]
      section.scrollIntoView({behavior:'instant'})
      setActive(index)
      entrance?.cancel()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        entrance = section.animate([{opacity:0},{opacity:1}], {duration:430,easing:'ease-out'})
      }
    }
    document.addEventListener('click',jump)
    document.fonts.ready.then(() => ScrollTrigger.refresh())
    return () => {
      document.removeEventListener('click',jump)
      entrance?.cancel()
      trigger.kill()
    }
  }, [])
  return active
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

function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog aria-labelledby="dialog-title" ref={ref} onCancel={close}
    onClick={event => { if (event.target === ref.current) close() }}>
    <article className="sheet">
      <button className="dismiss" type="button" aria-label="关闭" onClick={close}>×</button>
      <h2 id="dialog-title">{title}</h2>
      {children}
    </article>
  </dialog>
}

function Intro() {
  return <section id="intro" className="chapter intro" aria-label="初次见面">
    <Figure pose="face"/>
    <div className="intro-left">
      <span className="micro">01 &nbsp;/&nbsp; INTRO</span>
      <h1 className="display">HELLO,<br/> WORLD.</h1>
      <p>你好，我是{fullName}一名{profile.role}。<br/>{profile.intro}</p>
      <a className="pill" href="#resume">查看履历 <Arrow/></a>
    </div>
    <aside className="note">
      <h2 className="display">A LITTLE NOTE.</h2>
      <blockquote>{profile.quote.lines.map(line => <span key={line}>{line}</span>)}</blockquote>
      <cite>—— {profile.quote.author}</cite>
    </aside>
    <div className="welcome"><strong>看见你了！</strong>
      <span className="micro">Scroll to explore</span>
    </div>
  </section>
}

function Resume() {
  const [open, setOpen] = useState(false)
  const [selection, select] = useState(0)
  const items = profile.experiences
  const item = items[selection]
  return <section id="resume" className="chapter resume" aria-label="个人履历">
    <Figure pose="present"/>
    <div className="summary">
      <span className="micro">02 &nbsp;/&nbsp; BIOGRAPHY</span>
      <h2 className="display">LEARN.<br/> CODE.<br/> BUILD.</h2>
      <h3>{profile.name || profile.role}</h3>
      <div className="summary-copy">{profile.summary.map(line => <p key={line}>{line}</p>)}</div>
      <button className="text-action" type="button" onClick={() => setOpen(true)}>查看完整履历 <Arrow/></button>
    </div>
    {item && <div className="experience" aria-live="polite">
      <span className="micro">{pad(selection+1)} / {pad(items.length)}　 {item.type}{profile.sample && ' · 示例'}</span>
      <h3>{item.title}</h3>
      <p>{item.description}</p>
      {items.length > 1 && <button className="text-action" onClick={() => select((selection+1)%items.length)}>下一条 <Arrow direction="right"/></button>}
    </div>}
    <span className="watermark display" aria-hidden="true">{item?.date}</span>
    {open && <Dialog close={() => setOpen(false)} title="个人履历">
      <p>{profile.name} {profile.role} {profile.sample && ' · 示例资料'}</p>
      <p>{profile.skills.join('　/　')}</p>
      {items.map(row => <div className="history" key={row.title}>
        <small>{row.date} · {row.type}</small>
        <h3>{row.title}</h3><p>{row.description}</p>
        {row.result && <p>{row.result}</p>}
      </div>)}
    </Dialog>}
  </section>
}

function Portfolio({active,select}:{active:boolean;select:(category:number, index:number)=>void}) {
  return <section id="portfolio" className="chapter portfolio" aria-label="作品目录">
    <Figure pose="seated"/>
    <div className="portfolio-heading">
      <span className="micro">03 &nbsp;/&nbsp; WORKS</span>
      <div><h2 className="display">MY PORTFOLIO.</h2><p>这里装着我写过的代码和小小的灵感。</p></div>
    </div>
    <Folder groups={groups} active={active} select={select}/>
  </section>
}

function Artwork({ project }: { project: Project }) {
  return <span aria-hidden="true" className={'artwork ' + project.cover}/>
}

type Selection = { category:number; index:number }
function Works({selection, select}:{selection:Selection;select:(category:number,index:number)=>void}) {
  const { category, index } = selection
  const [detail, setDetail] = useState<Project | null>(null)
  const group = groups[category]
  const size = group?.projects.length || 0
  function move(offset: number) { select(category, (index + offset + size) % size) }
  return <section id="works" tabIndex={-1} className="chapter works" aria-label="案例浏览">
    <Figure pose="seated"/>
    <span className="micro works-mark">04 &nbsp;/&nbsp; WORKS</span>
    <div className="works-heading">
      <h2 className="display">SELECTED WORKS.</h2>
      <div className="filters" role="group" aria-label="作品分类">
        {groups.map((tab,i) => <button type="button" key={tab.name} aria-pressed={category === i}
          onClick={() => { if (category !== i) select(i,0) }}>{tab.name}</button>)}
      </div>
    </div>
    {size > 0 ? <>
      <div className="carousel" role="group" aria-label="案例封面"
        onKeyDown={e => {if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1)}}>
        {size > 1 && <button className="turn prev" aria-label="上一件" onClick={() => move(-1)}><Arrow direction="left"/></button>}
        {(size > 1 ? [-1, 0, 1] : [0]).map(offset => {
          const project = group.projects[(index + size + offset) % size]
          return <button key={offset} className={'cover ' + ['before','current','after'][offset+1]}
            aria-label={(offset ? '切换到' : '查看') + project.name}
            onClick={() => offset ? move(offset) : setDetail(project)}>
            <Artwork project={project}/>
            <span className="caption"><b>{project.name}</b><span>{project.summary}</span></span>
          </button>
        })}
        {size > 1 && <button className="turn next" aria-label="下一件" onClick={() => move(1)}><Arrow direction="right"/></button>}
      </div>
      <div className="works-bottom">
        <div><strong>{group.english} / {group.name}</strong>
          <p>{profile.sample ? '示例作品 · ' : ''}点击封面查看详情 ↗</p>
        </div>
        <div role="status" className="counter" aria-atomic="true">
          <span className="sr-only">{group.projects[index].name}，</span>
          <b className="display">{pad(index+1)}</b> / {pad(size)}
        </div>
      </div>
    </> : <p className="empty">作品整理中</p>}
    {detail && <Dialog title={detail.name} close={() => setDetail(null)}>
      <p>{group.name}{profile.sample && ' · 示例作品'}</p>
      <div className="detail-art"><Artwork project={detail}/></div>
      <p>{detail.detail}</p>
      {detail.url && <a className="text-action" href={detail.url}>查看项目 <Arrow/></a>}
    </Dialog>}
  </section>
}

function Contact() {
  return <section id="contact" className="chapter contact" aria-label="联系我">
    <Figure pose="float"/>
    <div className="goodbye">
      <span className="micro">05 &nbsp;/&nbsp; CONTACT</span>
      <h2 className="display">LET’S TALK.</h2><p>{profile.closing}</p>
      {profile.contacts.map(link => <a className="text-action" key={link.href} href={link.href}>{link.label} <Arrow/></a>)}
    </div>
    <div className="exit-links"><BackLink/><a href="#intro" className="pill">回到封面 <Arrow direction="up"/></a></div>
  </section>
}

function App() {
  const active = useChapter()
  const [selection, setSelection] = useState<Selection>({category:0,index:groups[0]?.projects.length > 1 ? 1 : 0})
  const select = (category:number,index:number) => setSelection({category,index})
  return <>
    <Character pose={chapterPoses[active]} slot={active}/>
    <Navigation active={active}/>
    <main>
      <Intro/><Resume/>
      <Portfolio active={active===2} select={select}/>
      <Works selection={selection} select={select}/>
      <Contact/>
    </main>
  </>
}

const preview = new URLSearchParams(location.search).get('poses')
createRoot(document.getElementById('root')!).render(preview ? <PosePreview initial={preview}/> : <App/>)
