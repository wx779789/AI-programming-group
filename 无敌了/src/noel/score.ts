// One playhead drives the comet, pine, ornaments, star and snapshots, including replays.
export const duration = 6.65
export const crown = 4.24
export const sat = (t:number) => Math.max(0, Math.min(t, 1))
export function smooth(t:number){t=sat(t);return t*t*(3-2*t)}
export function arrive(y:number){return 1.04+3.2*sat((y+2.96)/5.94)}
export function pop(t:number){
 t=sat(t)-1
 return 1+2.32*t*t*t+1.32*t*t
}
export function glow(delta:number, sigma:number){return Math.exp(-((delta/sigma)**2))}
export const timeline=`
 uniform float play, t, px, expand, dim, wide;
 float arrival(float y){return 1.04+3.2*clamp((y+2.96)/5.94,0.,1.);}
 float sweep(float y){
   float d=(play-4.36-(2.96-y)*.24)*4.8;
   return exp(-d*d);
 }
 mat2 spin2(float angle){
   float s=sin(angle),c=cos(angle);
   return mat2(c,-s,s,c);
 }
`
export function createLights(){
 return {energy:{value:0},t:{value:0},play:{value:duration},expand:{value:0},px:{value:100},wide:{value:6},dim:{value:1}}
}
export type Lights=ReturnType<typeof createLights>
