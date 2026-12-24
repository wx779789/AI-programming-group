import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {members,slots,labels,newProject,type Profile} from './content'
import {original,repo,check} from './profileStorage'
import {useProfile} from './profile'
import {Images} from './Images'
import './editor.css'

const tabs=['基本信息','名言管理','个人履历','技能管理','作品管理','联系方式','个性设置','数据管理']
const uid=()=>crypto.randomUUID()
type Props={
  saved:Profile;preview:(draft?:Profile)=>void;commit:(p:Profile)=>void;switchMember:(id:string)=>void
}

type Row={id:string}
function List<T extends Row>({items,title,create,change,caption,render}:{
  items:T[];title:string;create:()=>T;change:(next:T[])=>void;caption:(item:T)=>string
  render:(item:T,set:(patch:Partial<T>)=>void)=>ReactNode
}){
  const [open,expand]=useState('')
  const drag=useRef(-1)
  function move(i:number,j:number){
    if(i<0||j<0||j>=items.length||i===j)return
    const copy=items.slice()
    copy.splice(j,0,...copy.splice(i,1))
    change(copy)
  }
  return <>
    <button className="add-row" onClick={()=>{const item=create();change([item,...items]);expand(item.id)}}>＋ 新增{title}</button>
    {items.map((item,i)=><div className="edit-row" key={item.id} onDragOver={e=>e.preventDefault()} onDrop={e=>{
      e.preventDefault();move(drag.current,i);drag.current=-1
    }}>
      <div className="edit-summary">
        <span draggable title="拖动排序" onDragStart={e=>{drag.current=i;e.dataTransfer.setData('text/plain',item.id)}} onDragEnd={()=>drag.current=-1}>⠿</span>
        <button className="edit-caption" aria-expanded={open===item.id} onClick={()=>expand(open===item.id?'':item.id)}>{caption(item)||'未命名'+title}</button>
        <button disabled={!i} title="上移" onClick={()=>move(i,i-1)}>↑</button>
        <button disabled={i===items.length-1} title="下移" onClick={()=>move(i,i+1)}>↓</button>
      </div>
      {open===item.id&&<div className="edit-fields">
        {render(item,patch=>change(items.map(row=>row===item?{...item,...patch}:row)))}
        <button className="remove" onClick={()=>change(items.filter(row=>row!==item))}>删除{title}</button>
      </div>}
    </div>)}
  </>
}
function fields<T>(obj:T,set:(v:Partial<T>)=>void){
  return (key:keyof T,label:string,kind='text')=>{
    const update=(v:unknown)=>set({[key]:v} as Partial<T>)
    const value=String(obj[key])
    return <label key={String(key)}>{label}
      {kind==='long'?<textarea rows={3} value={value} onChange={e=>update(e.target.value)}/>:
      kind==='check'?<input type="checkbox" checked={!!obj[key]} onChange={e=>update(e.target.checked)}/>:
      <input type={kind} value={value} onChange={e=>update(kind==='number'?Number(e.target.value):e.target.value)}/>}
    </label>
  }
}

