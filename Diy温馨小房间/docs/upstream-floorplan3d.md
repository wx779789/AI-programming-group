# 上游调研

## 来源与核对范围

通过 GitHub 读取 [wy51ai/floorplan-3d 的 index.html](https://github.com/wy51ai/floorplan-3d/blob/730ec09/index.html) 和 [LICENSE](https://github.com/wy51ai/floorplan-3d/blob/730ec09/LICENSE)，提交 730ec09。另参考 [仓库说明](https://github.com/wy51ai/floorplan-3d)。许可为 MIT，Copyright (c) 2026 wuyi。项目附带的 reference/floorplan-3d-LICENSE.txt 提供完整文本。

源码为单页 HTML，包含 ROOMS、WALLS、WINS、MATS、LIB、buildFurniture 等定义。家具以参数化几何构建，提供 2D 和 3D 同步编辑、家具选中拖动、剖切与全高墙、PointerLockControls 第一人称、按房间设置地面、撤销重做、本地保存和 JSON 导入导出。仓库说明列出 60 余种家具家电。地面纹理由 CanvasTexture 程序化生成，墙面使用单一材质。未见真实纹理素材库、GLB 家具加载、虚拟人物、第三人称跟随或户型图片识别。Three.js r160 通过 jsDelivr import map 加载。

## 复用方案

优先参考家具造型、墙体切换、地面材质、漫游和历史记录的实现思路。需要复用代码时，将几何和交互拆成模块，适配本项目的 mm 数据、墙洞和房间多边形。保留原版权和许可，在 THIRD_PARTY_NOTICES.md 收录完整 MIT 文本。当前规格草案未复制上游代码。

Three.js 及 addons 从 npm 安装，使用 Vite 本地打包。运行时不访问 CDN。真实纹理后续选用许可明确的本地 CC0 素材，记录来源 URL、作者、许可、下载日期、本地路径和修改内容。单独补充墙面材质、人物适配、第三人称跟随以及必要的碰撞逻辑。

Home Assistant 的 ha-floorplan-3d 是另一项目，不作为本方案的代码来源。
