import {z} from 'zod'

const text=z.string().max(5000)
const id=z.string().regex(/^[\w-]{1,80}$/)
const color=z.string().regex(/^#[a-f0-9]{6}$/i)
const link=z.union([z.literal(''),z.httpUrl()])
const photo=z.string().max(8_000_000).regex(/^(?:\.\/portfolio\/[\w-]+\.webp|data:image\/(?:webp|png|jpeg);base64,[a-zA-Z0-9+/=]+)?$/)
const quote=z.object({id,text,author:text,source:text,reference:link})
const entry=z.object({id,date:text,type:text,title:text,description:text,milestone:z.boolean(),public:z.boolean().optional(),visible:z.boolean()})
const skill=z.object({id,name:text,level:text,category:text,image:photo})
const contact=z.object({id,kind:z.enum(['phone','email','other']),label:text,value:text,link,icon:text,public:z.boolean().optional(),visible:z.boolean()})
const project=z.object({
  id,name:text,subtitle:text,summary:text,detail:text,category:z.enum(['web','ai','course']),date:text,
  image:photo,shots:z.array(photo).max(40),tech:z.array(text),features:text,role:text,challenge:text,solution:text,
  result:text,url:link,github:link,public:z.boolean().optional(),visible:z.boolean(),videoId:z.string().regex(/^[a-f0-9]{32}$/).optional(),featured:z.boolean()
})
const rows=<T extends z.ZodType<{id:string}>>(schema:T)=>z.array(schema).max(250)
  .refine(items=>new Set(items.map(i=>i.id)).size===items.length,'编号重复')
export const schema=z.object({
  version:z.literal(1),profileId:id,name:text,english:text,photo,birth:text,school:text,college:text,major:text,
  grade:text,role:text,field:text,intro:text,bio:text,interests:text,plan:text,title:text,closing:text,
  auto:z.boolean(),interval:z.number().min(2).max(120),random:z.boolean(),first:text,
  theme:color,background:color,ripple:z.number().min(0).max(1.5),sensitivity:z.number().min(0).max(1.5),
  speed:z.number().min(.5).max(2),effects:z.boolean(),
  categoryNames:z.array(z.string().max(12)).max(3).optional(),font:z.enum(['default','serif','mono']).optional(),texture:z.enum(['original','plain','paper']).optional(),
  nav:z.array(z.string().max(10)).max(5).optional(),hideIntro:z.boolean().optional(),hideNotes:z.boolean().optional(),
  quotes:rows(quote),skills:rows(skill),contacts:rows(contact),projects:rows(project),experiences:rows(entry)
})
export type Profile=z.infer<typeof schema>
export type Project=z.infer<typeof project>
export type Category={description:string;featured:number;name:string;english:string;projects:Project[]}
export const slots=['web','ai','course'] as const
export const labels={web:'网页开发',ai:'AI 应用',course:'课程实践'}
const catalog={
  web:['Web Development','从知识讲解到图像检测，探索界面如何帮助理解信息。'],
  ai:['AI Applications','把识别结果变成屏幕上能感受到的互动。'],
  course:['Course Projects','把课堂里的想法带进可以自由探索的三维空间。']
}
export function categoriesFor(projects:Project[],names?:string[]):Category[]{
  return slots.map(key=>{
    const list=projects.filter(p=>p.visible && p.category===key)
    const [english,description]=catalog[key]
    return {name:names?.[slots.indexOf(key)]||labels[key],english,description,projects:list,featured:Math.max(0,list.findIndex(p=>p.featured))}
  }).filter(g=>g.projects.length)
}
const quotes=[
  ['纸上得来终觉浅，绝知此事要躬行。','陆游','冬夜读书示子聿','冬夜讀書示子聿'],
  ['千里之行，始于足下。','老子','道德经·第六十四章','道德經_(王弼本)'],
  ['路曼曼其修远兮，吾将上下而求索。','屈原','离骚','離騷'],
  ['不识庐山真面目，只缘身在此山中。','苏轼','题西林壁','題西林壁'],
  ['问渠那得清如许？为有源头活水来。','朱熹','观书有感','觀書有感'],
  ['长风破浪会有时，直挂云帆济沧海。','李白','行路难·其一','行路難_(李白)'],
  ['山重水复疑无路，柳暗花明又一村。','陆游','游山西村','遊山西村'],
  ['咬定青山不放松，立根原在破岩中。','郑燮','竹石','竹石'],
  ['古人学问无遗力，少壮工夫老始成。','陆游','冬夜读书示子聿','冬夜讀書示子聿'],
  ['千磨万击还坚劲，任尔东西南北风。','郑燮','竹石','竹石']
].map(([text,author,source,path],i)=>({id:'q'+i,text,author,source,reference:'https://zh.wikisource.org/wiki/'+path}))
const plan='希望通过持续学习和项目实践，成为能独立完成产品设计、技术开发和项目落地的软件工程师。'
const experiences=[
  ['2007','成长','故事开始','2007 年，我出生了。这份履历，从这一年写起。'],
  ['2020','教育','走进初中','进入初中，开始接触更多学科，也开始摸索适合自己的学习方法。'],
  ['2023','教育','高中阶段','升入高中。面对更复杂的问题，我学着把它们拆开，一步步找到答案。'],
  ['2026','教育','大学阶段','进入浙江工业大学之江学院学习软件工程，开始系统地学习怎样用代码解决问题。'],
  ['2026','实践','探索与实践','从编程、网页设计到三维交互，我尝试用 AI 辅助开发，也把机器学习带进图像检测项目。'],
  ['FUTURE','计划','未来展望',plan]
].map(([date,type,title,description],i)=>({id:'e'+i,date,type,title,description,milestone:i===3,visible:true}))
export const newProject:Project={id:'',name:'',subtitle:'',summary:'',detail:'',category:'web',date:'',image:'',shots:[],tech:[],features:'',role:'',challenge:'',solution:'',result:'',url:'',github:'',visible:true,featured:false}
function work(id:string,fields:Partial<Project>,count=2):Project{
  const image='./portfolio/'+id
  return {...newProject,id,image:image+'.webp',shots:Array.from({length:count},(_,i)=>image+'-'+(i+1)+'.webp'),...fields}
}
const projects:Project[]=[
  work('steel',{name:'SteelVision 智能钢材表面缺陷检测系统',subtitle:'Surface Defect Detection',featured:true,
    summary:'上传一张钢材表面图像，查看缺陷的位置、类别和置信度。',
    detail:'在 NEU-DET 数据集上训练 YOLOv5s，把模型的推理结果带进可以逐框核对的检测工作台。',
    features:'单图、批量与视频抽帧检测，数据集浏览、评估分析和报告导出。',
    tech:['Vue','FastAPI','YOLOv5s','NEU-DET'],challenge:'图片缩放后，缺陷框和明细仍需准确对应。',
    solution:'按原图坐标计算标注比例，通过检测编号联动图像和列表。',result:'本机完成训练、独立测试与 CPU 推理，截图展示测试样本的检测结果。'},3),
  work('study',{name:'线性代数学习网站',subtitle:'Linear Algebra Studio',summary:'从行列式的结构看起，逐步拆解计算过程。',
    detail:'把容易跳步的推导拆成题目、提示和演算。适合第一次接触行列式与矩阵时边看边练。',
    tech:['JavaScript','CSS','HTML5 Video'],features:'教材同步、分步讲解、动态演算、随机挑战和错题收藏。',
    challenge:'一次给出全部答案，很难定位哪一步没有理解。',solution:'将原题与详细讲解放到同一阅读窗口，配合演算视频复习。'}),
  work('center',{name:'线性代数学习中心',subtitle:'Linear Algebra Study Hub',summary:'七章系统复习，把矩阵运算写成二维数组程序。',
    detail:'面向复习阶段，按教材章节和期末题型组织练习，也可以沿软件工程应用路线学习。',
    features:'章节导航、题源定位、期末题型、进阶练习、二维数组代码练习。',tech:['JavaScript','HTML','CSS','localStorage'],
    challenge:'不同来源的题目不容易对应到教材。',solution:'保留题源、题型和教材定位，错题与学习进度存于本机。'}),
  work('books',{name:'校园二手书交易平台',subtitle:'Campus Books',summary:'为闲置教材找下一位读者。课堂演示作品。',
    detail:'以两位同学的身份演示教材转让流程，按可转让和已转出状态辨认教材。',tech:['HTML','CSS','JavaScript'],
    features:'浏览教材、查看书籍详情、发布教材、切换演示身份。',result:'浏览器本地保存演示记录，不涉及真实支付。'}),
  work('tree',{name:'Magic Christmas 手势交互圣诞树',subtitle:'Magic Christmas',category:'ai',featured:true,
    summary:'张开手掌，让圣诞树散成一片星河。',detail:'让相册成为可以在空间中浏览的节日记忆。没有摄像头时也能用按钮体验场景切换。',
    features:'手势交互、树形与星河聚散、相册、祝福和壁纸导出。',tech:['Three.js','MediaPipe','TypeScript','Web Worker'],
    challenge:'手势识别和粒子动画同时运行，容易争用主线程。',solution:'分离视觉识别工作线程，由 GPU 计算粒子的位置和亮度。'}),
  work('resume',{name:'三维交互个人履历',subtitle:'From Portrait to Room',category:'course',featured:true,
    summary:'从面对面交流，到失重后落入可以探索的三维小屋。',detail:'AI 辅助编程期末小组项目。将人物、个人履历与队友的小屋串成一次连续的浏览体验。',
    role:'负责个人履历、作品展示及与人物和小屋的衔接。',features:'人物追视、成长时间线、立体文件夹、画廊、失重转场和小屋漫游。',
    tech:['React','Three.js','TypeScript','GSAP'],challenge:'页面切换时需要保持角色姿势和镜头连续。',
    solution:'章节进度驱动人物动作，进入坠落时交给动画时间轴，站稳后切回行走控制。',
    github:'https://github.com/wx779789/AI-programming-group'})
]

export const categories=categoriesFor(projects)
export const members=['f2516649','member-b','member-c']
export function defaults(profileId:string,phone=''):Profile {
  const personal=profileId===members[0]
  const pick=(s:string)=>personal?s:''
  return {version:1,profileId,name:pick('赵博文'),english:'',photo:'',birth:pick('2007'),school:pick('浙江工业大学之江学院'),
    college:'',grade:'',major:pick('软件工程'),role:pick('软件工程学生'),field:pick('Software Engineering'),
    title:'PERSONAL\nRESUME.',intro:pick('喜欢把课堂里的想法做成能用的作品。'),
    bio:pick('我在学习软件工程，喜欢从一个具体问题出发，把代码、界面设计和三维互动放进同一个项目。'),
    interests:pick('人工智能辅助开发、网页设计、三维交互和机器学习'),plan:pick(plan),closing:'很高兴认识你。',
    auto:true,interval:8,random:false,first:pick('q0'),theme:'#fff6e2',background:'#433f34',ripple:1,sensitivity:1,speed:1,effects:true,
    quotes:personal?quotes:[],experiences:personal?experiences:[],projects:personal?projects:[],
    skills:personal?[['网页开发','Vue / React'],['三维交互','Three.js'],['机器学习','YOLOv5']].map(([name,category],i)=>({id:'s'+i,name,category,level:'学习实践中',image:''})):[],
    contacts:['PHONE','邮箱','微信','QQ','GitHub','个人博客'].map((label,i)=>({id:'c'+i,label,
      kind:i===0?'phone':i===1?'email':'other',icon:['☎','✉','◌','Q','↗','◎'][i],value:i?'':pick(phone),link:'',visible:!i && personal}))
  }
}
