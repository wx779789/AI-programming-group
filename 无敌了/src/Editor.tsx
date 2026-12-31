import {audio} from './audio/mixer'
import {createContext,useEffect} from 'react'
import {createPortal} from 'react-dom'
import {FileText,Palette,Settings2,Undo2,Redo2,Eye,X,ArrowLeft,ChevronRight,Plus,GripVertical,Ellipsis,Check,UserRound,Quote,History,Shapes,Images as Photos,Contact,Heading,Pencil,ChevronDown} from 'lucide-react'
import {Session,Clip,upload} from './Media'
import {useContext} from 'react'
import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {members,slots,labels,newProject,type Profile} from './content'
import {original,repo,check} from './profileStorage'
import {useProfile} from './profile'
import {Images} from './Images'
import './editor.css'

const tabs=['个人资料','名言金句','成长经历','专业技能','作品集','联系方式','外观','设置','首页文案','内容']
const icons=[UserRound,Quote,History,Shapes,Photos,Contact,Palette,Settings2,Heading]
const categories=[0,8,1,2,3,4,5]
const Selection=createContext({id:'',choose:(_s:string)=>{}})
const uid=()=>crypto.randomUUID()
type Props={
  template:Profile;saveRemote?:(data:Profile)=>Promise<void>;preview:(draft?:Profile)=>void;commit:(p:Profile)=>void;switchMember:(id:string)=>void
}

type Row={id:string}
function List<T extends Row>({items,title,create,change,caption,render,setDefault}:{
  setDefault?:(id:string)=>void
  items:T[];title:string;create:()=>T;change:(next:T[])=>void;caption:(item:T)=>string
  render:(item:T,set:(patch:Partial<T>)=>void)=>ReactNode
}){
  const {id,choose}=useContext(Selection)
  const [menu,more]=useState('')
  const gallery=title==='作品'
  const drag=useRef(-1)
  const list=useRef<HTMLDivElement>(null)
  function edit(row:T){more('');choose(row.id)}
  function move(i:number,j:number){
    if(i<0||j<0||j>=items.length||i===j)return
    const nodes=Array.from(list.current!.children)
    const before=nodes.map(n=>n.getBoundingClientRect())
    const next=items.slice()
    next.splice(j,0,...next.splice(i,1))
    change(next);more('')
    requestAnimationFrame(()=>nodes.forEach((n,i)=>{
      const r=n.getBoundingClientRect()
      n.animate([{translate:(before[i].x-r.x)+'px '+(before[i].y-r.y)+'px'},{translate:'0px'}],{duration:260,easing:'ease-out'})
    }))
  }
  const selected=items.find(x=>x.id===id)
  if(selected)return <div className="record">{render(selected,delta=>change(items.map(x=>x===selected?{...x,...delta}:x)))}</div>
  return <>
    <button className="add-row" aria-label={'新增'+title} title={'新增'+title} onClick={()=>{const row=create();change([row,...items]);edit(row)}}><Plus/></button>
    <div ref={list} className={gallery?'collection gallery':'collection'}>
     {items.map((row,i)=>{
       const r=row as T&{image?:string;category?:keyof typeof labels;author?:string;type?:string;level?:string;visible?:boolean;value?:string}
       return <div className="entry" key={row.id} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(drag.current,i);drag.current=-1}}>
        <span draggable onDragStart={e=>{drag.current=i;e.dataTransfer.setData('text/plain',row.id)}} onDragEnd={()=>drag.current=-1} className="grip"><GripVertical/></span>
        <button className="row-content" onClick={()=>edit(row)}>
          {gallery&&(r.image?<img src={r.image} alt=""/>:<Photos/>)}
          <b>{caption(row)||'未命名'+title}</b>
          <small>{r.visible===false?'已隐藏 · ':''}{gallery&&r.category?labels[r.category]:r.author||r.type||r.level||r.value||r.category}</small>
        </button>
        <button aria-label={'更多操作 '+(i+1)} className="more" onClick={()=>more(menu===row.id?'':row.id)}><Ellipsis/></button>
        {menu===row.id&&<div className="actions">
         <button onClick={()=>edit(row)}>编辑</button>
         <button onClick={()=>{const copy={...row,id:uid()};change([...items.slice(0,i+1),copy,...items.slice(i+1)]);more('')}}>复制</button>
         {setDefault&&<button onClick={()=>{setDefault(row.id);more('')}}>设为默认</button>}
         {i>0&&<button onClick={()=>move(i,i-1)}>上移</button>}
         {i<items.length-1&&<button onClick={()=>move(i,i+1)}>下移</button>}
         {'visible' in r&&<button onClick={()=>{change(items.map(x=>x===row?{...x,visible:!r.visible}:x));more('')}}>{r.visible?'隐藏':'显示'}</button>}
         <button onClick={()=>{change(items.filter(x=>x!==row));more('')}}>删除</button>
        </div>}
       </div>
     })}
    </div>
    {!items.length&&<p>点击右上角的 ＋ 添加{title}</p>}
  </>
}
function fields<T>(obj:T,set:(v:Partial<T>)=>void){
  return (key:keyof T,label:string,kind='text')=>{
    const update=(v:unknown)=>set({[key]:v} as Partial<T>)
    const value=String(obj[key]??'')
    return <label data-field={String(key)} key={String(key)}>{label}
      {kind==='long'?<textarea rows={3} value={value} onChange={e=>update(e.target.value)}/>:
      kind==='check'?<input type="checkbox" checked={!!obj[key]} onChange={e=>update(e.target.checked)}/>:
      <input type={kind} value={value} onChange={e=>update(kind==='number'?Number(e.target.value):e.target.value)}/>}
    </label>
  }
}

