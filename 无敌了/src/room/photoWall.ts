import * as THREE from 'three';

export const PHOTOS = [
  { src: 'https://picsum.photos/id/1015/1000/700', title: '山间溪流' },
  { src: 'https://picsum.photos/id/1025/1000/700', title: '小狗' },
  { src: 'https://picsum.photos/id/1016/1000/700', title: '峡谷风光' },
  { src: 'https://picsum.photos/id/237/1000/700', title: '黑狗' },
  { src: 'https://picsum.photos/id/1018/1000/700', title: '雪山湖泊' },
  { src: 'https://picsum.photos/id/582/1000/700', title: '马' },
];

// 沙发上面的墙：客厅南墙 z=12500mm，沙发上方挂3张，朝北
const WALLS = [
  { x: 2.4, z: 12.5 - 0.09, rotY: Math.PI },
  { x: 3.5, z: 12.5 - 0.09, rotY: Math.PI },
  { x: 4.6, z: 12.5 - 0.09, rotY: Math.PI },
];

export function createPhotoWall(): THREE.Group {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  let idx = 0;
  for (const wall of WALLS) {
    {
      const photo = PHOTOS[idx % PHOTOS.length]; idx++;
      const frame = new THREE.Group();
      const border = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.64, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.6 }),
      );
      frame.add(border);
      const tex = loader.load(photo.src);
      tex.colorSpace = THREE.SRGBColorSpace;
      const pic = new THREE.Mesh(
        new THREE.PlaneGeometry(0.78, 0.56),
        new THREE.MeshBasicMaterial({ map: tex }),
      );
      pic.position.z = 0.025;
      frame.add(pic);
      // 圣诞树式彩灯串：沿相框上沿一排小灯泡
      const colors = [0xffd185, 0xff6b6b, 0x7bd88a, 0x6bb8ff, 0xffb039];
      for (let i = 0; i < 9; i++) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 10, 10),
          new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }),
        );
        bulb.position.set(-0.4 + i * 0.1, 0.36 - Math.sin((i / 8) * Math.PI) * 0.05, 0.05);
        frame.add(bulb);
      }
      frame.position.set(wall.x, 1.62, wall.z);
      frame.rotation.y = wall.rotY;
      group.add(frame);
    }
  }
  return group;
}

/** 人物在走廊照片墙前且面朝墙时返回 true（walker 坐标单位 mm） */
export function facingPhotoWall(x: number, z: number, _dirX: number, dirZ: number): boolean {
  // 人物在客厅里、面朝沙发上面的南墙
  return x > 1200 && x < 5800 && z > 8800 && z < 11800 && dirZ > 0.55;
}

export class PhotoViewer {
  private root: HTMLDivElement;
  private img: HTMLImageElement;
  private title: HTMLDivElement;
  private status: HTMLDivElement;
  private video: HTMLVideoElement;
  private index = 0;
  private tx = 0; private ty = 0;
  private stream: MediaStream | null = null;
  private raf = 0;
  private anchorX: number | null = null;
  private lastSwitch = 0;
  open = false;

  constructor() {
    this.root = document.createElement('div');
    this.root.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;background:rgba(20,16,10,.92);color:#fff6e2;font-family:sans-serif;flex-direction:column;align-items:center;justify-content:center;gap:12px';
    this.title = document.createElement('div');
    this.title.style.cssText = 'font-size:20px;font-weight:600';
    this.img = document.createElement('img');
    this.img.style.cssText = 'max-width:82vw;max-height:68vh;border:10px solid #6b4a2b;border-radius:8px;box-shadow:0 0 60px rgba(255,209,133,.45);touch-action:none;user-select:none';
    this.img.draggable = false;
    this.status = document.createElement('div');
    this.status.style.cssText = 'font-size:14px;opacity:.9;text-align:center;max-width:86vw';
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:10px';
    const mk = (label: string, fn: () => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'padding:10px 22px;border-radius:999px;border:0;background:#ffd185;color:#272218;font-size:15px;font-weight:600;cursor:pointer';
      b.onclick = fn; bar.appendChild(b); return b;
    };
    mk('◀ 上一张', () => this.show(this.index - 1));
    mk('开启手势摄像头', () => void this.startGesture());
    mk('下一张 ▶', () => this.show(this.index + 1));
    mk('关闭', () => this.close());
    this.video = document.createElement('video');
    this.video.style.cssText = 'position:absolute;right:16px;bottom:16px;width:180px;border-radius:10px;transform:scaleX(-1);display:none';
    this.video.playsInline = true; this.video.muted = true;
    this.root.append(this.title, this.img, this.status, bar, this.video);
    document.body.appendChild(this.root);
    window.addEventListener('keydown', e => {
      if (!this.open) return;
      if (e.code === 'ArrowRight') this.show(this.index + 1);
      if (e.code === 'ArrowLeft') this.show(this.index - 1);
      if (e.code === 'Escape') this.close();
    });
  }

