// 简历内容只在这里编辑。资料未提供时保留示例标记，留空的姓名和联系方式不显示。
export type Project = {
  name: string
  summary: string
  detail: string
  cover: 'nature' | 'campus' | 'timer'
  url?: string
}

export type Category = {
  description: string
  featured?: number
  name: string
  english: string
  projects: Project[]
}

type Profile = {
  sample: boolean
  name: string
  role: string
  field: string
  intro: string
  summary: string[]
  quote: { lines: string[]; author: string }
  skills: string[]
  experiences: { date: string; type: string; title: string; description: string; result?: string }[]
  contacts: { label: string; href: string }[]
  closing: string
}

export const profile: Profile = {
  sample: true,
  name: '',
  role: '软件工程学生',
  field: 'Software Engineering',
  intro: '喜欢把小想法写成能用的工具。',
  summary: ['喜欢写代码，也喜欢做设计。', '把新学到的知识做成小项目。'],
  quote: { lines: ['纸上得来终觉浅，', '绝知此事要躬行。'], author: '陆游' },
  skills: ['网页开发', '界面设计', '团队协作'],
  experiences: [
    {
      date: '2026', type: '课程实践', title: '三人协作 · 互动简历',
      description: '负责个人履历与作品展示，衔接人物互动场景和简历页面。',
    },
  ],
  contacts: [],
  closing: '下次，一起做点什么？',
}

// 以下为界面演示项目。切换至真实案例时替换说明和封面，不需要手填计数。
export const categories: Category[] = [
  { name: '网页开发', english: 'WEB', description: '从植物手记到专注时钟，做日常用得上的网页。', featured: 2, projects: [
    { name: '自然手记', summary: '记录四季植物', cover: 'nature',
      detail: '以一本植物手记为线索，用图文记录植物在不同季节的样子。' },
    { name: '校园地图', summary: '查找教学楼，规划步行路线。', cover: 'campus',
      detail: '面向刚到学校的新同学，提供建筑物检索和路线预览，帮助他们找到下一间教室。' },
    { name: '专注时钟', summary: '管理学习节奏', cover: 'timer',
      detail: '把学习任务拆成一段段专注时间，在两次计时之间留出休息的间隔。' },
  ] },
  { name: 'AI 应用', english: 'AI', description: '拍一片叶子，看看它和哪些植物相似。', projects: [
    { name: '植物识别助手', summary: '从叶片特征认识植物', cover: 'nature',
      detail: '从一张叶片照片出发，对照轮廓、叶脉和生长环境，查看相似的植物。' },
  ] },
  { name: '课程实践', english: 'LAB', description: '用校园地图实验，找出两栋楼之间的近路。', projects: [
    { name: '校园路线实验', summary: '比较两条路线的距离', cover: 'campus',
      detail: '将教学楼和路口标在图上，观察起点和终点如何影响路线选择。' },
  ] },
]
