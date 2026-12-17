import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Vec } from './poses'

export const rad = Math.PI / 180
export const v = (p:Vec) => new T.Vector3(...p)
export function joint(parent:T.Object3D, name:string, xyz:Vec = [0,0,0]) {
  const g = new T.Group()
  g.name = name
  g.position.set(...xyz)
  parent.add(g)
  return g
}

export function mesh(parent:T.Object3D, shape:T.BufferGeometry, material:T.Material, xyz:Vec = [0,0,0]) {
  const part = new T.Mesh(shape,material)
  part.position.set(...xyz)
  part.castShadow = true
  part.receiveShadow = true
  parent.add(part)
  return part
}

const sphere = new T.SphereGeometry(1,26,18)
export function oval(parent:T.Object3D, material:T.Material, xyz:Vec, scale:Vec) {
  const part=mesh(parent,sphere,material,xyz)
  part.scale.set(...scale)
  return part
}

export function box(parent:T.Object3D, material:T.Material, xyz:Vec, size:Vec, bevel=.04) {
  return mesh(parent,new RoundedBoxGeometry(...size,3,bevel),material,xyz)
}

export function tube(parent:T.Object3D, material:T.Material, points:Vec[], radius:number) {
  const path=new T.CatmullRomCurve3(points.map(v))
  return mesh(parent,new T.TubeGeometry(path,18,radius,9,false),material)
}

// 由轮廓旋转生成连续的衣领、针织袖管和鞋口。
export function lathe(parent:T.Object3D, material:T.Material, contour:Pair[], zScale=1) {
  const points = new T.SplineCurve(contour.map(([r,y])=>new T.Vector2(r,y)))
  const part=mesh(parent, new T.LatheGeometry(points.getPoints(contour.length*3),38),material)
  part.scale.z=zScale
  return part
}
type Pair=[number,number]

export function paint(size:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')!
  draw(ctx)
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.anisotropy=4
  return texture
}

function grain(type:'wool'|'rib'|'cloth'|'leather') {
  const n=512
  let seed=57
  const random=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647 }
  return paint(n,ctx=>{
    const pixels=ctx.createImageData(n,n)
    const tau=Math.PI*2
    for(let j=0; j<n; j++)for(let i=0; i<n; i++){
      const x=i/n*tau, y=j/n*tau, index=4*(j*n+i)
      let g=232
      if(type==='leather'){
        const wrinkles=2*Math.sin(5*x+3*y)+1.4*Math.sin(13*y+x)
        g=212+9*Math.cos(19*y+wrinkles)+8*Math.cos(8*x+wrinkles*1.6)
            +9*Math.sin(y*62+3*Math.sin(x*23))+6*Math.sin(x*87+wrinkles*4)+(random()-.5)*59
      }else if(type==='wool'){
        const thread=32*x+.9*Math.abs(Math.sin(y*12))
        g=207+22*Math.cos(thread*2)+12*Math.sin(24*y+1.3*Math.sin(thread))+(random()-.5)*32
      }else if(type==='rib')g=203+32*Math.cos(64*x)+15*Math.sin(128*x)+(random()-.5)*30
      else g=216+(random()-.5)*63+6*Math.cos(128*y)
      pixels.data[index]=pixels.data[index+1]=pixels.data[index+2]=g
      pixels.data[index+3]=255
    }
    ctx.putImageData(pixels,0,0)
  })
}

