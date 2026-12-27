// 手势人物互动：1指待机 2走路 3跳跃 4挥手跳舞 5打招呼 双手张开兴奋 双手握拳起身
const NAMES = ['待机', '走路', '跳跃', '挥手跳舞', '打招呼'];
const HINTS = '<b style="font-size:16px">🖐 手势互动</b><br>人物全身在画面中心，对着摄像头做手势：<br>☝️ 1指 → 待机<br>✌️ 2指 → 走路<br>🤟 3指 → 跳跃<br>🖖 4指 → 挥手跳舞<br>🖐 5指 → 打招呼<br>🙌 双手张开 → 兴奋<br>✊✊ 双手握拳 → 起身';
export function installGestureInteract() {
  if (document.getElementById('qban-gesture-btn')) return;
  const btn = document.createElement('button');
  btn.id = 'qban-gesture-btn';
  btn.textContent = '🖐 开启人物互动';
  btn.style.cssText = 'display:block;width:calc(100% - 16px);margin:6px 8px;padding:10px 14px;text-align:left;border-radius:999px;border:0;background:#ffd185;color:#272218;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 4px 24px rgba(0,0,0,.35)';
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;right:18px;top:50%;transform:translateY(-50%);z-index:56;display:none;background:rgba(20,16,10,.9);color:#fff6e2;border-radius:16px;padding:16px;font-family:sans-serif;font-size:14px;width:280px;box-shadow:0 8px 32px rgba(0,0,0,.4)';
  const status = document.createElement('div');
  status.innerHTML = HINTS;
  const video = document.createElement('video');
  video.style.cssText = 'width:248px;border-radius:10px;transform:scaleX(-1);margin-top:8px';
  video.playsInline = true; video.muted = true;
  const actionBtns = document.createElement('div');
  actionBtns.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
  for (const name of [...NAMES, '兴奋', '起身']) {
    const b = document.createElement('button');
    b.textContent = name;
    b.style.cssText = 'padding:6px 12px;border-radius:999px;border:0;background:#fff6e2;color:#272218;cursor:pointer;font-weight:600';
    b.onclick = () => fire(name);
    actionBtns.appendChild(b);
  }
  panel.append(status, video, actionBtns);
  document.body.append(panel);
  const placeBtn = () => {
    const third = document.querySelector('[data-action="mode-follow"]');
    if (third?.parentElement && btn.parentElement !== third.parentElement) third.after(btn);
    else if (!btn.parentElement) document.body.appendChild(btn);
  };
  placeBtn();
  setInterval(placeBtn, 1500);
  let stream: MediaStream | null = null;
  let raf = 0;
  let lastFire = 0;
  let stable = '';
  let stableCount = 0;
  function fire(name: string) {
    const now = performance.now();
    if (now - lastFire < 900) return;
    lastFire = now;
    status.innerHTML = HINTS + '<br><b>当前动作：' + name + '</b>';
    window.dispatchEvent(new CustomEvent('qban-gesture-action', { detail: name }));
  }
  function fingers(lm: { x: number; y: number }[]): number {
    let n = 0;
    for (const [tip, pip] of [[8, 6], [12, 10], [16, 14], [20, 18]] as const) if (lm[tip].y < lm[pip].y) n++;
    if (Math.abs(lm[4].x - lm[17].x) > Math.abs(lm[3].x - lm[17].x)) n++;
    return n;
  }
  btn.onclick = async () => {
    if (stream) {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach(t => t.stop());
      stream = null;
      panel.style.display = 'none';
      btn.textContent = '🖐 开启人物互动';
      window.dispatchEvent(new CustomEvent('qban-gesture-focus', { detail: false }));
      return;
    }
    panel.style.display = 'block';
    btn.textContent = '关闭人物互动';
    document.exitPointerLock?.();
    window.dispatchEvent(new CustomEvent('qban-gesture-focus', { detail: true }));
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    } catch {
      status.innerHTML = HINTS + '<br><b>摄像头没打开，请允许浏览器摄像头权限后再点一次。也可以直接点下面动作按钮。</b>';
      return;
    }
    video.srcObject = stream;
    await video.play();
    status.innerHTML = HINTS + '<br>正在加载手势识别…';
    try {
      await new Promise<void>((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js';
        s.onload = () => res(); s.onerror = () => rej(new Error('cdn'));
        document.head.appendChild(s);
      });
      const Hands = (window as unknown as { Hands: new (o: object) => {
        setOptions(o: object): void;
        onResults(cb: (r: { multiHandLandmarks?: { x: number; y: number }[][] }) => void): void;
        send(o: { image: HTMLVideoElement }): Promise<void>;
      } }).Hands;
      const hands = new Hands({ locateFile: (f: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}` });
      hands.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
      hands.onResults(r => {
        const handsLm = r.multiHandLandmarks ?? [];
        if (!handsLm.length) { stable = ''; stableCount = 0; return; }
        const counts = handsLm.map(fingers);
        let name = '';
        if (counts.length >= 2 && counts.every(c => c >= 5)) name = '兴奋';
        else if (counts.length >= 2 && counts.every(c => c === 0)) name = '起身';
        else if (counts.length === 1 && counts[0] >= 1 && counts[0] <= 5) name = NAMES[counts[0] - 1];
        if (!name) return;
        if (name === stable) stableCount++; else { stable = name; stableCount = 1; }
        if (stableCount >= 3) fire(name);
      });
      const loop = async () => {
        if (!stream) return;
        await hands.send({ image: video });
        raf = requestAnimationFrame(() => void loop());
      };
      status.innerHTML = HINTS + '<br><b>✅ 摄像头已开启</b>';
      void loop();
    } catch {
      status.innerHTML = HINTS + '<br><b>手势识别库加载失败，先点下面动作按钮互动。</b>';
    }
  };
}
