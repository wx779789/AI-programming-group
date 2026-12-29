import {useEffect,useRef} from 'react'
import type {Profile} from './content'
import type {RoomData} from './room/state/model'
import {Clip} from './Media'
import './public.css'
import {setScreenPortfolio} from './room/scene/portfolioScreen'
export type DocumentData=Partial<Profile>&{download:boolean;room?:RoomData}
function Tour({plan,projects}:{plan:RoomData;projects:Profile['projects']}){
 useEffect(()=>{setScreenPortfolio(projects);return ()=>setScreenPortfolio([])},[projects])
 const node=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const el=node.current!
  let disposed=false,stop=()=>{}
  void Promise.all([import('three'),import('./room/scene/roomScene'),import('three/addons/controls/OrbitControls.js')]).then(([T,{RoomScene},{OrbitControls}])=>{
    if(disposed)return
    const scene=new T.Scene(),model=new RoomScene(scene,plan)
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
    const cam=new T.PerspectiveCamera(43,1,.05,200)
    const box=new T.Box3().setFromObject(model.floors),center=box.getCenter(new T.Vector3())
    const sun=new T.DirectionalLight(0xffefd9,2)
    sun.position.set(5,9,4)
    scene.add(sun,new T.HemisphereLight(0xfff9ec,0xba9270,1.9))
    cam.position.copy(center).add(new T.Vector3(.3,1,.72).multiplyScalar(box.getSize(new T.Vector3()).length()*.86))
    el.append(renderer.domElement)
    const controls=new OrbitControls(cam,renderer.domElement)
    controls.target.copy(center);controls.maxPolarAngle=1.45;controls.update()
    const draw=()=>renderer.render(scene,cam)
    controls.addEventListener('change',draw)
    const resize=new ResizeObserver(()=>{cam.aspect=el.clientWidth/el.clientHeight;cam.updateProjectionMatrix();renderer.setSize(el.clientWidth,el.clientHeight);draw()})
    resize.observe(el)
    const timer=setTimeout(draw,1000)
    stop=()=>{clearTimeout(timer);resize.disconnect();controls.dispose();model.dispose();renderer.dispose();renderer.domElement.remove()}
  }).catch(()=>{if(!disposed)el.textContent='无法打开三维视图'})
  return ()=>{disposed=true;stop()}
 },[plan])
 return <div style={{height:'45vh',width:'100%'}} ref={node}/>
}
export function Public({data:d,page}:{data:DocumentData;page?:string}){
 return <article className="visitor" style={{color:d.theme,backgroundColor:d.background,fontFamily:d.font==='serif'?'serif':d.font==='mono'?'monospace':undefined}}>
  <small>PERSONAL WORLD　/　{page?'访客':'访客预览'}</small>
  {d.photo&&<img className="portrait" src={d.photo}/>}
  <h1>{d.name||d.title||'HELLO.'}</h1>
  <p>{[d.english,d.role,d.field,d.birth,d.school,d.college,d.major,d.grade].filter(Boolean).join(' · ')}</p>
  {[d.intro,d.bio,d.interests,d.plan].map((v,i)=>v&&<p key={i}>{v}</p>)}
  {d.quotes?.map(q=><blockquote key={q.id}>{q.text}　{q.author} {q.source}</blockquote>)}
  {!!d.experiences?.length&&<h2>{d.nav?.[1]||'个人履历'}</h2>}
  {d.experiences?.map(x=><div key={x.id}><small>{x.date} / {x.type}</small><h3>{x.title}</h3><p>{x.description}</p></div>)}
  {d.skills?.map(x=><span key={x.id}>{x.name} · {x.level}　</span>)}
  {!!d.projects?.length&&<h2>{d.nav?.[2]||'作品目录'}</h2>}
  {d.projects?.map(p=><div key={p.id}><h3>{p.name}</h3><small>{p.tech.join(' / ')}</small><p>{p.summary}</p>
    {p.image&&<img src={p.image}/>}<p>{p.detail}</p>
    {[p.features,p.role,p.challenge,p.solution,p.result].map((v,i)=>v&&<p key={i}>{v}</p>)}
    {p.shots.map((s,i)=><img key={i} src={s}/>)}
    {p.videoId&&<Clip page={page} id={p.videoId}/>}
    {p.url&&<a href={p.url}>访问作品 ↗　</a>}{p.github&&<a href={p.github}>GitHub ↗</a>}</div>)}
  {d.room&&<><h2>参观小屋</h2><small>拖动旋转 · 滚轮缩放</small><Tour plan={d.room} projects={d.projects||[]}/></>}
  <p>{d.closing}</p>
  {d.contacts?.map(c=><p key={c.id}>{c.label}　{c.link?<a href={c.link}>{c.value}</a>:c.value}</p>)}
  {d.download&&page&&<button onClick={()=>window.print()}>打印 / 保存 PDF</button>}
 </article>
}
