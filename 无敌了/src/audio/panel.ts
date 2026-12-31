import {
  createElement,
  Volume2,
  Music2,
  Wind,
  Footprints,
  MousePointer2,
  Smile,
  MonitorPlay,
  X,
  RotateCcw,
  VolumeX,
} from 'lucide'
import { audio, defaults, type Bus } from './mixer'
import './panel.css'

export function audioSettings(bar: HTMLElement, hide: () => void) {
  const open = document.createElement('button')
  open.className = 'open-archive'
  open.append(createElement(Volume2), '声音设置')
  bar.append(open)
  const panel = document.createElement('dialog')
  panel.className = 'sound-sheet'
  panel.innerHTML =
    '<header><strong>声音设置</strong><button aria-label="关闭声音设置"></button></header><main></main><footer><button></button><button></button></footer>'
  const [close, mute, reset] = Array.from(panel.querySelectorAll('button'))
  close.append(createElement(X))
  close.onclick = () => panel.close()
  reset.append(createElement(RotateCcw), '恢复默认')
  const labels = ['总音量', '背景音乐', '环境音', '人物动作', '界面提示', '人物语音', '视频音量']
  const icons = [Volume2, Music2, Wind, Footprints, MousePointer2, Smile, MonitorPlay]
  const rows = (Object.keys(defaults) as Bus[]).map((key, i) => {
    const row = document.createElement('label'),
      slider = document.createElement('input'),
      output = document.createElement('output')
    slider.type = 'range'
    slider.setAttribute('aria-label', labels[i])
    slider.oninput = () => {
      audio.save({ [key]: +slider.value })
      sync()
    }
    slider.onchange = () => audio.ui()
    row.append(createElement(icons[i]), labels[i], slider, output)
    panel.querySelector('main')!.append(row)
    return { key, slider, output }
  })
  function sync() {
    for (const { key, slider, output } of rows) {
      slider.value = String(audio.prefs[key])
      output.value = slider.value + '%'
      slider.style.setProperty('--pct', output.value)
    }
    mute.replaceChildren(
      createElement(audio.prefs.mute ? VolumeX : Volume2),
      audio.prefs.mute ? '取消静音' : '全部静音',
    )
    mute.setAttribute('aria-pressed', String(audio.prefs.mute))
  }
  mute.onclick = () => audio.save({ mute: !audio.prefs.mute })
  reset.onclick = () => {
    audio.save({ ...defaults, mute: false })
    audio.ui('success')
  }
  panel.onclick = (e) => {
    if (e.target === panel) panel.close()
  }
  panel.onclose = () => {
    window.removeEventListener('world-sound', sync)
    panel.remove()
  }
  open.onclick = () => {
    hide()
    document.body.append(panel)
    sync()
    window.addEventListener('world-sound', sync)
    panel.showModal()
  }
}
