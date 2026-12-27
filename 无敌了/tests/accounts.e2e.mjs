// 仅在本机运行。随机测试账户由真实页面注册，结束时用各自的密码注销。
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {chromium} from 'playwright'

const origin='http://127.0.0.1:8000'
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
const secret=()=>randomBytes(22).toString('base64url')
const errors=[]
async function visit(){
  const p=await browser.newPage({viewport:{width:880,height:660},reducedMotion:'reduce'})
  p.setDefaultTimeout(45000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(origin+'/account.html')
  return p
}
const button=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const fill=(p,name,value)=>p.locator('[name="'+name+'"]').fill(value)
async function heading(p,name){
  if(name==='我的账户'){await button(p,'我的');await button(p,'账户与安全');await button(p,'编辑昵称')}
  await p.locator('#account').getByRole('heading',{name,exact:true}).waitFor()
}
const submit=p=>p.locator('#account .primary').click()
async function login(p,d){
  await heading(p,'欢迎回来')
  await fill(p,'username',d.name)
  await fill(p,'password',d.password)
  await submit(p)
  await heading(p,'我的账户')
}
const suffix=randomBytes(5).toString('hex')
const people=['a','b','c'].map(n=>({name:'qa_'+n+'_'+suffix,password:secret()}))
try{
  const [a,b,c,another]=await Promise.all([visit(),visit(),visit(),visit()])
  let original
  for(const [i,p] of [a,b,c].entries()){
    const d=people[i]
    await button(p,'创建账户')
    await fill(p,'username',d.name)
    await fill(p,'password',d.password)
    await submit(p)
    await heading(p,'请保存恢复码')
    if(!i)original=await p.locator('code').textContent()
    await button(p,'已保存，继续')
    await heading(p,'我的账户')
    assert.equal(await p.locator('[name=nickname]').inputValue(),'')
  }
  await fill(a,'nickname','虚拟测试甲')
  await submit(a)
  await a.getByText('昵称已保存',{exact:false}).waitFor()
  for(const p of [b,c]){
    await p.reload()
    await heading(p,'我的账户')
    assert.equal(await p.locator('[name=nickname]').inputValue(),'')
  }
  await login(another,people[0])
  assert.equal(await another.locator('[name=nickname]').inputValue(),'虚拟测试甲')
  await button(a,'登录设备')
  await button(a,'退出其他设备')
  await another.reload()
  await heading(another,'欢迎回来')
  await button(a,'返回我的账户')
  await button(a,'退出登录')
  await login(a,people[1])
  assert.equal(await a.locator('[name=nickname]').inputValue(),'')
  assert.equal(await a.getByText('虚拟测试甲').count(),0)
  assert.equal(await a.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie].join('/')),'0/0/')
  await button(a,'退出登录')
  await button(a,'忘记密码？')
  await fill(a,'username',people[0].name)
  await fill(a,'code',original)
  people[0].password=secret()
  await fill(a,'new_password',people[0].password)
  await submit(a)
  await button(a,'已保存，返回登录')
  await login(a,people[0])
  assert.equal(await a.locator('[name=nickname]').inputValue(),'虚拟测试甲')
  await button(a,'修改密码')
  await fill(a,'password',people[0].password)
  people[0].password=secret()
  await fill(a,'new_password',people[0].password)
  await submit(a)
  await button(a,'已保存，继续')
  await a.locator('#account h2').getByText('我的账户').waitFor()
  for(const [i,p] of [a,b,c].entries()){
    await button(p,'注销账户')
    await fill(p,'password',people[i].password)
    await submit(p)
    await heading(p,'欢迎回来')
  }
  assert.deepEqual(errors,[])
  console.log('三账户隔离、跨浏览器、设备撤销、退出换号、恢复、改密、注销均通过。')
}finally{await browser.close()}
