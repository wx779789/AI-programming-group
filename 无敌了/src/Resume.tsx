import {audio} from './audio/mixer'
import { useRef, useState, type CSSProperties } from 'react'
import { Arrow, Figure } from './art'
import { createPortal } from 'react-dom'
import { useProfile } from './profile'
import { Dialog } from './Dialog'

const pad = (n: number) => String(n).padStart(2,'0')
function FullResume(){
  const p=useProfile()
  const [message,status]=useState('')
  const content=useRef<HTMLDivElement>(null)
  const items=p.experiences.filter(e=>e.visible&&e.description!==p.plan)
  const projects=p.projects.filter(item=>item.visible)
  async function copy(){
    try{await navigator.clipboard.writeText(content.current!.innerText);audio.ui('success');status('已复制简历')}
    catch{window.getSelection()?.selectAllChildren(content.current!);status('已选中，请手动复制')}
  }
  const documentBody=<>
      {p.photo&&<img className="portrait" src={p.photo} alt="头像"/>}
      <h3>{p.name} {p.english}</h3>
      <p>{[p.birth&&p.birth+' 年出生',p.role,p.grade].filter(Boolean).join(' · ')}</p>
      <p>{[p.school,p.college,p.major].filter(Boolean).join(' / ')}</p>
      {p.bio&&<><h4>个人简介</h4><p>{p.bio}</p></>}
      {!!items.length&&<h4>教育与成长经历</h4>}
      {items.map(e=><div key={e.id}><b>{e.date}　{e.title}</b><p>{e.description}</p></div>)}
      {!!p.skills.length&&<h4>专业技能</h4>}
      {p.skills.map(s=><p key={s.id}>{s.image&&<img width="24" alt="" src={s.image}/>} {[s.name,s.category,s.level].filter(Boolean).join(' · ')}</p>)}
      {!!projects.length&&<h4>项目经历</h4>}
      {projects.map(item=><div key={item.id}><b>{item.name}　{item.date}</b><p>{item.role||item.summary}</p></div>)}
      {p.interests&&<><h4>兴趣方向</h4><p>{p.interests}</p></>}
      {p.plan&&<><h4>未来规划</h4><p>{p.plan}</p></>}
      {p.contacts.some(c=>c.visible&&c.value)&&<h4>联系方式</h4>}
      {p.contacts.filter(c=>c.visible&&c.value).map(c=><p key={c.id}>{c.label}　{c.value}</p>)}
  </>
  return <>
    <div className="cv" ref={content}>{documentBody}</div>
    {createPortal(<div className="cv print-copy"><h2>个人简历</h2>{documentBody}</div>,document.body)}
    <div className="copy-row"><button className="pill" onClick={copy}>复制简历</button>
      <button className="pill" onClick={()=>window.print()}>导出 PDF</button><span role="status">{message}</span>
    </div>
  </>
}

export function Resume({selected}: {selected:number}) {
  const profile=useProfile()
  const items=profile.experiences.filter(e=>e.visible)
  const identity=profile.name
  const summary=[profile.school,[profile.major,profile.grade].filter(Boolean).join(' · ')].filter(Boolean)
  const skills=profile.skills.slice(0,3).map(s=>s.name).join(' / ')
  const touch=useRef(0)
  const [open,setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  function move(index:number) {
    // 箭头、触摸与滚轮共用同一次翻页，提前通知角色看向经历。
    panel.current?.dispatchEvent(new CustomEvent('experience-step',{detail:index}))
  }
  return <section id="resume" className="bio-track" aria-label="个人履历"
    style={{'--steps': Math.max(0,items.length - 1)} as CSSProperties}>
    <div className="bio-years" aria-hidden="true">
      {items.map((item,index) => item.date && <span data-edit="2" data-prop="date" data-record={item.id} key={index} className="watermark display"
        aria-hidden={selected!==index} data-before={index<selected}>
        {item.date.match(/\d{4}/)?.[0] || item.date}
      </span>)}
    </div>
    <div className="chapter resume" ref={panel}>
      <Figure pose="present"/>
      <div className="summary" data-edit="0">
        <span className="micro">02 &nbsp;/&nbsp; BIOGRAPHY</span>
        <h2 className="display">LEARN.<br/> CODE.<br/> BUILD.</h2>
        {identity && <h3>{identity}</h3>}
        {!!summary.length && <div className="summary-copy">{summary.map(line => <p key={line}>{line}</p>)}</div>}
        {skills && <div className="skills" data-edit="3">{skills}</div>}
        <button className="text-action" type="button" aria-haspopup="dialog"
          onClick={() => setOpen(true)}>查看完整个人简历 <Arrow/></button>
      </div>
      {items.length > 0 && <div className="bio-copy" role="group" aria-label="个人经历"
        onTouchStart={e=>touch.current=e.touches[0].clientY}
        onTouchEnd={e=>{const dy=touch.current-e.changedTouches[0].clientY;if(Math.abs(dy)>30)move(selected+Math.sign(dy))}}>
        {items.map((item,index) => <div key={index} className="bio-entry"
          inert={selected!==index} aria-hidden={selected!==index} data-before={index<selected}>
          <div className="experience">
            <button className="edit-year" data-edit="2" data-prop="date" data-record={item.id}>{item.date||"年份"}</button><h3 data-edit="2" data-prop="title" data-record={item.id}>{item.title}</h3>
            {item.description && <p data-edit="2" data-prop="description" data-record={item.id}>{item.description}</p>}

          </div>
        </div>)}
        {items[selected] && <div className="bio-controls">
          <span className="micro" aria-live="polite" aria-atomic="true">
            <span className="sr-only">{items[selected].title}</span>
            {pad(selected+1)} / {pad(items.length)}　{items[selected].type}{items[selected].milestone?' ✦':''}
          </span>
          {items.length>1 && <>
            <button type="button" aria-label="上一条经历" aria-disabled={!selected} onClick={() => move(selected-1)}>
              <Arrow direction="up"/>
            </button>
            <button type="button" aria-label="下一条经历" aria-disabled={selected===items.length-1} onClick={() => move(selected+1)}>
              <Arrow direction="down"/>
            </button>
          </>}
        </div>}
      </div>}
    </div>
    {open && <Dialog close={() => setOpen(false)} title="个人履历"><FullResume/></Dialog>}
  </section>
}
