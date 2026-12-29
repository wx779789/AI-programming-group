import * as T from 'three'
import type {Lights} from './score'
import {timeline} from './score'
import {random} from './winter'

// Star cores, diffraction highlights and fog are different size classes. Only the
// brightest few get a large transparent quad, even in UHD.
const radiance=`
 varying vec3 pigment;
 varying vec4 optic;
 void main(){
   vec2 b=2.*gl_PointCoord-1.;
   float r2=dot(b,b);
   if(r2>1.)discard;
   float r=sqrt(r2), k=optic.y;
   if(k<.5){
     float alpha=exp(-3.7*r2)*(1.-smoothstep(.76,1.,r));
     gl_FragColor=vec4(pigment,alpha*optic.x);
     return;
   }
   if(k<1.5){
     float fog=exp(-5.4*r2)*(1.-smoothstep(.69,1.,r));
     gl_FragColor=vec4(pigment,optic.x*fog);
     return;
   }
   vec2 u=abs(mat2(optic.z,-optic.w,optic.w,optic.z)*b);
   float core=exp(-r2*290.);
   float longRay=exp(-u.x*66.)*max(0.,1.-u.y);
   float shortRay=exp(-u.y*71.)*max(0.,1.-u.x*1.23);
   float rays=(longRay+shortRay)*max(0.,1.-r)+exp(-abs(u.x-u.y)*75.)*exp(-r*8.)*.4;
   float aura=exp(-r*6.5)*.74;
   gl_FragColor=vec4(mix(pigment,vec3(1.,.98,.88),core),(core+.83*rays+aura)*optic.x);
 }`

