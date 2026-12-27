import {useEffect,useState} from 'react'
import {Public,type DocumentData} from './Public'
import {Session} from './Media'
type Request=<T>(path:string,method?:string,data?:object,token?:string)=>Promise<T>
type Services={phone?:boolean;email?:boolean;wechat?:boolean}
type Options=Record<string,boolean|string|number|string[]>
type Info={setup:boolean;admin:boolean;revision:number;roomVersion:number;options:Options;views:number;expires:number;viewers:string[];backups:number[];identities:Record<string,string>;used:number;quota:number;assets:{id:string;size:number;used:boolean}[]}
type Dashboard={users:number;new:number;active:number;rooms:number;projects:number;bytes:number;status:string;accounts:{username:string;suspended:boolean;blocked:boolean;visibility:string}[];events:{event:string;time:number}[]}
const flags={profile:'个人介绍、头像与标题',name:'姓名及英文名',education:'学校、院系及专业',birth:'出生年份',quotes:'名言',experiences:'已勾选经历及全部技能',projects:'已勾选作品及附件',contacts:'已勾选联系方式',room:'参观小屋布局',download:'显示 PDF 下载入口',stats:'统计本次发布的浏览量'}
const mb=(v:number)=>(v/1048576).toFixed(2)+' MB'
function save(blob:Blob,name:string){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
export function Center({initial,token,api,services,close,username}:{initial:string;token:string;api:Request;services:Services;close:()=>void;username?:string}){
 const [tab,pick]=useState(token?initial:'验证登录')
 const [info,set]=useState<Info>(),[opts,options]=useState<Options>({}),[names,allow]=useState('')
 const [notice,say]=useState(''),[busy,lock]=useState(false),[url,link]=useState('')
 const [preview,show]=useState<DocumentData>(),[admin,report]=useState<Dashboard>()
 const [address,addr]=useState(''),[code,otp]=useState(''),[password,pass]=useState(''),[reset,change]=useState(false)
 const [seconds,tick]=useState(0),[site,config]=useState({announcement:'',speed:1,brightness:1,distance:3,sofa:'#906545',furniture:{} as Record<string,string>})
 const [item,choose]=useState('F18')
 const call=<T,>(path:string,method='GET',data?:object)=>api<T>(path,method,data,token)
 async function refresh(){
  const i=await call<Info>('/me/center')
  set(i);options({visibility:'private',hours:24,...i.options,revision:i.revision,roomVersion:i.roomVersion});allow(i.viewers.join(','))

 }
 async function run(fn:()=>Promise<void>){
  lock(true);say('')
  try{await fn()}catch(e){say((e as Error).message)}finally{lock(false)}
 }
 useEffect(()=>{if(token)void run(refresh)},[token])
 useEffect(()=>{if(seconds){const t=setTimeout(()=>tick(seconds-1),1000);return ()=>clearTimeout(t)}},[seconds])
 const body={...opts,viewers:names.split(/[,，\s]+/).filter(Boolean)}
 const purpose=token?'bind':reset?'reset':'login'
 const update=(k:string,v:string|boolean|number)=>{options({...opts,[k]:v});show(undefined);link('')}
 async function manage(action:string,user?:string){
  if(!confirm('执行管理操作并记入审计？'))return
  await call('/admin','POST',{action,password,username:user||'',config:user?undefined:site})
  pass('');report(await call('/admin'));say('操作已记录')
 }
 return <div className="center-layer"><div role="dialog" aria-label="个人中心" className="center-panel">
 <div className="row"><small>PERSONAL WORLD　/　{username||'登录'}</small><button onClick={close}>关闭 ×</button></div>
 {token&&<nav>{['隐私管理','数据管理','账户绑定',...(info?.admin?['管理员后台']:[])].map(t=><button key={t} aria-pressed={t===tab} disabled={busy} onClick={()=>{
  pick(t);say('');pass('');show(undefined)
  if(t==='管理员后台')void run(async()=>{report(await call('/admin'));const defaults=await call<Partial<typeof site>>('/site');config({...site,...defaults})})
 }}>{t}</button>)}</nav>}
 <h2>{tab}</h2>
 <p role="status">{notice}</p>
 <fieldset disabled={busy}>
 {info&&tab==='隐私管理'&&<>
 <p>草稿 v{info.revision} · 已发布 {info.options.revision??'无'} · 浏览 {info.views}</p>
 <label>访问范围<select value={String(opts.visibility)} onChange={e=>update('visibility',e.target.value)}>
 <option value="private">完全私密</option><option value="public">所有访客</option><option value="link">仅分享链接</option><option value="allowlist">指定账户</option></select></label>
 {opts.visibility==='link'&&<label>有效小时数（1–720）<input type="number" min={1} max={720} value={Number(opts.hours)} onChange={e=>update('hours',+e.target.value)}/></label>}
 {opts.visibility==='allowlist'&&<label>允许访问的用户名，用逗号分隔<input value={names} onChange={e=>{allow(e.target.value);show(undefined)}}/></label>}
 <div className="choices">{Object.entries(flags).map(([k,v])=><label key={k}><input type="checkbox" checked={!!opts[k]} onChange={e=>update(k,e.target.checked)}/>{v}</label>)}</div>
 <p>经历、作品和联系方式需在编辑器同时勾选展示与允许发布。请检查自由文本、附件和图片中的敏感信息。重新发布会使旧分享密钥失效。</p>
 <button onClick={()=>run(async()=>show(await call('/me/preview','POST',body)))}>访客视角预览</button>
 <button disabled={!preview||opts.visibility==='private'} className="primary" onClick={()=>run(async()=>{
 const result=await call<{path:string}>('/me/publication','PUT',body)
 link(location.origin+result.path);show(undefined);await refresh();say('已发布，请妥善保存分享地址')
 })}>确认发布</button>
 <button onClick={()=>run(async()=>{await call('/me/publication','DELETE');link('');show(undefined);await refresh();say('已撤销分享，主页完全私密')})}>撤销分享并设为私密</button>
 {info.expires>0&&<p>有效至 {new Date(info.expires*1000).toLocaleString()}，完整密钥仅发布时显示。</p>}
 {(url||['allowlist','public'].includes(String(info.options.visibility)))&&<a href={url||'/u/'+username} target="_blank" rel="noopener">{url||location.origin+'/u/'+username}</a>}
 {url&&<button onClick={()=>run(async()=>{await navigator.clipboard.writeText(url);say('分享地址已复制')})}>复制分享链接</button>}
 {preview&&<Session.Provider value={token}><Public data={preview}/></Session.Provider>}
 </>}
 {info&&tab==='数据管理'&&<>
 <p>视频 {mb(info.used)} / {mb(info.quota)} · 履历含图片单版限 12 MB。最近 5 份手动备份保存在数据库，视频单独下载。</p>
 <button onClick={()=>run(async()=>save(new Blob([JSON.stringify(await call('/me/export'))],{type:'application/json'}),'private-world.json'))}>导出个人数据</button>
 <button onClick={()=>run(async()=>{await call('/me/backups','POST');await refresh();say('已备份当前草稿')})}>备份个人主页</button>
 {info.backups.map(v=><button key={v} onClick={()=>run(async()=>{if(confirm('用此版本覆盖当前草稿并重载？')){await call('/me/backups/'+v,'POST',{revision:info.revision});location.reload()}})}>恢复版本 v{v}</button>)}
 {info.assets.map(a=><button key={a.id} onClick={()=>run(async()=>{const r=await fetch('/api/v1/me/assets/'+a.id,{headers:{'X-CSRF-Token':token}});if(!r.ok)throw Error('视频不存在');const b=await r.blob();save(b,a.id+'.'+b.type.split('/')[1])})}>下载 {a.id.slice(0,6)} · {mb(a.size)} · {a.used?'已引用':'未使用'}</button>)}
 <button onClick={()=>run(async()=>{if(confirm('删除所有未被草稿、备份、发布引用的视频？其他窗口未保存的视频也将被移除。')){await call('/me/assets','DELETE');await refresh()}})}>清理未使用视频</button>
 <p>账户默认私密。安全事件保留 30 天，不保存鼠标轨迹、按键记录和验证码原文。注销账户会删除关联数据，已下载的副本无法撤回。</p>
 </>}
 {(tab==='账户绑定'||!token)&&<>
 <p>{token?'换绑需验证当前密码及新地址。':'首次验证会创建独立账户，请设置至少 15 位密码。已有账户可留空。'}</p>
 {token&&<label>{info?.setup?"首次设置密码（至少 15 位）":"当前密码"}<input type="password" value={password} onChange={e=>pass(e.target.value)}/></label>}
 {info?.setup&&<button onClick={()=>run(async()=>{const r=await call<{recovery_code:string}>('/me/initial-password','POST',{password});await refresh();pass('');say('请保存恢复码 '+r.recovery_code)})}>设置登录密码</button>}
 {info&&Object.entries(info.identities).map(([k,v])=><button key={k} onClick={()=>run(async()=>{await call('/me/identities/'+k,'DELETE',{password});await refresh()})}>{v} · 解绑 {k}</button>)}
 {!token&&<label><input type="checkbox" checked={reset} onChange={e=>change(e.target.checked)}/>找回密码</label>}
 <label>手机号或邮箱<input value={address} onChange={e=>addr(e.target.value)}/></label>
 <button disabled={!!seconds||!(address.includes('@')?services.email:services.phone)} onClick={()=>run(async()=>{await call('/auth/code','POST',{address,purpose});tick(60)})}>{seconds?seconds+' 秒':'获取验证码'}</button>
 <label>验证码<input value={code} onChange={e=>otp(e.target.value)} maxLength={6}/></label>
 {!token&&<label>新密码<input type="password" value={password} onChange={e=>pass(e.target.value)}/></label>}
 <button disabled={code.length!==6} onClick={()=>run(async()=>{
 const r=await call<{recovery_code?:string}>('/auth/verify','POST',{purpose,address,code,...(token?{password}:{new_password:password||undefined})})
 if(r.recovery_code){say('请保存恢复码并返回登录 '+r.recovery_code);pass('');otp('');return}
 if(!token){new BroadcastChannel('world-session').postMessage('changed');location.reload();return}
 await refresh();say('绑定成功');pass('');otp('')
 })}>{token?'验证并绑定':reset?'重置密码':'验证登录'}</button>
 <button disabled={!services.wechat} onClick={()=>run(async()=>{location.assign((await call<{url:string}>('/auth/wechat','POST',token?{password}:{})).url)})}>微信扫码{token?'绑定':'登录'}</button>
 <small>{!services.phone&&'短信未开通　'}{!services.email&&'邮箱验证未开通　'}{!services.wechat&&'微信未开通'}</small>
 </>}
 {tab==='管理员后台'&&admin&&<>
 <p>{admin.status} · 用户 {admin.users} · 今日新增（24h）{admin.new} · 7 日登录 {admin.active} · 作品 {admin.projects} · 房间 {admin.rooms} · 视频 {mb(admin.bytes)}</p>
 <label>管理员当前密码<input type="password" value={password} onChange={e=>pass(e.target.value)}/></label>
 <label>网站公告<input value={site.announcement} onChange={e=>config({...site,announcement:e.target.value})}/></label>
 {(['brightness','speed','distance'] as const).map((k,i)=><label key={k}>{['房间亮度','人物步速','镜头距离'][i]}<input type="number" step=".1" value={site[k]} onChange={e=>config({...site,[k]:+e.target.value})}/></label>)}
 <label>公共家具编号<input value={item} onChange={e=>choose(e.target.value.toUpperCase())}/></label><input type="color" value={site.furniture[item]||site.sofa} onChange={e=>config({...site,furniture:{...site.furniture,[item]:e.target.value}})}/>
 <button onClick={()=>run(()=>manage('configure'))}>更新默认模板和公告</button>
 {admin.accounts.map(a=><div className="row" key={a.username}>{a.username} · {a.visibility}
 <button onClick={()=>run(()=>manage(a.suspended?'resume':'suspend',a.username))}>{a.suspended?'解封':'暂停'}</button>
 <button onClick={()=>run(()=>manage(a.blocked?'unblock':'block',a.username))}>{a.blocked?'恢复发布':'撤下并禁发'}</button></div>)}
 {admin.events.map((e,i)=><small key={i}>{new Date(e.time*1000).toLocaleString()}　{e.event}</small>)}
 </>}
 </fieldset></div></div>
}
