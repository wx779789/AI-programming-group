import {root} from './scope'
export const tau=Math.PI*2
export function random(seed=1125){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export function winter(sky=root.querySelector<HTMLCanvasElement>('#sky')!,snow=root.querySelector<HTMLCanvasElement>('#snow')!){
 const a=sky.getContext('2d')!,b=snow.getContext('2d')!
 let w=0,h=0
 const r=random(512)
 const flakes=Array.from({length:390},(_,i)=>({x:r(),y:r(),s:r(),f:r(),size:i<13?4+r()*8:.31+r()**3*1.65}))
 const sprite=document.createElement('canvas');sprite.width=sprite.height=256
 const s=sprite.getContext('2d')!;s.scale(2.56,2.56);s.translate(50,50);s.strokeStyle='#e7ffff';s.lineWidth=2.35;s.lineCap='round'
 for(let j=0;j<6;j++){
  s.rotate(tau/6);s.beginPath();s.moveTo(0,0);s.lineTo(0,-46)
  for(let k of [16,29]){s.moveTo(-10,-k-10);s.lineTo(0,-k);s.lineTo(10,-k-10)}
  s.stroke()
 }
 function paint(y:number,d:number,wCSS:number,hCSS:number,pixelWidth:number,pixelHeight:number){
  w=wCSS;h=hCSS
  for(const c of [a,b]){
   c.canvas.width=pixelWidth;c.canvas.height=pixelHeight
   c.setTransform(pixelWidth/w,0,0,pixelHeight/h,0,0)
   c.imageSmoothingQuality='high'
  }
  const rng=random(1234)
  const fill=(x:number,y:number,u:number,v:number,col:string)=>{a.save();a.translate(x,y);a.scale(u,v)
   const grad=a.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,col);grad.addColorStop(1,col.slice(0,7)+'00')
   a.fillStyle=grad;a.fillRect(-1,-1,2,2);a.restore()}
  const bg=a.createLinearGradient(0,0,0,h)
  for(const [k,c] of [[0,'#020b15'],[.48,'#07232c'],[.76,'#135052'],[1,'#020d17']] as const)bg.addColorStop(k,c)
  a.fillStyle=bg;a.fillRect(0,0,w,h)
  fill(w*.5,y-d*.46,d*1.24,d*.87,'#20816e65')
  fill(w*.5,y-d*.76,d*.5,d*.45,'#c6984b23')
  // The luminous folds of the sky are drawn once, independently of the animated snow.
  a.save();a.globalCompositeOperation='lighter'
  for(let i=0;i<1150;i++){
    const u=i/1150,x=(u*1.14-.07)*w
    const z=.087*Math.sin(u*7.8+.3)+.04*Math.sin(16*u)+.009*Math.cos(u*37)
    const v=y-d*(.55+z),span=d*(.33+.18*Math.cos(13*u+1))
    const light=a.createLinearGradient(x,v-span,x,v+.06*d)
    light.addColorStop(0,'#15858100');light.addColorStop(.59,'#168b8433')
    light.addColorStop(.83,'#39cf9968');light.addColorStop(1,'#5bebd200')
    a.strokeStyle=light;a.globalAlpha=.032+.049*(.5+.5*Math.cos(u*24))+.019*rng()
    a.lineWidth=w/420;a.beginPath();a.moveTo(x,v+span*.28);a.lineTo(x+span*.33,v-span);a.stroke()
  }
  a.restore()
  a.save();a.translate(w*.56,y*.6);a.rotate(.36)
  for(let i=0;i<54;i++)fill((rng()-.5)*d*1.5,0,(.01+rng()*.1)*d,1.05*d,'#83e4d303')
  a.restore()
  for(let i=0;i<145;i++){
   let x=rng()*w
   fill(x,y-d*(.11+Math.pow(Math.abs(x/w-.5),2)*.38+rng()*.23),d*(.1+rng()*.45),d*(.03+rng()*.22),'#b2e0cf0b')
  }
  for(let i=0;i<Math.min(2500,w*h/780);i++){
   let x=rng()*w,j=rng()*h,l=.27+rng()**5*1.01
   a.fillStyle=i%3?'#ffffe8':'#9ddfdb';a.globalAlpha=.1+rng()*.58;a.beginPath();a.arc(x,j,l,0,tau);a.fill()
   if(i%63===1){
    a.globalAlpha=.76;fill(x,j,11,11,'#ffe4a550')
    a.fillStyle='#ffe3a8';a.beginPath()
    for(let k=0;k<8;k++){const p=k*tau/8,z=k%2?.7:2.8+l*2.5;a.lineTo(x+Math.cos(p)*z,j+Math.sin(p)*z)}a.fill()
   }
  }
  a.globalAlpha=1
  function pine(x:number,bot:number,size:number){
   a.beginPath();a.moveTo(x,bot-size)
   for(let j=1;j<=90;j++){
    let f=j/90,m=f*size*(.075+.12*rng())
    a.lineTo(x+m,bot-size*(1-f)+m*.3)
   }
   for(let j=90;j>0;j--){
    let f=j/90,m=f*size*(.075+.12*rng())
    a.lineTo(x-m,bot-size*(1-f)+m*.3)
   }
   a.fill()
  }
  for(let k=0;k<4;k++){
   a.fillStyle=['#0f343c67','#0a2b33a0','#061d28b5','#03141eef'][k]
   for(let i=0;i<230;i++){const x=rng()*w,edge=Math.pow(Math.abs(x/w-.5)*2,2.3)
    pine(x,y+d*.14,d*(.17+(edge*.36+.12)*(.2+.8*rng())-.028*k))}
   fill(w*.5,y-d*.01,w*.72,d*.13,'#71d3d21d')
  }
  const ground=a.createLinearGradient(0,y-.09*d,0,h)
  ground.addColorStop(0,'#03142100');ground.addColorStop(.29,'#061e28f8');ground.addColorStop(1,'#020b12')
  a.fillStyle=ground;a.fillRect(0,y-d*.09,w,h-y+d*.09)
  fill(w/2,y,d*.9,d*.105,'#339f9854');fill(w/2,y,d*.53,d*.076,'#e7b25a4a')
  fill(w/2,y,d*.34,d*.047,'#011411f8')
  for(let i=0;i<1350;i++){
   let x=(rng()+rng()-1)*d*.94,z=(rng()+rng()-1)*d*.094
   a.globalAlpha=(.09+rng()*.48)*(1-Math.min(1,Math.abs(z)*10/d))
   a.fillStyle=i%3?'#cfdaaf':'#ffbe58';a.fillRect(w/2+x,y+z,1+rng()**5*5,.5+rng())
  }
  a.globalAlpha=1
  for(let i=0;i<1;i++){a.strokeStyle=['#fae2a555','#f9d57725','#f9d57718'][i];a.lineWidth=.9;a.beginPath();a.ellipse(w/2,y,d*(.43+i*.056),d*(.05+i*.008),0,0,tau);a.stroke()}
  const vignette=a.createRadialGradient(w/2,h*.48,Math.min(w,h)*.31,w/2,h*.48,Math.hypot(w,h)*.53)
  vignette.addColorStop(0,'#00131600');vignette.addColorStop(1,'#001013c9');a.fillStyle=vignette;a.fillRect(0,0,w,h)
 }
 const pearl=document.createElement('canvas');pearl.width=pearl.height=96
 const c=pearl.getContext('2d')!,g=c.createRadialGradient(48,48,0,48,48,48)
 g.addColorStop(0,'#fff9cd');g.addColorStop(.38,'#ffe4a6a6');g.addColorStop(.61,'#ffda7780');g.addColorStop(1,'#ffe5b100')
 c.fillStyle=g;c.fillRect(0,0,96,96)
 const dust=Array.from({length:43},()=>({x:r(),y:r(),v:.5+r(),s:3+r()**2*21}))
 function fall(t:number,light:number,top:number,diam:number){
  b.clearRect(0,0,w,h)
  if(light>.001){
   const halo=b.createRadialGradient(w/2,top,0,w/2,top,diam)
   halo.addColorStop(0,'#fff4cd');halo.addColorStop(.24,'#ffd78570');halo.addColorStop(1,'#ffdf7300')
   b.globalAlpha=light;b.fillStyle=halo;b.fillRect(0,0,w,h)
  }
  for(const p of dust){
   const xx=p.x*w+Math.sin(t*.24+p.y*40)*22,yy=(1-(p.y+t*.012*p.v)%1)*h
   b.globalAlpha=(.04+Math.abs(p.x-.5)*.34)*(.63+.37*Math.cos(t+p.x*20))
   b.drawImage(pearl,xx,yy,p.s*2,p.s*2)
  }
  for(const p of flakes){
   const y=((p.y+t*(.009+.038*p.f))%1)*(h+60)-30,x=p.x*w+Math.sin(t*.48+p.f*203)*24+p.f*12
   b.globalAlpha=(.11+.48*p.s)*(.76+.24*Math.sin(t*1.1+p.x*143))
   if(p.size>4){
    const k=p.size;b.save();b.translate(x,y);b.rotate(t*(p.f-.4)*.52);b.globalAlpha*=.6;b.drawImage(sprite,-k,-k,k*2,k*2);b.restore()
   }else{
    b.fillStyle=p.s>.75?'#fff5d9':'#dbffff';b.beginPath();b.arc(x,y,p.size,0,tau);b.fill()
   }
  }
  b.globalAlpha=1
 }
 return {paint,fall}
}

