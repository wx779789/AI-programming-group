import {audio} from './audio/mixer'
import {Volume2,VolumeX,ChevronRight,MonitorSmartphone,KeyRound,Link2,Database,ArrowLeft,ChevronDown,SquarePen,Images,House,ShieldCheck,LockKeyhole,SlidersHorizontal,LogOut} from 'lucide-react'
import {Center} from './Center'
import {Session} from './Media'
import {useEffect, useState, useRef, type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal} from 'react-dom'
import {App} from './main'
import {check} from './profileStorage'
import type {Profile} from './content'
type ResumeData={revision:number;profile:Profile|null;token:string}
import './account.css'
import {Archive} from './room/archive'
import {RoomTools} from './room/RoomTools'

const root=document.getElementById('root')!
function LoginSound(){
  const active=()=>audio.running&&!audio.prefs.mute
  const [on,setOn]=useState(active)
  useEffect(()=>{
    const sync=()=>setOn(active())
    sync()
    window.addEventListener('world-sound',sync)
    return ()=>window.removeEventListener('world-sound',sync)
  },[])
  const Icon=on?Volume2:VolumeX
  return <button type="button" data-sound-toggle="" aria-label={on?'静音':'开启声音'} onClick={()=>{
    if(on)audio.save({mute:true})
    else {audio.enable();audio.ui('success')}
  }}><Icon size={17}/><span>{on?'声音已开':'开启声音'}</span></button>
}

const body=document.body
// 表单覆盖小屋期间，空格、滚轮和快捷键只交给表单，不会同时触发漫游。
for(const type of ['keydown','wheel','touchstart','touchend']){
  window.addEventListener(type,e=>{
    if(body.dataset.gate)e.stopImmediatePropagation()
  },true)
}

type Mode='world'|'login'|'register'|'reset'|'home'|'devices'|'password'|'close'|'recovery'
type Account={avatar:string;room:string;username:string;nickname:string;version:number;csrf:string;visibility:string}
type Result=Account & {recovery_code?:string}
type Device={id:string;device:string;created_at:number;current:boolean}
const titles:Record<Mode,string>={
  world:'进入小屋',login:'欢迎回来',register:'创建账户',reset:'找回密码',home:'我的账户',devices:'登录设备',
  password:'修改密码',close:'注销账户',recovery:'请保存恢复码',
}

class ApiError extends Error {
  constructor(readonly status:number,message:string){super(message)}
}

async function api<T>(path:string,method='GET',data?:object,token='',keepalive=false):Promise<T>{
  const result=await fetch('/api/v1'+path,{
    method,keepalive,credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json','X-World-Request':'1','X-CSRF-Token':token},
    body:data?JSON.stringify(data):undefined,
  })
  const json=result.status===204 ? null : await result.json()
  if(!result.ok)throw new ApiError(result.status,json?.detail||'请稍后再试')
  return json
}

function Password({label,name,old=false}:{label:string;name:string;old?:boolean}){
  const [show,set]=useState(false)
  return <label>{label}
    <span className="password"><input name={name} type={show?'text':'password'} required
      autoComplete={old?'current-password':'new-password'} maxLength={128} minLength={old?1:15}
      placeholder={old?'输入当前密码':'至少 15 个字符，可用长短语'}/>
      <button type="button" onClick={()=>set(!show)} aria-pressed={show}>{show?'隐藏':'显示'}</button>
    </span></label>
}

