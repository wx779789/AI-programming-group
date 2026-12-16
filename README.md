# AI 辅助编程小组作业

一个「简历网站 + Q 版捏脸」的个人网站项目，期末小组作业。

## 项目简介

- **主线**：个人简历网站（导航 / Hero 首屏 / 关于我 / 技能 / 作品集 / 联系我）
- **特色**：内置「捏脸工坊」，可以拖拽五官、换造型，做出专属 Q 版卡通形象
- **技术栈**：HTML + CSS + 原生 JavaScript（无框架、无 API、无需 key）

## 快速开始

直接用浏览器打开 `index.html` 即可运行，无需安装任何东西。

```
avatar-site/
├── index.html        # 主页面
├── css/style.css     # 样式
├── js/avatar.js      # Q 版卡通绘制
└── js/editor.js      # 捏脸交互 + 首屏形象
```

## 团队分工

| 成员 | 负责 | 文件 |
|------|------|------|
| A | 简历内容/结构 | index.html |
| B | 样式/视觉 | css/style.css |
| C | 捏脸人物 + 部署 | js/avatar.js、js/editor.js |

## 协作流程

1. 克隆仓库：`git clone https://github.com/wx779789/AI-programming-group.git`
2. 每人建自己的分支：`git checkout -b 你的名字-负责部分`
3. 改完提交：`git add . && git commit -m "说明" && git push`
4. 在 GitHub 网页发起 Pull Request 合并

详细教程见 `协作教程.md`。
