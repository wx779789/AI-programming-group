import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {createServer} from 'vite'

test('餐椅与桌子共享局部坐标，旋转后仍可用餐，过近、背向和过高时拒绝用餐',async t=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>server.close())
 const {initial}=await server.ssrLoadModule('/src/room/state/model.ts')
 const {diningTableFor,seatsForTable}=await server.ssrLoadModule('/src/room/scene/interactions.ts')
 const data=structuredClone(initial)
 const table=data.furniture.find(f=>f.id==='F23')
 const chair=data.furniture.find(f=>f.id==='F24')
 for(const id of ['F24','F25','F26','F27']){
  const seat=data.furniture.find(f=>f.id===id)
  assert.equal(diningTableFor(data,seat),table)
 }
 data.furniture=[table,chair]
 for(const rotation of [0,45,90,180,243,359]){
  const a=rotation*Math.PI/180
  table.position=[8100,9950];table.rotation=chair.rotation=rotation
  chair.position=[8100+812*Math.sin(a),9950-812*Math.cos(a)]
  assert.equal(diningTableFor(data,chair),table)
  assert.equal(seatsForTable(data,table,...chair.position),chair)
 }
 table.rotation=chair.rotation=0
 chair.position=[8100,9250]
 assert.equal(diningTableFor(data,chair),null)
 chair.position=[8100,9138];chair.rotation=180
 assert.equal(diningTableFor(data,chair),null)
 chair.rotation=0;table.elevation=320
 assert.equal(diningTableFor(data,chair),null)
})
