import type { Category, Project } from './content'

export type Selection = { category:number; index:number }

export function wrapIndex(position:number, size:number) {
  return size ? ((position % size) + size) % size : 0
}

export function locateProject(groups:Category[], id?:string):Selection | undefined {
  if(!id)return
  for(const [category,group] of groups.entries()){
    const index=group.projects.findIndex(project=>project.id===id)
    if(index!==-1)return {category,index}
  }
}

export function detailHash(project:Project) {
  return '#works/'+encodeURIComponent(project.id)
}

export function readDetail(groups:Category[], hash:string) {
  if(!hash.startsWith('#works/'))return
  try {
    return locateProject(groups,decodeURIComponent(hash.slice('#works/'.length)))
  } catch {
    return undefined
  }
}

// 一次查看只有「画廊 → 详情」两条历史记录，详情翻页只替换后一条。
// 地址只改 hash，保留来自人物互动页的场景、角色和返回参数。
export function enterDetail(history:History, project:Project, offset:number) {
  const gallery={galleryId:project.id, galleryOffset:offset}
  history.replaceState(gallery,'','#works')
  history.pushState({...gallery,detail:true},'',detailHash(project))
}

export function readGallery(groups:Category[], hash:string, history:History) {
  const detail=readDetail(groups,hash)
  if(hash.startsWith('#works/') && !detail)history.replaceState(null,'','#works')
  if(detail && !history.state?.detail){
    // 直接打开分享地址时也准备一个可返回的画廊。刷新已有详情不得再压入历史。
    enterDetail(history,groups[detail.category].projects[detail.index],0)
  }
  const gallery=locateProject(groups,history.state?.galleryId) ?? detail
  return {detail,gallery}
}