function AccountPanel(){
  const [center,panel]=useState('')
  const [services,setServices]=useState({phone:false,email:false,wechat:false})
  const [announcement,announce]=useState('')
  useEffect(()=>{
    void api<typeof services>('/providers').then(setServices).catch(()=>{})
    void api<{announcement?:string}>('/site').then(r=>announce(r.announcement||'')).catch(()=>{})
  },[])
  function jump(where:string){
    show('world')
    const start=Date.now()
    let clicked=false
    const id=setInterval(()=>{
      if(Date.now()-start>15000){clearInterval(id);return}
      if(body.dataset.gate)return
      if(where==='人物'){document.querySelector<HTMLButtonElement>('.room-dock')?.click();clearInterval(id);return}
      if(body.dataset.world!=='resume'){
        if(!clicked){document.getElementById('toResume')?.click();clicked=true}
        return
      }
      if(where==='编辑')document.querySelector<HTMLButtonElement>('.edit-trigger')?.click()
      if(where==='作品')location.hash='works'
      clearInterval(id)
    },160)
  }
  const [live,setLive]=useState(false)
  const [failed,setFailed]=useState(false)
  const [leaving,fade]=useState(false)
  const [mode,setMode]=useState<Mode>('login')
  const [me,setMe]=useState<Account>()
  const [resume,setResume]=useState<ResumeData>()
  const [loadError,setLoadError]=useState(false)
  const [busy,lock]=useState(true)
  const [notice,tell]=useState('')
  const [code,setCode]=useState('')
  const [devices,list]=useState<Device[]>([])
  const channel=useRef<BroadcastChannel|null>(null)
  const epoch=useRef(0)

  // 身份仅随 HttpOnly 会话传递。凭据和账户资料不写入浏览器存储。
  function show(next:Mode,msg=''){
    if(body.dataset.gate==='waiting'&&next!==mode&&next!=='world')audio.ui('page')
    if(next==='world'&&body.hasAttribute('data-live')&&!failed&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      // 等原表单淡出后再卸载，避免输入框瞬间消失导致卡片跳变。
      fade(true)
      return
    }
    fade(false)
    setMode(next);tell(msg)
    if(next!=='recovery')setCode('')
    if(next!=='devices')list([])
  }
  useEffect(()=>{
    const ready=()=>setLive(true)
    window.addEventListener('room-ready',ready)
    if(body.hasAttribute('data-live'))ready()
    const observer=new MutationObserver(()=>{
      if(root.querySelector('[data-mode=fallback]'))setFailed(true)
    })
    observer.observe(root,{subtree:true,attributes:true,attributeFilter:['data-mode']})
    return ()=>{observer.disconnect();window.removeEventListener('room-ready',ready)}
  },[])
  // 目前服务器只提供这套已绑定的模板。未知模板不能悄悄替换为其他人的房间。
  const supported=!me||(me.avatar==='f2516649'&&me.room==='cozy-v1')
  const token=me?.csrf
  useEffect(()=>{
    if(me)body.dataset.viewer=me.username
    return ()=>{delete body.dataset.viewer}
  },[me?.username])
  useEffect(()=>{
    let active=true
    setLoadError(false)
    setResume(undefined)
    if(token)void api<{revision:number;content:Omit<Profile,'profileId'>|null}>('/me/resume','GET',undefined,token).then(data=>{
      if(active)setResume({token,revision:data.revision,profile:data.content?check({...data.content,profileId:'account'},'account'):null})
    }).catch(()=>{if(active)setLoadError(true)})
    return ()=>{active=false}
  },[token])
  async function saveResume(data:Profile){
    if(!resume||resume.token!==token)throw Error('请重新登录')
    const version=epoch.current
    const {profileId,...content}=data
    const body={revision:resume.revision,content}
    if(new Blob([JSON.stringify(body)]).size>12*1024*1024)throw Error('内容超过 12 MB，请减少图片后重试')
    try{
      const out=await api<{revision:number}>('/me/resume','PUT',body,token)
      if(version!==epoch.current)throw Error('账户已切换')
      setResume({...resume,revision:out.revision,profile:data})
    }catch(e){
      if(e instanceof ApiError&&(e.status===401||e.status===403))clear('请重新登录')
      throw e instanceof ApiError?e:Error('未确认保存，请检查连接后重试')
    }
  }
  const [archive,setArchive]=useState<{token:string;room:Archive}>()
  const [,redraw]=useState(0)
  const [roomError,setRoomError]=useState(false)
  const room=archive?.token===token?archive?.room:undefined
  useEffect(()=>{
    setRoomError(false);setArchive(undefined)
    if(!live||!token||!supported)return
    let active=true
    const store=new Archive(token,api,()=>redraw(v=>v+1))
    void store.start().then(()=>{if(active)setArchive({token,room:store})})
      .catch(()=>{if(active)setRoomError(true)})
    return ()=>{active=false;store.dispose()}
  },[live,token,supported])
  const canEnter=(!token||!!room)&&live&&!failed&&supported&&(!token||resume?.token===token)
  useEffect(()=>{
    if((mode==='world'||leaving)&&canEnter){
      if(body.dataset.gate==='waiting'){body.dataset.gate='entering';audio.ui('success')}
      else if(body.dataset.gate==='settings')delete body.dataset.gate
      root.inert=false
    }
    if(leaving&&(canEnter||failed||roomError||loadError||!supported)){
      const timer=setTimeout(()=>{fade(false);setCode('');tell('');setMode('world')},660)
      return ()=>clearTimeout(timer)
    }
  },[mode,canEnter,leaving,failed,roomError,loadError,supported])
  function clear(msg=''){
    if(body.dataset.gate!=='waiting'||room){
      // 销毁整套临时场景，换号时不继承上一位用户的家具、镜头或履历。
      body.dataset.gate='waiting'
      root.inert=true
      location.replace(location.pathname)
    }
    panel('')
    room?.dispose()
    setResume(undefined)
    epoch.current++
    setMe(undefined);show('login',msg);lock(false)
  }
  async function load(){
    const version=++epoch.current
    try{
      const data=await api<Account>('/me')
      if(version===epoch.current){setMe(data);show('world')}
    }catch(e){
      if(version===epoch.current)clear(e instanceof ApiError&&e.status===401?'':'账户服务连接失败，请检查后端并刷新。')
    }finally{if(version===epoch.current)lock(false)}
  }
  useEffect(()=>{
    const bus=new BroadcastChannel('world-session')
    channel.current=bus
    bus.onmessage=()=>clear('其他标签页已切换账户，请刷新。')
    const restore=(event:PageTransitionEvent)=>{if(event.persisted)location.reload()}
    const check=async()=>{
      if(!me||document.hidden||busy)return
      const version=epoch.current
      try{
        const data=await api<Account>('/me')
        if(epoch.current===version&&data.csrf!==me.csrf)clear('会话有变化，请刷新。')
      }catch(e){
        if(epoch.current===version&&e instanceof ApiError&&e.status===401)clear('登录已失效，请重新登录。')
      }
    }
    const poll=setInterval(check,30000)
    window.addEventListener('pageshow',restore)
    document.addEventListener('visibilitychange',check)
    return ()=>{bus.close();clearInterval(poll);window.removeEventListener('pageshow',restore);document.removeEventListener('visibilitychange',check)}
  },[me,busy])
  useEffect(()=>{void load()},[])

  async function act(work:(version:number)=>Promise<void>){
    if(busy||leaving)return
    const version=epoch.current
    lock(true);tell('')
    try{await work(version)}
    catch(e){
      if(version!==epoch.current)return
      if(body.dataset.gate==='waiting')audio.play('tap','ui',0.8,0,0.72)
      if(me&&e instanceof ApiError&&e.status===401)clear('会话已过期，请重新登录。')
      else tell(e instanceof ApiError?e.message:'暂时无法连接账户服务，请重试。')
    }finally{if(version===epoch.current)lock(false)}
  }
  function revoke(id?:string){
    void act(async version=>{
      if(id)await api('/me/sessions/'+id,'DELETE',undefined,me?.csrf)
      const sessions=await api<Device[]>('/me/sessions')
      if(version===epoch.current){list(sessions);show('devices',id?'已撤销登录。':'')}
    })
  }
  function exit(remove=false,password?:string){
    void act(async version=>{
      if(!remove&&room&&!await room.save()&&!confirm('小屋尚未保存。确定放弃未保存的布置并退出？'))return
      await api(remove?'/me':'/auth/logout',remove?'DELETE':'POST',remove?{password}:undefined,me?.csrf)
      if(version===epoch.current){
        channel.current?.postMessage('changed')
        clear(remove?'账户已注销。':'已安全退出。')
      }
    })
  }

  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    const read=(name:string)=>String(fields.get(name)||'')
    const username=read('username').trim(),password=read('password'),remember=fields.has('remember')
    if(mode==='close'){exit(true,password);return}
    void act(async version=>{
      if(mode==='home'&&me){
        const out=await api<Account>('/me','PATCH',{nickname:read('nickname'),version:me.version},me.csrf)
        if(version===epoch.current){setMe(out);rename(false);tell('昵称已保存，仅自己可见。')}
        return
      }
      if(mode==='password'&&room&&!await room.save())throw new ApiError(409,'请先处理小屋存档问题')
      const data=mode==='password'?{password,new_password:read('new_password')}:
        mode==='reset'?{username,recovery_code:read('code').trim(),new_password:read('new_password')}:
          {username,password,remember}
      const out=await api<Result>(mode==='password'?'/me/password':'/auth/'+mode,'POST',data,me?.csrf)
      if(version!==epoch.current)return
      channel.current?.postMessage('changed')
      // 恢复码只在单独的确认页短暂展示，不塞入持久账户对象。
      const {recovery_code,...account}=out
      setMe(mode==='reset'?undefined:account)
      if(recovery_code){setCode(recovery_code);show('recovery')}
      else show('world')
    })
  }

  const [editingName,rename]=useState(false)
  useEffect(()=>{rename(false)},[mode])
  useEffect(()=>{
    function back(e:KeyboardEvent){
      if(e.key!=='Escape'||busy||body.dataset.gate!=='settings')return
      if(center)panel('')
      else if(editingName)rename(false)
      else if(mode==='home')show('world')
      else if(mode!=='recovery')show('home')
    }
    document.addEventListener('keyup',back)
    return ()=>document.removeEventListener('keyup',back)
  })
  const [menu,toggle]=useState(false)
  useEffect(()=>{
    if(!menu)return
    const ctrl=new AbortController(),signal=ctrl.signal
    window.addEventListener('pointerdown',e=>{if(!(e.target as Element).closest('.my-space'))toggle(false)},{signal,capture:true})
    window.addEventListener('keydown',e=>{if(e.key==='Escape'||e.code==='KeyP')toggle(false)},{signal})
    return ()=>ctrl.abort()
  },[menu])
  function settings(tab=''){
    toggle(false);body.dataset.gate='settings';root.inert=true;show('home');panel(tab)
  }
  const avatar=<span className="portrait-chip" aria-hidden="true">{resume?.profile?.photo?<img src={resume.profile.photo} alt=""/>:(me?.nickname||me?.username||'').slice(0,1).toUpperCase()}</span>
  const anonymous=mode==='login'||mode==='register'||mode==='reset'
  const inWorld=mode==='world'
  const loadingResume=leaving&&!!token&&resume?.token!==token
  return <>
    {center&&<Center initial={center} token={token||''} username={me?.username} close={()=>panel('')} services={services} api={api}/>}
    {createPortal(<Session.Provider value={token||''}><App remote={resume&&resume.token===token?{profile:resume.profile,save:saveResume}:undefined} displayName={me?.nickname||me?.username}/></Session.Provider>,root)}
    {inWorld&&room&&<RoomTools room={room}/>}
    {inWorld&&<div className="my-space">
      <button className="account-toggle" aria-expanded={menu} onClick={()=>me?toggle(!menu):location.replace(location.pathname)}>
        {me&&avatar}{me?'我的':'登录'}<ChevronDown size={15}/></button>
      {menu&&me&&<div className="my-list">
       <div>{avatar}<div><strong>{resume?.profile?.name||me.nickname||me.username}</strong><small>{resume?.profile?.field||resume?.profile?.intro||'@'+me.username}</small></div></div>
       <button onClick={()=>{toggle(false);jump('编辑')}}><SquarePen/>编辑个人主页</button>
       <button onClick={()=>{toggle(false);jump('作品')}}><Images/>我的作品</button>
       <button onClick={()=>{toggle(false);document.querySelector<HTMLButtonElement>('.room-dock')?.click()}}><House/>我的小屋</button>
       <hr/>
       <button onClick={()=>settings()}><ShieldCheck/>账户与安全</button>
       <button onClick={()=>settings('隐私管理')}><LockKeyhole/>隐私设置</button>
       <button onClick={()=>{toggle(false);jump('人物')}}><SlidersHorizontal/>偏好设置</button>
       <hr/><button onClick={()=>{toggle(false);exit()}}><LogOut/>退出登录</button>
      </div>}
    </div>}
    <main data-screen={mode} inert={!!center||((inWorld||leaving)&&canEnter)} className={(inWorld||leaving)&&canEnter?'leaving':''}>
    <header><strong>HELLO.</strong><LoginSound/>{(anonymous||mode==='home'||inWorld&&!me)&&<button className="guest" disabled={busy||leaving} onClick={()=>me?show('world'):inWorld?show('login'):show('world')}>{me?'返回小屋':inWorld?'返回登录':'游客体验 ↗'}</button>}</header>
    <div className="greeting"><div>MY PERSONAL WORLD</div><h1>WELCOME <br/>HOME.</h1><p>欢迎回到你的个人世界。</p></div>
    <section aria-busy={busy}>
      {mode==='home'?<button className="account-back" onClick={()=>show('world')}><ArrowLeft size={16}/>返回小屋</button>:<div className="bar"><span>PERSONAL SPACE</span><small>仅自己可见</small></div>}
      <h2>{titles[mode]}</h2>
      {inWorld&&<p role="status">{roomError?'小屋存档读取失败，请刷新重试。':loadError?'私人履历读取失败，请刷新重试。':!supported?'当前客户端不支持该角色或房间模板。':failed?'3D 场景加载失败，请开启硬件加速后重试。':'正在准备小屋…'}</p>}
      {me&&inWorld&&(!supported||failed||roomError||loadError)&&<button onClick={()=>exit()}>退出登录</button>}
      {(failed||roomError||loadError)&&inWorld&&<button onClick={()=>location.reload()}>重新加载</button>}
      <form key={mode} onSubmit={submit} onFocusCapture={e=>{
        if(anonymous&&e.target instanceof HTMLInputElement)audio.ui('tap')
      }}>
        <fieldset disabled={busy||leaving}>
          {anonymous&&<>
            <label>用户名<input name="username" required autoComplete="username" pattern={mode==='login'?undefined:'[A-Za-z0-9_]{3,32}'} placeholder={mode==='login'?'用户名或已绑定邮箱':'3–32 位字母、数字或下划线'} maxLength={mode==='login'?96:32}/></label>
            {mode==='reset'?<>
              <label>一次性恢复码<input required name="code" autoComplete="off" placeholder="注册或改密时保存的恢复码"/></label>
              <Password name="new_password" label="新密码"/>
            </>:<>
              <Password name="password" label="密码" old={mode==='login'}/>
              <div className="row"><label><input type="checkbox" name="remember"/> 记住我 30 天</label>
                {mode==='login'&&<button type="button" onClick={()=>show('reset')}>忘记密码？</button>}
              </div>
            </>}
            <button className="primary">{mode==='login'?'登录':mode==='register'?'注册并登录':'重设密码'} <span>→</span></button>
            <button type="button" onClick={()=>show(mode==='login'?'register':'login')}>{mode==='login'?'创建账户':'返回登录'}</button>
          </>}
          {mode==='login'&&<div className="providers">
            <button type="button" disabled={!services.wechat} onClick={()=>panel('隐私管理')}>微信扫码登录</button><button type="button" disabled={!services.phone&&!services.email} onClick={()=>panel('隐私管理')}>手机号登录{services.email?' / 邮箱':''}</button>
            {!services.wechat&&!services.phone&&<small>微信与短信服务暂未开通</small>}
          </div>}
          {mode==='recovery'&&<>
            <p>请把这枚一次性恢复码存入密码管理器。关闭后无法再次查看，旧恢复码已失效。</p>
            <code>{code}</code>
            <button type="button" className="primary" onClick={()=>show(me?body.dataset.gate==='settings'?'home':'world':'login')}>已保存，{me?'继续':'返回登录'}</button>
          </>}
          {me&&mode==='home'&&<>
            <div className="identity-card">{avatar}<div><strong>{me.nickname||resume?.profile?.name||me.username}</strong><small>@{me.username}</small></div>
             <button aria-label="编辑昵称" type="button" onClick={()=>rename(!editingName)}><SquarePen size={17}/></button></div>
            {editingName&&<div className="edit-name"><label>私人昵称<input autoFocus name="nickname" required maxLength={48} defaultValue={me.nickname} placeholder="怎么称呼你？"/></label>
            <button className="primary">保存昵称</button></div>}
            <div className="preferences">
              <small>安全与登录</small>
              <button type="button" onClick={()=>revoke()}><MonitorSmartphone/>登录设备<ChevronRight/></button>
              <button type="button" onClick={()=>show('password')}><KeyRound/>修改密码<ChevronRight/></button>
              <button type="button" onClick={()=>panel('账户绑定')}><Link2/>账户绑定<ChevronRight/></button>
              <small>个人空间</small>
              <button type="button" onClick={()=>jump('主页')}><House/>我的主页<ChevronRight/></button>
              <button type="button" onClick={()=>panel('隐私管理')}><LockKeyhole/>隐私管理<ChevronRight/></button>
              <button type="button" onClick={()=>panel('数据管理')}><Database/>数据管理<ChevronRight/></button>
            </div>
            <div className="row account-exit"><button type="button" onClick={()=>exit()}><LogOut size={16}/>退出登录</button>
            <button type="button" onClick={()=>show('close')}>注销账户</button></div>
          </>}
          {me&&mode==='devices'&&<>
            <div className="devices">{devices.map(d=><div className="row" key={d.id}><MonitorSmartphone size={19}/><span>{d.device}<time>{new Date(d.created_at*1000).toLocaleString()}</time></span>{d.current?<b>本机</b>:<button type="button" onClick={()=>revoke(d.id)}>退出</button>}</div>)}</div>
            <button type="button" className="primary" disabled={devices.length<2} onClick={()=>revoke('others')}>退出其他设备</button>
          </>}
          {me&&(mode==='password'||mode==='close')&&<>
            {mode==='close'&&<p>将永久删除本账户及其关联记录，所有设备都会退出。此操作无法撤销。</p>}
            <Password name="password" label="当前密码" old/>
            {mode==='password'&&<Password name="new_password" label="新密码"/>}
            <button className="primary">{mode==='close'?'永久注销账户':'更新密码并退出其他设备'}</button>
          </>}
          {me&&['devices','close','password'].includes(mode)&&<button type="button" onClick={()=>show('home')}>返回我的账户</button>}
        </fieldset>
      </form>
      <div role="status">{loadingResume?'正在读取私人履历…':notice}</div>
    </section>
    <footer>{announcement||'本地版 · 登录后自动保存小屋和站位，游客布置仅本次有效。'}</footer>
  </main></>
}
createRoot(document.getElementById('account')!).render(<AccountPanel/>)
