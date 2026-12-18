# q版人物简历

电脑端五章和模拟入口已接入队友的 Q 版模型。封面追视、履历摊手、打字、画廊和失重共用一个 Three.js 角色实例。队友目录目前只有静态模型和参考图，真实面对面场景仍待联调。手机端保留原有界面和人偶。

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
| 「个人简历」按钮的本机测试目标 | [带来源的简历](http://127.0.0.1:5173/index.html?from=avatar&scene=room-01&avatarId=f2516649&returnTo=.%2Fscene.html) |
| 直接看某一章 | [个人履历](http://127.0.0.1:5173/#resume) · [作品目录](http://127.0.0.1:5173/#portfolio) · [案例浏览](http://127.0.0.1:5173/#works) · [联系我](http://127.0.0.1:5173/#contact) |

这些是本机回环地址。队友在自己的电脑上启动服务后，可以使用相同的路径。开发预览没有公开到互联网。

## 构建和同级目录部署

运行 `npm run build`。构建入口为 `dist/index.html`，文件夹中另有 `dist/scene.html` 用于模拟。把 `dist/` 内部的文件连同 `assets/`、`models/` 和 `licenses/` 一起放在站点的 `q版人物简历/` 目录。使用 HTTP 服务访问。Vite 的 `base` 设为 `./`，可挂载在更深的目录中。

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
| `avatarId` | 电脑端模拟入口暂用全身文件的编号 `f2516649`。外部传入的标识按原值往返，省略时兼容旧值 `demo`。当前只有一套造型。 |
| `returnTo` | 同源的来源页面路径，可含原查询参数及锚点。用 URLSearchParams 编码。省略时回到本模块的模拟页。跨域地址或指回简历本身的地址会按独立模式显示。 |

回到来源页时，简历会在原地址上写回 `scene` 和 `avatarId`，保留其余查询参数和锚点。来源页读取参数后恢复自己的视角、造型和对话状态。真实的相机数据由来源页管理。模拟页用 `zoom` 演示恢复镜头距离。

## 桌面人物

- [简历使用的模型](public/models/f2516649.glb)已随模块提交，约 11.9 MB。开发和打包无需另取原始文件。只有更新模型时才需要在本目录执行 `npm run prepare:avatar`，原件位置与绑定步骤见[人物接入说明](人物接入说明.md)。
- 模型或解码失败时自动切回原来的人偶。可用[后备预览](http://127.0.0.1:5173/?model=placeholder)对比。检查画布的 `data-model`，`team` 代表新角色，`placeholder` 代表内置人偶。没有 WebGL 2 时显示原静态图。
- [模型测试](tests/teamActor.test.mjs)直接读取发布的 GLB，检查关节、权重、眼线、表情、指尖和离座折返。浏览器里还需看[八个姿势](http://127.0.0.1:5173/?poses=1)和[坐姿侧面](http://127.0.0.1:5173/?poses=seated&side=1)。

## 试用首屏

- 打开[简历封面](http://127.0.0.1:5173/)，把鼠标从人物双眼移到四角。眼睛先动，头颈跟随，肩膀保持原位。指针停留时，人物继续看着落点，右下角会显示作品目录入口。移出窗口约 300 毫秒后开始回正。
- 手机上轻点空白处，人物会短暂看向落点。上滑进入履历，回到顶部后再轻点。滚动过程中不追视。系统开启减少动态效果时，角色保持静止，导航和按钮照常可用。
- 在 Node.js 26 下运行 `node --test tests/*.test.mjs`，检查追视、嘴部动作、轨迹连续性与消散时间。追视参数和输入处理见 [gaze.ts](src/character/gaze.ts)。

## 个人履历和滚动转场

从[首页](http://127.0.0.1:5173/)下滑，人物在镜头拉远时回正、低头、转身和摊手。反向滚动可以退回封面，回到顶端才恢复鼠标追视与液态拖尾。直接打开[个人履历](http://127.0.0.1:5173/#resume)会定位到第一条经历。

- 将鼠标放在经历序号、上下箭头或正文上，滚动可逐条切换经历，首尾会停住。也可以直接点击上下箭头。在左侧简介、人物或空白处滚动，上滑返回初次见面，下滑进入作品目录。用滚轮返回履历时会保留之前读到的那条。底部的向下箭头仍进入下一章。
- 点击「查看完整履历」，可选中文字或点击「复制履历」。若浏览器不允许写入剪贴板，页面会选中文本供手动复制。用关闭按钮、Esc 或点背景返回原处。手机按单列阅读。
- 在 [content.ts](src/content.ts) 的 `profile.experiences` 内按时间顺序填写日期、类别、事项、职责与成果。每条记录需有标题，水印取日期中的首个四位年份。当前三条示例都是同一课程项目的阶段。没有资料的列会隐藏，摘要过长时可打开完整履历阅读。
- [章节转场](src/chapterScroll.ts)用同一套进度驱动五屏文案和人物。相邻章节的转场统一为 0.86 秒，履历内的滚轮翻页为 0.32 秒。鼠标滚轮或触控板竖向滑动会直接翻到相邻的一页，连续惯性信号只触发一次。跨章直达会跳过中间章节。反向滚动可以中断过渡。开启减少动态效果后不自动补间。
- [履历进度](src/biography.ts)和[角色分镜](src/character/biographyPose.ts)分别处理经历定位和人物动作。进入联系页时，杯子从左侧扶手升起，电脑从膝上向右飘，沙发向左下方退远。运行 `node --test tests/*.test.mjs` 可检查四向回正、折返、阶段衔接和跳转边界。

## 作品目录

打开[作品目录](http://127.0.0.1:5173/#portfolio)，将鼠标停在橙色文件夹上。文件夹轻抬，三张封面露出，人物从电脑前抬眼。点击文件夹正面或用键盘聚焦后按 Enter，文件夹移到中央，三张纸卡依次展开。此时滚动不会切走章节。

- 点击「收起文件夹」、文件夹前盖、周围空白或按 Esc，焦点回到原来的文件夹。Tab 和 Shift + Tab 可以在展开的文件夹内切换焦点。
- 点预览小卡或展开后的纸卡可进入相应画廊，键盘焦点会移到案例浏览区。纸卡取 [content.ts](src/content.ts) 中前三个有作品的分类，使用同一份分类简介、封面和计数。当前的网页开发、AI 应用和课程实践均为示例。
- [Folder.tsx](src/Folder.tsx) 管理开合和焦点，[folder.css](src/folder.css) 控制纸张层次和动画。[stage.ts](src/character/stage.ts) 在同一镜头里切换打字近景、目录后景和画廊后景。替换角色时可在 [poses.ts](src/character/poses.ts) 中调整抬眼姿势。

## 案例画廊与详情

在[案例浏览](http://127.0.0.1:5173/#works)里，用左右方向键、翻页箭头、两侧封面或横向拖动切换作品。竖向滚动可继续到尾屏。右下角显示当前分类内的页码，只有一件时隐藏翻页按钮。电脑端的文件夹按展开尺寸排版，开合时用位移和缩放，纸卡文字不随每一帧重新排版。

点击居中封面，或直接打开[校园地图](http://127.0.0.1:5173/#works/campus-map)。详情按目录顺序浏览全部作品。切换上一件或下一件会更新地址，关闭、Esc、点击背景或浏览器后退均返回打开时的作品。电脑端滚动停稳后更新章节地址，刷新保留章节和所选作品。复制链接只包含当前页面路径和作品编号，不携带来源场景。浏览器拒绝写入剪贴板时，手动复制框提供同一条链接。回环地址仅供本机预览。

- [content.ts](src/content.ts) 同时给目录、画廊和详情提供数据。每件作品使用唯一且稳定的 `id`，对应 `#works/<id>`。更改分类或排序时保留原编号，旧链接仍可使用。
- `name` 和 `summary` 写封面标题与简短用途，`detail` 说明目的，`role`、`tech`、`challenge`、`result` 介绍职责、技术、难点和结果。可选的 `url` 有值才显示项目链接。现有五件为示例。
- 图片默认取 `cover` 对应的图集区域。可将自己的图片放到 `public/works/`，设置 `image: './works/文件名.webp'`，建议横向 3:2。目录、画廊和详情会一起更新。
- [Works.tsx](src/Works.tsx) 管理分类和详情，[Carousel.tsx](src/Carousel.tsx) 控制拖动与循环，[gallery.ts](src/gallery.ts) 管理作品链接和返回记录。用 `node --test tests/*.test.mjs` 检查链接、刷新、无效编号和循环边界。

## 失重尾屏

从[案例浏览](http://127.0.0.1:5173/#works)向下滚动，人物先恢复清晰，抬眼、松开键盘，再后仰离座。沙发、电脑和杯子从原位分开。代码键帽、铅笔、分支图标分别对应网页开发、界面设计和团队协作。向上滚动时，人物回到同一张沙发，画廊保留之前的作品。

- 直接打开[尾屏](http://127.0.0.1:5173/#contact)可以「回到封面」。从[模拟入口](http://127.0.0.1:5173/scene.html)进入，还可以选择「返回互动」，检查角色、场景和镜头距离。联系方式读取 [content.ts](src/content.ts) 的 `profile.contacts`，未填写时隐藏。
- 开启系统的「减少动态效果」时直接显示静止构图。在跨页滚动中途开启时，当前翻页直接完成。可在画廊与尾屏之间快速反向滚动、切换标签页或直接点击导航，检查是否停在完整的目标页。
- [poses.ts](src/character/poses.ts) 的 `fallPose` 控制动作时序，[seat.ts](src/character/seat.ts) 计算道具轨迹，[keepsakes.ts](src/character/keepsakes.ts) 生成三个技能物件。用 `node --test tests/seating.test.mjs` 检查接触位置、正反向轨迹和相邻采样的位移。

## 首屏液态拖尾

在人物旁边的墙面上划一道弧线，再沿发梢或肩膀划过。轨迹会带动颗粒和轮廓一起弯折，停下后在约 0.92 秒内恢复。单击或轻点会在落点短暂扭动，持续约 0.55 秒。滑动滚屏时不触发，返回首屏时从新位置起笔。导航、按钮和文字在独立的 HTML 层。

代码改编自 David Haz 的 [React Bits · Ripple Distortion](https://reactbits.dev/animations/ripple-distortion)，依据[官方 TypeScript 源码](https://github.com/DavidHDev/react-bits/blob/6d8aba2fb120c47160fa415418daff032386372a/src/ts-default/Animations/RippleDistortion/RippleDistortion.tsx)。原版使用 OGL（[上游依赖](https://github.com/DavidHDev/react-bits/blob/6d8aba2fb120c47160fa415418daff032386372a/package.json)中的 `^1.0.11`）。这里将笔刷、指数衰减、位移和高光算法移植到现有 Three.js 渲染器，未新增运行依赖。[原许可和版权声明](public/licenses/react-bits.md)随构建复制到 `dist/licenses/react-bits.md`。

- [gaze.ts](src/character/gaze.ts) 共用追视与拖尾的视口坐标。[waves.ts](src/character/waves.ts) 控制等距采样、笔刷宽度和寿命。[拖尾测试](tests/waves.test.mjs)覆盖停下、点击、快速移动及返回。
- [ripple.ts](src/character/ripple.ts) 把沿路径采集的笔触融合为一张连续的高度图，用高度与坡度计算折射方向和亮边。[lightPass.ts](src/character/lightPass.ts) 按位移采样实时角色和[墙面图集](src/assets/textures.png)的左上角，眼口区域减弱折射，头发和衣领处平滑过渡。修改 CSS 墙面背景尺寸时同步修改 `paper()` 中的图集比例。
- [stage.ts](src/character/stage.ts) 复用单一画布和渲染循环，只在首屏有拖尾时绘制位移纹理。开启减少动态效果、节省流量或设备报告不超过 2 个逻辑处理器或 2 GB 内存时关闭拖尾。可在画布上检查 `data-ripple` 的值，分别为 `active`、`idle` 和 `off`。

| 参数 | 当前值 | 用途 |
| --- | --- | --- |
| `brushSize` / `spacing` | 118 / 9 | 控制宽度，每隔 9 CSS 像素沿轨迹取样 |
| `strength` / `swirl` | 0.092 / 1.22 | 控制折射幅度与卷曲程度 |
| `spread` / `glint` | 1.85 / 0.35 | 控制拖尾逐渐舒展的幅度和高光 |
| `life` / `clickLife` | 0.92 / 0.55 秒 | 控制移动和点按的消散时间 |
| `quality` | 0.65 | 位移纹理宽高各取视口的 65% |

移动和点按均取消同心圆笔刷与环形波峰。保留原画配色，沿用墙面本身的明暗纹理，不启用色散。

## 复测方法

1. 打开模拟入口，换一个场景名和角色编号，调整镜头距离，再点「个人简历」。
2. 从顶部导航或手机菜单打开五个章节，展开、关闭履历。在作品目录里悬停预览，再点击文件夹打开。选择任意一张纸卡，会进入相应分类并选中该封面。可点击空白处或「收起文件夹」，也可以按 Esc。切换分类，点击相邻封面或箭头，核对居中主图、右下的案例计数和左下的章节计数。
3. 进入「联系我」，刷新后点击「返回互动」，核对两个标识和镜头距离。再次进入，从顶部返回也应恢复。
4. 独立打开简历，检查没有「返回互动」，仍可看完五屏并「回到封面」。
5. 打开姿势预览，单独选择八个画面，切换打字视角。连续演示时试试暂停、恢复和中途改选。开启系统的「减少动态效果」时，姿势直接切换，呼吸、眨眼和打字循环停止。
6. 在构建后的中文子目录重复上述流程，确认字体、背景、案例封面和动态人偶加载正常。

## 改资料和替换人物

- [src/content.ts](src/content.ts) 集中维护展示名、介绍、引语、技能、经历、分类、案例与联系链接。每一类的 `description` 用于纸卡说明，`featured` 是从 0 开始的封面项目序号，缺省取第一件。当前 `sample: true`，示例项目不代表真实经历。姓名与联系方式留空。替换完示例后再调整标记。
- [src/entry.ts](src/entry.ts) 负责入口和返回参数。[src/scene.tsx](src/scene.tsx) 仅用于联调。
- [src/art.tsx](src/art.tsx) 提供人物定位点、静态后备与箭头图标。WebGL 2 无法启动时，简历各章节恢复为静态图，姿势预览会给出提示。
- [src/character/adapter.ts](src/character/adapter.ts) 是更换人偶的入口。骨骼、动作、表情和透明素材要求见[人物接入说明](人物接入说明.md)。
- [src/assets](src/assets) 里的人物与封面图集使用内置图像生成工具制作。页面上的导航、介绍、页码等都是独立文字。代码与素材仅属于本模块。

