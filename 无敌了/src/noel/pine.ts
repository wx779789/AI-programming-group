import * as T from 'three'
import {random,tau} from './winter'
import {timeline,createLights,type Lights} from './score'
export const radius=(u:number)=>.025+2.355*Math.pow(Math.max(0,u),.93)
export const down=(u:number)=>2.62-u*5.17
const vec=T.Vector3

// Every instance represents a single tapered needle, with a base at a real twig.
function evergreen(root:T.Group,lights:Lights){
 const r=random(3012),bases:number[]=[],tips:number[]=[],dye:number[]=[]
 for(let row=0;row<28;row++){
  const u=(row+.2)/28,n=Math.round(7+u*18),height=down(u)
  for(let j=0;j<n;j++){
   const a=(j+r()*.55)*tau/n+row*2.38,si=Math.sin(a),co=Math.cos(a)
   const span=radius(u)*(.87+.14*r()),drop=.18+.22*u+.12*r()
   const depth=.67+r()*.52,offset=(r()-.5)*.135
   const twigs=11+Math.floor(10*u)
   for(let i=0;i<twigs;i++){
    const m=i/(twigs-1),len=span*(.14+.86*m)
    const by=height+drop*(.74-m)+.09*Math.sin(4.8*m+.5)+offset
    const frost=r()>.84,side=(i%2?1:-1)*(.10+.22*u)*(1.34-m)
    const az=.15+r()*.4
    for(let p=0;p<18;p++){
     const v=p/18,flank=(p%2?1:-1),b=len+v*Math.abs(side)*.64
     const x=b*si+co*side*v,z=b*co-si*side*v,y=by+v*az*.24
     const angle=a+Math.sign(side)*.56+flank*(.24+1.23*r())
     const long=(.067+.135*r())*(1-.29*v)*(.74+.37*u)
     bases.push(x,y,z)
     tips.push(Math.sin(angle)*long,long*(r()*.9-.2+.23*v),Math.cos(angle)*long)
     dye.push((.28+.65*r())*depth*(.41+.59*m),frost&&v>.39&&r()<.5?1:0,r(),r())
    }
   }
  }
 }
 const geo=new T.InstancedBufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,0,1,0],3))
 geo.setAttribute('branch',new T.InstancedBufferAttribute(new Float32Array(bases),3))
 geo.setAttribute('blade',new T.InstancedBufferAttribute(new Float32Array(tips),3))
 geo.setAttribute('dye',new T.InstancedBufferAttribute(new Float32Array(dye),4))
 geo.instanceCount=bases.length/3
 const mat=new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:lights,
  vertexShader:timeline+`
   attribute vec3 branch,blade;
   attribute vec4 dye;
   varying vec3 hue;
   void main(){
    float age=play-arrival(branch.y)-dye.w*.17;
    float young=smoothstep(-.1,.42,age);
    if(young<.005){gl_Position=vec4(2.,2.,2.,1.);hue=vec3(0.);return;}
    float free=smoothstep(0.,1.,expand);
    float disperse=smoothstep(.07,.99,free);
    if(dye.z<disperse){gl_Position=vec4(2.,2.,2.,1.);hue=vec3(0.);return;}
    vec3 center=branch;
    center.xz*=.71+.29*young;
    center.xz=spin2(.53*(1.-young))*center.xz;
    center.y-=(1.-young)*.34;
    float a=dye.z*6.283+t*.18;
    vec3 cloud=center*vec3(.68,.77,.68)+.28*vec3(sin(a),cos(3.*a),cos(a));
    center=mix(center,cloud,free);
    vec3 p=center+blade*position.y*young*(1.-.75*free);
    if(p.y>2.32)p.y=2.32+.327*(1.-exp(-(p.y-2.32)*3.7));
    vec4 mv=modelViewMatrix*vec4(p,1.);
    vec3 dir=normalMatrix*blade;
    vec2 tangent=normalize(vec2(dir.y,-dir.x)+vec2(0.00001));
    float w=(.019+.021*dye.w)*(1.-free*.60)*young;
    mv.xy+=tangent*w*position.x;
    gl_Position=projectionMatrix*mv;
    float front=clamp((20.-mv.z)*.35+.51,.18,1.);
    vec3 green=mix(vec3(.022,.15,.122),vec3(.078,.49,.31),dye.z);
    green=mix(green,vec3(.58,.77,.70),dye.y*.83);
    float rim=pow(1.-front,2.);
    hue=green*dye.x*(.55+position.y*.88)*(1.+rim*.74)+vec3(.008,.035,.034);
    hue+=vec3(.33,.21,.057)*(sweep(p.y)*.57+1.-young)*position.y;
    hue=mix(hue,vec3(.36,.85,.69),free*.73)*dim;
   }`,fragmentShader:`varying vec3 hue;void main(){gl_FragColor=vec4(hue,1.);}`
 })
 const obj=new T.Mesh(geo,mat);obj.frustumCulled=false;root.add(obj)
}
export function pine(root:T.Group){
 const uniforms=createLights()
 evergreen(root,uniforms)
 const r=random(1525),xyz:number[]=[],seeds:number[]=[],kind:number[]=[]
 function add(u:number,a:number,rad:number,y:number,size:number,type:number){
  xyz.push(rad*Math.sin(a),down(u)+y,rad*Math.cos(a));seeds.push(size,r(),r());kind.push(type)
 }
 // Fine points of frost and amber; in the opening these land on the forming boughs.
 for(let i=0;i<22200;i++){
  const u=r()**.72
  add(u,tau*r(),radius(u)*(.78+r()*.24),.185*r()-.12,.007+.016*r()**2,0)
 }
 for(let i=0;i<1950;i++){
  const u=r()**.64
  add(u,tau*r(),radius(u)*(.91+r()*.12)+.043,.1*r(),.061+r()**3*.182,1)
 }
 for(let i=0;i<300;i++){
  const u=.033+.94*(i/300)**.8,a=u*tau*5.37+1.4
  add(u,a,radius(u)+.121,.13*Math.cos(3*a),.24+r()*.132,2)
 }
 const geo=new T.BufferGeometry()
 for(const [key,values,count] of [['position',xyz,3],['seeds',seeds,3],['kind',kind,1]] as const)
  geo.setAttribute(key,new T.Float32BufferAttribute(values,count))
 const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:timeline+`
 attribute vec3 seeds;
 attribute float kind;
 varying vec4 tint;
 varying float typeId,twinkle;
 void main(){
  vec3 p=position;
  float age=play-arrival(p.y)+(seeds.y-.5)*.36;
  float rise=smoothstep(-.7,.26,age);
  float on=smoothstep(-.72,-.27,age);
  float f=smoothstep(0.,1.,expand);
  float a=seeds.z*6.283+t*.164;
  float loose=step(.72,seeds.y);
  float q=f*(.46+.42*seeds.y);
  p*=1.-q*.49;
  p+=q*vec3(sin(a)*.85,cos(a*3.+t*.13)*.7,cos(a)*1.1);
  vec3 target=vec3(sin(a)*wide*(.37+.63*seeds.y),cos(13.*a-t*2.1+seeds.x*50.)*3.5,cos(a)*3.);
  p=mix(p,target,loose*f);
  vec3 start=vec3(sin(a)*(1.7+seeds.y*2.),position.y-1.55+cos(a*2.)*.63,cos(a)*3.);
  p=mix(start,p,rise);
  p.xz=spin2((1.-rise)*2.4)*p.xz;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float flick=.5+.5*sin(seeds.z*142.+t*(1.3+seeds.y*2.));
  twinkle=pow(flick,6.);
  float front=clamp((20.-mv.z)*.53+.55,.12,1.);
  float glow=sweep(p.y);
  typeId=kind;
  bool dust=kind<.5;
  vec3 shade=dust?mix(vec3(.25,.9,.68),vec3(1.,.96,.65),pow(seeds.y,3.)):mix(vec3(1.,.46,.09),vec3(1.,.78,.36),seeds.z);
  shade=mix(shade,vec3(1.,.63,.234),1.-rise);
  float power=dust ? .12+.55*twinkle : .72+.34*flick;
  power+=.48*glow;
  power*=front*dim*(1.-f*.33);
  if(dust)power=mix(.75,power,rise);
  tint=vec4(shade,power*on);
  float sz=seeds.x*(dust?1.+.88*twinkle:1.+.35*twinkle);
  gl_PointSize=max(1.06,sz*px*(1.+.51*glow)*(1.-.43*loose*f));
  if(on<.01)gl_Position=vec4(2.,2.,2.,1.);
 }`,
 fragmentShader:`
 varying vec4 tint;
 varying float typeId,twinkle;
 void main(){
  vec2 p=abs(gl_PointCoord*2.-1.);
  float d=length(p);
  if(d>1.)discard;
  if(typeId<.5){gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.4,1.,d)));return;}
  float heart=1.-smoothstep(.047,.119,d);
  float halo=exp(-d*5.8)*.52*(1.-d);
  float spike=typeId>1.5?(exp(-p.x*61.)+exp(-p.y*61.))*pow(1.-d,2.)*twinkle:0.;
  gl_FragColor=vec4(mix(tint.rgb,vec3(1.,.95,.7),heart),tint.a*(heart+halo+spike));
 }`})
 const cloud=new T.Points(geo,material);cloud.frustumCulled=false;cloud.renderOrder=3;root.add(cloud)
 return uniforms
}

