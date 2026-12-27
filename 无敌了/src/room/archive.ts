import {initial,validate,type RoomData} from './state/model'
import type {studio} from './main'

type Home=ReturnType<typeof studio>
type View=Parameters<Home['restoreView']>[0]
type World=Home & {loadRoom:(data:RoomData,v:View)=>void}
type Snapshot={plan:Omit<RoomData,'furniture'>;furniture:RoomData['furniture'];view:View;settings:Home['preferences']}
type RecordData={version:number;updated:number;snapshot:Snapshot|null}
type Request=<T>(path:string,method?:string,data?:object,token?:string,keepalive?:boolean)=>Promise<T>
export type Revision={version:number;label:string;created_at:number}
export type Status='默认小屋'|'待保存'|'正在保存…'|'已保存'|'保存失败，点击重试'|'版本冲突'
const preset={avatar:'f2516649',speed:1,distance:2.97,brightness:1}
const start:View={x:4500,z:10400,yaw:Math.PI/2,pitch:0,mode:'follow'}
function pack(data:RoomData,view:View,settings:Home['preferences']):Snapshot{
  const {furniture,...plan}=data
  return {plan,furniture,view,settings:{...settings}}
}

// 每次会话单独持有控制器，不在浏览器的持久存储中缓存房间或凭据。
export class Archive{
  private home=(window as unknown as {roomStudio:World}).roomStudio
  private abort=new AbortController()
  private timer=0
  private interval=0
  private last=''
  private seen=''
  private entered=false
  private observed?:RoomData
  private cameraKey=''
  private mode:View['mode']='follow'
  private pending?:Promise<boolean>
  private version=1
  updated=0
  status:Status='默认小屋'
  detail=''
  constructor(private token:string,private api:Request,private notify:()=>void){}
  get settings(){return this.home.preferences}
  get data(){return this.home.store.data}
  private call<T>(path='',method='GET',body?:object,leaving=false){
    return this.api<T>('/me/room'+path,method,body,this.token,leaving)
  }
  private update(status:Status,detail=''){
    this.status=status;this.detail=detail
    if(!this.abort.signal.aborted)this.notify()
  }
  private capture(){
    const {walker,mode}=this.home
    if(mode!=='edit'&&document.body.dataset.world==='room')this.mode=mode
    const {x,z,yaw,pitch}=walker
    return pack(this.data,{x,z,yaw,pitch,mode:this.mode},this.settings)
  }
  private apply(s:Snapshot){
    const plan=validate({...s.plan,furniture:s.furniture})
    this.mode=s.view.mode
    this.home.loadRoom(plan,s.view)
    Object.assign(this.settings,s.settings)
    this.notify()
  }
  async start(){
    const row=await this.call<RecordData>()
    const {signal}=this.abort
    if(signal.aborted)return
    this.version=row.version
    this.updated=row.updated
    if(row.snapshot){
      this.apply(row.snapshot)
      this.update('已保存')
    }
    if(!row.snapshot){
      const site=await this.api<{brightness?:number;speed:number;distance:number;sofa:string;furniture:Record<string,string>}>('/site')
      if(signal.aborted)return
      if(site.brightness){
        const s=this.capture()
        Object.assign(s.settings,{brightness:site.brightness,speed:site.speed,distance:site.distance})
        s.furniture=s.furniture.map(f=>({...f,color:site.furniture[f.id]||(f.id==='F18'?site.sofa:f.color)}))
        this.apply(s)
      }
    }
    Object.assign(this.home.archive,{
      save:()=>this.save(true), download:()=>this.download(),
      importPlan:(raw:string)=>void this.importPlan(raw).catch(()=>this.home.ui.message('导入失败，请检查文件格式和网络'))
    })
    window.addEventListener('room-entered',()=>this.begin(),{signal})
    if(document.body.dataset.world==='room')this.begin()
    this.interval=window.setInterval(()=>this.check(),250)
    const leave=()=>{if(this.entered)void this.save(false,'',true)}
    window.addEventListener('pagehide',leave,{signal})
    document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()},{signal})
    window.addEventListener('online',()=>{if(this.status==='保存失败，点击重试')void this.save()},{signal})
    window.addEventListener('beforeunload',e=>{
      if(this.entered&&(this.pending||this.last!==JSON.stringify(this.capture()))){
        leave();e.preventDefault();e.returnValue=true
      }
    },{signal})
  }
  dispose(){
    this.abort.abort();clearTimeout(this.timer);clearInterval(this.interval)
    for(const action of ['save','download','importPlan'] as const)delete this.home.archive[action]
  }
  // 起身完成后才记录站位，避免把过场中的临时坐标存入账户。
  begin(){
    if(this.entered)return
    this.entered=true
    this.last=this.seen=JSON.stringify(this.capture())
  }
  private check(){
    if(document.body.dataset.world!=='room'||document.body.dataset.gate)return
    this.begin()
    // 家具事务会替换 data 引用，静止时只比较少量标量。
    const {walker,mode}=this.home
    const cameraKey=[mode,walker.x,walker.z,walker.yaw,walker.pitch,
      this.settings.brightness,this.settings.distance,this.settings.speed].join('/')
    if(this.observed===this.data&&cameraKey===this.cameraKey)return
    this.cameraKey=cameraKey;this.observed=this.data
    const next=JSON.stringify(this.capture())
    if(next===this.seen)return
    this.seen=next
    if(this.status==='版本冲突')return
    clearTimeout(this.timer)
    if(!this.pending)this.update(next===this.last?(this.updated?'已保存':'默认小屋'):'待保存')
    if(next!==this.last||this.pending)this.timer=window.setTimeout(()=>void this.save(),1300)
  }
  // 串行提交。前一个请求返回后再取最新场景，避免连续拖动时覆盖新操作。
  async save(force=false,label='',leaving=false):Promise<boolean>{
    if(!this.entered)return true
    if(this.pending){
      if(!await this.pending)return false
      return this.save(force,label,leaving)
    }
    if(this.abort.signal.aborted||this.status==='版本冲突')return false
    clearTimeout(this.timer)
    const snapshot=this.capture(),raw=JSON.stringify(snapshot)
    this.seen=raw
    if(!force&&raw===this.last){this.update(this.updated?'已保存':'默认小屋');return true}
    this.update('正在保存…')
    this.pending=this.call<RecordData>('','PUT',{version:this.version,snapshot,label},leaving)
      .then(row=>{
        this.version=row.version;this.updated=row.updated;this.last=raw
        this.update(JSON.stringify(this.capture())===raw?'已保存':'待保存')
        if(!this.abort.signal.aborted)this.check()
        return true
      }).catch(e=>{
        this.update(e.status===409?'版本冲突':'保存失败，点击重试',e.status?e.message:'连接中断，当前布置仍在页面中')
        return false
      }).finally(()=>{this.pending=undefined})
    return this.pending
  }
  history(){return this.call<Revision[]>('/versions')}
  removeCopy(v:number){return this.call('/versions/'+v,'DELETE')}
  async reload(){
    if(this.pending)await this.pending
    const row=await this.call<RecordData>()
    if(!row.snapshot||this.abort.signal.aborted)return
    clearTimeout(this.timer)
    this.apply(row.snapshot)
    this.version=row.version;this.updated=row.updated
    this.last=this.seen=JSON.stringify(this.capture())
    this.update('已保存')
  }
  private async replace(next:Snapshot){
    if(this.abort.signal.aborted||this.status==='版本冲突')throw Error('请先处理版本冲突')
    if(!await this.save())throw Error('当前布置未保存，请先重试')
    this.apply(next)
    if(!await this.save(true))throw Error('替换后保存失败，请重试')
  }
  async restore(v:number){await this.replace(await this.call<Snapshot>('/versions/'+v))}
  defaults(){return this.replace(pack(initial,start,preset))}
  async importPlan(raw:string){
    if(raw.length>262144)throw Error('文件过大')
    const obj=JSON.parse(raw)
    const data=obj.plan?obj:pack(validate(obj),this.capture().view,this.settings)
    const safe=await this.call<Snapshot>('/validate','POST',data)
    await this.replace(safe)
    this.home.ui.message('已导入并保存方案')
  }
  download(){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(this.capture(),null,2)],{type:'application/json'}))
    a.download='cozy-room-v'+this.version+'.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
}
