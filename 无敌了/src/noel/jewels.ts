import * as T from 'three'
import {random,tau} from './winter'
import {glow,pop,smooth,crown,type Lights} from './score'
import {star} from './pine'

// A small, softly lit environment for the glass. Bake it once onto the material capture.
export function glass(palette:string[],accent:boolean){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=768
 const c=canvas.getContext('2d')!,r=random(51);c.scale(2,2)
 const g=c.createRadialGradient(112,88,1,192,192,198)
 palette.forEach((v,i)=>g.addColorStop(i/(palette.length-1),v))
 c.fillStyle=g;c.fillRect(0,0,384,384)
 function reflection(x:number,y:number,w:number,h:number,rot:number,strength:number,color:string){
  c.save();c.translate(x,y);c.rotate(rot);c.scale(w,h)
  const f=c.createRadialGradient(0,0,0,0,0,1)
  f.addColorStop(0,color);f.addColorStop(.56,color+'a0');f.addColorStop(1,color+'00')
  c.globalAlpha=strength;c.fillStyle=f;c.fillRect(-1,-1,2,2);c.restore()
 }
 c.globalCompositeOperation='lighter'
 reflection(113,91,92,64,-.66,.29,'#fff4c9')
 reflection(92,80,51,17,-.61,.95,'#fff5cd')
 reflection(145,59,16,12,-.3,.87,'#fffce5')
 reflection(325,152,15,62,-.22,.62,'#ffd690')
 reflection(155,347,90,12,.15,.31,'#ffbd55')
 for(let i=0;i<120;i++){
  const s=1+r()**3*10,a=r()*tau,rad=.35+r()*.56
  reflection(192+Math.sin(a)*rad*192,192+Math.cos(a)*rad*192,s,s*.86,a,.15+.62*r(),'#ffe6a0')
 }
 const map=new T.CanvasTexture(canvas)
 return new T.ShaderMaterial({
  uniforms:{capture:{value:map},accent:{value:accent?1:0}},
  vertexShader:`
  varying vec3 n;
  varying vec2 coord;
  void main(){coord=uv;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
   varying vec3 n;
   varying vec2 coord;
   uniform float accent;
   uniform sampler2D capture;
   void main(){
    vec3 N=normalize(n);
    vec3 rgb=texture2D(capture,N.xy*.491+.5).rgb;
    float mid=abs(coord.y-.5);
    float lace=abs(mid-.065-.044*sin(coord.x*50.265));
    float border=min(abs(mid-.158),lace);
    float trim=1.-smoothstep(.003,.007+fwidth(border)*.5,border);
    float rim=pow(1.-abs(N.z),3.);
    rgb=mix(rgb,vec3(1.,.79,.39),trim*accent*.83);
    gl_FragColor=vec4(rgb+vec3(.86,.53,.22)*rim,1.);
   }`
 })
}

export function treeStar(root:T.Group,lights:Lights){
 const gem=star(.457),group=new T.Group()
 group.position.set(0,2.978,0);group.add(gem);root.add(group)
 const rim=new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({length:10},(_,i)=>{
  const a=i*tau/10,l=i%2?.225:.497
  return new T.Vector3(Math.sin(a)*l,Math.cos(a)*l,0)
 })),new T.LineBasicMaterial({color:0xffd178,transparent:true,opacity:.86}))
 group.add(rim)
 const flare=new T.Mesh(new T.PlaneGeometry(5,5),new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,uniforms:lights,
  vertexShader:`
    varying vec2 v;
    void main(){
     vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
     mv.xy+=position.xy;gl_Position=projectionMatrix*mv;
     v=position.xy;
    }`,
  fragmentShader:`
    varying vec2 v;
    uniform float play,t,dim;
    void main(){
     float d=length(v);
     float q=play-4.24;
     float burst=exp(-q*q*10.);
     float strength=smoothstep(-.22,.04,q);
     float a=atan(v.y,v.x);
     float pulse=.9+.1*sin(t*2.);
     float light=.45*exp(-d*4.6)+.115*exp(-d*1.8);
     float glints=pow(abs(cos(7.*a+t*.12)),25.)*.23+pow(abs(cos(11.*a-t*.16)),68.)*.13;
     light+=glints*exp(-d*2.2);
     light+=.49*exp(-abs(v.y)*133.)*exp(-abs(v.x)*2.2);
     light+=.42*exp(-abs(v.x)*100.)*exp(-abs(v.y)*2.9);
     light+=burst*(exp(-d*1.79)*1.7+glints*1.45+exp(-abs(v.y)*33.)*.48);
     light*=(1.-smoothstep(1.25,2.48,d))*(.62+.38*smoothstep(.10,.29,d)+.36*burst);
     gl_FragColor=vec4(mix(vec3(1.,.61,.18),vec3(1.,.93,.77),exp(-d*3.)),light*strength*pulse*dim);
    }`
 }))
 flare.renderOrder=8;root.add(flare);flare.position.copy(group.position)
 return (t:number,play:number)=>{
  const a=pop((play-crown+.093)/.63)
  group.visible=a>.002;group.scale.setScalar(a)
  group.rotation.y=-root.rotation.y+Math.sin(t*.64)*.22+.91*(1-a)
  group.rotation.z=(1-a)*.63
  rim.material.opacity=(.64+.16*Math.sin(t*1.5))*smooth((play-crown)/.37)
  flare.visible=play>crown-.22
  rim.scale.setScalar(1+.25*glow(play-crown-.17,.35))
 }
}
