// 来源页负责保存相机、造型等内部状态。简历只传递不透明标识，不依赖队友的场景实现。
export type Scene = { avatarId: string; scene: string }
export type Entry = Scene & { back: string; simulated: boolean }

export function resumeLink(root: URL, source: URL, state: Scene) {
  const target = new URL('./index.html', root)
  target.search = new URLSearchParams({
    from: 'avatar', ...state, returnTo: source.pathname + source.search + source.hash,
  }).toString()
  return target.href
}

export function readEntry(url: URL): Entry | null {
  const query = url.searchParams
  if (query.get('from') !== 'avatar') return null
  const avatarId = query.get('avatarId') || 'demo'
  const scene = query.get('scene') || 'room-01'
  const demo = new URL('./scene.html', url)
  const resume = new URL('./index.html', url)
  try {
    const target = new URL(query.get('returnTo') || demo.href, url)
    if (target.origin !== url.origin || !/^https?:$/.test(target.protocol) ||
        target.username || target.password || target.pathname === resume.pathname ||
        target.pathname === new URL('.', resume).pathname) return null
    target.searchParams.set('avatarId', avatarId)
    target.searchParams.set('scene', scene)
    return { avatarId, scene, back: target.href, simulated: target.pathname === demo.pathname }
  } catch {
    return null
  }
}