  private apply() { this.img.style.transform = `translate(${this.tx}px,${this.ty}px)`; }

  show(i: number) {
    this.index = (i + PHOTOS.length) % PHOTOS.length;
    this.tx = 0; this.ty = 0; this.apply();
    this.img.src = PHOTOS[this.index].src;
    this.title.textContent = `🎄 ${PHOTOS[this.index].title}（${this.index + 1}/${PHOTOS.length}）`;
  }

  openViewer() {
    this.open = true;
    this.root.style.display = 'flex';
    this.status.textContent = '手势：左右挥手切图 · 也可用按钮切图/方向键';
    this.show(0);
    document.exitPointerLock?.();
  }

  close() {
    this.open = false;
    this.root.style.display = 'none';
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.video.style.display = 'none';
    this.anchorX = null;
  }

  private async startGesture() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    } catch {
      this.status.textContent = '摄像头没打开：请点浏览器地址栏的摄像头图标允许权限，再点一次「开启手势摄像头」。鼠标和方向键也能看图。';
      return;
    }
    this.video.srcObject = this.stream;
    this.video.style.display = 'block';
    await this.video.play();
    this.status.textContent = '正在加载手势识别…';
    try {
      const load = (src: string) => new Promise<void>((res, rej) => {
        const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error(src));
        document.head.appendChild(s);
      });
      await load('https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js');
      const Hands = (window as unknown as { Hands: new (o: object) => {
        setOptions(o: object): void;
        onResults(cb: (r: { multiHandLandmarks?: { x: number; y: number }[][] }) => void): void;
        send(o: { image: HTMLVideoElement }): Promise<void>;
      } }).Hands;
      const hands = new Hands({ locateFile: (f: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}` });
      hands.setOptions({ maxNumHands: 1, modelComplexity: 0, minDetectionConfidence: 0.4, minTrackingConfidence: 0.4 });
      hands.onResults(r => this.onHand(r.multiHandLandmarks?.[0]));
      const loop = async () => {
        if (!this.open || !this.stream) return;
        await hands.send({ image: this.video });
        this.raf = requestAnimationFrame(() => void loop());
      };
      this.status.textContent = '手势已开启：左右挥手切图';
      void loop();
    } catch {
      this.status.textContent = '手势识别库加载失败（网络问题），先用切图按钮和方向键看图。';
    }
  }

  private onHand(lm?: { x: number; y: number }[]) {
    if (!lm || !this.open) { this.anchorX = null; if (this.open) this.status.textContent = '没看到手，把手举到摄像头前左右挥动切图'; return; }
    // 用手掌中心（腕+中指根平均）比指尖稳；锚点式位移判定，慢挥也能累积触发。
    const x = (lm[0].x + lm[9].x) / 2;
    const now = performance.now();
    if (this.anchorX === null) { this.anchorX = x; return; }
    const dx = x - this.anchorX;
    this.status.textContent = `手势识别中：左右挥手切图（位移 ${Math.round(Math.abs(dx) * 100)}%）`;
    if (now - this.lastSwitch > 450) {
      if (dx > 0.10) { this.show(this.index + 1); this.lastSwitch = now; this.anchorX = x; this.status.textContent = '👉 挥手：下一张'; }
      else if (dx < -0.10) { this.show(this.index - 1); this.lastSwitch = now; this.anchorX = x; this.status.textContent = '👈 挥手：上一张'; }
    }
  }
}