export function Editor({saved,preview,commit,switchMember}:Props){
  const p=useProfile()
  const [tab,select]=useState(0),[notice,say]=useState('')
  const [busy,lock]=useState(false)
  const [hidden,hide]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const undo=useRef<Profile[]>([])
  const latest=useRef(p)
  latest.current=p
  function patch(data:Partial<Profile>){
    const before=latest.current
    undo.current=[...undo.current.slice(-39),before]
    latest.current={...before,...data}
    preview(latest.current)
    say('')
  }
  const field=fields(p,patch)
  useLayoutEffect(()=>{
    const el=dialog.current!
    if(!hidden)el.showModal()
    return ()=>el.close()
  },[hidden])
  async function run(fn:()=>Promise<void>){
    lock(true)
    try{await fn()}catch(err){say((err as Error).message||'操作失败，请检查存储空间')}
    finally{lock(false)}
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
      case 0:return <>
        <Images label="头像" square images={p.photo?[p.photo]:[]} change={a=>patch({photo:a[0]||''})}/>
        {field('name','姓名')}{field('english','英文名')}{field('role','个人定位')}{field('field','右上角签名')}
        {config}{field('birth','出生年份')}{field('school','学校')}{field('college','学院')}{field('major','专业')}
        {field('grade','年级')}{field('bio','个人简介','long')}{field('interests','兴趣爱好','long')}{field('plan','未来规划','long')}
      </>
      case 1:return <>
        {playback}
        <label>默认名言<select value={p.first} onChange={e=>patch({first:e.target.value})}><option value="">按排序首条</option>
          {p.quotes.map(q=><option key={q.id} value={q.id}>{q.text.slice(0,24)}</option>)}</select></label>
        <List title="名言" items={p.quotes} create={()=>({id:uid(),author:'',source:'',text:'',reference:''})}
          change={quotes=>patch({quotes,first:quotes.some(q=>q.id===p.first)?p.first:''})}
          caption={q=>q.text} render={(q,set)=>{
            const f=fields(q,set)
            return <>{f('text','名言','long')}{f('author','作者')}{f('source','出处')}{f('reference','原文链接')}
              <button onClick={()=>patch({first:q.id})}>设为默认名言</button></>
          }}/>
      </>
      case 2:return <>
        {field('school','学校')}{field('major','专业')}{field('plan','未来规划','long')}
        <p>教育、项目与其他经历均可加入时间线。完整简历还会列出公开作品。</p>
        <List title="经历" items={p.experiences} create={()=>({id:uid(),date:'',type:'教育',title:'',description:'',visible:true,milestone:false})}
          change={experiences=>patch({experiences})} caption={e=>[e.date,e.title].join('　').trim()}
          render={(e,set)=>{const f=fields(e,set);return <>
            {f('date','年份')}{f('type','类型（教育、项目等）')}{f('title','经历标题')}{f('description','经历正文','long')}
            {f('milestone','里程碑','check')}{f('visible','展示经历','check')}
          </>}}/>
      </>
      case 3:return <List title="技能" items={p.skills} change={skills=>patch({skills})}
        create={()=>({id:uid(),name:'',category:'',level:'',image:''})} caption={s=>s.name} render={(s,set)=>{
          const f=fields(s,set)
          return <>{f('name','技能名称')}{f('category','技能分类')}{f('level','熟练程度')}
            <Images label="技能图标" square images={s.image?[s.image]:[]} change={a=>set({image:a[0]||''})}/></>
        }}/>
      case 4:return <List title="作品" items={p.projects} change={projects=>patch({projects})}
        create={()=>({...newProject,id:uid()})} caption={v=>v.name} render={(v,set)=>{
          const f=fields(v,set)
          return <>
            {f('name','作品名称')}{f('subtitle','英文副标题')}
            <label>作品分类<select value={v.category} onChange={e=>set({category:e.target.value as typeof v.category})}>
              {slots.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
            {f('visible','公开展示','check')}{f('featured','精选（同类首个精选为封面）','check')}
            <Images label="作品封面" images={v.image?[v.image]:[]} change={a=>set({image:a[0]||''})}/>
            <Images label="项目截图" images={v.shots} multiple change={shots=>set({shots})}/>
            {f('summary','一句话介绍','long')}{f('date','开发时间')}
            <label>技术栈（逗号分隔）<input value={v.tech.join(',')} onChange={e=>set({tech:e.target.value.split(/[,，]/)})}/></label>
            {f('detail','项目背景','long')}{f('features','核心功能','long')}{f('role','我的职责','long')}
            {f('challenge','技术难点','long')}{f('solution','解决方案','long')}{f('result','项目成果','long')}
            {f('github','GitHub 链接')}{f('url','在线访问地址')}
          </>
        }}/>
      case 5:return <>
        {field('closing','联系页问候语')}
        <List title="联系方式" items={p.contacts} change={contacts=>patch({contacts})}
          create={()=>({id:uid(),label:'',kind:'other' as const,value:'',link:'',icon:'↗',visible:true})} caption={c=>c.label}
          render={(c,set)=>{const f=fields(c,set);return <>
            <label>动作<select value={c.kind} onChange={e=>set({kind:e.target.value as typeof c.kind})}>
              <option value="phone">拨号</option><option value="email">发送邮件</option><option value="other">打开链接或复制</option>
            </select></label>
            {f('label','名称')}{f('icon','图标（字符）')}{f('value','内容')}{c.kind==='other'&&f('link','链接')}{f('visible','显示','check')}
          </>}}/>
      </>
      case 6:return <>
        {config}{field('theme','主题文字','color')}{field('background','背景色调','color')}
        {playback}{field('effects','追视与水波','check')}
        {(['ripple','sensitivity','speed'] as const).map((k,i)=><label key={k}>
          {['水波强度','追视灵敏度','章节动画速度'][i]}　{Math.round(p[k]*100)}%
          <input type="range" min={i===2?.5:0} max={i===2?2:1.5} step=".05" value={p[k]} onChange={e=>patch({[k]:+e.target.value})}/>
        </label>)}
      </>
      case 7:return <div className="operations">
        <p>只在此浏览器保存。导出的文件含上传图片、电话及隐藏内容，请私下保管。同版本项目内置图片由网站提供。</p>
        <button onClick={download}>导出配置 JSON</button>
        <label className="file-btn">导入配置 JSON<input type="file" accept=".json" onChange={e=>{
          const file=e.target.files?.[0];e.target.value=''
          if(file)void run(async()=>{
            if(file.size>100*1024*1024)throw Error('文件超过 100 MB')
            patch(check(JSON.parse(await file.text()),p.profileId));say('已导入预览，保存后生效')
          })
        }}/></label>
        <button onClick={()=>run(async()=>{await repo.backup(p);say('已备份当前资料')})}>备份当前资料</button>
        <button onClick={()=>run(async()=>{patch(await repo.restore(p.profileId));say('已恢复到预览')})}>恢复备份</button>
        <button onClick={()=>patch(original(p.profileId))}>恢复默认内容</button>
      </div>
    }
  }
  return <>
    {hidden&&<button className="resume-edit" onClick={()=>hide(false)}>继续编辑 · 未保存</button>}
    <dialog ref={dialog} className="editor" aria-label="个人主页编辑器" onCancel={e=>{e.preventDefault();if(!busy)hide(true)}}>
      <header><div><small>PERSONAL STUDIO　/　本机</small><h2>个人主页编辑器</h2></div>
        <button disabled={busy} onClick={()=>hide(true)}>预览 ↗</button></header>
      <label className="member">当前主页<select value={p.profileId} disabled={busy} onChange={e=>{
        if(p===saved||confirm('切换主页会放弃未保存的预览，继续吗？'))switchMember(e.target.value)
      }}>{[...new Set([...members,p.profileId])].map((k,i)=><option value={k} key={k}>{['默认主页','空白主页 1','空白主页 2'][i]||k}{k===p.profileId&&p.name?'　'+p.name:''}</option>)}</select></label>
      <nav aria-label="编辑栏目">{tabs.map((t,i)=><button key={t} aria-pressed={i===tab} onClick={()=>{select(i);say('')}}>{t}</button>)}</nav>
      <div className="editor-scroll" key={tab}><fieldset disabled={busy}>{panel()}</fieldset></div>
      <footer><div role="status">{notice||'实时预览 · 仅保存在此浏览器'}</div>
        <button disabled={!undo.current.length||busy} onClick={()=>{preview(undo.current.pop());say('')}}>撤销</button>
        <button disabled={busy} onClick={()=>preview()}>取消</button>
        <button className="save" disabled={busy} onClick={()=>run(async()=>{
          const data=check(p,p.profileId)
          await repo.save(data);commit(data)
        })}>保存修改</button>
      </footer>
    </dialog>
  </>
}
