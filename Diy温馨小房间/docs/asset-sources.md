# 素材来源

下载日期为 2026-12-20。以下纹理来自 Poly Haven，许可均为 CC0。每组保留 1K 色彩图、OpenGL 法线和粗糙度图，缩略图由同一色彩图缩小生成。运行时从 public/textures 下加载。

| 素材 | 作者 | 来源 | 本地目录 | 平铺尺寸 mm |
|---|---|---|---|---:|
| Wood Floor | Dimitrios Savva | https://polyhaven.com/a/wood_floor | public/textures/wood_floor | 1700 × 1700 |
| White Plaster 02 | Rob Tuytel | https://polyhaven.com/a/white_plaster_02 | public/textures/white_plaster_02 | 1000 × 1000 |
| Rough Linen | colormass 摄影，Rico Cilliers 处理 | https://polyhaven.com/a/rough_linen | public/textures/rough_linen | 300 × 300 |
| Terlenka | colormass 摄影，Rico Cilliers 处理 | https://polyhaven.com/a/terlenka | public/textures/terlenka | 300 × 300 |
| Dirty Carpet | Rohit Seervi | https://polyhaven.com/a/dirty_carpet | public/textures/dirty_carpet | 600 × 600 |
| Tiled Floor 001 | Dimitrios Savva 摄影，Rob Tuytel 处理 | https://polyhaven.com/a/tiled_floor_001 | public/textures/tiled_floor_001 | 1500 × 1500 |

原始 JPG 通过 Poly Haven 文件接口下载并校验 MD5。运行时对木纹降低饱和度并提亮，对灰泥、布艺、地毯和瓷砖进行颜色调整。法线和粗糙度保留原图。墙布通过织物纹理着色。家具、画框、天空渐变和占位人物由项目代码生成。参考图仅用于设计。

许可说明见 https://polyhaven.com/license 。

## 人物测试资产

| 素材 | 作者 | 来源 | 本地路径 | 许可 |
|---|---|---|---|---|
| RobotExpressive（仅测试用，不是队友最终人物） | Tomás Laulhé / Quaternius；glTF 转换与表情修改：Don McCurdy | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive | public/avatars/test/robot-expressive/RobotExpressive.glb | CC0 1.0 |

下载日期 2026-12-20。原文件 SHA-256：`047f5e5fb3bb6d378bd1df16ca6137f2a596c99b3a1b5690b4020c05aaf6f319`。对应 README 保存在同目录，说明模型作者、修改和 CC0 许可。该资产用于验证 GLB 加载器，正式交付时可替换为队友的角色文件。
