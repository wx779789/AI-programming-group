# DIY 温馨小房间 · 3D 房间工作室

一个可以在浏览器里布置、漫游和改造的 3D 房间。参考图在 `reference/room-reference.jpg`，房间、墙体、门窗、家具和材质都是由项目数据生成的，不是把参考图贴成背景。

当前平面为 **15 × 12.5 m**；墙高 2.7 m、门洞 2.1 m、家具保持真实尺寸。整体配色取自组内的个人简历页面（墨褐 `#272218`、背景橄榄褐 `#433f34`、暖纸 `#fff6e2`、金色 `#ffd185`、琥珀 `#ffb039`、橄榄 `#5b6023`）。

![布置视角](docs/screenshots/reference.png)

![家具库与材质库](docs/screenshots/edit-panels.png)

## 直接打开（预构建版）

仓库已经包含构建好的 `dist/`，根目录的 `diy-room.html` 会跳转到 `dist/index.html`。

需要通过 **HTTP 服务**访问，不能直接双击本地 HTML（浏览器的 `file://` 会阻止模块和纹理加载）。任意静态服务器都可以。例如在本目录运行：

```bash
python3 -m http.server 4173
```

然后打开 `http://127.0.0.1:4173/diy-room.html`。如果部署在 GitHub Pages，路径同理。

## 功能

- **编辑 / 保存**：右上角提供「编辑」和「保存」按钮。点击编辑进入/解锁布置视角，可增删、移动、旋转、缩放家具；点击保存后家具锁定并持久化状态，刷新后仍保持已保存状态，点击编辑可继续修改。锁定时只能旋转/缩放查看。
- **布置视角**：斜俯视剖切房间，拖动空白处旋转，滚轮缩放，右键平移；编辑模式下点击家具选中，拖动移动。
- **第一人称**：点击画面锁定鼠标，直接移动鼠标环视；WASD 移动，Esc 释放；墙体、家具阻挡行走，门洞可通行。
- **第三人称跟随**：点击画面锁定鼠标后移动鼠标环视（不再需要拖动）；WASD 移动；默认显示占位人物，可替换为 GLB 人物。
- **家具交互**：靠近床（700 mm 内）显示 `E 睡觉`；靠近椅子、单椅、沙发或长凳（600 mm 内）显示 `E 坐下`。再按 E 或空格退出。坐下时相机/占位人物进入坐姿；睡觉显示晚间休息层。
- **家具库**：左侧可收起，支持搜索、分类、真实 3D 预览、点击或拖入添加；选中后可移动、旋转、修改宽/深/高、复制、删除。
- **材质库**：底部可收起，按地面/墙面分组；真实纹理缩略图并叠加材质色相，当前材质高亮；地面按房间多边形裁切，按实际尺寸平铺。
- **方案**：撤销/重做、本地保存、JSON 导入/导出。旧 v1/v2 存档迁移到 v3：平面放大 1.25 倍、墙挂物重新对位并更新为新配色；坏数据不会覆盖当前方案。保存按钮会额外持久化编辑锁状态。
- **人物**：已实现 GLB 加载器（GLTFLoader），按包围盒归一化到约 1.7m、脚底落地、idle/walk 切换；第一人称隐藏，第三人称显示，加载失败回退占位。

![第一人称](docs/screenshots/first-person.png)

![床边交互](docs/screenshots/bed-prompt.png)

![第三人称坐下](docs/screenshots/third-person-sit.png)

![GLB 人物测试](docs/screenshots/avatar-test.png)

> `avatar-test.png` 是 CC0 测试人物 RobotExpressive，只用于验证加载器；队友的最终人物模型还没有替换进来。坐下/睡姿目前由占位人物实现，真实 GLB 模型进入座位时不会自动获得 sit 动作。

## 本地开发

需要 Node.js 20+、npm 和 Chrome（浏览器测试用）。

```bash
npm install
npm run dev
```

打开终端显示的本地地址（默认 `http://127.0.0.1:5173/`）。

```bash
npm test          # 布局、门窗、净空、可达性、许可引用
npm run test:e2e  # 编辑器、导入导出、v1/v2 迁移、鼠标环视、床/椅交互、人物加载
npm run build     # 生成 dist/
npm run shots     # 生成固定机位和交互截图
```

现有 `dist/` 是构建产物；修改 `src/` 或 `public/` 后重新运行 `npm run build`。如果要看 GLB 测试人物的加载效果，可以运行 `node scripts/avatar-e2e.mjs`（会在 `docs/screenshots/avatar-test.png` 生成截图）。

## 人物模型

在 `src/data/room.json` 的 `avatar` 字段配置模型路径和动画名。详细说明、限制和替换步骤见 [docs/avatar-contract.md](docs/avatar-contract.md)。

当前状态：

- GLB：已实现并测试通过；
- VRM：未接入，需要 `@pixiv/three-vrm`；
- 只有 2D 立绘：未实现广告牌降级；
- 模型动画要求原地循环的 idle/walk，且目前不自动处理 Draco/KTX2 压缩；
- 床/椅的坐姿由占位人物实现；GLB 模型只跟随座位位置和相机。

## 配色与布局

- 配色来源：组内 `q版人物简历` 页面；色板和房间/界面映射见 [docs/room-spec.md](docs/room-spec.md)。
- 平面：15 × 12.5 m；v2 的 12 × 10 m 存档会在加载时放大 1.25 倍。
- 布局图：[docs/layout.svg](docs/layout.svg)。
- 实现与验证：[docs/implementation.md](docs/implementation.md)。

## 素材与许可

- 6 组 Poly Haven 纹理：CC0；来源见 [docs/asset-sources.md](docs/asset-sources.md)。
- RobotExpressive 测试人物：CC0，来源与作者见 [docs/asset-sources.md](docs/asset-sources.md)。
- Three.js：MIT。
- floorplan-3d 参考实现：MIT，`Copyright (c) 2026 wuyi`。
- 完整第三方许可记录见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

本项目自身代码的许可尚未指定；如果打算开源发布，请补充 `LICENSE`。

## 目录

- `src/`：TypeScript 源码（场景、编辑器、状态、UI、人物适配、交互）。
- `public/textures/`、`public/avatars/test/`：本地纹理与测试人物。
- `docs/`：实现说明、布局规格、人物接入、素材来源、截图。
- `dist/`：预构建的静态页面。
- `scripts/`：布局检查、浏览器测试、截图、迁移 fixture、标定工具。
- `diy-room.html`：预构建页面入口（跳转到 `dist/index.html`）。

## 已知限制

- 画面仍以程序化家具为主，没有全局光照；与参考图的写实层次有差距。
- 主包体积构建提示未处理（Three.js 本身较大）。
- 第三人称默认人物仍是占位人物，队友角色到位后需要替换 GLB 配置。
- 未接入 VRM 与 2D 广告牌降级；真实 GLB 的坐姿/睡姿尚未接入动画 clip。
- 运行截图时，有界面 Chrome 和无头 Chrome 的颜色显示略有差异；交付截图使用有界面模式生成。
