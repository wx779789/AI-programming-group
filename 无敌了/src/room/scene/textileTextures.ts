import * as T from 'three'

let jute:T.CanvasTexture|undefined
let wicker:T.CanvasTexture|undefined
let towel:T.CanvasTexture|undefined

/** Cream terry cloth with fine dark-brown stripe bands, like the bath towel in the reference. */
export function towelTexture(){
 if(towel) return towel
 const c=document.createElement('canvas');c.width=c.height=256
 const ctx=c.getContext('2d')!
 ctx.fillStyle='#efe5d4';ctx.fillRect(0,0,256,256)
 for(let y=0;y<256;y+=34){
  ctx.fillStyle='rgba(106,80,56,.78)';ctx.fillRect(0,y,256,5)
  ctx.fillStyle='rgba(154,122,92,.34)';ctx.fillRect(0,y+7,256,3)
 }
 for(let i=0;i<700;i++){
  const x=(i*173+29)%256,y=(i*251+17)%256
  ctx.fillStyle=i%2?'rgba(255,252,244,.28)':'rgba(130,108,84,.08)'
  ctx.fillRect(x,y,2,1)
 }
 towel=new T.CanvasTexture(c)
 towel.colorSpace=T.SRGBColorSpace
 towel.wrapS=towel.wrapT=T.RepeatWrapping
 towel.repeat.set(1,1.6)
 towel.anisotropy=8
 return towel
}

/** Warm honey rattan / wicker basket weave for the tabletop tissue box. */
export function wickerTexture(){
 if(wicker) return wicker
 const c=document.createElement('canvas');c.width=c.height=256
 const ctx=c.getContext('2d')!
 ctx.fillStyle='#c79a62';ctx.fillRect(0,0,256,256)
 for(let y=0;y<256;y+=32){
  for(let x=0;x<256;x+=48){
   const off=((y/32)%2)*24
   const xx=(x+off)%256
   ctx.fillStyle='rgba(72,40,16,.58)';ctx.fillRect(xx,y,46,30)
   ctx.fillStyle='rgba(238,194,134,.92)';ctx.fillRect(xx+3,y+3,40,24)
   ctx.fillStyle='rgba(132,80,34,.36)'
   for(let k=0;k<4;k++) ctx.fillRect(xx+6+k*10,y+3,3,24)
   ctx.fillStyle='rgba(255,230,188,.35)';ctx.fillRect(xx+3,y+3,40,3)
  }
 }
 wicker=new T.CanvasTexture(c)
 wicker.colorSpace=T.SRGBColorSpace
 wicker.wrapS=wicker.wrapT=T.RepeatWrapping
 wicker.repeat.set(1,1)
 wicker.anisotropy=8
 return wicker
}

/** Oatmeal woven jute / sisal rug texture with a fine cross-hatch weave. */
export function juteTexture(){
 if(jute) return jute
 const c=document.createElement('canvas');c.width=c.height=512
 const ctx=c.getContext('2d')!
 ctx.fillStyle='#d9cbb4';ctx.fillRect(0,0,512,512)
 // Woven horizontal weft strands.
 for(let y=0;y<512;y+=8){
  const shade=(y/8)%2?0:1
  ctx.fillStyle=shade?'rgba(120,98,70,.16)':'rgba(255,248,232,.26)'
  ctx.fillRect(0,y,512,6)
  ctx.fillStyle='rgba(110,88,62,.10)'
  ctx.fillRect(0,y+6,512,1.5)
 }
 // Vertical warp threads crossing over alternating weft rows.
 for(let x=0;x<512;x+=10){
  ctx.fillStyle='rgba(255,250,238,.18)'
  ctx.fillRect(x,0,3,512)
  ctx.fillStyle='rgba(122,100,72,.13)'
  ctx.fillRect(x+4,0,2,512)
  for(let y=(x/10)%2?0:8;y<512;y+=16){
   ctx.fillStyle='rgba(246,238,220,.28)'
   ctx.fillRect(x-1,y,6,7)
  }
 }
 // Natural fibre flecks.
 for(let i=0;i<900;i++){
  const x=(i*197+13)%512,y=(i*313+71)%512
  ctx.fillStyle=i%3?'rgba(108,86,58,.12)':'rgba(255,252,240,.20)'
  ctx.fillRect(x,y,2+(i%3),1)
 }
 jute=new T.CanvasTexture(c)
 jute.colorSpace=T.SRGBColorSpace
 jute.wrapS=jute.wrapT=T.RepeatWrapping
 jute.repeat.set(5,4)
 jute.anisotropy=8
 return jute
}