export function standard(color:string, roughness=.68, map?:T.Texture,bumpScale=.005) {
  return new T.MeshStandardMaterial({color,roughness,map:map||null,bumpMap:map||null,bumpScale})
}
// 球面贴图的正面位于 U = .25。眼窝、脸颊和下颌的色泽随头部一起转动。
function complexion() {
  return paint(512, ctx=>{
    ctx.fillStyle='#fff6ee'
    ctx.fillRect(0,0,512,512)
    const tint=(x:number,y:number,w:number,h:number,color:string)=>{
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(w,h)
      const g=ctx.createRadialGradient(0,0,0,0,0,1)
      g.addColorStop(0,color)
      g.addColorStop(1,'rgba(255,161,134,0)')
      ctx.fillStyle=g
      ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    for(const s of [-1,1]){
      tint(128+54*s,304,39,45,'#ff8176cd')
      tint(128+33*s,246,37,53,'#ab5744ad')
      tint(128+102*s,275,33,96,'#c85a38aa')
    }
    tint(128,333,50,32,'#e5695977')
    tint(128,476,166,116,'#a24e424b')
    tint(128,110,152,63,'#713027bb')
  })
}

// 顺着发束生成细微的纵向纹理，发根和发尖略深。
function hairTexture(){
  return paint(512,ctx=>{
    ctx.fillStyle='#b7b7b7'
    ctx.fillRect(0,0,512,512)
    let seed=413
    const random=()=>{seed=seed*48271%2147483647;return seed/2147483647}
    for(let i=0;i<940;i++){
      const x=512*random(), y=480*random()-120, l=80+540*random()
      ctx.strokeStyle=i%3?'#17171d49':'#e8d8bf80'
      ctx.lineWidth=.44+random()*2.4
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.bezierCurveTo(x+5,y+.32*l,x-4,y+.55*l,x+3,y+l)
      ctx.stroke()
    }
    const shade=ctx.createLinearGradient(0,0,0,512)
    shade.addColorStop(0,'#190e168e')
    shade.addColorStop(.51,'#dcc5a112')
    shade.addColorStop(1,'#0e0b18aa')
    ctx.fillStyle=shade
    ctx.fillRect(0,0,512,512)
  })
}

export function palette() {
  const aluminium=paint(512,ctx=>{
    const reflect=ctx.createLinearGradient(160,0,246,512)
    reflect.addColorStop(0,'#fbf6ee')
    reflect.addColorStop(.13,'#e6e5e7')
    reflect.addColorStop(.58,'#bcbcc3')
    reflect.addColorStop(1,'#757581')
    ctx.fillStyle=reflect
    ctx.fillRect(0,0,512,512)
    for(let i=0;i<512;i++){
      ctx.fillStyle=i%2?'#ffffff06':'#00000006'
      ctx.fillRect(0,i,512,1)
    }
  })
  const locks=hairTexture()
  const leather=grain('leather'), wool=grain('wool'), knit=grain('rib'), fabric=grain('cloth')
  wool.repeat.set(4,5)
  leather.repeat.set(1.3,1.3)
  fabric.repeat.set(1.8,1.8)
  return {
    skin:standard('#eca174',.6),
    face:standard('#ffc39e',.66,complexion(),.0005),
    ear:standard('#ca6449',.74),
    nose:standard('#f89875',.58),
    hair:standard('#362b30',.48,locks,.014),
    strand:standard('#44333a',.47,locks,.017),
    deep:standard('#231f2b',.48,locks,.012),
    frame:standard('#231922',.25),
    brass:new T.MeshStandardMaterial({color:'#efa747',metalness:.34,roughness:.32}),
    shirt:standard('#363840',.88,wool,.017),
    knit:standard('#e49632',.76,knit,.02),
    hem:standard('#282730',.82,knit,.024),
    stitch:standard('#53505a',.9),
    trousers:standard('#3e3c41',.93,fabric,.02),
    ivory:standard('#ffe4b8',.75,fabric,.012),
    sole:standard('#eed6b1'),
    white:standard('#fff7df',.38),
    dark:standard('#321c1a',.75),
    red:standard('#ee795e',.55),
    iris:standard('#6f3920',.28),
    pupil:standard('#170f0d',.19),
    glint:new T.MeshBasicMaterial({color:'#fffbec'}),
    badge:standard('#ffad20',.68),
    seat:standard('#d38d52',.71,leather,.018),
    cushion:new T.MeshStandardMaterial({color:'#d38d52',map:leather,bumpMap:leather,bumpScale:.018,vertexColors:true,roughness:.71}),
    seam:standard('#713e22',.9,leather,.012),
    cord:standard('#db995e',.78,leather,.011),
    metal:new T.MeshStandardMaterial({color:'#928e8f',metalness:.41,roughness:.41,map:aluminium}),
    edge:new T.MeshStandardMaterial({color:'#d8cdbe',metalness:.36,roughness:.29}),
    keys:standard('#211f24',.56),
    keycap:standard('#47454a',.47),
    screen:new T.MeshBasicMaterial({color:'#353845'}),
  }
}
export type Palette=ReturnType<typeof palette>
