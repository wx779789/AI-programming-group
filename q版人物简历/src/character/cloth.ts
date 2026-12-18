import * as T from 'three'
import {mesh, type Palette} from './materials'

const falloff=(v:number,w:number)=>Math.exp(-v*v/(w*w))
type Profile = [number,number,number]

// 横截面沿肩线和腰带缩放。大褶皱改变轮廓和法线，纱线纹理只负责近看的细节。
function drape(parent:T.Group,c:Palette,rows:Profile[],sleeve:number){
  const profile=new T.CatmullRomCurve3(rows.map(([y,w,d])=>new T.Vector3(w,y,d)))
  const n=96,h=64
  const shape=new T.BufferGeometry()
  const points=[],uv=[],colors=[],faces=[]
  for(let j=0;j<=h;j++){
    const q=j/h
    const {x:w,y,z:d}=profile.getPoint(q)
    for(let i=0;i<=n;i++){
      const a=i*2*Math.PI/n, x=w*Math.sin(a), z=d*Math.cos(a)
      const front=Math.max(0,Math.cos(a))
      const ripple=.007*Math.sin(21*a+4*y)+.005*Math.cos(17*a+9*y)
      let fold=0
      if(sleeve){
        fold=.007*Math.sin(8*a+3*y)+.25*ripple
          +.026*Math.sin(23*y+2*sleeve*Math.sin(a))*falloff(y+.45,.2)
      }else{
        const wavy=y-.34*x+.06*Math.sin(6*x)
        const diagonal=y+.7*x
        const armhole=Math.abs(x)-.5+.17*(1.23-y)
        fold=ripple+.011*Math.sin(14*a+2*y)
          +front*(.025*Math.cos(wavy*20)*falloff(y-.48,.42)
          -.042*falloff(diagonal-.86,.074)*falloff(x,.42)
          -.043*falloff(armhole,.057)*falloff(y-.9,.42))
          +.022*Math.cos(29*y+4*Math.sin(2*a))*falloff(y-.17,.2)
      }
      fold*=Math.min(1,8*q,8*(1-q))
      const shade=(.85+fold*2.8)*(sleeve ? 1-.4*falloff(y+.74,.04)
        : 1-.45*falloff(y-1.44,.115)-.22*falloff(y-.022,.134))
      points.push(x+fold*Math.sin(a),y,z+fold*Math.cos(a))
      uv.push(i/n*(sleeve?.39:1),j/h*(sleeve?.64:1))
      colors.push(shade,shade,shade)
      if(i===n||j===h)continue
      const b=j*(n+1)+i
      faces.push(b,b+1,b+n+1,b+1,b+n+2,b+n+1)
    }
  }
  shape.setIndex(faces)
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shape.computeVertexNormals()
  return mesh(parent,shape,c.shirt)
}

export function tshirt(parent:T.Group,c:Palette){
  drape(parent,c,[
    [-.083,.602,.395],[-.052,.692,.431],[.021,.698,.437],[.105,.724,.45],
    [.171,.696,.415],[.293,.706,.428],[.56,.681,.452],[.85,.712,.483],
    [1.024,.748,.482],[1.162,.82,.445],[1.301,.883,.353],
    [1.408,.755,.307],[1.461,.52,.265],[1.442,.356,.286],[1.448,.222,.18],
  ],0)
}

export function sleeve(parent:T.Group,c:Palette,side:number){
  drape(parent,c,[
    [-.696,.212,.208],[-.717,.286,.291],[-.713,.31,.312],[-.688,.32,.315],
    [-.61,.313,.312],[-.588,.308,.305],[-.51,.296,.305],[-.39,.287,.304],
    [-.271,.285,.296],[-.136,.29,.298],[.006,.282,.293],[.12,.255,.268],
    [.182,.21,.214],[.225,.13,.139],[.238,.004,.003],
  ],side)
}