export function filaments(root:T.Group, stage:T.Group, lights:Lights){
 const rng=random(8726)
 function field(parent:T.Group, count:number, body:string){
  const geometry=new T.BufferGeometry()
  const samples=new Float32Array(count*4),locations=new Float32Array(count*3)
  for(let i=0;i<count;i++){
   samples.set([i/count,rng(),rng(),rng()],4*i)
   // Gaussian offsets keep a luminous thread at the center of the wider spray.
   const rho=Math.sqrt(-2*Math.log(Math.max(.0001,rng()))),angle=rng()*6.283185
   locations.set([rho*Math.cos(angle),rho*Math.sin(angle),rng()],3*i)
  }
  geometry.setAttribute('position',new T.BufferAttribute(locations,3))
  geometry.setAttribute('samples',new T.BufferAttribute(samples,4))
  const material=new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:lights,
   vertexShader: timeline+`
    attribute vec4 samples;
    varying vec3 pigment;
    varying vec4 optic;
    uniform float energy;
    const float TURN=6.283185307;
    void main(){
      float s=samples.x,j=samples.y,k=samples.z,l=samples.w;
      float f=smoothstep(0.,1.,expand);
      float roll=t*.19+l*3.14159;
      float alpha=1.,size=.016,kind=0.;
      float pulse=.5+.5*sin(t*(1.18+j*1.72)+l*88.);
      float twinkle=pow(pulse,7.);
      vec3 warm=mix(vec3(1.,.38,.066),vec3(1.,.80,.39),k);
      vec3 frost=mix(vec3(.19,.65,.73),vec3(.72,1.,.93),l);
      vec3 p=vec3(0.);
      pigment=warm;
   `+body+`
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      float diameter=size*px;
      gl_PointSize=max(2.1,diameter);
      float footprint=clamp(diameter/2.1,.27,1.);
      optic=vec4(alpha*dim*footprint,kind,cos(roll),sin(roll));
      if(alpha<.003)gl_Position=vec4(2.,2.,2.,1.);
    }`,fragmentShader:radiance
  })
  const obj=new T.Points(geometry,material)
  obj.renderOrder=5;obj.frustumCulled=false;parent.add(obj)
  return obj
 }

 // Three intertwined, slowly precessing streams. Each knot advances along the
 // helix while the head of the light wave travels in the opposite direction.
 field(root,28600,`
   float u=fract(s-t*(.012+.004*floor(3.*l)));
   float lane=floor(3.*l)-1.;
   float edge=sin(3.14159*u);
   float a=TURN*(u*(2.19-.78*f)+.38)+.137*t+.067*lane;
   float swell=.5+.5*sin(11.*u+1.27*t+j*.61);
   float feather=.012+.044*swell+.16*pow(j,4.);
   float width=feather*(.6+edge*.65)+.38*f*position.z;
   float r=.06+2.76*u+(.78+.38*swell)*edge;
   r+=.095*lane*sin(19.*u+t*.32)+position.x*width;
   r+=f*min(4.1,wide*.49)*edge;
   float y=2.96-5.99*u+.19*edge*sin(1.84*a+.61);
   y+=position.y*width*.86+lane*.105*cos(15.5*u+.29*t);
   p=vec3(sin(a)*r,y,cos(a)*r);
   float glitter=pow(.5+.5*cos(19.*u+1.42*t),9.);
   float hot=pow(.5+.5*sin(u*13.-1.09*t),16.);
   float fire=glitter+.67*hot;
   float opening=smoothstep(-.12,.52,play-arrival(y));
   float opacity=opening*smoothstep(.0,.069,u)*(1.-smoothstep(.934,1.,u));
   opacity*=.57+.43*smoothstep(-.53,.56,cos(a));
   size=.008+.019*k*k+.011*twinkle;
   alpha=(.15+.23*twinkle+.25*k+.28*fire)*opacity;
   pigment=mix(warm,vec3(1.,.94,.77),.12+.51*twinkle);
   pigment=mix(pigment,frost,.67*step(.83,j));
   if(position.z>.985){
     kind=1.;size=.19+.52*k*k;
     alpha=opacity*(.015+.047*fire+.031*twinkle);
     pigment=mix(vec3(1.,.43,.075),frost,step(.89,j));
   }
   if(position.z<.0048){
     kind=2.;size=.074+(.19+.34*fire)*twinkle+.16*k;
     roll=.16*sin(t*.6+l*7.);
     alpha=opacity*(.17+.67*twinkle+.48*fire);
   }
   alpha*=1.+.52*energy;
 `)
 // A field of emerald and gold points, travelling along the tips of the evergreen.
 field(root,15600,`
   float u=pow(s,.71);
   float a=j*TURN+.022*t+.042*sin(t*.68+l*17.);
   float rise=smoothstep(-.29,.18,play-arrival(2.62-u*5.17)+k*.24);
   float reach=.16+2.355*pow(u,.93);
   float r=reach+position.x*(.034+.077*k)+.13*k;
   float wave=pow(.5+.5*sin(23.*u+2.*a+1.18*t),6.);
   float lift=.016*sin(2.1*t+k*12.)+.069*position.y;
   float y=2.62-u*5.17+lift;
   float orbit=f*(.34+1.7*l);
   a+=orbit*(.83+.17*sin(.36*t));
   p=vec3(sin(a)*(r+orbit),y+f*.29*sin(3.*a),cos(a)*(r+orbit));
   p.xz*=1.+.13*energy;
   pigment=mix(frost,warm,step(.53,k));
   if(l>.86)pigment=vec3(1.,.932,.68);
   size=.009+.014*l+.017*twinkle;
   alpha=(.10+.29*wave+.41*twinkle)*rise*mix(.51,1.,smoothstep(-.3,.6,cos(a)));
   if(position.z>.991){
     kind=2.;roll=.13;size=.12+.34*twinkle+.18*wave;
     alpha=rise*(.13+.82*twinkle+.34*wave);
   }
   alpha*=1.+.5*sweep(y);
 `)
 // The solid canopy dissolves into a smaller, transparent tree of light.
 const spirit=field(root,24600,`
   float u=pow(s,.69);
   float lane=floor(l*4.);
   float a=TURN*(5.4*u+lane*.25)+t*.42+position.x*.30;
   float crest=.5+.5*cos(24.*u+1.3*t);
   float radius=(.018+1.67*pow(u,1.05))*(.64+.298*j+.128*position.x+.064*crest);
   float y=2.69-5.02*u+position.y*.053+.096*sin(2.*a+.41*t)*u;
   float depth=.51+.49*smoothstep(-.95,.66,cos(a));
   p=vec3(sin(a)*radius,y,cos(a)*radius);
   pigment=mix(vec3(.088,.72,.57),vec3(.65,1.,.86),k*k);
   if(l>.75) pigment=mix(vec3(1.,.55,.14),vec3(1.,.9,.61),twinkle);
   float lamp=pow(crest,5.);
   size=.008+.018*k+.014*twinkle;
   alpha=(.16+.43*twinkle+.34*lamp)*depth;
   if(position.z>.992){
    kind=2.;size=.072+.37*twinkle+.083*lamp;
    alpha=.24+.73*twinkle;
   }else if(position.z<.018){
    kind=1.;size=.16+.33*j;
    alpha=.021+.022*lamp;
   }
   alpha*=smoothstep(.2,.96,f)*(.81+.19*u);
 `)
 // An inclined five-arm spiral fills the negative space between the floating memories.
 const disk=field(stage,35800,`
   float u=pow(s,.72);
   float arm=floor(5.*l);
   float v=u*(.67+.33*f);
   float a=arm*TURN*.2+v*5.67+.126*t+position.x*(.042+.17*j)+.61*energy;
   float r=.42+v*wide*.98;
   float h=(.068+.27*u)*position.y;
   float x=sin(a)*r,z=cos(a)*r;
   float y=.18*x+.36*z+h+.18*sin(2.*a+.35*t);
   p=vec3(x,y,z);
   pigment=mix(frost,warm,smoothstep(.1,.82,k+.36*cos(arm)));
   size=.008+.024*k+.011*twinkle;
   alpha=(.25+.49*twinkle+.32*k)*(1.-smoothstep(.71,1.,u))*f*f;
   if(position.z>.988){
     kind=1.;size=.23+.53*j;
     alpha=(.028+.062*twinkle)*f*f*(1.-u);
   }
   if(position.z<.0035){
     kind=2.;size=.20+.44*twinkle;
     alpha=(.22+.56*twinkle)*f;
   }
 `)
 return (f:number)=>{disk.visible=f>.04;spirit.visible=f>.20}
}
