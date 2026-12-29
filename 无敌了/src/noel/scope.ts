import type {WebGLRenderer} from 'three'
import html from './template.html?raw'
import css from './style.css?inline'
import reel from './reel.css?inline'
import '@fontsource/great-vibes/latin.css'
import '@fontsource/cormorant-garamond/latin-600.css'

// Keep the original album's controls and layout outside the room's CSS cascade.
export const host=document.createElement('div')
host.id='noel'
host.style.cssText='position:fixed;inset:0;z-index:220;visibility:hidden;pointer-events:none'
const root=host.attachShadow({mode:'open'})
root.innerHTML='<style>'+css.replaceAll(':root',':host').replaceAll('body','.winter')+reel+
 '.winter{position:absolute;inset:0}#leaveNoel{position:fixed;top:clamp(15px,3vh,38px);left:var(--edge);z-index:9999;pointer-events:auto;color:#ffe4ae;width:38px;height:38px;border-radius:50%;background:#0c2629b3;border:1px solid #ffdb953b;flex:none;margin-right:10px;font-size:21px} header{pointer-events:auto}</style><div class="winter">'+
 html.split('<body>')[1]+'</div>'
export const ui=root.querySelector<HTMLElement>('.winter')!
const back=document.createElement('button')
back.id='leaveNoel';back.textContent='←';back.title='返回庭院 · Esc';back.setAttribute('aria-label','返回庭院')
root.querySelector('header')!.style.paddingLeft='48px'
ui.append(back)
document.body.append(host)
export {root}
export let active=false
export let renderer:WebGLRenderer
let restore=()=>{}
export function attach(r:WebGLRenderer,leave:()=>void){
 renderer=r
 const canvas=r.domElement,slot=document.createComment('room canvas')
 const style=canvas.style.cssText, tone=r.toneMapping, shadow=r.shadowMap.enabled
 canvas.before(slot)
 root.querySelector('#world')!.before(canvas)
 canvas.style.cssText='pointer-events:none;width:100%;height:100%'
 r.toneMapping=0;r.shadowMap.enabled=false;r.setClearColor(0,0)
 active=true;host.style.visibility='visible';host.style.pointerEvents='auto'
 back.onclick=leave
 restore=()=>{
  active=false;slot.replaceWith(canvas);canvas.style.cssText=style
  r.toneMapping=tone;r.shadowMap.enabled=shadow
  host.style.visibility='hidden';host.style.pointerEvents='none'
 }
}
export function detach(){if(active)restore()}
