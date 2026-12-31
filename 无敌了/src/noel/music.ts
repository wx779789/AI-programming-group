import { audio } from '../audio/mixer'
let enabled = true
export function chime(note: number) {
  if (enabled) audio.play('bell', 'ui', 0.57, 0, 2 ** ((note - 79) / 12), 0.15)
}
export function soundtrack(
  button: HTMLElement,
  show: (playing: boolean, waiting: boolean) => void,
  _failed: () => void,
) {
  button.onclick = () => {
    enabled = !enabled
    audio.tree(enabled)
    show(enabled, false)
  }
  show(enabled, false)
}
export function silence() {
  audio.clear()
}