export function Editor({template,saveRemote,preview,commit,switchMember}:Props){
  const p=useProfile()
  const token=useContext(Session)
  const [tab,select]=useState(-1),[notice,say]=useState('')
  const [busy,lock]=useState(false)
  const [hidden,hide]=useState(false)
  const [id,choose]=useState(''),[confirmExit,ask]=useState(false)
  const [full,expand]=useState(false)
  const [focus,point]=useState('')
  const start=useRef(0)
  const redo=useRef<Profile[]>([])
  const pen=useRef<HTMLSpanElement>(null)
  const panelRef=useRef<HTMLElement>(null)
  const baseline=useRef(p), dragged=useRef(false)
  const dirty=p!==baseline.current
  function go(n:number,key='',field=''){
    select(n);choose(key);point(field);say('')
  }
  function back(){
    if(confirmExit)ask(false)
    else if(hidden)hide(false)
    else if(id)go(tab)
    else if(categories.includes(tab))go(9)
    else if(tab>=0)go(-1)
    else close()
  }
  function close(){if(dirty)ask(true);else preview()}
  function historyStep(reverse=false){
    const from=reverse?redo:undo,to=reverse?undo:redo
    const data=from.current.pop()
    if(!data||busy)return
    to.current.push(p);preview(data);say('')
  }
  function save(){
    if(busy||!dirty)return
    if(panelRef.current?.querySelector('[aria-busy=true]')){say('图片处理中，稍后再试');return}
    void run(async()=>{
      const data=check(p,p.profileId)
      if(saveRemote)await saveRemote(data)
      else await repo.save(data)
      audio.ui("success");commit(data)
    })
  }
  const undo=useRef<Profile[]>([])
  const latest=useRef(p)
  latest.current=p
  function patch(data:Partial<Profile>){
    redo.current=[]
    const before=latest.current
    undo.current=[...undo.current.slice(-39),before]
    latest.current={...before,...data}
    preview(latest.current)
    say('')
  }
  const field=fields(p,patch)
  useLayoutEffect(()=>{
    const body=document.body
    body.dataset.studio=hidden?'preview':tab<0?'bar':'panel'
    return ()=>{delete body.dataset.studio}
  },[hidden,tab])
  useLayoutEffect(()=>{
    if(!focus||hidden)return
    const area=panelRef.current
    const el=Array.from(area?.querySelectorAll<HTMLElement>('[data-field]')||[]).find(x=>x.dataset.field===focus)
    if(!el)return
    const fold=el.closest('details')
    if(fold)fold.open=true
    const input=el.querySelector('input,textarea')
    if(input instanceof HTMLTextAreaElement||input instanceof HTMLInputElement){input.focus({preventScroll:true});input.select()}
    el.scrollIntoView({block:'nearest'})
  },[focus,tab,id,hidden])
  useEffect(()=>{
    function click(e:MouseEvent){
      if(hidden||busy||confirmExit)return
      const el=(e.target as Element).closest<HTMLElement>('[data-edit]')
      if(!el)return
      e.preventDefault();e.stopImmediatePropagation()
      const {edit,record,prop}=el.dataset
      go(Number(edit),record,prop)
      if(tab===Number(edit)&&id===(record||'')&&focus===prop){
        const input=panelRef.current?.querySelector<HTMLInputElement>('[data-field="'+prop+'"] :is(input,textarea)')
        input?.focus();input?.select()
      }
    }
    function key(e:KeyboardEvent){
      if(e.isComposing||busy)return
      if(e.key==='Escape'){
        if(document.querySelector('dialog[open]'))return
        e.stopImmediatePropagation();e.preventDefault();back();return
      }
      if((e.ctrlKey||e.metaKey)&&['s','z'].includes(e.key.toLowerCase())){
        e.preventDefault();e.stopImmediatePropagation()
        if(e.key.toLowerCase()==='s')save()
        else historyStep(e.shiftKey)
      }
    }
    function warn(e:BeforeUnloadEvent){if(dirty){e.preventDefault();e.returnValue=true}}
    function hover(e:PointerEvent){
      const el=(e.target as Element).closest<HTMLElement>('[data-edit]')
      if(!pen.current)return
      pen.current.hidden=!el||hidden
      if(el){
        const r=el.getBoundingClientRect()
        pen.current.style.top=Math.max(0,r.top-14)+'px'
        pen.current.style.left=Math.min(innerWidth-32,r.right-8)+'px'
      }
    }
    document.addEventListener('pointerover',hover)
    document.addEventListener('click',click,true)
    window.addEventListener('keydown',key,true)
    window.addEventListener('beforeunload',warn)
    return ()=>{document.removeEventListener('pointerover',hover);document.removeEventListener('click',click,true);window.removeEventListener('keydown',key,true);window.removeEventListener('beforeunload',warn)}
  })
  useEffect(()=>{
    const viewport=window.visualViewport
    const fit=()=>{
      const h=viewport?.height||innerHeight
      document.body.style.setProperty('--visible-height',h+'px')
      document.body.style.setProperty('--keyboard',Math.max(0,innerHeight-h-(viewport?.offsetTop||0))+'px')
    }
    fit();viewport?.addEventListener('resize',fit)
    return ()=>viewport?.removeEventListener('resize',fit)
  },[])
  async function run(fn:()=>Promise<void>){
    lock(true)
    try{await fn()}catch(err){say((err as Error).message||'操作失败，请检查存储空间')}
    finally{lock(false)}
  }
  const [versions,setVersions]=useState<number[]>()
  async function cloud(path:string,method='GET'){
    const res=await fetch('/api/v1/me/'+path,{method,cache:'no-store',headers:{'X-World-Request':'1','X-CSRF-Token':token}})
    const json=await res.json()
    if(!res.ok)throw Error(json.detail||'读取失败，请稍后重试')
    return json
  }
  async function backups(save=false){
    if(save)await cloud('backups','POST')
    const {backups}=await cloud('center')
    setVersions(backups)
    say(save?'已备份上次保存的主页':backups.length?'选择版本，恢复后可以先预览':'暂无备份')
  }
  function download(){
    try{
      const blob=new Blob([JSON.stringify(check(p,p.profileId),null,2)],{type:'application/json'})
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob);a.download=p.profileId+'.json';a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),3000)
    }catch(e){say((e as Error).message)}
  }
  const playback=<>
    {field('interval','自动间隔（2–120 秒）','number')}
    {field('auto','自动播放','check')}{field('random','随机播放','check')}
  </>
  const config=<>
    {field('title','首页英文标题','long')}{field('intro','首页自我介绍','long')}
  </>
  const panel=()=>{
    switch(tab){
      case 9:return <div className="section-list">{categories.map(i=>{
        const Icon=icons[i]
        return <button key={i} onClick={()=>go(i)}><Icon/>{tabs[i]}<ChevronRight/></button>
      })}</div>
      case 8:return <>{config}{field('closing','结尾文案','long')}</>
      case 0:return <>
        <Images label="头像" square images={p.photo?[p.photo]:[]} change={a=>patch({photo:a[0]||''})}/>
        {field('name','姓名')}{field('english','英文名')}{field('role','个人定位')}{field('field','右上角签名')}
        <details><summary>教育与更多资料</summary>{field('birth','出生年份')}{field('school','学校')}{field('college','学院')}{field('major','专业')}
        {field('grade','年级')}{field('bio','个人简介','long')}{field('interests','兴趣爱好','long')}{field('plan','未来规划','long')}</details>
      </>
      case 1:return <>
        {!id&&<details><summary>播放设置</summary>{playback}
        <label>默认名言<select value={p.first} onChange={e=>patch({first:e.target.value})}><option value="">按排序首条</option>
          {p.quotes.map(q=><option key={q.id} value={q.id}>{q.text.slice(0,24)}</option>)}</select></label></details>}
        <List title="名言" setDefault={first=>patch({first})} items={p.quotes} create={()=>({id:uid(),author:'',source:'',text:'',reference:''})}
          change={quotes=>patch({quotes,first:quotes.some(q=>q.id===p.first)?p.first:''})}
          caption={q=>q.text} render={(q,set)=>{
            const f=fields(q,set)
            return <>{f('text','名言','long')}{f('author','作者')}{f('source','出处')}{f('reference','原文链接')}
              <button className="make-default" onClick={()=>patch({first:q.id})}>设为默认名言</button></>
          }}/>
      </>
      case 2:return <>
        <List title="经历" items={p.experiences} create={()=>({id:uid(),date:'',type:'教育',title:'',description:'',visible:true,milestone:false})}
          change={experiences=>patch({experiences})} caption={e=>[e.date,e.title].join('　').trim()}
          render={(e,set)=>{const f=fields(e,set);return <>
            {f('date','年份')}{f('type','类型（教育、项目等）')}{f('title','经历标题')}{f('description','经历正文','long')}
            {f('milestone','里程碑','check')}{f('visible','展示经历','check')}{saveRemote&&f('public','允许发布此项','check')}
          </>}}/>
      </>
      case 3:return <List title="技能" items={p.skills} change={skills=>patch({skills})}
        create={()=>({id:uid(),name:'',category:'',level:'',image:''})} caption={s=>s.name} render={(s,set)=>{
          const f=fields(s,set)
          return <>{f('name','技能名称')}{f('category','技能分类')}{f('level','熟练程度')}
            <Images label="技能图标" square images={s.image?[s.image]:[]} change={a=>set({image:a[0]||''})}/></>
        }}/>
      case 4:return <>
        {!id&&<details open={focus.startsWith('category')}><summary>文件夹分类名称</summary>{slots.map((k,i)=>
        <label key={k} data-field={'category'+k}>{labels[k]}<input maxLength={12} value={p.categoryNames?.[i]||''} placeholder={labels[k]} onChange={e=>patch({categoryNames:slots.map((_,n)=>n===i?e.target.value:p.categoryNames?.[n]||'')})}/></label>)}</details>}
        <List title="作品" items={p.projects} change={projects=>patch({projects})}
        create={()=>({...newProject,id:uid()})} caption={v=>v.name} render={(v,set)=>{
          const f=fields(v,set)
          return <>
            <details open={!focus||focus==='name'}><summary>基本信息</summary>{f('name','作品名称')}{f('subtitle','英文副标题')}
            <label>作品分类<select value={v.category} onChange={e=>set({category:e.target.value as typeof v.category})}>
              {slots.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
            </details><details open={focus==='image'}><summary>封面与截图</summary>
            {saveRemote&&<><label>作品视频 · 16 MB / 2 分钟<input type="file" accept="video/mp4,video/webm" onChange={e=>{
              const file=e.target.files?.[0];e.target.value=''
              if(file)void run(async()=>{set({videoId:await upload(file,token)})})
            }}/></label>{v.videoId&&<><Clip id={v.videoId}/><button onClick={()=>set({videoId:undefined})}>移除视频</button></>}</>}
            <Images label="作品封面" images={v.image?[v.image]:[]} change={a=>set({image:a[0]||''})}/>
            <Images label="项目截图" images={v.shots} multiple change={shots=>set({shots})}/>
            </details><details><summary>项目介绍</summary>{f('summary','一句话介绍','long')}{f('date','开发时间')}
            {f('detail','项目背景','long')}</details><details><summary>技术与成果</summary><label>技术栈（逗号分隔）<input value={v.tech.join(',')} onChange={e=>set({tech:e.target.value.split(/[,，]/)})}/></label>
            {f('features','核心功能','long')}{f('role','我的职责','long')}
            {f('challenge','技术难点','long')}{f('solution','解决方案','long')}{f('result','项目成果','long')}
            </details><details><summary>访问链接</summary>{f('github','GitHub 链接')}{f('url','在线访问地址')}</details><details><summary>展示设置</summary>            {f('visible',saveRemote?'在我的履历展示':'公开展示','check')}{saveRemote&&f('public','允许发布此作品与附件','check')}{f('featured','精选（同类首个精选为封面）','check')}
</details>
          </>
        }}/>
      </>
      case 5:return <>
        {!id&&field('closing','联系页问候语')}
        <List title="联系方式" items={p.contacts} change={contacts=>patch({contacts})}
          create={()=>({id:uid(),label:'',kind:'other' as const,value:'',link:'',icon:'↗',visible:!saveRemote})} caption={c=>c.label}
          render={(c,set)=>{const f=fields(c,set);return <>
            <label>动作<select value={c.kind} onChange={e=>set({kind:e.target.value as typeof c.kind})}>
              <option value="phone">拨号</option><option value="email">发送邮件</option><option value="other">打开链接或复制</option>
            </select></label>
            {f('label','名称')}{f('icon','图标（字符）')}{f('value','内容')}{c.kind==='other'&&f('link','链接')}{f('visible','显示','check')}{saveRemote&&f('public','允许发布此项','check')}
          </>}}/>
      </>
      case 6:return <>
        {field('theme','主题文字','color')}{field('background','背景色调','color')}
        <label>字体风格<select value={p.font||'default'} onChange={e=>patch({font:e.target.value as Profile['font']})}><option value="default">经典</option><option value="serif">宋体</option><option value="mono">等宽</option></select></label>
        <label>背景材质<select value={p.texture||'original'} onChange={e=>patch({texture:e.target.value as Profile['texture']})}><option value="original">颗粒</option><option value="plain">素色</option><option value="paper">纸纹</option></select></label>
        {field('hideIntro','隐藏开场介绍','check')}{field('hideNotes','隐藏名言','check')}
        <details><summary>导航名称</summary>{['初次见面','个人履历','作品目录','案例浏览','联系我'].map((v,i)=><label key={v}>导航 {i+1}<input value={p.nav?.[i]||''} placeholder={v} maxLength={10} onChange={e=>patch({nav:Array.from({length:5},(_,n)=>n===i?e.target.value:p.nav?.[n]||'')})}/></label>)}
        </details>{field('effects','追视与水波','check')}
        {(['ripple','sensitivity','speed'] as const).map((k,i)=><label key={k}>
          {['水波强度','追视灵敏度','章节动画速度'][i]}　{Math.round(p[k]*100)}%
          <input type="range" min={i===2?.5:0} max={i===2?2:1.5} step=".05" value={p[k]} onChange={e=>patch({[k]:+e.target.value})}/>
        </label>)}
      </>
      case 7:return <div className="operations">
        {!saveRemote&&<label>当前主页<select value={p.profileId} disabled={busy} onChange={e=>{
          if(!dirty||confirm('切换主页会放弃未保存的预览，继续吗？'))switchMember(e.target.value)
        }}>{[...new Set([...members,p.profileId])].map((k,i)=><option value={k} key={k}>{['默认主页','空白主页 1','空白主页 2'][i]||k}</option>)}</select></label>}

        <p>{saveRemote?'保存到当前账户，仅本人可见。含图片共限 12 MB。视频另存，导出仅含视频编号。':'只在此浏览器保存。'}导出的文件含上传图片、电话及隐藏内容，请私下保管。同版本项目内置图片由网站提供。</p>
        <button onClick={download}>导出配置 JSON</button>
        <label className="file-btn">导入配置 JSON<input type="file" accept=".json" onChange={e=>{
          const file=e.target.files?.[0];e.target.value=''
          if(file)void run(async()=>{
            if(file.size>100*1024*1024)throw Error('文件超过 100 MB')
            patch(check(JSON.parse(await file.text()),p.profileId));say('已导入预览，保存后生效')
          })
        }}/></label>
        {saveRemote&&<>
          <button onClick={()=>run(()=>backups(true))}>备份已保存的主页</button>
          <button onClick={()=>run(()=>backups())}>查看与恢复备份</button>
          {versions?.map(v=><button key={v} onClick={()=>run(async()=>{
            const {content}=await cloud('backups/'+v)
            patch(check({...content,profileId:p.profileId},p.profileId))
            say('已预览版本 v'+v+'，保存后生效')
          })}>预览备份 v{v}</button>)}
        </>}
        {!saveRemote&&<><button onClick={()=>run(async()=>{await repo.backup(p);say('已备份当前资料')})}>备份当前资料</button>
        <button onClick={()=>run(async()=>{patch(await repo.restore(p.profileId));say('已恢复到预览')})}>恢复备份</button></>}
        <button onClick={()=>patch(saveRemote?template:original(p.profileId))}>恢复默认内容</button>
      </div>
    }
  }
  return createPortal(<div className="studio-editor" >
    {hidden&&<button className="studio-return studio-glass" onClick={()=>hide(false)}><ArrowLeft/>返回编辑</button>}
    <div hidden={hidden} inert={busy||confirmExit}>
      <span hidden ref={pen} className="pen"><Pencil/></span>
      <nav className="studio-bar studio-glass" aria-label="编辑工具栏">
        {[9,6,7].map((v,i)=>{const Icon=[FileText,Palette,Settings2][i]
          const on=tab===v||v===9&&categories.includes(tab)
          return <button key={v} aria-label={tabs[v]} title={tabs[v]} aria-pressed={on} onClick={()=>go(on?-1:v)}><Icon/><span>{tabs[v]}</span></button>
        })}
        <i/><button title="撤销　⌘ / Ctrl Z" aria-label="撤销" disabled={!undo.current.length} onClick={()=>historyStep()}><Undo2/></button>
        <button title="重做　⌘ / Ctrl Shift Z" aria-label="重做" disabled={!redo.current.length} onClick={()=>historyStep(true)}><Redo2/></button>
        <i/><button aria-label="预览" onClick={()=>hide(true)}><Eye/><span>预览</span></button>
        <button className="save" disabled={!dirty||busy} title="保存　⌘ / Ctrl S" onClick={save}>{busy?'处理中':'保存'}</button>
        <button aria-label="关闭编辑器" onClick={close}><X/></button>
      </nav>
      {notice&&<div role="status" className="studio-notice studio-glass">{notice}</div>}
      <aside className="editor studio-glass" aria-label="属性编辑" ref={panelRef} data-full={full} inert={tab<0}
        onWheel={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()} onTouchEnd={e=>e.stopPropagation()}>
        <button className="handle" aria-label="切换面板高度" onClick={e=>{if(!e.detail||!dragged.current)expand(!full)}} onPointerDown={e=>{dragged.current=false;start.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerUp={e=>{
          const dy=e.clientY-start.current
          dragged.current=dy>55||dy< -45
          if(dy>55){if(full)expand(false);else go(-1)}
          if(dy< -45)expand(true)
        }}><ChevronDown/></button>
        <header><button aria-label="上一级" onClick={back}><ArrowLeft/></button><h2>{id?'编辑'+tabs[tab]:tabs[tab]}</h2>
        <button aria-label="收起面板" onClick={()=>go(-1)}><X/></button></header>
        <div className="editor-scroll" key={tab+':'+id+focus}>
        <Selection.Provider value={{id,choose:s=>{point('');choose(s)}}}>{panel()}</Selection.Provider>
        </div>
      </aside>
    </div>
    {confirmExit&&<div className="exit-mask"><div className="studio-glass" role="alertdialog"><h2>还有未保存的修改</h2>
      <button className="save" onClick={()=>{ask(false);save()}}><Check/>保存并退出</button>
      <button onClick={()=>preview()}>放弃修改</button><button onClick={()=>ask(false)}>继续编辑</button></div></div>}
  </div>,document.body)
}
