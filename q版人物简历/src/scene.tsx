import { useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { Character } from './character/Character'
import { Figure, Arrow } from './art'
import { resumeLink } from './entry'
import './style.css'

const desktop=innerWidth>760
const initialId=desktop ? 'f2516649' : 'demo'
const here = new URL(location.href)
const params = here.searchParams
function MockEntry() {
  const [scene, setScene] = useState(params.get('scene') || 'room-01')
  const [avatar, setAvatar] = useState(params.get('avatarId') || initialId)
  const [zoom, setZoom] = useState(Number(params.get('zoom')) || 100)
  const state = { avatarId: avatar.trim() || initialId, scene: scene.trim() || 'room-01' }
  const source = new URL(here)
  source.search = new URLSearchParams({ ...state, zoom: String(zoom) }).toString()
  return <>
    {desktop && <Character pose="front" slot={0}/>}
    <main className="demo chapter">
      <div className="demo-image" style={desktop
        ? {'--zoom':zoom/100} as CSSProperties
        : {transform:'scale('+zoom/100+')'}}>
        <Figure pose="face"/>
      </div>
      <form onSubmit={event => {
        event.preventDefault()
        history.replaceState(null, '', source)
        location.assign(resumeLink(here, source, state))
      }}>
        <span className="micro">SCENE / 模拟入口</span>
        <h1>人物互动</h1>
        <label>来源场景<input value={scene} onChange={e => setScene(e.target.value)} maxLength={80}/></label>
        <label>角色编号<input value={avatar} onChange={e => setAvatar(e.target.value)} maxLength={80}/></label>
        <label>镜头距离 {zoom}%<input type="range" min="80" max="120" value={zoom} onChange={e => setZoom(Number(e.target.value))}/></label>
        <button className="pill" type="submit">个人简历 <Arrow/></button>
      </form>
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<MockEntry/>)
