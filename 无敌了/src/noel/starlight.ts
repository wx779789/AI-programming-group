import {smooth} from './score'

const tau=Math.PI*2
function sprite(burst:boolean){
 const c=document.createElement('canvas')
 c.width=c.height=128
 const p=c.getContext('2d')!
 const glow=p.createRadialGradient(64,64,0,64,64,64)
 glow.addColorStop(0,'#fffff3')
 glow.addColorStop(.07,'#fff6cbfa')
 glow.addColorStop(.19,'#ffe3a67f')
 glow.addColorStop(.48,'#ffab531d')
 glow.addColorStop(1,'#fe902400')
 p.fillStyle=glow;p.fillRect(0,0,128,128)
 if(burst){
  p.translate(64,64)
  p.fillStyle='#fff9d9';p.beginPath()
  for(let i=0;i<8;i++){
   const a=i*tau/8,r=i%2?3:(i%4?62:45)
   p.lineTo(Math.cos(a)*r,Math.sin(a)*r)
  }
  p.closePath();p.fill()
 }
 return c
}

// Two luminous paths fold into the centre of the last slide, then radiate out past the greeting.
export function starlight(canvas:HTMLCanvasElement){
 const pen=canvas.getContext('2d')!
 let lastW=0,lastH=0,lastT=-1000
 const orb=sprite(false),star=sprite(true)
 const dust=Array.from({length:265},(_,i)=>({
  x:Math.random(),y:Math.random(),phase:tau*Math.random(),v:Math.random(),k:Math.random(),
  type:i%11===0?star:orb
 }))
 const sparks=Array.from({length:440},(_,i)=>({
  a:tau*i/440,d:.29+Math.random()*.57,r:2+Math.random()*9,t:Math.random(),spin:Math.random()-.5
 }))
 function reset(){
  canvas.hidden=true
  canvas.width=canvas.height=1;lastW=lastH=0;lastT=-1000
 }
 function draw(t:number,close:number,unfold:number,final:boolean,reduce:boolean){
  const w=innerWidth,h=innerHeight,m=Math.min(w,h),cx=w*.5,cy=h*(final?.477:.493)
  if(reduce&&lastW===w&&lastH===h&&t-lastT<90)return
  lastT=t
  if(lastW!==w||lastH!==h){
   const scale=Math.min(devicePixelRatio||1,3840/Math.max(w,h))
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
   pen.setTransform(scale,0,0,scale,0,0)
   lastW=w;lastH=h;canvas.hidden=false
  }
  const s=reduce?0:t/1000
  const collapse=smooth(close/1020)
  const release=reduce?1:smooth(unfold/1750)
  const flare=reduce?0:collapse*(1-smooth(unfold/900))
  const pulse=final?1-release:collapse
  pen.clearRect(0,0,w,h);pen.globalCompositeOperation='lighter'
  const dot=(sprite:HTMLCanvasElement,x:number,y:number,r:number,op:number)=>{
   if(op<.01||r<=0)return
   pen.globalAlpha=Math.min(1,op)
   pen.drawImage(sprite,x-r,y-r,r*2,r*2)
  }
  for(const p of dust){
   const y=(1+(p.y-s*(.012+.028*p.k))%1)%1
   const x=p.x+.014*Math.cos(p.phase+s*.51)
   const edge=Math.max(Math.abs(x-.5)*2,Math.abs(y-.5)*2)
   const light=(.54+.44*Math.sin(s*(.8+p.v)+p.phase))*smooth((edge-.44)*3.8)
   dot(p.type,x*w,y*h,(2+p.k**4*10)*Math.max(.8,m/840),light*(.56+p.v*.6))
  }
  for(const dir of [-1,1]){
   const point=(u:number,f:number)=>{
    const x=u*w*.55
    const y=h*(.32-.18*u+(.051+.029*f)*Math.sin(5.9*u+s*.46+2.4*dir+.53*f))
    const angle=pulse*(1.6*u+1.15)+.018*Math.sin(s*.4+dir)
    const k=1-pulse
    return [cx+dir*k*(x*Math.cos(angle)-y*Math.sin(angle)),cy+k*(y*Math.cos(angle)+x*Math.sin(angle))]
   }
   const ray=pen.createLinearGradient(cx,0,cx+dir*.55*w,0)
   ray.addColorStop(0,'#ffeabd00');ray.addColorStop(.26,'#fcbd5867')
   ray.addColorStop(.65,'#ffe8aaff');ray.addColorStop(1,'#f7b03c0a')
   pen.strokeStyle=ray
   for(let i=0;i<4;i++){
    pen.beginPath()
    for(let j=0;j<=88;j++){
     const [x,y]=point(j/88,i/3)
     pen.lineTo(x,y)
    }
    pen.globalAlpha=(.31+.22*pulse)*(1-.16*i);pen.lineWidth=i===3?2.8:.62;pen.stroke()
   }
   for(let j=0;j<dust.length;j++){
    const p=dust[j],u=(p.x+s*(.035+p.v*.09))%1
    const [x,y]=point(u,p.k)
    const scatter=m*(.003+.05*p.k**4)*(1-pulse)
    dot(p.type,x+Math.sin(p.phase)*scatter,y+Math.cos(p.phase)*scatter,1.2+p.v**5*6.5,
     (.39+.39*Math.sin(p.phase+s*1.6))*Math.sin(Math.PI*u)*smooth(4*u))
   }
   const [x,y]=point((.67+.18*dir+.16*s)%1,.38)
   dot(star,x,y,16+.009*m,.84)
  }
  if(final&&!reduce&&unfold<2600){
   const k=unfold/2600
   for(const p of sparks){
    const d=p.d*(1-(1-k)**(3+p.t*3))
    const a=p.a+p.spin*k*1.32
    dot(p.r>9?star:orb,cx+w*d*Math.cos(a),cy+h*(d*Math.sin(a)+.19*k*k),p.r*(1-k*.48),
     (1-smooth((k-.18-p.t*.26)/.55))*(.8+.18*Math.sin(p.a+27*k)))
   }
  }
  if(flare>0){
   dot(orb,cx,cy,m*.94,flare*.93)
   dot(star,cx,cy,m*.35,flare)
   pen.globalAlpha=flare*.85
   pen.drawImage(orb,cx-w*.5,cy-m*.018,w,m*.036)
  }
  pen.globalAlpha=1
 }
 return {reset,draw}
}
