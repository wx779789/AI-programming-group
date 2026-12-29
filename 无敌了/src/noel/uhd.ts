import {ui} from './scope'
import type {WebGLRenderer} from 'three'

export const UHD=3840
export function limitFor(renderer:WebGLRenderer){
 const gl=renderer.getContext()
 const [vx,vy]=gl.getParameter(gl.MAX_VIEWPORT_DIMS)
 return Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE),vx,vy)
}
export function raster(w:number,h:number,limit:number,ultra:boolean){
 const long=Math.min(ultra?UHD:1920,limit)
 const ratio=long/Math.max(w,h,1)
 return {width:Math.max(1,Math.round(w*ratio)),height:Math.max(1,Math.round(h*ratio))}
}
export function printPhoto(c:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,sz:number,angle:number,op:number){
 if(!img.naturalWidth||!img.naturalHeight||op<.003)return
 const h=sz*.754,b=sz*.047,inner=sz-2*b,tall=h-2*b
 const scale=Math.max(inner/img.naturalWidth,tall/img.naturalHeight)
 c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha=op
 const g=c.createLinearGradient(-sz/2,-h/2,sz/2,h/2)
 for(const [i,col] of ['#fff3c8','#b68441','#ffefc5','#ecc784','#a9763d'].entries())g.addColorStop(i/4,col)
 c.strokeStyle='#f3ce80';c.lineWidth=.95
 c.beginPath();c.ellipse(0,-.524*h,sz*.044,sz*.066,0,0,Math.PI*2);c.stroke()
 c.shadowColor='#01070ac4';c.shadowOffsetY=5;c.shadowBlur=13
 c.fillStyle=g;c.fillRect(-sz/2,-h/2,sz,h)
 c.shadowColor='transparent';c.strokeRect(-sz/2,-h/2,sz,h)
 c.drawImage(img,(img.naturalWidth-inner/scale)/2,(img.naturalHeight-tall/scale)/2,inner/scale,tall/scale,-inner/2,-tall/2,inner,tall)
 c.strokeStyle='#775020a8';c.strokeRect(-inner/2,-tall/2,inner,tall)
 c.restore()
}
export function signature(c:CanvasRenderingContext2D){
 c.save()
 c.font='78px "Great Vibes", cursive'
 c.textAlign='center';c.textBaseline='middle'
 const text='Merry Christmas',w=c.measureText(text).width
 c.shadowColor='#ffb43142';c.shadowBlur=26
 const ink=c.createLinearGradient(0,17,0,112)
 ink.addColorStop(0,'#ffca71');ink.addColorStop(.51,'#fff0c5');ink.addColorStop(1,'#e7b259')
 c.fillStyle=ink;c.fillText(text,960,72)
 for(const dir of [-1,1]){
  c.save();c.translate(960+dir*(w/2+34),61);c.scale(dir,1)
  const rail=c.createLinearGradient(0,0,92,0)
  rail.addColorStop(0,'#ffe09e');rail.addColorStop(1,'#ffe09e00')
  c.fillStyle=rail;c.fillRect(0,-.52,92,1.04)
  c.beginPath()
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4,u=i%2?2:8;c.lineTo(Math.cos(a)*u,Math.sin(a)*u)
  }
  c.fill();c.restore()
 }
 c.restore()
}
export function savePNG(canvas:HTMLCanvasElement){
 return new Promise<void>((resolve,reject)=>{
  canvas.toBlob(blob=>{
   canvas.width=canvas.height=1
   if(!blob){reject(Error('PNG encoding failed'));return}
   const a=document.createElement('a')
   a.download='Magic-Christmas-3840x2160.png'
   a.href=URL.createObjectURL(blob)
   ui.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   resolve()
  },'image/png')
 })
}
