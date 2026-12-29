import {root,ui} from './scope'
import {Pause,Play,createElement} from 'lucide'
import type {Pic} from './world'
import {sat,smooth} from './score'
import {chime} from './music'
import {starlight} from './starlight'

type Card={node:HTMLDivElement,img:HTMLImageElement,hi:string}
const byId=(id:string)=>root.getElementById(id)!
const digits=(n:number)=>String(n).padStart(2,'0')
const reduce=matchMedia('(prefers-reduced-motion: reduce)')

// Keep the closing star inside the same fifteen-second edit. Even in a mixed
// album every item gets a turn, with extra time for motion and the bookends.
const outro=1020
export function timeline(items:Pic[]){
 const n=items.length
 if(!n)return []
 const clips=items.filter(p=>p.clip).length
 const extra=items.map((_,i)=>(i===0?420:0)+(i===n-1?710:0))
 const spare=15000-outro-1130-200*n
 const unit=spare/(n+2*clips)
 const plan=items.map((p,i)=>200+extra[i]+unit*(p.clip?3:1))
 let leftover=0
 for(let i=0;i<n;i++){
  if(n>=5||items[i].clip||plan[i]<=3000)continue
  leftover+=plan[i]-3000;plan[i]=3000
 }
 return plan.map((ms,i)=>items[i].clip?ms+leftover/clips:ms)
}