// A ruled fabric surface. Longitudinal highlights follow the twist of the silk.
export function ribbons(root:T.Group,lights:Lights){
 function ribbon(offset:number,width:number,turns:number,red:boolean,low:number){
  const geometry=new T.PlaneGeometry(1,1,7,480)
  const material=new T.ShaderMaterial({side:T.DoubleSide,
   uniforms:{...lights,offset:{value:offset},bandWidth:{value:width},turns:{value:turns},velvet:{value:red?1:0},low:{value:low}},
   vertexShader:timeline+`
    uniform float bandWidth,turns,offset,low;
    varying vec4 weave;
    varying float lightWave;
    void main(){
      float fac=smoothstep(0.,1.,expand);
      float v=1.-uv.y;
      float u=mix(.048,low,v);
      float line=offset+v*6.2831853*(turns-fac*1.54)+t*.13*fac;
      float y=2.62-5.17*u+.1*cos(line*1.74+.65)+.048*sin(3.*line);
      float early=play-arrival(y)-.06;
      float weight=smoothstep(0.,.37,early);
      float twist=sin(1.37*line-.38*cos(line*3.)+.12*t);
      float sep=bandWidth*(.42+.81*sqrt(u))*(1.-.73*fac)*(uv.x-.5)*weight;
      float r=.155+2.355*pow(u,.93)+fac*min(wide*.40,2.8)*sin(v*3.14159);
      float radius=r+.072*cos(1.9*line)+sep*twist+.009*sin(uv.x*3.14);
      line+=.54*(1.-weight);
      vec3 p=vec3(sin(line)*radius,y+sep*(.94-.48*twist*twist)+.35*fac*sin(2.*line+t*.3),cos(line)*radius);
      weave=vec4(uv.x,line,twist,early);
      lightWave=sweep(y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
   fragmentShader:`
    uniform float velvet,t,dim,expand;
    varying vec4 weave;
    varying float lightWave;
    void main(){
      if(weave.w<.001)discard;
      float x=weave.x,y=weave.y,f=weave.z;
      float edge=abs(x-.5)*2.;
      float sheen=.5+.5*cos(y*2.1-.54*t+f*1.7+x*1.3);
      float mainLight=.55+.25*cos(y*.86)+.2*cos(y*3.2+f*3.);
      float strand=pow(max(0.,cos(6.283*x+.8*f-2.)),8.);
      float gold=clamp(.28+mainLight*.37+.37*sheen+.16*strand,0.,1.);
      vec3 gild=mix(vec3(.51,.237,.056),vec3(1.,.84,.44),gold);
      gild+=vec3(.32,.32,.36)*pow(sheen,6.);
      vec3 silk=mix(vec3(.235,.008,.044),vec3(.9,.088,.149),mainLight);
      silk+=vec3(.19,.075,.058)*(strand*.67+pow(sheen,4.));
      vec3 base=mix(gild,silk,velvet*(1.-.81*expand)*(1.-smoothstep(.76,.9,edge)));
      base+=vec3(.39,.35,.23)*smoothstep(.88,.96,edge);
      base+=vec3(.45,.28,.1)*(lightWave+.7*(1.-smoothstep(0.,.45,weave.w)));
      gl_FragColor=vec4(base*dim,1.);
    }`
  })
  const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;root.add(mesh)
 }
 ribbon(.62,.163,3.05,true,.946)
 ribbon(-.94,.064,3.22,false,.991)
 ribbon(-1.21,.016,3.22,false,.991)
}

export function star(size:number){
 const geo=new T.BufferGeometry(),pts:number[]=[],colors:number[]=[]
 const p=Array.from({length:10},(_,i)=>new vec(Math.sin(i*Math.PI/5),Math.cos(i*Math.PI/5),0).multiplyScalar(size*(i%2?.443:1)))
 const pal=['#d58112','#fff6ce','#ffcb4a','#b96312','#fff1ac','#e9952b','#ffc047','#fff9dd','#d58711','#fff0a8']
 const vert=(v:T.Vector3,c:string)=>{pts.push(v.x,v.y,v.z);colors.push(...new T.Color(c).toArray())}
 const center=new vec(0,0,size*.38)
 for(let i=0;i<10;i++){
  const a=p[i],b=p[(i+1)%10]
  const aa=a.clone().multiplyScalar(.87),bb=b.clone().multiplyScalar(.87)
  aa.z=bb.z=size*.046
  vert(center,i%2?'#ffef93':'#fffadc');vert(aa,pal[i]);vert(bb,pal[i])
  vert(aa,'#fffadd');vert(a,'#d28220');vert(b,'#fff3c5')
  vert(aa,'#f8c76d');vert(bb,'#fff8ca');vert(b,'#db9e37')
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const obj=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 obj.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(p),new T.LineBasicMaterial({color:0xfff1c2})))
 return obj
}
