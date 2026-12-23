# 素材来源

下载日期为 2026-12-20（Oak Veneer 01 为 2026-12-23 追加）。以下纹理来自 Poly Haven，许可均为 CC0。每组保留 1K 色彩图、OpenGL 法线和粗糙度图，缩略图由同一色彩图缩小生成。运行时从 public/textures 下加载。

| 素材 | 作者 | 来源 | 本地目录 | 平铺尺寸 mm |
|---|---|---|---|---:|
| Wood Floor | Dimitrios Savva | https://polyhaven.com/a/wood_floor | public/textures/wood_floor | 1700 × 1700 |
| White Plaster 02 | Rob Tuytel | https://polyhaven.com/a/white_plaster_02 | public/textures/white_plaster_02 | 1000 × 1000 |
| Rough Linen | colormass 摄影，Rico Cilliers 处理 | https://polyhaven.com/a/rough_linen | public/textures/rough_linen | 300 × 300 |
| Terlenka | colormass 摄影，Rico Cilliers 处理 | https://polyhaven.com/a/terlenka | public/textures/terlenka | 300 × 300 |
| Dirty Carpet | Rohit Seervi | https://polyhaven.com/a/dirty_carpet | public/textures/dirty_carpet | 600 × 600 |
| Tiled Floor 001 | Dimitrios Savva 摄影，Rob Tuytel 处理 | https://polyhaven.com/a/tiled_floor_001 | public/textures/tiled_floor_001 | 1500 × 1500 |
| Oak Veneer 01 | Jenelle van Heerden | https://polyhaven.com/a/oak_veneer_01 | public/textures/oak_veneer_01 | 1830 × 1830 |

原始 JPG 通过 Poly Haven 文件接口下载并校验 MD5。运行时对木纹降低饱和度并提亮，对灰泥、布艺、地毯和瓷砖进行颜色调整。法线和粗糙度保留原图。墙布通过织物纹理着色。家具几何、画框、天空渐变和占位人物由项目代码生成；木作家具使用 Oak Veneer 01 的木纹色彩/法线/粗糙度贴图（运行时降饱和并提亮后按家具色相染色），五金把手和水龙头使用项目内金属材质。参考图仅用于设计。

许可说明见 https://polyhaven.com/license 。

## 人物测试资产

| 素材 | 作者 | 来源 | 本地路径 | 许可 |
|---|---|---|---|---|
| RobotExpressive（仅测试用，不是队友最终人物） | Tomás Laulhé / Quaternius；glTF 转换与表情修改：Don McCurdy | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive | public/avatars/test/robot-expressive/RobotExpressive.glb | CC0 1.0 |

下载日期 2026-12-20。原文件 SHA-256：`047f5e5fb3bb6d378bd1df16ca6137f2a596c99b3a1b5690b4020c05aaf6f319`。对应 README 保存在同目录，说明模型作者、修改和 CC0 许可。该资产用于验证 GLB 加载器，正式交付时可替换为队友的角色文件。

## 程序化新增内容

2026-12-23 新增的草地纹理、天空渐变、星点、雨雪粒子、庭院树木/灌木/花丛、木平台/踏步石/围栏/院门、长椅、餐桌餐食以及衣柜/冰箱内部陈设，均由项目代码内置生成，未下载外部图片、模型或纹理，因此无需新增素材许可。它们使用项目同一套暖纸/琥珀/橄榄/墨褐色板，相关颜色定义在 `src/theme.ts`。

## 实时天气与定位数据（运行时不打包）

应用在浏览器中直接请求以下公开服务；位置坐标和天气数据不会写进仓库或本地存档。

| 服务 | 用途 | 接口 | 来源/条款 |
|---|---|---|---|
| Open-Meteo | 当前天气 | `https://api.open-meteo.com/v1/forecast` | https://open-meteo.com/ ；免费 API 条款见 https://open-meteo.com/en/terms （非商业使用，采用 CC BY 4.0 署名）；天气卡片显示 Open-Meteo 来源 |
| BigDataCloud | 浏览器 GPS 坐标反查城市 | `https://api.bigdatacloud.net/data/reverse-geocode-client`（会 307 到 `api-bdc.io`） | https://www.bigdatacloud.com/ ；条款/隐私说明见其官网；天气卡片底部显示 BigDataCloud |
| ipinfo.io | 无定位权限时的 IP 粗略位置（首选） | `https://ipinfo.io/json` | https://ipinfo.io/ ；使用时遵循其公开 API 条款；天气卡片底部显示 ipinfo.io |
| GeoJS | IP 粗略位置备用 | `https://get.geojs.io/v1/ip/geo.json` | https://www.geojs.io/ ；使用时遵循其公开 API 条款；天气卡片底部显示 geojs.io |
| ipwho.is | IP 粗略位置最后备用 | `https://ipwho.is/` | https://ipwho.is/ ；使用时遵循其公开 API 条款；天气卡片底部显示 ipwho.is |

日期：2026-12-23 检查接口可访问与 CORS；API 可能变更。E2E 使用 `scripts/weather-mocks.mjs` 的本地 mock；`docs/screenshots/` 里的天气卡片和雨天截图使用受控测试值（上海，18°C 多云 / 12°C 小雨），不是某个时刻的真实天气。用户实际打开页面时由浏览器定位与实时 API 决定。
