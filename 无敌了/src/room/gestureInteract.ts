// 点击人物进入 focus 互动页后的摄像头手势互动。
// 统一映射：1指静止 2指走路 3指跳跃 4指挥手跳舞 5指打招呼 双手张开兴奋 双手握拳起身；单手握拳不触发。灵敏度为最初版参数。
export const GESTURE_ACTIONS = ['静止', '走路', '跳跃', '挥手跳舞', '打招呼', '兴奋', '起身'] as const

type Landmark = { x: number; y: number }
type HandsLike = {
  setOptions(o: object): void
  onResults(cb: (r: { multiHandLandmarks?: Landmark[][] }) => void): void
  send(o: { image: HTMLVideoElement }): Promise<void>
  close?: () => Promise<void>
}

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
  root.style.cssText = 'position:fixed;inset:0;z-index:70;pointer-events:none;display:none;font-family:sans-serif'
  root.innerHTML = `
    <div id="gi-hints" style="position:absolute;top:16px;left:50%;transform:translateX(-50%);width:min(920px,94vw);display:flex;background:rgba(38,32,24,.72);backdrop-filter:blur(6px);color:#fff6e2;border-radius:18px;text-align:center;overflow:hidden"><div style="flex:1;padding:8px 4px;border-right:1px solid rgba(255,255,255,.18);"><div style="font-size:22px;line-height:1.2">☝️</div><div style="font-size:13px;font-weight:600;white-space:nowrap">1指静止</div></div><div style="flex:1;padding:8px 4px;border-right:1px solid rgba(255,255,255,.18);"><div style="font-size:22px;line-height:1.2">✌️</div><div style="font-size:13px;font-weight:600;white-space:nowrap">2指走路</div></div><div style="flex:1;padding:8px 4px;border-right:1px solid rgba(255,255,255,.18);"><div style="font-size:22px;line-height:1.2">🤟</div><div style="font-size:13px;font-weight:600;white-space:nowrap">3指跳跃</div></div><div style="flex:1;padding:8px 4px;border-right:1px solid rgba(255,255,255,.18);"><div style="font-size:22px;line-height:1.2">🖖</div><div style="font-size:13px;font-weight:600;white-space:nowrap">4指挥手跳舞</div></div><div style="flex:1;padding:8px 4px;border-right:1px solid rgba(255,255,255,.18);"><div style="font-size:22px;line-height:1.2">🖐</div><div style="font-size:13px;font-weight:600;white-space:nowrap">5指打招呼</div></div><div style="flex:1;padding:8px 4px;border-right:1px solid rgba(255,255,255,.18);"><div style="font-size:22px;line-height:1.2">🙌</div><div style="font-size:13px;font-weight:600;white-space:nowrap">双手张开兴奋</div></div><div style="flex:1;padding:8px 4px;"><div style="font-size:22px;line-height:1.2">✊✊</div><div style="font-size:13px;font-weight:600;white-space:nowrap">双手握拳起身</div></div></div>
    <div id="gi-status" style="position:absolute;top:96px;left:50%;transform:translateX(-50%);max-width:90vw;color:#fff6e2;background:rgba(32,26,18,.55);padding:6px 14px;border-radius:999px;font-size:14px;text-align:center">摆手指，人物做对应动作</div>
    <button id="gi-start" style="position:absolute;left:50%;bottom:5%;transform:translateX(-50%);pointer-events:auto;padding:14px 34px;border:0;border-radius:999px;background:linear-gradient(90deg,#ff9a1f,#ff6a2a);color:#fff;font-size:18px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35)">📷 点击开始镜头互动</button>
    <div id="gi-actions" style="position:absolute;left:50%;bottom:13%;transform:translateX(-50%);display:none;gap:8px;pointer-events:auto;flex-wrap:wrap;justify-content:center;max-width:94vw"></div>
    <div id="gi-preview" style="position:absolute;right:16px;bottom:16px;width:210px;display:none;border-radius:14px;overflow:hidden;border:2px solid rgba(255,209,133,.7);background:#000">
      <video id="gi-video" playsinline muted style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block;transform:scaleX(-1)"></video>
      <div style="position:absolute;left:0;right:0;bottom:0;padding:4px 10px;background:rgba(0,0,0,.55);color:#fff;font-size:12px">● 实时画面 · 摄像头预览</div>
    </div>`
  document.body.append(root)
  const startBtn = root.querySelector<HTMLButtonElement>('#gi-start')!
  const status = root.querySelector<HTMLDivElement>('#gi-status')!
  const actionsBar = root.querySelector<HTMLDivElement>('#gi-actions')!
  const video = root.querySelector<HTMLVideoElement>('#gi-video')!
  const preview = root.querySelector<HTMLDivElement>('#gi-preview')!
  for (const name of GESTURE_ACTIONS) {
    const b = document.createElement('button')
    b.textContent = name
    b.style.cssText = 'padding:8px 16px;border:0;border-radius:999px;background:rgba(40,34,25,.88);color:#fff6e2;font-size:14px;font-weight:600;cursor:pointer'
    b.onclick = () => { status.textContent = `动作：${name}`; onAction(name) }
    actionsBar.append(b)
  }

  let stream: MediaStream | null = null
  let hands: HandsLike | null = null
  let raf = 0
  let running = false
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

  async function start() {
    if (running) return
    startBtn.disabled = true
    status.textContent = '正在请求摄像头，请点浏览器弹窗里的「允许」…'
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } })
    } catch {
      status.textContent = '摄像头没打开：请允许浏览器摄像头权限后再点一次，或直接点下方动作按钮。'
      actionsBar.style.display = 'flex'
      startBtn.disabled = false
      return
    }
    video.srcObject = stream
    preview.style.display = 'block'
    await video.play().catch(() => {})
    status.textContent = '正在加载手势识别…'
    try {
      if (!(window as unknown as { Hands?: unknown }).Hands) {
        await new Promise<void>((res, rej) => {
          const s = document.createElement('script')
          s.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js'
          s.onload = () => res(); s.onerror = () => rej(new Error('hands.js'))
          document.head.append(s)
        })
      }
      const Hands = (window as unknown as { Hands: new (o: object) => HandsLike }).Hands
      hands = new Hands({ locateFile: (f: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}` })
      hands.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 })
      hands.onResults(onResults)
    } catch {
      status.textContent = '手势识别库加载失败（网络问题），先点下方动作按钮互动。'
      actionsBar.style.display = 'flex'
      startBtn.disabled = false
      return
    }
    running = true
    startBtn.style.display = 'none'
    actionsBar.style.display = 'flex'
    status.textContent = '✅ 摄像头已开启：摆手指，人物做对应动作'
    const loop = async () => {
      if (!running || !hands) return
      try { await hands.send({ image: video }) } catch { /* 单帧失败忽略 */ }
      raf = requestAnimationFrame(() => void loop())
    }
    void loop()
  }

  function stop() {
    running = false
    cancelAnimationFrame(raf)
    stream?.getTracks().forEach(t => t.stop())
    stream = null
    video.srcObject = null
    preview.style.display = 'none'
    void hands?.close?.().catch(() => {})
    hands = null
    candidate = ''; stable = 0
    startBtn.style.display = ''
    startBtn.disabled = false
    actionsBar.style.display = 'none'
    status.textContent = '摆手指，人物做对应动作'
  }

  startBtn.onclick = () => void start()

  return {
    setVisible(on: boolean) {
      root.style.display = on ? 'block' : 'none'
      if (!on) stop()
    },
    stop,
    dispose() { stop(); root.remove() },
  }
}
