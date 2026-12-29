import {silence} from "./music"
import {root,active} from './scope'


import {reel} from './reel'
import {viewer,measure} from './focus'
import {TreePine,Orbit,Images,Gift,Video,ImagePlus,CircleQuestionMark,Maximize,Minimize,Music2,Volume2,X,ChevronLeft,ChevronRight,RefreshCw,Pencil,Pause,RotateCcw,SwitchCamera,Hand,HandFist,Rotate3d,MoveHorizontal,Trash,Replace,createElement} from 'lucide'
import {world,type Pic,type Mode} from './world'
import {samples,save,load,fromFile} from './album'
import {camera} from './camera'
import {soundtrack} from './music'
const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!
const all=(s:string)=>Array.from(root.querySelectorAll<HTMLElement>(s))
const icons={TreePine,Orbit,Images,Gift,Video,ImagePlus,CircleQuestionMark,Maximize,Music2,X,ChevronLeft,ChevronRight,RefreshCw,Pencil,Pause,RotateCcw,SwitchCamera}
for(const el of all('[data-i]'))el.replaceWith(createElement(icons[el.dataset.i as keyof typeof icons]))
const modal=$<HTMLDialogElement>('#modal')
function open(section:string){
 for(const item of all('dialog section'))item.hidden=item.id!==section
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
const close=()=>modal.close()
$('#dismiss').onclick=$('#skip').onclick=close
modal.onclick=e=>{if(e.target===modal)close()}
let timer=0
function say(msg:string){
 const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(timer)
 timer=window.setTimeout(()=>el.classList.remove('show'),3200)
}
const help=()=>open('guide')
$('#help').onclick=help
const gestures=[
 ['open','张开手掌','展开星河','五指展开，照片与装饰散入星河。',Hand],
 ['fist','握拳','聚合成树','握拳收起照片和祝福，重新聚合。',HandFist],
 ['back','转动手背','旋转场景','手背朝镜头，左右移动，带动场景旋转。',Rotate3d],
 ['pinch','两指捏合','查看照片','用食指指向照片，拇指和食指捏合放大。','M8 13V6a1.55 1.55 0 0 1 3 0v5-2a1.55 1.55 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-2q-3 0-5-3l-4-7q-1-2 1-3 1-.4 2 1l2 3m-4-7V3m-2 3h2'],
 ['swipe','左右挥手','切换照片','在回忆或祝福中，左右挥动切换内容。',MoveHorizontal],
 ['peace','比耶','送出祝福','比耶播放回忆短片，片尾再次比耶换祝福。','M7 14 4 4Q4 1 7 2l4 9 3-9q3-2 3 1l-2 8q2-2 3 1 3-1 3 2l-2 5q-2 4-7 3-5 0-7-6l-2-3q-1-3 2-2l6 4q1 2-2 3m6-7-1 3q0 3 3 2l1-4']
] as const
for(const [id,hand,title,desc,icon] of gestures){
 const btn=document.createElement('button'),line=document.createElement('div')
 const pic=typeof icon==='string'?createElement([['path',{d:icon}]]):createElement(icon)
 btn.append(pic,title);btn.title=hand+' · '+desc;btn.dataset.tip=id
 const strong=document.createElement('strong');strong.textContent=hand;line.append(pic.cloneNode(true),strong,desc)
 $('#gestures').append(line);$('#tips').append(btn)
 btn.onclick=()=>{if(id==='back')stage.turn(1.1);else if(id==='swipe'){if(mode==='wish')changeWish(1);else browse(1)}else gesture(id,innerWidth*.5,innerHeight*.5)}
}
let mode:Mode='tree',back:Mode='tree',index=0,photos:Pic[]=[],defaults:Pic[]=[],mine:Pic[]=[],useSamples=true
const wishes=[
 ['Merry Christmas','愿岁岁有欢喜，年年皆胜意。'],
 ['平安喜乐','愿你所爱之人常伴左右，所盼之事都有回音。'],
 ['冬日来信','愿这场雪，带来你期待已久的好消息。'],
 ['Warm Wishes','愿今夜的星光，照亮你下一段旅程。']
]
let wish=0
const sound=$('#music')
soundtrack(sound,(playing,waiting)=>{
 sound.replaceChildren(createElement(playing?Volume2:Music2))
 sound.setAttribute('aria-pressed',String(playing))
 sound.title=playing?'关闭音乐':waiting?'点击页面播放音乐':'播放音乐'
 sound.setAttribute('aria-label',sound.title)
 sound.classList.toggle('waiting',waiting)
},()=>say('浏览器暂停了音频，请点击音乐按钮开启'))
const stage=world(i=>{index=i;switchTo('memory')})
const uhd=$<HTMLButtonElement>('#uhd'),hd=$<HTMLButtonElement>('#hd'),download=$<HTMLButtonElement>('#save4K')
const frameSwitch=$('#photoSwitch')
$('#qualityName').onclick=()=>open('quality')
function setLevel(high:boolean){
 uhd.setAttribute('aria-pressed',String(high));hd.setAttribute('aria-pressed',String(!high))
 stage.quality(high)
}
if(!stage.isUltra()){
 uhd.setAttribute('aria-pressed','false');hd.setAttribute('aria-pressed','true')
}
if(!stage.hasUHD){
 uhd.disabled=download.disabled=true
 $('#printNote').textContent='当前设备支持的画布尺寸低于 4K，已选择流畅模式。'
 uhd.setAttribute('aria-pressed','false');hd.setAttribute('aria-pressed','true')
}
uhd.onclick=()=>setLevel(true);hd.onclick=()=>setLevel(false)
function frames(show:boolean){
 stage.framesVisible(show)
 frameSwitch.setAttribute('aria-checked',String(show))
}
frameSwitch.onclick=()=>frames(frameSwitch.getAttribute('aria-checked')!=='true')
download.onclick=async()=>{
 download.disabled=true
 try{
  await stage.wallpaper()
  close();say('已生成 3840 × 2160 壁纸')
 }catch{
  close();say('未能生成壁纸，请关闭其他占用显存的页面后重试')
 }finally{download.disabled=false}
}
$('#intro').onclick=()=>{
 if(stage.opening()){stage.finish();return}
 switchTo('tree',stage.replay)
}
function showWish(){
 $('#wishTitle').classList.toggle('scripted',/^[a-zA-Z ]{1,22}$/.test(wishes[wish][0]))
 $('#wishTitle').textContent=wishes[wish][0];$('#wishNote').textContent=wishes[wish][1]
}
function changeWish(step:number){wish=(wish+step+wishes.length)%wishes.length;showWish();save('wishIndex',wish).catch(()=>{})}
const focus=viewer(stage.origin)
const montage=reel(()=>{
 showWish()
 $('#wishes').hidden=false
},()=>switchTo('tree'),say)
let origin:ReturnType<typeof measure>=null,fromAlbum=false,albumScroll=0
let ready=false
function display(){
 if(!photos.length)return
 index=(index+photos.length)%photos.length
 focus.display(photos,index,origin)
 origin=null
}
function switchTo(m:Mode,after?:()=>void){
 if(focus.busy())return
 if(m==='memory'&&!photos.length){say('请先添加照片或视频');return}
 if(m==='memory'&&mode!=='memory')back=mode==='galaxy'?'galaxy':'tree'
 function enter(){
  if(mode==='wish')montage.stop()
  mode=m;stage.set(m)
  for(const el of all('nav button'))el.setAttribute('aria-pressed',String(el.dataset.mode===mode))
  $('#wishes').hidden=true
  $('#camera').classList.toggle('small',m==='memory')
  if(m==='memory')display()
  if(m==='wish'&&ready)montage.start(photos)
  after?.()
 }
 if(mode==='memory'&&m!=='memory'){
  fromAlbum=false;focus.close(enter)
 }else enter()
}
function returnPhoto(){
 if(focus.busy())return
 const reopen=fromAlbum
 switchTo(back,()=>{
  if(reopen){open('collection');$('#gallery').scrollTop=albumScroll}
 })
}
for(const el of all('nav button'))el.onclick=()=>switchTo(el.dataset.mode as Mode)
function browse(step:number){
 if(montage.active()){montage.advance(step);return}
 if(mode==='wish'){changeWish(step);return}
 if(!photos.length)return
 index=(index+photos.length+step)%photos.length;switchTo('memory')
}
$('#closePhoto').onclick=returnPhoto
$('#memory').onclick=e=>{if(e.target===$('#memory')||e.target instanceof HTMLElement&&e.target.classList.contains('photo-shade'))returnPhoto()}
$('#replayWish').onclick=()=>switchTo('wish')
$('#prev').onclick=()=>browse(-1);$('#next').onclick=()=>browse(1)
let sx=0
$('figure').onpointerdown=e=>{sx=e.clientX;if(e.target===$('#focusPhoto'))$('figure').setPointerCapture(e.pointerId)}
$('figure').onpointerup=e=>{if(e.target instanceof HTMLVideoElement)return;if(Math.abs(e.clientX-sx)>50)browse(e.clientX<sx?1:-1)}
$('#another').onclick=()=>changeWish(1)
const title=$<HTMLInputElement>('#wishInput'),note=$<HTMLTextAreaElement>('#noteInput')
$('#editWish').onclick=()=>{title.value=wishes[wish][0];note.value=wishes[wish][1];open('editor');title.focus()}
$('#wishForm').onsubmit=e=>{
 e.preventDefault()
 if(!title.value.trim()||!note.value.trim())return
 wishes[0]=[title.value.trim(),note.value.trim()];wish=0;changeWish(0);close()
 save('greeting',wishes[0]).catch(()=>say('本次有效，浏览器未能保存祝福'))
}
function gesture(id:string,x:number,y:number){
 if(focus.busy()||(montage.active()&&id!=='fist'))return
 if(id==='fist')switchTo('tree')
 if(id==='open')switchTo('galaxy')
 if(id==='peace'){if(mode==='wish')changeWish(1);else switchTo('wish')}
 if(id==='pinch'&&mode!=='memory'&&mode!=='wish'){index=Math.max(0,stage.nearest(x,y));switchTo('memory')}
 if(id==='left'||id==='right')browse(id==='left'?1:-1)
}
camera({activate:stage.finish,mode:()=>mode,turn:v=>{if(!stage.opening())stage.turn(v)},hover:(x,y)=>stage.nearest(x,y,true),fire:(id,x,y)=>{if(!stage.opening())gesture(id,x,y)},fail:msg=>{$('#error').textContent=msg;open('problem')}})
document.addEventListener('keydown',e=>{
 if(!active)return
 if(modal.open||e.target instanceof HTMLSelectElement)return
 if(montage.active()){
  if(e.code==='Space'||e.key==='Escape'||e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault()
   if(e.key==='Escape')switchTo('tree')
   else if(e.code==='Space'){if(!e.repeat)montage.toggle()}
   else montage.advance(e.key==='ArrowLeft'?-1:1)
  }
  return
 }
 if(stage.opening()&&(e.key==='Escape'||e.code==='Space')){
  e.preventDefault();stage.finish();return
 }
 if(e.key==='Escape'){if(mode==='memory')returnPhoto();else switchTo('tree')}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();browse(e.key==='ArrowLeft'?-1:1)}
 if(e.code==='Space'){e.preventDefault();switchTo(mode==='tree'?'galaxy':'tree')}
})
const full=$('#fullscreen')
if(!document.documentElement.requestFullscreen)full.hidden=true
full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{say('请使用浏览器菜单进入全屏')}}
document.addEventListener('fullscreenchange',()=>{
 const on=!!document.fullscreenElement
 full.replaceChildren(createElement(on?Minimize:Maximize));full.title=on?'退出全屏':'全屏';full.setAttribute('aria-label',full.title)
})
const file=$<HTMLInputElement>('#files')
let replace=-1
function pick(i=-1){replace=i;file.multiple=i===-1;file.value='';file.click()}
$('#add').onclick=$('#upload').onclick=()=>pick()
function apply(){
 if(!mine.length)useSamples=true
 photos=useSamples?defaults:mine;index=0
 stage.album(photos);$('#count').textContent=String(photos.length)
 if(mode==='memory')display()
}
function persist(){
 apply();save('photos',{mine,useSamples}).catch(()=>say('未登录或存储不可用，相册仅在本次打开时可用'))
}
function collection(){
 const gallery=$('#gallery');gallery.replaceChildren()
 $('#albumHint').textContent=useSamples?'冬日示例 · '+defaults.length+' 张。可添加照片或视频，个人相册最多 50 项。':'已添加 '+mine.length+' / 50 项 · 照片和视频只保存在当前浏览器。'
 $('#defaultSet').hidden=!mine.length;$('#defaultSet').textContent=useSamples?'返回我的照片':'使用示例'
 photos.forEach((p,i)=>{
  const box=document.createElement('div'),btn=document.createElement('button'),img=new Image()
  img.src=p.url;img.alt=p.title;img.loading='lazy';btn.append(img)
  if(p.clip){
   const badge=document.createElement('span')
   badge.className='clip-mark';badge.textContent='视频';btn.append(badge)
  }
  btn.onclick=()=>{
   origin=measure(img);fromAlbum=true;albumScroll=gallery.scrollTop
   close();index=i;switchTo('memory')
  };box.append(btn)
  if(!useSamples){
   const tools=document.createElement('div');tools.className='mini'
   const swap=document.createElement('button'),remove=document.createElement('button')
   swap.title='替换';remove.title='移除';swap.append(createElement(Replace));remove.append(createElement(Trash))
   swap.onclick=()=>pick(i)
   remove.onclick=()=>{
    if(remove.title==='移除'){
     remove.title='确认移除';remove.textContent='确认移除'
     window.setTimeout(()=>{remove.replaceChildren(createElement(Trash));remove.title='移除'},2500);return
    }
    mine.splice(i,1);persist();collection()
   }
   tools.append(swap,remove);box.append(tools)
  }
  gallery.append(box)
 })
 open('collection')
}
$('#defaultSet').onclick=()=>{useSamples=!useSamples;persist();collection()}
$('#album').onclick=collection
file.onchange=async()=>{
 const files=Array.from(file.files??[]);if(!files.length)return
 const wanted=replace;let skipped=0,added=0
 if(modal.open)close()
 for(const el of ['#add','#album'])$<HTMLButtonElement>(el).disabled=true
 for(const [i,item] of files.entries()){
  if(wanted<0&&mine.length>=50){skipped++;continue}
  try{
   if(files.length>1)say(`正在处理相册 ${i+1} / ${files.length}`)
   const p=await fromFile(item)
   if(wanted>=0)mine[wanted]=p;else mine.push(p)
   added++
  }catch{skipped++}
 }
 for(const el of ['#add','#album'])$<HTMLButtonElement>(el).disabled=false
 if(added){
  useSamples=false;frames(true);persist();switchTo('tree')
  say((wanted>=0?'已替换':'已添加 '+added+' 项')+(skipped?'，另有 '+skipped+' 项超限或无法读取':''))
 }else say(mine.length>=50?'相册已满，最多保存 50 项':'请选择 JPG、PNG、WebP 或浏览器支持的 MP4、WebM、MOV 视频')
}
async function init(){
 for(const el of ['#add','#album'])$<HTMLButtonElement>(el).disabled=true
 const [preset,prefs,first,which]=await Promise.all([
  samples().catch(()=>[] as Pic[]),load('photos',{mine:[] as Pic[],useSamples:true}),
  load('greeting',wishes[0]),load('wishIndex',0)
 ])
 defaults=preset;mine=prefs.mine;useSamples=prefs.useSamples
 wishes[0]=first;wish=which;apply();ready=true
 if(mode==='wish')montage.start(photos)
 for(const el of ['#add','#album'])$<HTMLButtonElement>(el).disabled=false
}
init()


export function suspend(){
 silence();modal.close();$('#stop').click();montage.stop();switchTo('tree');stage.pause()
 root.querySelectorAll('video').forEach(v=>v.pause())
}
export function resumeTree(){stage.resume()}
