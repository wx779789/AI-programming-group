import {root} from './scope'
import type {Pic} from './world'
const find=<T extends HTMLElement=HTMLElement>(id:string)=>root.getElementById(id) as T
const motion=matchMedia('(prefers-reduced-motion: reduce)')
type Source={x:number,y:number,w:number,h:number,angle:number,node:HTMLElement}
export function measure(node:HTMLElement|null):Source|null{
 if(!node)return null
 const image=node.querySelector('img')??node
 const box=image.getBoundingClientRect()
 if(!box.width||!box.height)return null
 const mat=new DOMMatrixReadOnly(getComputedStyle(node).transform==='none'?undefined:getComputedStyle(node).transform)
 const scale=Math.hypot(mat.a,mat.b)
 return {node,x:box.x+box.width/2,y:box.y+box.height/2,w:image.offsetWidth*scale,h:image.offsetHeight*scale,angle:Math.atan2(mat.b,mat.a)}
}

export function viewer(frame:(index:number)=>HTMLElement|null){
 const panel=find('memory'),picture=find<HTMLImageElement>('focusPhoto'),clip=find<HTMLVideoElement>('focusClip')
 const figure=panel.querySelector('figure')!
 const pager=panel.querySelector<HTMLElement>('.pager')!
 const shade=document.createElement('div')
 shade.className='photo-shade';panel.prepend(shade)
 let source:Source|null=null,url='',token=0,closing=false
 let travel:Animation|undefined,companions:Animation[]=[]
 let remembered:Source|null=null
 function clear(){
  token++
  source?.node.classList.remove('lifted')
  source=null
  travel?.cancel();travel=undefined
  companions.forEach(animation=>animation.cancel());companions=[]
  if(clip.hasAttribute('src')){
   clip.pause();clip.removeAttribute('src');clip.removeAttribute('poster');clip.load()
  }
  clip.hidden=true
  if(url)URL.revokeObjectURL(url)
  url='';picture.removeAttribute('src')
 }
 function motionKeys(anchor:Source|null):Keyframe[]{
  const box=picture.getBoundingClientRect(),outer=figure.getBoundingClientRect()
  const x=box.x+box.width/2,y=box.y+box.height/2
  figure.style.transformOrigin=(x-outer.x)+'px '+(y-outer.y)+'px'
  if(!anchor||!box.width||!box.height||motion.matches){
   return [{opacity:0,transform:motion.matches?'none':'scale(.94)'},{opacity:1,transform:'none'}]
  }
  // Match the cropped thumbnail with one uniform scale. Unmask the original aspect ratio in flight.
  const scale=Math.max(anchor.w/box.width,anchor.h/box.height)
  const horizontal=(box.width-anchor.w/scale)/2,vertical=(box.height-anchor.h/scale)/2
  const crop=[box.top-outer.top+vertical,outer.right-box.right+horizontal,outer.bottom-box.bottom+vertical,box.left-outer.left+horizontal]
  const mask='inset('+crop.map(v=>Math.max(0,v-2)+'px').join(' ')+' round 2px)'
  return [
   {transform:'translate3d('+(anchor.x-x)+'px,'+(anchor.y-y)+'px,0) rotate('+anchor.angle+'rad) scale('+scale+')',clipPath:mask},
   {transform:'translate3d(0px,0px,0px) rotate(0rad) scale(1)',clipPath:'inset(0px 0px 0px 0px round 4px)'}
  ]
 }
 function flight(out:boolean,finish:()=>void){
  // An interrupted opening simply runs back down the same timeline.
  if(out&&travel&&travel.playState==='running'){
   travel.onfinish=finish
   for(const a of [travel,...companions])a.reverse()
   return
  }
  const ms=motion.matches?125:out?450:585
  const options:KeyframeAnimationOptions={duration:ms,direction:out?'reverse':'normal',fill:'both',easing:'cubic-bezier(.29,.02,.16,1)'}
  const move=travel=figure.animate(motionKeys(source),options)
  const fade=[{opacity:0},{opacity:0,offset:.46},{opacity:1}]
  companions=[shade.animate([{opacity:0},{opacity:1}],options),pager.animate(fade,options),find('closePhoto').animate(fade,options),find('caption').animate(fade,options)]
  move.onfinish=()=>{
   if(travel!==move)return
   if(!out){
    move.cancel();travel=undefined
    companions.forEach(a=>a.cancel());companions=[]
   }
   finish()
  }
 }
 function display(photos:Pic[],index:number,origin?:Source|null){
  const switching=!panel.hidden
  clear();closing=false
  const seq=token,p=photos[index]
  if(!switching)remembered=origin??null
  source=origin??measure(frame(index))
  if(!source&&remembered)source=remembered
  source?.node.classList.add('lifted')
  panel.hidden=false
  find('caption').textContent=p.title;find('index').textContent=(index+1)+' / '+photos.length
  picture.src=p.url;picture.alt=p.title
  const thumb=frame(index)?.querySelector('img')
  const ratio=thumb?.naturalWidth?thumb.naturalWidth/thumb.naturalHeight:picture.naturalWidth?picture.naturalWidth/picture.naturalHeight:1.5
  picture.style.setProperty('--photo-ratio',String(ratio))
  const update=()=>{
   if(seq!==token||!picture.naturalHeight)return
   picture.style.setProperty('--photo-ratio',String(picture.naturalWidth/picture.naturalHeight))
  }
  picture.onload=update
  if(p.source){
   const high=new Image()
   high.src=url=URL.createObjectURL(p.source)
   void high.decode().then(()=>{if(seq===token)picture.src=high.src}).catch(()=>{})
  }
  if(p.clip){
   clip.poster=p.url;clip.src=url=URL.createObjectURL(p.clip)
   clip.muted=true;clip.hidden=false
   void clip.play().catch(()=>{})
  }
  if(!switching)flight(false,()=>{})
  else if(!motion.matches)picture.animate([{opacity:.36,transform:'scale(.982)'},{opacity:1,transform:'scale(1)'}],{duration:235,easing:'ease-out'})
 }
 function close(finish:()=>void){
  if(closing)return
  closing=true
  clip.pause()
  if(source?.node.isConnected&&source.node.classList.contains('snapshot')){
   source=measure(source.node)??source
  }
  flight(true,()=>{
   panel.hidden=true;clear();closing=false;remembered=null
   finish()
  })
 }
 return {display,close,busy:()=>closing}
}
