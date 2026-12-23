// 滚动、章节导航和 Three.js 读同一份进度。仅在章节/条目改变时更新 React。
export type BiographyProgress = { cover: number; entry: number; swipe?: {target:number; seconds:number}; page?: number }

const clamp = (v: number) => Math.max(0, Math.min(1, v))
export function progressAt(y: number, top: number, travel: number, count: number): BiographyProgress {
  return {
    cover: clamp(y / Math.max(1, top)),
    entry: travel > 0 ? clamp((y - top) / travel) * Math.max(0, count - 1) : 0,
  }
}
