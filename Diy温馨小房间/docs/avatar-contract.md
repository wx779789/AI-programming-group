# 人物接入规格与当前实现

## 当前状态

- 默认仍是内置占位人物，配置在 `src/data/room.json` 的 `avatar` 字段。
- **GLB / glTF 加载已实现**：`src/avatar/gltfAvatar.ts` 使用 Three.js 的 GLTFLoader（按需动态加载），`src/avatar/runtime.ts` 负责在占位人物和模型之间切换、失败回退。
- 已用本地测试资产 `public/avatars/test/robot-expressive/RobotExpressive.glb` 验证加载、身高归一化、Idle/Walking 切换、第一人称隐藏、第三人称显示和坏文件回退。测试截图见 `docs/screenshots/avatar-test.png`。
- **VRM 尚未接入**：如果队友交付的是 VRM，需要在模型到达后加入 `@pixiv/three-vrm` 和 VRMLoaderPlugin；当前文档中的字段可以复用，但需要补 loader。
- **2D 立绘降级尚未实现**：如果最终只有角色图片，需要另做始终朝向相机的广告牌，并在界面说明这是 2.5D，不是真正的三维人物。
- 根运动没有自动剥离：角色动画必须交付**原地循环**的 idle / walk，位移由应用里的行走控制器驱动。
- 当前只读取 GLB 内嵌的动画和贴图，不加载独立的动作文件，也不做骨骼重定向。
- 当前 GLB 加载器未接入 Draco / KTX2 解码器；请优先交付未压缩 GLB 和内嵌的常规贴图，或等模型到达后再补对应 loader。

- 床/椅交互的坐姿、睡姿、洗手、吃饭和伸手动作目前只由占位人物实现；GLB 模型会跟随座位/对象朝向和相机，但不会自动获得 sit/sleep/wash/eat/reach 动画。移动时 GLB 会按实际移动方向转向。

## 配置字段

```jsonc
{
  "mode": "gltf",
  "modelUrl": "avatars/team/character.glb",
  "scale": 1,
  "yawOffset": 0,
  "height": 1700,
  "clips": { "idle": "Idle", "walk": "Walking" },
  "shadow": true,
  "firstPersonVisibility": false
}
```

| 字段 | 含义 |
|---|---|
| `modelUrl` | 非空时尝试加载 GLB；必须是项目内的同源路径。当前测试资产是 `avatars/test/robot-expressive/RobotExpressive.glb`（相对站点路径，可在子目录部署）。 |
| `scale` | 身高归一化后的额外倍数，默认 1；通常保持 1。 |
| `height` | 目标身高，单位 mm；加载器会把模型包围盒高度归一化到 `height * scale`，脚底落在 y=0。 |
| `yawOffset` | 模型朝向校正，单位度；如果人物背对行进方向，改成 180。 |
| `clips.idle` / `clips.walk` | Idle 和行走动画的**clip 名称**；不区分大小写，必须与模型文件里一致。 |
| `shadow` | 模型是否投射阴影，默认 true。 |
| `firstPersonVisibility` | 当前第一人称始终隐藏人物容器；该字段保留给后续扩展。 |
| `mode` | 记录用途（占位/gltf/vrm 等）；当前加载逻辑以 `modelUrl` 为准。 |

旧存档如果没有 `modelUrl`，而 `room.json` 的 seed 已经配置了模型，重新加载时会采用 seed 的 avatar 配置（`src/state/model.ts`）。

## 接入队友模型的步骤

1. 把 GLB 放到项目内，例如 `public/avatars/team/character.glb`，配置时写项目内的相对路径 `avatars/team/character.glb`。
2. 在 `src/data/room.json` 的 `avatar` 中设置 `modelUrl`、`clips.idle`、`clips.walk`；根据预览调整 `yawOffset` 和必要时 `height` / `scale`。
3. 重新打开页面（当前服务会热更新数据；已有 localStorage 存档在 `modelUrl` 为空时会跟随 seed 配置）。
4. 运行 `node scripts/avatar-e2e.mjs`，或手工检查第一/第三人称与动画；用 `docs/screenshots/avatar-test.png` 对照测试资产效果。
5. 如果模型失败，页面会回退到占位人物并显示“人物模型加载失败，已回退占位人物”。最常见原因是 clip 名不一致、路径不在 `public/`、模型缺少动画或文件损坏。

## 模型交付要求

- Y 向上、单位米、脚底在原点，身高约 1.6–1.75m；加载器会再做归一化，但请保持原始长宽比例。
- 至少包含 idle 和 walk 两个**原地循环**动画；动画名请写明，或直接使用当前配置里的名字。
- 材质贴图内嵌；不要依赖外部纹理文件；模型和素材许可明确（优先 CC0）。
- 第一人称不会显示人物本身；第三人称显示人物并切换 idle / walk。
- 模型加载失败、没有动画或缺少某个 clip 时都不应让页面崩溃：没有匹配 clip 时会警告并退到可用动画/静止模型；文件加载失败会回退占位人物。

## 测试

`scripts/avatar-e2e.mjs` 使用测试资产注入方案并验证：

- GLB 加载成功、身高归一化到约 1.7m；
- 行走时切换 walk 状态，第一人称隐藏、第三人称显示；
- 缺失文件时回退占位人物并显示提示；
- 无控制台错误、无外部请求。

`npm run test:e2e` 现在会依次运行编辑器 E2E 和人物 E2E；也可以单独运行 `npm run test:avatar`。

测试资产来源与 CC0 许可见 `docs/asset-sources.md` 和 `THIRD_PARTY_NOTICES.md`。
