import {useEffect,useRef,useState} from 'react'
import type {Archive,Revision} from './archive'
import './roomTools.css'

const stamp=(t:number)=>new Date(t*1000).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})
export function RoomTools({room}:{room:Archive}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [versions,list]=useState<Revision[]>([])
  const [busy,setBusy]=useState(false)
  const [message,tell]=useState('')
  const [name,rename]=useState('')
  const [,refresh]=useState(0)
  const conflict=room.status==='版本冲突'
  const error=room.status==='保存失败，点击重试'
  async function run(fn:()=>Promise<unknown>){
    setBusy(true);tell('')
    try{await fn();list(await room.history())}
    catch(e){tell(e instanceof TypeError?'网络不可用，请稍后重试':(e as Error).message)}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    let active=true
    if(dialog.current?.open&&!busy)void room.history().then(rows=>{if(active)list(rows)}).catch(()=>{if(active)tell('历史记录暂时无法读取')})
    return ()=>{active=false}
  },[room,room.updated])
  function open(){
    dialog.current?.showModal()
    if(error){void run(()=>room.save(true));return}
    tell('')
    void room.history().then(list).catch(()=>tell('历史记录暂时无法读取'))
  }
  return <>
    <button className="room-dock" onClick={open} data-warning={conflict||error}>
      <span>小屋存档</span><small>{room.status}</small>
    </button>
    <dialog ref={dialog} className="room-sheet" aria-label="小屋存档">
      <div className="shelf"><div><small>MY ROOM　 /　 仅自己可见</small><h2>小屋存档</h2></div>
      <button aria-label="关闭存档" onClick={()=>dialog.current?.close()}>×</button></div>
      <div className="shelf"><span role="status">{room.status}　{room.updated?stamp(room.updated):''}</span>
        {!conflict&&<button disabled={busy} onClick={()=>void run(()=>room.save(true))}>{error?'重试保存':'立即保存'}</button>}</div>
      {(message||room.detail)&&<p role="alert">{message||room.detail}</p>}
      {conflict&&<div className="warning"><p>已暂停自动保存。可以先导出当前布置，再读取另一端的版本。</p>
        <button onClick={()=>room.download()}>导出当前布置</button>
        <button disabled={busy} onClick={()=>{if(confirm('用账户最新版本替换当前布置？'))void run(()=>room.reload())}}>读取最新版本</button></div>}
      <fieldset disabled={busy||conflict}>
        <h3>人物与视角</h3>
        {([['speed','行走速度',.6,1.5],['distance','跟随距离',2,4],['brightness','环境亮度',.6,1.4]] as const).map(([key,label,min,max])=>
          <label className="setting" key={key}>{label}
            <input type="range" aria-label={label} min={min} max={max} step=".01" value={room.settings[key]}
              onChange={e=>{room.settings[key]=Number(e.target.value);refresh(v=>v+1)}}/>
            <output>{key==='distance'?room.settings[key].toFixed(2)+' m':Math.round(room.settings[key]*100)+'%'}</output>
          </label>)}
        <h3>房间方案</h3>
        <div className="shelf"><input placeholder="副本名称" maxLength={36} value={name} onChange={e=>rename(e.target.value)}/>
          <button disabled={!name.trim()} onClick={()=>void run(async()=>{if(await room.save(true,name.trim()))rename('')})}>保存副本</button></div>
        <div className="shelf">
          <button onClick={()=>room.download()}>导出 JSON</button>
          <label className="upload">导入 JSON<input type="file" accept=".json" onChange={e=>{
            const f=e.target.files?.[0];e.target.value=''
            if(f&&confirm('导入方案并保存到当前账户？'))void run(async()=>{
              if(f.size>262144)throw Error('方案超过 256 KiB')
              await room.importPlan(await f.text())
            })
          }}/></label>
          <button onClick={()=>{if(confirm('恢复为初始小屋并保存？'))void run(()=>room.defaults())}}>恢复默认</button>
        </div>
        <h3>历史版本</h3>
        <small>保留最近 20 次普通保存和最多 10 份具名副本</small>
        {!versions.length&&<p>保存后可在这里恢复之前的布置。</p>}
        {versions.map(v=><div className="shelf revision" key={v.version}>
          <div>{v.label||'小屋'} · V{v.version}<br/><small>{stamp(v.created_at)}</small></div>
          {v.label&&<button onClick={()=>{if(confirm('移除这份副本？当前布置保持不变。'))void run(()=>room.removeCopy(v.version))}}>移除</button>}
          <button onClick={()=>{if(confirm('恢复这份方案并另存为新版本？'))void run(()=>room.restore(v.version))}}>恢复</button>
        </div>)}
      </fieldset>
    </dialog>
  </>
}