export function reel(send:()=>void,leave:()=>void,notify:(text:string)=>void){
 const box=byId('reel'),holder=byId('reelCards'),pause=byId('reelPause')
 const meter=byId('reelProgress'),counter=byId('reelCurrent')
 const stars=starlight(byId('wishStars') as HTMLCanvasElement)
 const cards=new Map<number,Card>()
 let list:Pic[]=[],pos=0,step=0,passed=0,clock=0,then=0,raf=0
 let state:'off'|'show'|'closing'|'greeting'='off'
 let paused=false,closing=0,unfold=0
 let times:number[]=[],elapsedBefore:number[]=[],total=0
 let film:HTMLVideoElement|undefined,filmURL=''
 let queued:{i:number,video:HTMLVideoElement,url:string}|undefined
 function dropQueue(){
  if(!queued)return
  queued.video.removeAttribute('src');queued.video.load()
  URL.revokeObjectURL(queued.url);queued=undefined
 }
 function preload(i:number){
  if(queued?.i===i)return
  dropQueue()
  const pic=list[i]
  if(!pic?.clip)return
  const video=document.createElement('video')
  video.muted=true;video.playsInline=true;video.preload='auto';video.poster=pic.url
  const url=URL.createObjectURL(pic.clip)
  video.src=url
  queued={i,video,url}
 }
 const active=()=>state==='show'||state==='closing'
 const blocked=()=>paused||document.hidden||byId('modal').hasAttribute('open')
 function clearFilm(){
  if(!film)return
  film.onerror=null;film.pause();film.removeAttribute('src');film.load();film.remove()
  URL.revokeObjectURL(filmURL)
  film=undefined;filmURL=''
 }
 function playClip(video:HTMLVideoElement){
  if(blocked()||video.ended)return
  video.play().catch(e=>{
   if(video===film&&!blocked()&&e.name!=='AbortError')failClip(video)
  })
 }
 function failClip(video:HTMLVideoElement){
  if(video!==film)return
  clearFilm()
  notify('这段视频暂时无法播放，已改用封面')
 }
 function pauseClip(){
  if(film){
   if(blocked()||state!=='show')film.pause()
   else if(film.paused)playClip(film)
  }
 }
 function toggle(){
  if(state!=='show')return
  paused=!paused
  pause.title=paused?'继续播放':'暂停'
  pause.setAttribute('aria-label',pause.title)
  pause.replaceChildren(createElement(paused?Play:Pause))
  pauseClip()
  then=performance.now()
 }
 function discard(i:number){
  const card=cards.get(i)
  if(!card)return
  if(card.hi)URL.revokeObjectURL(card.hi)
  card.img.removeAttribute('src');card.node.remove();cards.delete(i)
 }
 function clearCards(){
  clearFilm();dropQueue()
  for(const key of cards.keys())discard(key)
  list=[]
 }
 function make(i:number){
  const pic=list[i],node=document.createElement('div'),img=new Image()
  node.className='memento';node.setAttribute('aria-hidden','true')
  img.onload=()=>{if(img.naturalHeight)node.style.setProperty('--ratio',String(img.naturalWidth/img.naturalHeight))}
  img.src=pic.url;img.alt=pic.title;img.decoding='async';img.draggable=false
  if(img.complete&&img.naturalHeight)node.style.setProperty('--ratio',String(img.naturalWidth/img.naturalHeight))
  const mat=document.createElement('div')
  mat.className='reel-mat';mat.append(img);node.append(mat)
  holder.append(node)
  const card={node,img,hi:''}
  cards.set(i,card)
  return card
 }
 function prepare(){
  // Keep thumbnails at the sides and decode only the current photo and its successor.
  const low=Math.max(0,pos-1-(step===1?1:0)),high=Math.min(list.length-1,pos+1+(step===-1?1:0))
  for(const i of cards.keys())if(i<low||i>high)discard(i)
  for(let i=low;i<=high;i++){
   const c=cards.get(i)??make(i)
   const item=list[i]
   if(c.hi&&i!==pos&&i!==pos+1){
    c.img.src=item.url;URL.revokeObjectURL(c.hi);c.hi=''
   }else if(!c.hi&&item.source&&(i===pos||i===pos+1)){
    const hd=new Image(),url=URL.createObjectURL(item.source)
    c.hi=url;hd.src=url
    void hd.decode().then(()=>{
     if(cards.get(i)===c&&c.hi===url)c.img.src=url
    }).catch(()=>{})
   }
  }
 }
 const rapid=()=>list.length>=16
 const arrival=()=>reduce.matches?0:Math.min(times[pos]*.38,step===0?410:rapid()?135:330)
 function enter(i:number,direction:number){
  clearFilm()
  pos=i;step=direction;passed=0
  counter.textContent=digits(i+1)
  prepare()
  const c=cards.get(i)!,pic=list[i]
  c.node.setAttribute('aria-hidden','false')
  cards.forEach((v,k)=>{if(k!==i)v.node.setAttribute('aria-hidden','true')})
  if(pic.clip){
   preload(i)
   const v=film=queued!.video
   filmURL=queued!.url;queued=undefined
   v.setAttribute('aria-label',pic.title)
   v.onerror=()=>failClip(v)
   c.node.firstElementChild!.append(v)
   playClip(v)
  }
  preload(i+1)
  if(i===0||i===list.length-1)chime(i===0?76:84)
 }
 function advance(dir:number,carry=0){
  if(state!=='show')return
  const next=pos+dir
  if(next>=list.length){end();return}
  if(next<0)return
  enter(next,paused?0:dir)
  passed=paused?arrival():carry
  if(!carry){then=performance.now();render()}
 }
 function render(){
  const slow=reduce.matches
  const entrance=slow?1:sat(passed/arrival())
  const move=step*(1-smooth(entrance))
  const p=sat(passed/times[pos])
  const endPhase=smooth(closing/1000)
  meter.style.transform='scaleX('+((elapsedBefore[pos]+p*times[pos])/total)+')'
  const narrow=innerWidth<innerHeight*.98
  const swing=innerWidth*(narrow?.658:.461)
  const side=narrow?.52:.47
  cards.forEach(({node},i)=>{
   // At four images per second, dissolve in place instead of sweeping the
   // full frame across the screen on every cut.
   if(rapid()){
    const incoming=i===pos,outgoing=step!==0&&i===pos-step
    const mix=smooth(entrance)
    const opacity=incoming?mix:outgoing?1-smooth((entrance-.5)*2):0
    node.style.opacity=String(opacity*(1-endPhase))
    if(!opacity)return
    node.style.zIndex=incoming?'2':'1'
    const scale=slow?1:(.99+.02*(incoming?p:1))*(1-.84*endPhase)
    node.style.transform='translate(-50%,-50%) scale('+scale+')'
    return
   }
   const offset=i-pos+move,d=Math.abs(offset),u=Math.min(1,d)
   const focus=1-smooth(u)
   const arrive=step===0&&i===pos?smooth(entrance):1
   const strength=(d<=1?1-.59*smooth(d):.41*(1-smooth(d-1)))*arrive
   node.style.opacity=String(strength*(1-endPhase))
   node.style.zIndex=String(Math.round(100*focus))
   if(!strength)return
   const depth=1-(1-side)*smooth(u)
   const size=depth*(1+(slow?0:.045)*(p-.5)*focus)*(1-(slow?0:.84)*endPhase)*(.78+.22*arrive)
   const x=offset*swing*(1-endPhase)
   const y=innerHeight*(.054*u*u+.062*(1-arrive))
   const tilt=slow?0:Math.sign(offset)*smooth(u)
   node.style.transform='translate(-50%,-50%) translate3d('+x+'px,'+y+'px,0) perspective(1400px) rotateY('+(-25*tilt)+'deg) rotateZ('+(tilt*6+(slow?0:5)*(1-arrive))+'deg) scale('+size+')'
  })
 }
 function end(){
  if(state!=='show')return
  paused=false;state='closing';closing=0;passed=times[pos]
  film?.pause()
  box.classList.add('outro')
  chime(79)
 }
 function reveal(){
  state='greeting';clearCards();box.hidden=true
  ui.classList.remove('in-reel')
  ui.classList.add('in-greeting')
  unfold=0;send();chime(88)
 }
 function tick(now:number){
  if(state==='off')return
  raf=requestAnimationFrame(tick)
  const dt=Math.min(160,Math.max(0,now-then));then=now
  if(document.hidden||blocked()){
   if(film&&!film.paused)film.pause()
   return
  }
  clock+=dt
  if(state==='show'){
   passed+=dt
   if(film?.paused&&!film.ended)playClip(film)
   if(passed>=times[pos]||(film?.ended&&passed>=arrival())){
    const carry=Math.max(0,passed-times[pos])
    if(pos===list.length-1){end();closing=carry}
    else advance(1,carry)
   }
   render()
  }else if(state==='closing'){
   if(closing<375&&closing+dt>=375)chime(84)
   closing+=dt;render()
   if(closing>=outro)reveal()
  }else unfold+=dt
  stars.draw(clock,closing,unfold,state==='greeting',reduce.matches)
 }
 function stop(){
  cancelAnimationFrame(raf);state='off';paused=false
  box.hidden=true;box.classList.remove('outro')
  ui.classList.remove('in-reel','in-greeting')
  clearCards();stars.reset()
 }
 function start(album:Pic[]){
  stop()
  list=album.slice(0,50)
  times=timeline(list);total=0
  elapsedBefore=times.map(ms=>{const offset=total;total+=ms;return offset})
  state='show';clock=closing=unfold=0;then=performance.now()
  if(list.length){
   ui.classList.add('in-reel')
   box.hidden=false
   byId('reelTotal').textContent=digits(list.length)
   pause.title='暂停';pause.setAttribute('aria-label',pause.title)
   pause.replaceChildren(createElement(Pause))
   enter(0,0);render()
  }else reveal()
  raf=requestAnimationFrame(tick)
 }
 function skip(){
  if(!active())return
  paused=false;closing=outro;reveal()
 }
 document.addEventListener('visibilitychange',()=>{then=performance.now();pauseClip()})
 pause.onclick=toggle
 byId('reelSkip').onclick=skip
 byId('reelClose').onclick=leave
 return {active,start,stop,toggle,advance,skip}
}

