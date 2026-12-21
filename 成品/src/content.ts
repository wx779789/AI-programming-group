// 简历内容只在这里编辑。资料未提供时保留示例标记，留空的姓名和联系方式不显示。
export type Project = {
  id: string
  name: string
  summary: string
  detail: string
  cover: 'nature' | 'campus' | 'timer'
  image?: string
  role?: string
  tech?: string[]
  challenge?: string
  result?: string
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
  quote: { lines: string[]; author: string; source: string }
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
  quote: { lines: ['纸上得来终觉浅，', '绝知此事要躬行。'], author: '陆游', source: '《冬夜读书示子聿》' },
  skills: ['网页开发', '界面设计', '团队协作'],
  // 同一门课的同一个项目，按完成顺序展示三个阶段。
  experiences: [
    {
      date: '2026', type: '课程实践', title: '三人协作 · 互动简历',
      description: '负责个人履历和作品展示，衔接人物互动与简历页面。',
      result: '完成五个章节的页面原型。',
    },
    {
      date: '2026', type: '课程实践', title: '跟着鼠标转头',
      description: '让眼睛先看向指针，再带动头部转动，表情随方向变化。',
      result: '手机上轻触屏幕也能互动。',
    },
    {
      date: '2026', type: '课程实践', title: '指尖的液态拖尾',
      description: '让鼠标划过的地方产生折射，调低眼睛和嘴巴附近的扭曲程度。',
      result: '拖尾自然消散，文字始终清晰。',
    },
  ],
  contacts: [],
  closing: '下次，一起做点什么？',
}

// 以下为界面演示项目。切换至真实案例时替换说明和封面，不需要手填计数。
export const categories: Category[] = [
  { name: '网页开发', english: 'WEB', description: '从植物手记到专注时钟，做日常用得上的网页。', featured: 2, projects: [
    { id: 'field-notes', name: '自然手记', summary: '记录四季植物', cover: 'nature',
      detail: '给反复路过的植物建一本手记，翻看同一片叶子从初春到深秋的变化。',
      role: '设计手记排版，开发照片录入和季节筛选。',
      tech: ['TypeScript', 'IndexedDB', 'CSS Grid'],
      challenge: '照片的尺寸和朝向各不相同。列表统一裁切，点开后再显示完整的叶片。',
      result: '按季节翻阅记录，也能并排对照同一株植物的两次观察。' },
    { id: 'campus-map', name: '校园地图', summary: '查找教学楼，规划步行路线。', cover: 'campus',
      detail: '刚入学时，课表上的楼名常常和路牌对不上。输入简称或楼号，就能找到下一堂课的教室。',
      role: '整理楼宇别名，设计地图标记与搜索交互。',
      tech: ['React', 'TypeScript', 'SVG'],
      challenge: '相邻楼宇的标记容易重叠。缩小时合并标记，点选后再展开各个入口。',
      result: '从搜索结果选定教学楼后，地图会标出入口和步行路线。' },
    { id: 'focus-timer', name: '专注时钟', summary: '管理学习节奏', cover: 'timer',
      detail: '把一段自习拆成专注和休息两个阶段。用逐渐缩短的色块表示剩余时间，减少反复看表的次数。',
      role: '设计刻度和配色，实现计时、暂停与恢复。',
      tech: ['TypeScript', 'SVG', 'Web Audio'],
      challenge: '切到其他标签页后，定时器可能变慢。回到页面时，用结束时间重新计算剩余秒数。',
      result: '可调整专注时长，在一轮结束时听到提示音，再开始短休息。' },
  ] },
  { name: 'AI 应用', english: 'AI', description: '拍一片叶子，看看它和哪些植物相似。', projects: [
    { id: 'leaf-match', name: '植物识别助手', summary: '从叶片特征认识植物', cover: 'nature',
      detail: '拍下路边的一片叶子，先找出外形接近的植物，再对照叶缘和叶脉判断它们的区别。',
      role: '制作取景、照片预览与候选植物对照页。',
      tech: ['Python', 'OpenCV', 'React'],
      challenge: '复杂的背景容易干扰比对。先让用户框选单片叶子，再展示几个相似的候选项。',
      result: '照片和候选叶片可以并排查看，也能重新裁切后再比较。' },
  ] },
  { name: '课程实践', english: 'LAB', description: '用校园地图实验，找出两栋楼之间的近路。', projects: [
    { id: 'route-lab', name: '校园路线实验', summary: '比较两条路线的距离', cover: 'campus',
      detail: '从宿舍走到教学楼，转弯少的路一定更短吗？用校园路网检验直觉，比较两条路线的实际长度。',
      role: '构建路网，编写最短路径算法和逐步演示。',
      tech: ['Python', 'Dijkstra', 'Canvas'],
      challenge: '两条路有时共用一段道路。单独标出重合部分，让分叉点和绕行距离更容易辨认。',
      result: '可更换出发点和终点，逐段查看搜索过程与两条路线的长度差。' },
  ] },
]
