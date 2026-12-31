export const defaults = { master: 70, music: 25, ambient: 35, action: 55, ui: 20, voice: 30, video: 80 }
export type Bus = keyof typeof defaults
export type Scene = 'home' | 'field' | 'studio' | 'story' | 'winter'
type Track = { media: HTMLAudioElement; g: GainNode; id: string }
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const key = () =>
  'world.sound.1.' + (document.body.dataset.viewer ? 'user:' + document.body.dataset.viewer : 'guest')
const bank: Record<string, string> = {}
for (const [folder, names] of Object.entries({
  furniture:
    'chair cushion rise cloth door close hinge drawer latch fridge keyboard laptop switch water pickup book',
  eating: 'dish spoon scoop chew swallow can pop fizz sip set slosh',
  character: 'clap sleeve stretch punch breath gasp happy skid jump land',
  weather: 'thunder drip',
  transitions: 'drop up floor air',
  ui: 'tap page slide success shutter expand',
  christmas: 'bell sparkle',
}))
  for (const id of names.split(' ')) bank[id] = folder + '/' + id
const surfaces = ['wood', 'rug', 'grass', 'stone', 'stair', 'wet']
for (const s of surfaces) for (let i = 0; i < 5; i++) bank[s + i] = 'footsteps/' + s + i
const file = (name: string) => '/audio/' + name + '.mp3'
class AudioManager {
  prefs = { ...defaults, mute: false }
  private account = ''
  private ctx?: AudioContext
  private buses = {} as Record<Bus, GainNode>
  private master?: GainNode
  private music?: GainNode
  private weather?: BiquadFilterNode
  private rainPan?: StereoPannerNode
  private videoPan?: StereoPannerNode
  private videoGain?: GainNode
  private delay?: GainNode
  private loops = new Map<string, GainNode>()
  private samples = new Map<string, AudioBuffer>()
  private pending = new Map<string, Promise<AudioBuffer>>()
  private playing = new Set<AudioBufferSourceNode>()
  private last = new Map<string, number>()
  private tracks: Track[] = []
  private indices = new Map<Scene, number>()
  private current?: Track
  private switching = false
  private scene: Scene = 'home'
  private paused = false
  private duck = false
  private sleep = false
  private treeMusic = true
  private listener = { x: 0, z: 0, rx: 1, rz: 0 }
  private timers = new Set<number>()
  private clips = new Set<HTMLVideoElement>()
  clip(v: HTMLVideoElement, on: boolean) {
    if (on && this.ctx) {
      if (!this.bound.has(v)) {
        const node = this.ctx.createMediaElementSource(v)
        this.bound.set(v, node)
        node.connect(this.buses.video)
      }
      this.clips.add(v)
    } else this.clips.delete(v)
    this.ducking()
  }
  private video?: HTMLVideoElement
  private bound = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>()
  constructor() {
    this.reload()
    new MutationObserver(() => this.reload()).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-viewer'],
    })
    for (const e of ['pointerdown', 'keydown', 'click', 'touchend'])
      window.addEventListener(
        e,
        (event) => {
          if (event.target instanceof Element && event.target.closest('[data-sound-toggle]')) return
          if (event.isTrusted && this.ctx?.state !== 'running' && !document.hidden) this.unlock()
        },
        { capture: true, passive: true },
      )
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          e.code !== 'KeyM' ||
          e.repeat ||
          e.altKey ||
          e.metaKey ||
          e.ctrlKey ||
          (document.body.dataset.tv && document.body.dataset.tv !== 'ready') ||
          (e.target instanceof Element &&
            e.target.closest('input:not([type=range]),textarea,select,[contenteditable]'))
        )
          return
        e.preventDefault()
        e.stopImmediatePropagation()
        this.save({ mute: !this.prefs.mute })
      },
      true,
    )
    document.addEventListener('visibilitychange', () => this.visibility(document.hidden))
    window.addEventListener('pagehide', () => this.visibility(true))
    window.addEventListener('pageshow', () => this.visibility(false))
  }
  private visibility(hidden: boolean) {
    this.paused = hidden
    const c = this.ctx
    if (!c) return
    if (hidden) {
      this.tracks.forEach((x) => x.media.pause())
      this.clips.forEach((x) => x.pause())
      this.master!.gain.cancelScheduledValues(c.currentTime)
      this.master!.gain.value = 0
      this.clear()
      void c.suspend()
    } else this.unlock()
  }
  private reload() {
    if (this.account === key()) return
    this.account = key()
    this.clear()
    this.treeMusic = true
    this.clips.forEach((v) => v.pause())
    this.clips.clear()
    this.ducking()
    this.prefs = { ...defaults, mute: false }
    try {
      const data = JSON.parse(localStorage.getItem(this.account) || '{}')
      for (const b of Object.keys(defaults) as Bus[])
        if (Number.isFinite(data[b])) this.prefs[b] = 100 * clamp(data[b] / 100)
      this.prefs.mute = data.mute === true
    } catch {}
    this.apply()
  }
  save(p: Partial<typeof this.prefs>) {
    Object.assign(this.prefs, p)
    try {
      localStorage.setItem(this.account, JSON.stringify(this.prefs))
    } catch {}
    this.apply()
  }
  private apply() {
    if (this.ctx)
      for (const b of Object.keys(defaults) as Bus[])
        this.smooth(this.buses[b].gain, b === 'master' && this.prefs.mute ? 0 : this.prefs[b] / 100, 0.026)
    window.dispatchEvent(new Event('world-sound'))
  }
  private smooth(param: AudioParam, value: number, t = 0.18) {
    param.setTargetAtTime(value, this.ctx!.currentTime, t)
  }
  get running() {
    return this.ctx?.state === 'running'
  }
  enable() {
    this.unlock()
    this.save({ mute: false })
  }
  private unlock() {
    if (!window.AudioContext) return
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
      c.onstatechange = () => window.dispatchEvent(new Event('world-sound'))
      const limiter = c.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.ratio.value = 6
      limiter.knee.value = 9
      limiter.connect(c.destination)
      this.master = this.buses.master = c.createGain()
      this.master.connect(limiter)
      for (const b of Object.keys(defaults) as Bus[])
        if (b !== 'master') {
          const bus = (this.buses[b] = c.createGain())
          bus.connect(this.master)
        }
      this.delay = c.createGain()
      const echo = c.createDelay()
      echo.delayTime.value = 0.045
      this.delay.gain.value = 0.07
      this.buses.action.connect(echo).connect(this.delay).connect(this.master)
      this.music = c.createGain()
      this.music.connect(this.buses.music)
      this.weather = c.createBiquadFilter()
      this.weather.frequency.value = 950
      this.rainPan = c.createStereoPanner()
      this.weather.connect(this.rainPan).connect(this.buses.ambient)
      this.videoGain = c.createGain()
      this.videoPan = c.createStereoPanner()
      this.videoPan.connect(this.videoGain).connect(this.buses.video)
      this.apply()
      this.ducking()
      for (const name of ['wind', 'night', 'rain', 'room', 'leaves']) {
        const g = c.createGain()
        g.gain.value = 0
        this.loops.set(name, g)
        g.connect(name === 'room' ? this.buses.ambient : this.weather)
        this.load('ambience/' + name)
          .then((b) => {
            const src = c.createBufferSource()
            src.buffer = b
            src.loop = true
            src.connect(g)
            src.start()
          })
          .catch(() => {})
      }
      const queue = Object.values(bank)
      const preload = async () => {
        while (queue.length) await this.load(queue.pop()!).catch(() => {})
      }
      for (let i = 0; i < 3; i++) void preload()
      window.setInterval(() => this.rotate(), 300)
    }
    void this.ctx
      .resume()
      .then(() => {
        if (!this.paused) {
          this.apply()
          this.rotate()
        }
      })
      .catch(() => {})
    this.rotate()
  }
  private load(path: string) {
    if (this.samples.has(path)) return Promise.resolve(this.samples.get(path)!)
    if (!this.pending.has(path))
      this.pending.set(
        path,
        fetch(file(path))
          .then((r) => r.arrayBuffer())
          .then((data) => this.ctx!.decodeAudioData(data))
          .then((b) => {
            this.samples.set(path, b)
            return b
          })
          .finally(() => this.pending.delete(path)),
      )
    return this.pending.get(path)!
  }
  private rotate() {
    if (this.paused || this.switching || !this.music) return
    const old = this.current,
      scene = this.scene
    if (old?.id.startsWith(scene) && old.media.duration - old.media.currentTime > 2.25) {
      if (old.media.paused) void old.media.play().catch(() => {})
      return
    }
    if (old?.id.startsWith(scene) && !old.media.duration && !old.media.error) return
    const c = this.ctx!,
      i = this.indices.get(scene) ?? 0,
      id = scene + i
    let next = this.tracks.find((t) => t !== old)
    if (!next) {
      const media = new Audio(),
        g = c.createGain()
      c.createMediaElementSource(media).connect(g).connect(this.music)
      next = { media, g, id: '' }
      this.tracks.push(next)
    }
    const track = next
    this.switching = true
    track.id = id
    track.media.src = file('bgm/' + id)
    track.g.gain.value = 0
    void track.media
      .play()
      .then(() => {
        if (this.paused || scene !== this.scene) {
          track.media.pause()
          this.switching = false
          return
        }
        this.current = track
        this.indices.set(scene, 1 - i)
        const now = c.currentTime
        track.g.gain.cancelScheduledValues(now)
        old?.g.gain.cancelScheduledValues(now)
        track.g.gain.setValueAtTime(0, now).linearRampToValueAtTime(1, now + 2)
        if (old) old.g.gain.setValueAtTime(1, now).linearRampToValueAtTime(0, now + 2)
        setTimeout(() => {
          old?.media.pause()
          this.switching = false
        }, 2050)
      })
      .catch(() => {
        setTimeout(() => {
          this.switching = false
        }, 1800)
      })
  }
  setScene(scene: Scene) {
    if (scene === this.scene) return
    this.scene = scene
    this.timers.forEach((t) => clearTimeout(t))
    this.timers.clear()
    this.ducking()
    this.rotate()
  }
  private ducking() {
    if (!this.music) return
    this.smooth(
      this.music.gain,
      this.duck || this.clips.size > 0 || (this.scene === 'winter' && !this.treeMusic)
        ? 0
        : this.sleep
          ? 0.26
          : 1,
      0.34,
    )
  }
  tree(enabled: boolean) {
    this.treeMusic = enabled
    this.ducking()
  }
  sleepMode(on: boolean) {
    if (on !== this.sleep) {
      this.sleep = on
      this.ducking()
    }
  }
  television(v?: HTMLVideoElement) {
    this.video = v
    this.duck = !!v
    this.ducking()
    if (v && this.ctx) {
      let src = this.bound.get(v)
      if (!src) {
        src = this.ctx.createMediaElementSource(v)
        this.bound.set(v, src)
        src.connect(this.videoPan!)
      }
    }
  }
  tvAt(x: number, z: number) {
    if (!this.video || !this.videoGain) return
    const { pan, d } = this.relative(x, z)
    this.smooth(this.videoPan!.pan, pan, 0.08)
    this.smooth(this.videoGain.gain, Math.min(1, 2.3 / Math.max(0.1, d)), 0.09)
  }
  listen(x: number, z: number, rx: number, rz: number) {
    this.listener = { x, z, rx, rz }
  }
  private relative(x: number, z: number) {
    const l = this.listener,
      dx = x - l.x,
      dz = z - l.z,
      d = Math.hypot(dx, dz)
    return { pan: ((dx * l.rx + dz * l.rz) / Math.max(1, d)) * 0.83, d }
  }
  environment(
    outside: boolean,
    rain: number,
    night: boolean,
    opening: number,
    windowX: number,
    windowZ: number,
    active: boolean,
  ) {
    if (!this.weather) return
    const open = outside ? 1 : clamp(opening),
      level = active ? (this.duck ? 0.14 : 1) : 0
    const volume = {
      rain,
      wind: (night ? 0.13 : 0.26) * (1 - rain),
      leaves: night ? 0 : 0.085 * (1 - rain),
      night: night ? 0.35 * (1 - rain) : 0,
      room: outside ? 0 : 0.13,
    }
    this.smooth(this.weather.frequency, 750 + 14000 * open, 0.32)
    this.smooth(this.rainPan!.pan, outside ? 0 : this.relative(windowX, windowZ).pan * open, 0.32)
    this.smooth(this.delay!.gain, outside ? 0.008 : 0.075)
    for (const [k, g] of this.loops)
      this.smooth(
        g.gain,
        volume[k as keyof typeof volume] *
          level *
          (night ? 0.72 : 1) *
          (k === 'room' ? 1 : 0.34 + 0.66 * open),
        0.42,
      )
  }
  play(id: string, bus: Bus = 'action', gain = 1, pan = 0, rate = 1, gap = 0.09) {
    const c = this.ctx,
      now = performance.now(),
      path = bank[id]
    if (
      !c ||
      !path ||
      this.paused ||
      this.playing.size >= 14 ||
      now - (this.last.get(id) ?? -10000) < gap * 1000
    )
      return
    this.last.set(id, now)
    this.load(path)
      .then((buffer) => {
        if (
          this.paused ||
          this.playing.size >= 14 ||
          performance.now() - now > 350 ||
          this.last.get(id) !== now
        )
          return
        const source = c.createBufferSource(),
          g = c.createGain()
        source.buffer = buffer
        source.playbackRate.value = rate * (0.96 + 0.08 * Math.random())
        g.gain.value = gain * (0.88 + 0.12 * Math.random())
        source.connect(g)
        if (pan) {
          const p = c.createStereoPanner()
          p.pan.value = Math.max(-1, Math.min(1, pan))
          g.connect(p).connect(this.buses[bus])
        } else g.connect(this.buses[bus])
        this.playing.add(source)
        source.onended = () => {
          this.playing.delete(source)
          source.disconnect()
          g.disconnect()
        }
        source.start()
      })
      .catch(() => {})
  }
  at(id: string, x: number, z: number, volume = 1) {
    const { pan, d } = this.relative(x, z)
    this.play(id, 'action', volume / Math.max(1, d / 3), pan)
  }
  ui(id = 'tap') {
    this.play(id, 'ui', 1, 0, 1, 0.16)
  }
  later(id: string, ms: number, gain = 1) {
    if (this.paused || !this.ctx) return
    const t = window.setTimeout(() => {
      this.timers.delete(t)
      this.play(id, 'action', gain)
    }, ms)
    this.timers.add(t)
  }
  clear() {
    this.last.clear()
    this.timers.forEach((t) => clearTimeout(t))
    this.timers.clear()
    this.playing.forEach((s) => s.stop())
    this.playing.clear()
  }
}
// Vite may resolve a second timestamped URL after a hot edit.
const host = window as Window & { worldSound?: AudioManager }
export const audio = (host.worldSound ??= new AudioManager())
