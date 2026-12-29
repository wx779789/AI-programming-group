import * as T from 'three'
import {random} from './winter'
import {timeline,type Lights} from './score'

// The same analytic filament is evaluated at different times along the tail.
// No frame buffers or particle histories are accumulated, so replay is deterministic.
const path=`
 const float TAU=6.2831853;
 vec3 comet(float s){
   if(s<.73){
     float q=clamp(s/.73,0.,1.);
     vec3 a=vec3(-min(wide*.88,5.6),3.68,1.);
     vec3 b=vec3(-.85,1.2,2.);
     vec3 c=vec3(min(wide*.99,4.1),-2.72,1.8);
     vec3 d=vec3(0.,-2.93,.02);
     return mix(mix(mix(a,b,q),mix(b,c,q),q),mix(mix(b,c,q),mix(c,d,q),q),q);
   }
   float v=clamp((s-1.04)/3.2,0.,1.);
   float a=(s-1.04)*7.35+2.36;
   float r=smoothstep(.73,1.065,s)*(2.97-2.69*v)*(1.-smoothstep(.9,1.,v));
   return vec3(sin(a)*r,mix(-2.96,2.98,v),cos(a)*r);
 }
`
const fragment=`
 varying vec4 light;
 varying float flared;
 void main(){
   vec2 p=(gl_PointCoord-.5)*2.;
   float d=length(p);
   if(d>1.)discard;
   float beam=0.;
   if(flared>.01){
     vec2 b=abs(p);
     beam=(exp(-b.x*52.)+exp(-b.y*52.))*pow(max(0.,1.-d),2.)*.55*flared;
   }
   float core=1.-smoothstep(.035,.14,d);
   float aura=exp(-d*5.6)*.49*(1.-d);
   vec3 tint=mix(light.rgb,vec3(1.,.964,.87),core*.68);
   gl_FragColor=vec4(tint,(core+aura+beam)*light.a);
 }
`
export function stardust(tree:T.Group,stage:T.Group,lights:Lights){
 const rng=random(4200)
 function layer(parent:T.Group,count:number,code:string,depth=true){
  const geo=new T.BufferGeometry()
  const data=new Float32Array(count*4)
  for(let i=0;i<count;i++)data.set([i/count,rng(),rng(),rng()],i*4)
  geo.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
  geo.setAttribute('seed',new T.BufferAttribute(data,4))
  const mat=new T.ShaderMaterial({uniforms:lights,transparent:true,depthTest:depth,depthWrite:false,
   blending:T.AdditiveBlending,fragmentShader:fragment,
   vertexShader:timeline+path+`
   attribute vec4 seed;
   varying vec4 light;
   varying float flared;
   void main(){
    float i=seed.x,j=seed.y,k=seed.z,l=seed.w;
    vec3 p=vec3(0.);
    float size=.13, power=1.;
    vec3 color=vec3(1.,.64,.21);
    flared=0.;
   `+code+`
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    gl_PointSize=max(1.45,size*px);
    light=vec4(color,power*dim);
    if(power<.001)gl_Position=vec4(2.,2.,2.,1.);
   }`})
  const cloud=new T.Points(geo,mat);cloud.frustumCulled=false;cloud.renderOrder=6;parent.add(cloud)
  return cloud
 }
 const trail=layer(stage,3400,`
   float a=i*i*.88;
   float when=play-a;
   p=comet(when);
   float drift=(.012+1.46*pow(a,1.26))*k*k;
   p+=vec3(sin(97.*l),2.*j-1.,cos(97.*l))*drift;
   p.y-=a*a*.82;
   power=.82*smoothstep(-.02,.035,when)*(1.-smoothstep(4.2,4.33,when))*(1.-i)*(.18+.82*j*j);
   size=.025+.17*k*k;
   if(i<.004){size=.86-i*133.;power*=.82;flared=1.;}
   if(i<.0004){size=1.92;power=.50*(1.-smoothstep(4.2,4.46,when));flared=1.;}
   color=mix(vec3(1.,.39,.055),vec3(1.,.88,.51),k);
 `)
 const fountain=layer(stage,7000,`
   float angle=TAU*j;
   float lift=play-.73;
   float d=lift*(.8+3.5*l);
   float q=lift/(.24+.95*k);
   p=vec3(sin(angle)*d,-2.94+max(0.,4.*q*(1.-q))*.92*k*k,cos(angle)*d);
   size=.022+.13*l*l;
   power=step(0.,q)*(1.-smoothstep(.48,1.,q))*.7;
   color.g=.46+j*.43;
 `)
 const burst=layer(stage,4300,`
   float age=play-4.24-k*.13;
   float angle=TAU*j;
   float scale=(1.-exp(-max(age,0.)*2.8))*(.34+2.98*l*l);
   p=vec3(sin(angle),cos(angle)*.8,2.*k-1.)*scale;
   p.y+=2.98-1.39*age*age;
   size=.028+.15*k*k;
   flared=step(.91,k);
   power=step(0.,age)*(1.-smoothstep(.1+.5*j,1.06+1.12*k,age))*(.25+.64*k);
   color=mix(vec3(1.,.55,.13),vec3(1.,.96,.76),k*k);
 `)
 // A slow stream of pinpricks around the silk. Uneven density makes the foreground legible.
 layer(tree,4700,`
   float f=smoothstep(0.,1.,expand);
   float u=fract(i-t*.018);
   float a=TAU*(u*(2.22-f*.84)+.36)+.11*t;
   float spread=.028+.19*pow(l,4.);
   float r=.36+u*2.72+(k-.5)*spread*3.+.16*sin(3.*a)+f*2.74*sin(u*3.14159);
   r*=smoothstep(0.,.09,u);
   p=vec3(sin(a)*r,2.99-u*5.99+(j-.5)*spread*3.2+.13*sin(a*2.),cos(a)*r);
   float flicker=.5+.5*sin(34.*j+1.3*t+l*4.);
   size=.027+.084*k*k+.15*step(.979,k)*flicker;
   flared=step(.971,k);
   color=vec3(1.,.62+.28*l,.23+.4*l);
   power=(.26+.48*flicker)*(.51+.49*l)*smoothstep(.02,.10,u)*(1.-smoothstep(.93,1.,u));
   power*=smoothstep(-.1,.53,play-arrival(p.y));
 `)
 // Glints out on the loose outer loop, with a soft moving peak of light.
 layer(tree,1550,`
   float u=fract(i-.023*t);
   float a=TAU*(u*1.74+.15)+.129*t;
   float r=.19+2.79*u+(.61+.07*expand)*sin(u*3.14159)+.055*(l-.5);
   float f=expand*min(wide*.4,2.9)*sin(3.14159*u);
   p=vec3(sin(a)*(r+f),2.83-5.79*u+.19*cos(a*2.)+.049*(j-.5),cos(a)*(r+f));
   float hot=pow(.5+.5*cos(18.*u+1.9*t),9.);
   size=.039+k*.068+step(.982,k)*(.22+.36*hot);
   flared=step(.982,k);
   power=(.35+.48*l+.36*hot)*smoothstep(0.,.11,u)*(1.-smoothstep(.86,1.,u));
   power*=smoothstep(.05,.74,play-arrival(p.y));
   color=vec3(1.,.66+.26*k,.31+.29*j);
 `)
 // Rings of light on the snow. When the tree bursts open, motes flow out with it.
 layer(stage,8400,`
   float a=TAU*i+t*(.056+.036*step(.5,j));
   float q=pow(k,3.);
   float z=fract(l*5.)-.5;
   float r=2.93+.38*step(.5,j)+z*(.044+q*1.65)+.07*sin(4.*a);
   r+=expand*k*2.;
   p=vec3(sin(a)*r,-3.015+.19*q*z,cos(a)*r);
   float brightness=.5+.5*sin(a*8.+t*1.2+l*2.);
   size=.028+.089*l*l+.21*step(.992,k);
   power=(.14+.47*brightness)*smoothstep(.74,1.5,play)*(.25+.75*j);
   color=mix(vec3(1.,.59,.15),vec3(1.,.91,.61),k);
 `)
 layer(stage,1850,`
   float v=fract(k+t*(.018+.05*l)),a=TAU*i+t*.06;
   float r=(1.-v*.55)*(2.65+j*j*2.82);
   p=vec3(sin(a)*r,-3.+v*6.78,cos(a)*r);
   size=.023+.123*pow(l,4.);
   power=(.12+.51*pow(l,2.))*(.62+.38*sin(97.*j+1.78*t))*sin(3.14159*v);
   color=mix(vec3(1.,.56,.13),vec3(1.,.97,.75),j);
   power*=.15+.85*smoothstep(.64,2.,play);
 `)
 return (play:number)=>{
  trail.visible=play<5.25;fountain.visible=play>.72&&play<2;burst.visible=play>4.235&&play<6.6
 }
}
