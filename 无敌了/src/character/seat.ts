import * as T from 'three'
import {rad} from './materials'
import type {Pose} from './poses'

// 髋部为模型接入原点。根节点下蹲、座位、电脑和相机都使用同一套坐标。
export const chairFit = {
  yaw: -30, drop: 1.09, slide: .23, floor:2.39,
  seatTop: -.217, hipBottom: -.299,
  get compression(){return this.seatTop-this.hipBottom},
  laptopY: .329, laptopZ: 1.018,
}

export function seating(p:Pose,wide=false){
  const amount=p.seated
  const {drop,slide,compression,yaw}=chairFit
  const s=Math.sin(yaw*rad), c=Math.cos(yaw*rad)
  const airborne=p.floating
  // 站姿时道具停在取景框下方，跨章直达和反向播放也使用同一条路径。
  const offstage=Math.max(0,1-amount-airborne)
  const lower=3.4*offstage**2
  // 三个物件各有离座进度。沙发先退，电脑略向前抬，杯子随后沿外侧升起。
  const chairFlight=wide ? airborne*(1+.44*(1-airborne)) : airborne
  const laptopFlight=wide ? airborne*(1-.2*(1-airborne)) : airborne
  const mugFlight=wide ? airborne**1.32 : airborne
  const arc=(t:number)=>4*t*(1-t)
  const bend=1-Math.cos(Math.PI*.5*amount)
  // 接触前保持膝盖弯曲时的足底高度。接触后髋部继续下沉的距离等于软垫压缩量。
  const depth=drop*bend + .03*Math.sin(Math.PI*amount)
  const load=T.MathUtils.clamp((depth-drop+compression)/compression,0,1)
  const height=-depth
  const z=-slide*amount-.25*Math.sin(amount*Math.PI)
  const hips=new T.Vector3(z*s,height,z*c)
  const chairZ=-slide*amount-2.42*offstage**2
  const chair=new T.Vector3(
    chairZ*s-(wide?2.55:1.67)*chairFlight-.17*arc(chairFlight),
    -drop*(1-chairFlight)-(wide?1.19:1.65)*chairFlight-lower,
    chairZ*c-(wide?1.22:.22)*chairFlight,
  )
  // 杯底落在左侧扶手的前端。失重时先向外，随后越过手臂升到左上方。
  const mug=new T.Vector3(-1.235,.632,.85).applyAxisAngle(new T.Vector3(0,1,0),yaw*rad)
  mug.add(new T.Vector3(chairZ*s,-drop,chairZ*c))
  mug.lerp(new T.Vector3(-1.78,wide?2.46:2.23,.14),mugFlight)
  mug.x-=(wide ? .79 : .5)*arc(airborne)
  mug.y-=lower
  // 屏幕绕过膝盖，往镜头前方抬起后漂向画面右侧。
  const laptop=new T.Vector3(
    s*chairFit.laptopZ*amount+(wide?2.03:1.72)*laptopFlight+.21*arc(laptopFlight),
    chairFit.laptopY*amount-(wide?1.45:.81)*laptopFlight-lower+(wide ? .35 : .19)*arc(laptopFlight),
    c*chairFit.laptopZ*amount+.47*laptopFlight+.7*arc(laptopFlight)+1.6*offstage,
  ).add(hips)
  // 相机略微滞后于髋部，保留落座时的重心变化。
  const camera=new T.Vector3(hips.x*.85,-drop*(amount*.56+bend*.44),hips.z*.8)
  return {hips,chair,laptop,mug,camera,load,chairFlight,laptopFlight,mugFlight}
}
