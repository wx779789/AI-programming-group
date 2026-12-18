import { useRef, useState, type CSSProperties } from 'react'
import { Arrow, Figure } from './art'
import { profile } from './content'
import { Dialog } from './Dialog'

const items = profile.experiences.filter(row => row.title.trim())
const identity = [profile.name, profile.role].filter(value => value.trim()).join(' · ')
const summary = profile.summary.filter(line => line.trim())
const skills = profile.skills.filter(skill => skill.trim()).join('  /  ')
const fields = [
  ['date','日期'], ['title','事项'], ['description','我的职责'], ['result','成果'],
] as const
const columns = fields.filter(([key]) => items.some(row => row[key]?.trim()))
const pad = (n: number) => String(n).padStart(2,'0')

function FullResume() {
  const [message,setMessage] = useState('')
  const content = useRef<HTMLDivElement>(null)
  async function copy() {
    const lines = [profile.sample && '个人履历 · 示例资料', identity, ...summary, skills,
      ...items.map(item => [item.type, ...columns.map(([key,label]) =>
        item[key] && label + '　' + item[key])].filter(Boolean).join('\n'))]
    try {
      await navigator.clipboard.writeText(lines.filter(Boolean).join('\n\n'))
      setMessage('已复制履历')
    } catch {
      window.getSelection()?.selectAllChildren(content.current!)
      setMessage('已选中文本，请手动复制')
    }
  }
  return <>
    <div ref={content} className="resume-content">
      {profile.sample && <small>示例资料{items.length > 0 && ' · 互动简历课程项目'}</small>}
      {identity && <h3>{identity}</h3>}
      {summary.length > 0 && <p>{summary.join('')}</p>}
      {skills && <p className="resume-skills">{skills}</p>}
      {!!items.length && <table aria-label="个人经历">
        <thead><tr>{columns.map(([key,label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
        <tbody>{items.map((row,index) => <tr key={index}>
          {columns.map(([key,label]) => key === 'title'
            ? <th key={key} scope="row" data-label={label}>{row.title}{row.type && <small>{row.type}</small>}</th>
            : <td key={key} data-label={label}>{row[key]}</td>)}
        </tr>)}</tbody>
      </table>}
    </div>
    <div className="copy-row">
      <button type="button" className="pill" onClick={copy}>复制履历</button>
      <span role="status">{message}</span>
    </div>
  </>
}

export function Resume({selected}: {selected:number}) {
  const [open,setOpen] = useState(false)
  const track = useRef<HTMLElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  function move(index:number) {
    if (!track.current || !panel.current || index < 0 || index >= items.length) return
    const distance = (track.current.offsetHeight-panel.current.offsetHeight) / (items.length-1)
    window.scrollTo({top:track.current.offsetTop + index*distance})
  }
  return <section id="resume" className="bio-track" aria-label="个人履历" ref={track}
    style={{'--steps': Math.max(0,items.length - 1)} as CSSProperties}>
    <div className="bio-years" aria-hidden="true">
      {items.map((item,index) => item.date && <span key={index} className="watermark display"
        aria-hidden={selected!==index} data-before={index<selected}>
        {item.date.match(/\d{4}/)?.[0] || item.date}
      </span>)}
    </div>
    <div className="chapter resume" ref={panel}>
      <Figure pose="present"/>
      <div className="summary">
        <span className="micro">02 &nbsp;/&nbsp; BIOGRAPHY</span>
        <h2 className="display">LEARN.<br/> CODE.<br/> BUILD.</h2>
        {identity && <h3>{identity}</h3>}
        {!!summary.length && <div className="summary-copy">{summary.map(line => <p key={line}>{line}</p>)}</div>}
        {skills && <div className="skills">{skills}</div>}
        <button className="text-action" type="button" aria-haspopup="dialog"
          onClick={() => setOpen(true)}>查看完整履历 <Arrow/></button>
      </div>
      {items.length > 0 && <div className="bio-copy" role="group" aria-label="个人经历">
        {items.map((item,index) => <div key={index} className="bio-entry"
          inert={selected!==index} aria-hidden={selected!==index} data-before={index<selected}>
          <div className="experience">
            <h3>{item.title}</h3>
            {item.description && <p>{item.description}</p>}
            {item.result && <p className="result">{item.result}</p>}
          </div>
        </div>)}
        {items[selected] && <div className="bio-controls">
          <span className="micro" aria-live="polite" aria-atomic="true">
            <span className="sr-only">{items[selected].title}</span>
            {pad(selected+1)} / {pad(items.length)}　{items[selected].type}{profile.sample && ' · 示例'}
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
