# q版人物简历

第三版方案已做到第 3 步，并提前加入作品目录的悬停展开功能。五个章节共用一个 Three.js 临时关节人偶，切换章节会带动镜头、姿势和表情。场景入口仍用于模拟。正式角色、房间和鼠标追视留在后续步骤。

## 本地运行

在本目录安装依赖并启动。当前在 Node.js 26.13.1 和 npm 11.20.0 下验证。

```sh
npm ci
npm run dev -- --port 5173 --strictPort
```

| 用途 | 地址 |
| --- | --- |
| 模拟面对面入口 | [scene.html](http://127.0.0.1:5173/scene.html) |
| 姿势预览 | [八个画面](http://127.0.0.1:5173/?poses=1) · [侧面看打字](http://127.0.0.1:5173/?poses=seated&side=1) |
| 独立简历 | [首页](http://127.0.0.1:5173/) |
| 「个人简历」按钮的本机测试目标 | [带来源的简历](http://127.0.0.1:5173/index.html?from=avatar&scene=room-01&avatarId=demo&returnTo=.%2Fscene.html) |
| 直接看某一章 | [个人履历](http://127.0.0.1:5173/#resume) · [作品目录](http://127.0.0.1:5173/#portfolio) · [案例浏览](http://127.0.0.1:5173/#works) · [联系我](http://127.0.0.1:5173/#contact) |

这些是本机回环地址。队友在自己的电脑上启动服务后，可以使用相同的路径。开发预览没有公开到互联网。

## 构建和同级目录部署

运行 `npm run build`。构建入口为 `dist/index.html`，文件夹中另有 `dist/scene.html` 用于模拟。把 `dist/` 内部的文件连同 `assets/` 一起放在站点的 `q版人物简历/` 目录。使用 HTTP 服务访问。Vite 的 `base` 设为 `./`，可挂载在更深的目录中。

如需复现中文子目录预览，可在本模块下运行下面的命令。

```sh
npm run preview -- --port 4173 --strictPort --base /q%E7%89%88%E4%BA%BA%E7%89%A9%E7%AE%80%E5%8E%86/
```

[查看构建入口](http://127.0.0.1:4173/q%E7%89%88%E4%BA%BA%E7%89%A9%E7%AE%80%E5%8E%86/index.html) · [查看模拟入口](http://127.0.0.1:4173/q%E7%89%88%E4%BA%BA%E7%89%A9%E7%AE%80%E5%8E%86/scene.html)

## 接入队友的「个人简历」按钮

假设互动页和简历在同一个站点的同级目录中，互动页为 `q版人物/index.html`。在进入前，互动页自行保存相机和角色造型状态。建议用场景与角色编号作为存储键。同一标签页进入后，简历保留这些编号和返回路径。

```js
function showResume(scene, avatarId) {
  const target = new URL('../q版人物简历/index.html', location.href)
  const returnTo = location.pathname + location.search + location.hash
  target.search = new URLSearchParams({
    from: 'avatar',
    scene,
    avatarId,
    returnTo
  }).toString()
  location.assign(target.href)
}
```

| 参数 | 约定 |
| --- | --- |
| `from` | `avatar` 表示来自面对面互动，顶部和尾屏出现「返回互动」。独立打开时不出现该链接。 |
| `scene` | 来源场景标识，默认 `room-01`。 |
| `avatarId` | 角色标识，默认 `demo`。不包含模型文件或其他个人资料。 |
| `returnTo` | 同源的来源页面路径，可含原查询参数及锚点。用 URLSearchParams 编码。省略时回到本模块的模拟页。跨域地址或指回简历本身的地址会按独立模式显示。 |

回到来源页时，简历会在原地址上写回 `scene` 和 `avatarId`，保留其余查询参数和锚点。来源页读取参数后恢复自己的视角、造型和对话状态。真实的相机数据由来源页管理。模拟页用 `zoom` 演示恢复镜头距离。

## 复测方法

1. 打开模拟入口，换一个场景名和角色编号，调整镜头距离，再点「个人简历」。
2. 从顶部导航或手机菜单打开五个章节，展开、关闭履历。在作品目录里悬停文件夹或轻触打开。选择任意一张纸卡，会进入相应分类并选中该封面。可点击空白处或「收起文件夹」，也可以按 Esc。切换分类，点击相邻封面或箭头，核对居中主图、右下的案例计数和左下的章节计数。
3. 进入「联系我」，刷新后点击「返回互动」，核对两个标识和镜头距离。再次进入，从顶部返回也应恢复。
4. 独立打开简历，检查没有「返回互动」，仍可看完五屏并「回到封面」。
5. 打开姿势预览，单独选择八个画面，切换打字视角。连续演示时试试暂停、恢复和中途改选。开启系统的「减少动态效果」时，姿势直接切换，呼吸、眨眼和打字循环停止。
6. 在构建后的中文子目录重复上述流程，确认字体、背景、案例封面和动态人偶加载正常。

## 改资料和替换人物

- [src/content.ts](src/content.ts) 集中维护展示名、介绍、引语、技能、经历、分类、案例与联系链接。每一类的 `description` 用于纸卡说明，`featured` 是从 0 开始的封面项目序号，缺省取第一件。当前 `sample: true`，示例项目不代表真实经历。姓名与联系方式留空。替换完示例后再调整标记。
- [src/entry.ts](src/entry.ts) 负责入口和返回参数。[src/scene.tsx](src/scene.tsx) 仅用于联调。
- [src/art.tsx](src/art.tsx) 提供人物定位点、静态后备和文件夹。WebGL 2 无法启动时，简历各章节恢复为静态图，姿势预览会给出提示。
- [src/character/adapter.ts](src/character/adapter.ts) 是更换人偶的入口。骨骼、动作、表情和透明素材要求见[人物接入说明](人物接入说明.md)。
- [src/assets](src/assets) 里的人物与封面图集使用内置图像生成工具制作。页面上的导航、介绍、页码等都是独立文字。代码与素材仅属于本模块。

