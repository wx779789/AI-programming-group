# 运行与验收

## 启动

在项目根目录运行 `npm install`，然后运行 `npm run dev`。打开终端显示的本地地址，默认 http://127.0.0.1:5173 。使用 `npm run build` 构建。

## 编辑

布置模式左侧可搜索、分类、点击或拖入家具。选中家具后可移动、旋转、调整尺寸、复制和删除，右侧属性面板实时更新。选中房间或墙后，可在底部材质库按地面/墙面分类选择材质；卡片显示真实纹理缩略图、分类和当前材质的选中态。地面材质与可移动地毯分别管理。支持撤销、重做、本地保存和 JSON 导入导出。编辑输入框时快捷键不会操控场景。

第一人称点击画面锁定鼠标，WASD 移动，Esc 释放。第三人称拖动转向，WASD 移动。人物使用 `AvatarAdapter`：默认是占位人物；配置 `modelUrl` 后会按需加载 GLB，归一化身高/脚底，并用 idle/walk 切换动画。第一人称隐藏人物，第三人称显示；加载失败回退占位并提示。当前尚未接入 VRM 和 2D 广告牌降级，模型动画要求原地循环。测试资产是 CC0 的 RobotExpressive，仅用于验证加载器。

## 验证

运行 `npm test` 检查布局与许可引用。服务运行时执行 `npm run test:e2e`：先检查编辑、拖入添加、材质分类与选中态、保存、导入、迁移和输入焦点保护，再运行人物加载/动画/第一人称隐藏/失败回退测试；也可单独运行 `npm run test:avatar`。可通过 ROOM_URL 指定服务地址。运行 `npm run shots` 保存固定机位截图；如果需要与有界面浏览器一致的颜色，使用 `HEADED=1 npm run shots`（docs/screenshots 中的交付截图即由此生成）。截图位于 docs/screenshots；`avatar-test.png` 使用 CC0 测试人物，不是队友的最终角色。

## 视觉校准

固定机位从西南俯视。南墙低剖切，西墙升至 2250，北侧及东侧保留高墙。west-low.png 和 west-high.png 分别记录西墙 750 和 2250 的对照。高墙会遮挡少量西侧地面和家具，斜视仍可见墙画，因此保留高墙。reference.png 为最终固定机位。画面仍使用程序化家具与近似天空，尚无全局光照。

## 性能

上一轮在本机 Apple Silicon macOS、Chrome 159 的有界面浏览器中，以 1440×900 固定机位采样 5 秒，约 120.2 FPS，234 draw calls，87,846 triangles。接手后补充了漫游采样（同样 1440×900、有界面 Chrome、5 秒 requestAnimationFrame 计数，走廊/室内直线行走）：占位人物跟随行走约 120.2 FPS，CC0 测试人物跟随 idle/walk 约 120.2/120.1 FPS，第一人称行走约 120.1 FPS；这些采样为 vsync 限制值，draw calls 约 207–211、三角形约 78–80k。加载真实队友模型后仍需复测。固定机位可运行 `HEADED=1 node scripts/calibrate.mjs` 复测。

纹理与测试人物来源见 docs/asset-sources.md 与 THIRD_PARTY_NOTICES.md。模型接入约定和当前限制见 docs/avatar-contract.md。
