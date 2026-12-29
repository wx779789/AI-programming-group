import {active} from './scope'
let sound:AudioContext|undefined,beat=0,timer=0
export function chime(note:number){
 const ctx=sound
 if(!ctx||ctx.state!=='running')return
 const now=ctx.currentTime
 for(const [ratio,gain,length] of [[1,.058,2.3],[2.004,.02,1.2],[3.007,.007,.53]]){
  const bell=ctx.createOscillator(),amp=ctx.createGain()
  bell.frequency.value=440*2**((note-69)/12)*ratio
  amp.gain.setValueAtTime(.00001,now);amp.gain.exponentialRampToValueAtTime(gain,now+.012)
  amp.gain.exponentialRampToValueAtTime(.00001,now+length)
  bell.connect(amp);amp.connect(ctx.destination);bell.start(now);bell.stop(now+length)
 }
}
function arrange(ctx:AudioContext){
 const bus=ctx.createGain(),echo=ctx.createDelay(),send=ctx.createGain()
 bus.gain.value=.34;bus.connect(ctx.destination)
 echo.delayTime.value=.58;send.gain.value=.23;bus.connect(echo);echo.connect(send);send.connect(bus)
 const tune=[76,0,79,81,79,0,72,0,74,0,77,79,76,0,0,0,72,76,79,84,83,79,76,0,74,77,76,72,71,0,0,0,69,72,76,81,79,0,76,0,77,76,74,72,71,74,67,0,69,72,74,76,79,76,74,0,72,0,67,0,72,0,0,0]
 const root=[48,43,45,40,41,43,41,48]
 function strike(m:number,t:number,gain:number,d:number){
  const note=ctx.createOscillator(),env=ctx.createGain()
  note.frequency.value=440*2**((m-69)/12);note.connect(env);env.connect(bus)
  env.gain.setValueAtTime(.00001,t);env.gain.exponentialRampToValueAtTime(gain,t+.018);env.gain.exponentialRampToValueAtTime(.00001,t+d)
  note.start(t);note.stop(t+d)
 }
 let next=ctx.currentTime+.02
 function play(){
  next=Math.max(next,ctx.currentTime)
  while(next<ctx.currentTime+.55){
   const i=beat%64,m=tune[i]
   if(m){strike(m,next,.27,2.8);strike(m+12,next,.07,1.5);strike(m+19,next,.022,1)}
   if(i%2===0)strike(root[Math.floor(i/8)]+[0,7,12,7][(i%8)/2],next,.12,3.6)
   next+=.375;beat++
  }
 }
 play();timer=window.setInterval(play,180)
}

export function soundtrack(button:HTMLElement,show:(playing:boolean,waiting:boolean)=>void,failed:()=>void){
 let enabled=true,waiting=true
 function refresh(){
  const running=enabled&&sound?.state==='running'
  if(running&&!timer)arrange(sound!)
  waiting=enabled&&!running
  show(running,waiting)
 }
 function begin(manual=false){
  if(!enabled||!active)return
  try{
   const ctx=sound??=new AudioContext({latencyHint:'interactive'})
   ctx.onstatechange=()=>{if(ctx===sound)refresh()}
   if(ctx.state!=='running'){
    // A browser can leave this promise pending until the first trusted interaction.
    ctx.resume().then(()=>{if(ctx===sound)refresh()}).catch(()=>{
     if(ctx===sound){refresh();if(manual)failed()}
    })
   }
   refresh()
  }catch{refresh();if(manual)failed()}
 }
 function unlock(e:Event){
  if(!active||!waiting||!enabled||!e.isTrusted||button.contains(e.target as Node))return
  begin()
 }
 for(const event of ['pointerdown','keydown','touchend','click'])document.addEventListener(event,unlock,{capture:true,passive:true})
 button.onclick=()=>{
  if(enabled&&sound?.state==='running'){
   enabled=false
   const old=sound;sound=undefined;old.onstatechange=null
   clearInterval(timer);timer=0
   void old.close().catch(()=>{})
   refresh()
  }else{enabled=true;begin(true)}
 }
 window.addEventListener('pageshow',e=>{if(e.persisted)begin()})
 begin()
}


export function silence(){clearInterval(timer);timer=0;if(sound)void sound.suspend()}
