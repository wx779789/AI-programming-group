// 用原版构图作为共享画布的定位参照，同时提供 WebGL 不可用时的静态后备。
export function Figure({ pose }: { pose: 'face' | 'present' | 'seated' | 'float' }) {
  return <div data-actor-slot className={'figure ' + pose} aria-hidden="true" />
}

export function Arrow({ direction = 'up-right' }: { direction?: 'up-right' | 'right' | 'left' | 'down' | 'up' }) {
  return <svg className={'arrow ' + direction} aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none">
    <path d="M4 12h16m-7-7 7 7-7 7" />
  </svg>
}
