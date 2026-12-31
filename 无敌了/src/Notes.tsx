import {audio} from './audio/mixer'
import {useEffect,useRef,useState} from 'react'
import {useProfile} from './profile'

export function Notes({active}:{active:boolean}){
  const {quotes,first,interval,auto,random}=useProfile()
  const [id,select]=useState(first)
  const [paused,pause]=useState(!auto)
  const [hover,hold]=useState(false)
  const [editing,setEditing]=useState(false)
  useEffect(()=>{
    const sync=()=>setEditing(document.body.matches('[data-studio]:not([data-studio=preview])'))
    const observer=new MutationObserver(sync)
    observer.observe(document.body,{attributes:true,attributeFilter:['data-studio']})
    sync()
    return ()=>observer.disconnect()
  },[])
  const [leaving,fade]=useState(false)
  const start=useRef(0),swiped=useRef(false),timer=useRef(0)
  const index=Math.max(0,quotes.findIndex(q=>q.id===id)),n=quotes.length
  const current=quotes[index]
  useEffect(()=>{pause(!auto)},[auto])
  useEffect(()=>{select(first)},[first])
  useEffect(()=>()=>clearTimeout(timer.current),[])
  function next(step:number){
    if(n<2||leaving||document.body.matches('[data-studio]:not([data-studio=preview])'))return
    const item=quotes[(index+(step||1+Math.floor(Math.random()*(n-1)))+n)%n]
    fade(true)
    timer.current=window.setTimeout(()=>{if(document.body.dataset.world==='resume')audio.ui("page");select(item.id);fade(false)},230)
  }
  useEffect(()=>{
    if(editing||!active||paused||hover||leaving||n<2)return
    const t=setTimeout(()=>next(random?0:1),Math.max(2,interval)*1000)
    return ()=>clearTimeout(t)
  },[editing,active,paused,hover,leaving,random,interval,n,index])
  if(!current)return null
  return <aside className="note" onPointerEnter={e=>{if(e.pointerType==='mouse')hold(true)}} onPointerLeave={()=>hold(false)}>
    <h2 className="display">A LITTLE NOTE.</h2>
    <div className="quotation" data-out={leaving}>
      <button data-edit="1" data-record={current.id} data-prop="text" className="verse" aria-label="切换名言" onTouchStart={e=>{start.current=e.touches[0].clientX;swiped.current=false}}
        onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>35){swiped.current=true;next(dx<0?1:-1)}}}
        onClick={e=>{if(!swiped.current||!e.detail)next(1);swiped.current=false}}>{current.text.replace(/([，？])/,'$1\n')}</button>
      <cite data-edit="1" data-record={current.id} data-prop="author">{current.author && '—— '+current.author}{current.source&&<a href={current.reference||undefined} target="_blank" rel="noreferrer">《{current.source}》</a>}</cite>
    </div>
    {n>1&&<div className="note-controls">
      <button aria-label="上一条名言" onClick={()=>next(-1)}>←</button>
      <small>{String(index+1).padStart(2,'0')} / {n}</small>
      <button aria-label="下一条名言" onClick={()=>next(1)}>→</button>
      <button aria-label="随机一条" title="随机一条" onClick={()=>next(0)}><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round"><path d="M2 5c7 0 8 10 15 10m-3-3 3 3-3 3M2 15c7 0 8-10 15-10m-3-3 3 3-3 3"/></svg></button>
      <button aria-label={paused?'自动切换':'暂停切换'} onClick={()=>pause(!paused)}>{paused?'▷':'Ⅱ'}</button>
    </div>}
  </aside>
}
