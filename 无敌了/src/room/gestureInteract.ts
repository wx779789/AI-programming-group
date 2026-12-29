import {createElement,Hand,Footprints,PersonStanding,PartyPopper,ChevronUp,Camera,Music2,Armchair,Rabbit,Smile,ArrowUpFromLine,ArrowLeft,BookOpen} from 'lucide'
// 点击人物进入 focus 互动页后的摄像头手势互动。
// 统一映射：1指静止 2指走路 3指跳跃 4指挥手跳舞 5指打招呼 双手张开兴奋 双手握拳起身；单手握拳不触发。灵敏度为最初版参数。
export const GESTURE_ACTIONS = ['静止', '走路', '跳跃', '挥手跳舞', '打招呼', '兴奋', '起身'] as const

type Landmark = { x: number; y: number }
function countFingers(lm: Landmark[]): number {
  // 距离法数手指：指尖离手腕明显比指节远才算伸直，手倾斜/旋转也不串数。
  const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y)
  let n = 0
  for (const [tip, pip] of [[8, 6], [12, 10], [16, 14], [20, 18]] as const) {
    if (dist(lm[tip], lm[0]) > dist(lm[pip], lm[0]) * 1.08) n++
  }
  // 拇指：指尖离小指根明显比拇指节远才算伸出，避免握拳误数
  if (dist(lm[4], lm[17]) > dist(lm[3], lm[17]) * 1.03) n++
  return n
}

export function installGestureInteract(onAction: (clip: string) => void) {
  const root = document.createElement('div')
  root.id = 'gesture-interact'
  root.hidden=true
  root.innerHTML=`<div id="gi-status" role="status"></div><div id="gi-preview" hidden><video playsinline muted></video><small>1 静止 · 2 走路 · 3 跳跃 · 4 跳舞 · 5 挥手<br>双手张开庆祝 · 双拳起身</small></div><div id="gi-more"></div><div id="gi-actions"></div>`
  document.body.append(root)
  const back=document.getElementById('backHome')!
  back.setAttribute('aria-label','返回小屋');back.replaceChildren(createElement(ArrowLeft))
  const status=root.querySelector<HTMLElement>('#gi-status')!
  const preview=root.querySelector<HTMLElement>('#gi-preview')!
  const video=root.querySelector('video')!
  const bar=root.querySelector<HTMLElement>('#gi-actions')!
  const panel=root.querySelector<HTMLElement>('#gi-more')!
  const icons={打招呼:Hand,跳跃:ArrowUpFromLine,挥手跳舞:Music2,兴奋:PartyPopper,静止:Smile,走路:Footprints,跑步:Rabbit,坐下:Armchair,个人履历:BookOpen,起身:PersonStanding,更多:ChevronUp,镜头互动:Camera}
  for(const [name,icon] of Object.entries(icons)){
   const button=document.createElement('button')
   button.setAttribute('aria-label',name);button.dataset.clip=name
   button.append(createElement(icon))
   const secondary=['静止','走路','跑步','坐下','起身','个人履历'].includes(name)
   ;(secondary?panel:bar).append(button)
   if(secondary)button.append(name)
   button.onclick=()=>{
    if(name==='更多'){root.classList.toggle('expanded');button.setAttribute('aria-expanded',String(root.classList.contains('expanded')));return}
    root.classList.remove('expanded')
    if(name==='个人履历'){document.getElementById('toResume')?.click();return}
    if(name==='镜头互动'){if(stream||requesting)stop();else void start();return}
    status.textContent='';onAction(name)
   }
  }
  let live=0,requesting=false
  let stream:MediaStream|undefined,engine:Awaited<ReturnType<typeof import('../noel/gesture-model').recognizer>>|undefined
  let raf=0
  let candidate = ''
  let stable = 0
  let lastFireAt = 0
  let lastClip = ''

  function fire(clip: string) {
    const now = performance.now()
    if (clip === lastClip && now - lastFireAt < 900) return
    lastClip = clip; lastFireAt = now
    status.textContent = `识别到手势：${clip}`
    onAction(clip)
  }

  function onResults(r: { multiHandLandmarks?: Landmark[][] }) {
    const handsLm = r.multiHandLandmarks ?? []
    if (!handsLm.length) { candidate = ''; stable = 0; lastClip = ''; status.textContent = '没看到手，把手举到摄像头前摆手指'; return }
    const counts = handsLm.map(countFingers)
    let clip = ''
    if (counts.length >= 2) {
      if (counts.every(c => c === 5)) clip = '兴奋'
      else if (counts.every(c => c === 0)) clip = '起身'
      else {
        // 另一只手只是入镜休息/半握时，按伸指多的手判定，避免 5 指打招呼被双手逻辑吞掉；
        // 一手 5 指、另一手已伸 3-4 指时多半在准备双手张开，先等双手凑齐，不误触发打招呼。
        const hi = Math.max(...counts), lo = Math.min(...counts)
        if (hi >= 1 && hi <= 5 && !(hi === 5 && lo >= 3)) clip = GESTURE_ACTIONS[hi - 1]
      }
    } else {
      const c = counts[0]
      if (c >= 1 && c <= 5) clip = GESTURE_ACTIONS[c - 1]
      // 单手握拳（0指）不触发，避免误触
    }
    status.textContent = `识别中：${counts.map(c => c + '指').join(' + ')}${clip ? ' → ' + clip : ''}`
    if (!clip) { candidate = ''; stable = 0; return }
    if (clip === candidate) stable++
    else { candidate = clip; stable = 1 }
    if (stable >= 3) fire(clip) // 最初版：3帧防抖后触发，冷却900ms
  }


  function stop(){
   live++;cancelAnimationFrame(raf);requesting=false
   stream?.getTracks().forEach(t=>t.stop());stream=undefined
   engine?.close();engine=undefined;video.srcObject=null
   preview.hidden=true;status.textContent='';candidate='';stable=0
  }
  async function start(){
   requesting=true;const id=++live
   status.textContent='正在连接镜头…'
   try{
    const media=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480,facingMode:'user'}})
    if(id!==live){media.getTracks().forEach(t=>t.stop());return}
    stream=media;video.srcObject=media;preview.hidden=false;await video.play()
    const {recognizer}=await import('../noel/gesture-model')
    const url=(file:string)=>new URL('./noel/vision/'+file,location.href).href
    const model=await recognizer({loader:url('vision_wasm_internal.js'),wasm:url('vision_wasm_internal.wasm'),task:url('gesture_recognizer.task')})
    if(id!==live){model.close();return}
    engine=model
    let prev=0
    const tick=(now:number)=>{
     if(id!==live)return
     if(video.readyState>=2&&now-prev>95){
      prev=now;onResults({multiHandLandmarks:model.recognizeForVideo(video,now).landmarks})
     }
     raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
   }catch{if(id===live){stop();status.textContent='镜头不可用，可直接点击下方动作'}}
  }
  return {setVisible(on:boolean){root.hidden=!on;if(!on){stop();root.classList.remove('expanded')}},stop,dispose(){stop();root.remove()}}
}
