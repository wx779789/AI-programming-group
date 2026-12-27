export const chapterSeconds = .86

export function easeRange(value: number, start: number, end: number) {
  const t = Math.max(0, Math.min(1, (value-start)/(end-start)))
  return t*t*(3 - 2*t)
}

// 从指尖接触到松开的行程，文字层与 IK 共享同一个归一化位置。
export const swipeTravel=(seconds:number)=>easeRange(seconds,.42,.77)

export type Range = {top:number; end:number}

// 在履历内部逐条翻页。矮屏上额外保留内容底部，避免跳过被视口截断的部分。
export function chapterStops(ranges:Range[], records:number) {
  return ranges.flatMap(({top,end},page)=>{
    const steps=end>top ? (page===1 ? Math.max(1,records-1) : 1) : 0
    return Array.from({length:steps+1},(_,i)=>({
      page, y:steps ? top+(end-top)*i/steps : top,
    }))
  })
}

export function nextStop(stops:ReturnType<typeof chapterStops>, y:number, direction:number) {
  // 浏览器有时把分数像素取整。
  if(direction>0) return stops.find(s=>s.y>y+1)
  for(let i=stops.length-1;i>=0;i--) if(stops[i].y<y-1) return stops[i]
}

// 经历区只在条目之间移动。区外把整段履历当成一页，回来时保留阅读位置。
export function wheelStop(stops:ReturnType<typeof chapterStops>, y:number, dir:number,
                          overExperience:boolean, selected:number) {
  const entries=stops.filter(stop=>stop.page===1)
  const first=entries[0], last=entries.at(-1)
  if (!first || !last) return nextStop(stops,y,dir)
  if (y>=first.y && y<=last.y) {
    if (overExperience) return nextStop(entries,y,dir)
    return nextStop(stops,dir>0 ? last.y : first.y,dir)
  }
  const target=nextStop(stops,y,dir)
  return target?.page===1 ? entries[selected] ?? first : target
}

// 履历内翻页不移动角色。只有在两章之间，页码才带有小数部分。
export function pageAt(y:number, ranges:Range[]) {
  for (let i=0;i<ranges.length-1;i++) {
    if (y<=ranges[i].end) return i
    if (y<ranges[i+1].top) return i+(y-ranges[i].end)/(ranges[i+1].top-ranges[i].end)
  }
  return ranges.length-1
}

export function offsetAt(page:number,ranges:Range[]) {
  const i=Math.floor(page)
  if (page===i) return ranges[i].top
  return ranges[i].end+(ranges[i+1].top-ranges[i].end)*(page-i)
}

// 向下滚时旧章轻抬淡出，下一章由下方进场。反向沿同一路径返回。
export function chapterLayer(distance:number, compact:boolean) {
  if (Math.abs(distance)>=1) return {alpha:0,shift:0}
  if (distance<=0) return {
    alpha:1-easeRange(-distance,.1,.64),
    shift:distance*(compact ? .055 : .1),
  }
  return {
    alpha:easeRange(1-distance,.2,.74),
    shift:(compact ? .11 : .22)*easeRange(distance,0,.74),
  }
}
