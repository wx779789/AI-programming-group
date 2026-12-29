import * as THREE from 'three'
import type {Project} from '../../content'

let projects:Project[]=[]
let screen:THREE.CanvasTexture|undefined
let canvas:HTMLCanvasElement|undefined
let lastKey=''
const images=new Map<string,HTMLImageElement>()
/** The screen follows the same visible projects as the active résumé. */
export function setScreenPortfolio(list:Project[]){
 projects=list.filter(p=>p.visible).sort((a,b)=>Number(b.featured)-Number(a.featured))
 lastKey=''
}
function picture(src:string){
 if(!src)return undefined
 let img=images.get(src)
 if(!img){
  img=new Image()
  img.onload=()=>{lastKey=''}
  img.src=src
  images.set(src,img)
 }
 return img.complete&&img.naturalWidth?img:undefined
}
function line(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,step:number,max:number){
 let row='',n=0
 for(const ch of text){
  if(ctx.measureText(row+ch).width>width&&row){
   ctx.fillText(row,x,y+n*step);n++;row=''
   if(n>=max)return
  }
  row+=ch
 }
 if(row&&n<max)ctx.fillText(row,x,y+n*step)
}
function draw(){
 if(!canvas||!screen)return
 const index=projects.length?Math.floor(performance.now()/6500)%projects.length:0
 const p=projects[index],img=p&&picture(p.image)
 const key=JSON.stringify([index,p?.id,p?.name,p?.summary,p?.tech,img?.src,projects.length])
 if(key===lastKey)return
 lastKey=key
 const ctx=canvas.getContext('2d')!
 const bg=ctx.createLinearGradient(0,0,960,540)
 bg.addColorStop(0,'#17282b');bg.addColorStop(1,'#344b46')
 ctx.fillStyle=bg;ctx.fillRect(0,0,960,540)
 ctx.fillStyle='#e5bb78';ctx.fillRect(38,38,38,4)
 ctx.font='18px sans-serif';ctx.fillText('PERSONAL PORTFOLIO',38,72)
 ctx.fillStyle='#fff2d6'
 if(p){
  ctx.font='bold 34px sans-serif';line(ctx,p.name,38,140,img?380:850,45,3)
  ctx.font='21px sans-serif';ctx.fillStyle='#ddcfb8'
  line(ctx,p.summary,38,295,img?370:850,31,4)
  if(img){
   const x=450,y=112,w=472,h=332,ratio=Math.min(w/img.naturalWidth,h/img.naturalHeight)
   ctx.fillStyle='#101c20';ctx.fillRect(x,y,w,h)
   ctx.drawImage(img,x+(w-img.naturalWidth*ratio)/2,y+(h-img.naturalHeight*ratio)/2,img.naturalWidth*ratio,img.naturalHeight*ratio)
  }
  ctx.font='17px sans-serif';ctx.fillStyle='#e5bb78'
  line(ctx,p.tech.join(' / '),38,477,760,22,1)
  ctx.fillText(String(index+1).padStart(2,'0')+' / '+String(projects.length).padStart(2,'0'),825,505)
 }else{
  ctx.font='bold 48px sans-serif';ctx.fillText('作品集',38,200)
  ctx.font='22px sans-serif';ctx.fillText('履历中暂无可展示的作品',38,260)
 }
 screen.needsUpdate=true
}
export function portfolioScreen(width:number,height:number){
 if(!screen){
  canvas=document.createElement('canvas');canvas.width=960;canvas.height=540
  screen=new THREE.CanvasTexture(canvas);screen.colorSpace=THREE.SRGBColorSpace
 }
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:screen,toneMapped:false}))
 mesh.onBeforeRender=draw
 return mesh
}
