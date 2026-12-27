import type { FolderMode } from '../Folder'
import type { BiographyProgress } from '../biography'
import { useEffect, useRef, useState } from 'react'
import { demos,type PoseId,type View } from './poses'
import type { mountStage } from './stage'
import type { LookNotice } from './gaze'
import './character.css'

export function Character({ pose, slot, paused=false, view='page', onLook, biography, folder='closed' }: { folder?:FolderMode;pose:PoseId;slot:number;paused?:boolean;view?:View;onLook?:LookNotice;biography?:BiographyProgress }){
  const canvas=useRef<HTMLCanvasElement>(null)
  const stage=useRef<ReturnType<typeof mountStage> | null>(null)
  const config=useRef({pose,slot,paused,view})
  const folderState=useRef(folder)
  useEffect(()=>{
    folderState.current=folder
    stage.current?.setFolder(folder)
  },[folder])
  const [mode,setMode]=useState('loading')
  useEffect(()=>{
    config.current={pose,slot,paused,view}
    stage.current?.select(pose,slot,view)
    stage.current?.pause(paused)
  },[pose,slot,paused,view])
  useEffect(()=>{
    let released=false
    const loading=new AbortController()
    const surface=canvas.current!
    const fallback=()=>{
      loading.abort()
      stage.current?.destroy()
      stage.current=null
      if (!released) setMode('fallback')
    }
    surface.addEventListener('webglcontextlost',fallback)
    import('./stage').then(async ({mountStage,prepareStage})=>{
      if(released)return
      const prepared=await prepareStage(surface,loading.signal)
      if(loading.signal.aborted)return
      const {pose,slot,paused,view}=config.current
      const slots=Array.from(document.querySelectorAll<HTMLElement>('[data-actor-slot]'))
      stage.current=mountStage(surface,slots,pose,slot,view,prepared,onLook,biography)
      stage.current.setFolder(folderState.current)
      stage.current.pause(paused)
      setMode('ready')
    }).catch(error=>{console.error(error);fallback()})
    return ()=>{
      released=true
      surface.removeEventListener('webglcontextlost',fallback)
      fallback()
    }
  },[onLook, biography])
  return <div className="actor-stage" data-mode={mode} ><canvas ref={canvas}/>{mode==="fallback"&&<button style={{pointerEvents:"auto"}} onClick={()=>location.reload()}>人物加载失败，点击重试</button>}</div>
}

export function PosePreview({ initial }: {initial:string}){
  const [index,setIndex]=useState(Math.max(0,demos.findIndex(([name])=>name===initial)))
  const [side,setSide]=useState(initial==='seated' && new URLSearchParams(location.search).has('side'))
  const [cycling,cycle]=useState(false)
  const [paused,pause]=useState(false)
  const [pose,label]=demos[index]
  useEffect(()=>{
    if(!cycling || paused)return
    const interval=window.setInterval(()=>setIndex(i=>(i+1)%demos.length),2700)
    return ()=>clearInterval(interval)
  },[cycling,paused])
  function choose(i:number){
    cycle(false)
    setSide(false)
    setIndex((i+demos.length)%demos.length)
  }
  function togglePlay(){
    if(!cycling){ pause(false); setSide(false) }
    cycle(!cycling)
  }
  return <main className="studio" onKeyDown={e=>{
    if(e.key==='ArrowRight')choose(index+1)
    if(e.key==='ArrowLeft')choose(index-1)
  }}>
    <Character pose={pose} slot={0} paused={paused} view={side?'side':'studio'}/>
    <div data-actor-slot className="studio-window" />
    <header className="studio-title">
      <a href="./index.html" className="brand">HELLO.</a>
      {pose==='seated' && <button className="pill" aria-pressed={side} onClick={()=>{
        cycle(false)
        setSide(!side)
      }}>{side?'回到正面':'侧面看打字'}</button>}
      <a href="./index.html" className="pill">返回简历 ↗</a>
    </header>
    <div className="studio-panel">
      <span className="micro">POSE STUDY　/　0{index+1} · 08</span>
      <h1>{label}</h1>
      <div className="pose-buttons">
        {demos.map(([id,title],i)=><button type="button" key={id} aria-pressed={index===i} onClick={()=>choose(i)}>{title}</button>)}
      </div>
      <div className="player">
        <button onClick={togglePlay}>{cycling?'停止轮播':'连续演示'}</button>
        <button onClick={()=>pause(!paused)}>{paused?'继续动作':'暂停动作'}</button>
      </div>
    </div>
    <p className="notice">当前浏览器无法显示 3D，请启用 WebGL 2 后重新打开。</p>
  </main>
}
