# 《湖上晚归》素材来源与许可

原诗为北宋林逋《湖上晚归》。互动作品署名为 **贾伯斯制作**。

## 原创代码和自有美术

- `src/`、`tools/` 中的原创代码及相关说明采用 [MIT](LICENSE)。再分发代码时请保留版权声明及许可文本。
- 以下五幅美术图由贾伯斯在制作本项目时借助生成式图像工具创作。贾伯斯对自有权利部分采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权，随附[许可全文](CC-BY-4.0.txt)。`docs/preview.jpg` 为互动场景截图，其中自有美术部分适用相同许可。
- `assets/views/` 下的十组兼容模式场景图（含 desktop 目录中的 4K 版本）和 `assets/sail.mp4`、`assets/sail-small.mp4` 两个无声航行片段由本项目的实时场景渲染，其中的自有美术部分同样适用 CC BY 4.0。在线入口 `index.html` 和单文件 `offline.html` 使用上述代码和素材以及下方第三方资源。各部分沿用各自许可。

| 文件 | 用途 |
| --- | --- |
| [cover.png](assets/cover.png) | 入境封面 |
| [lake.png](assets/lake.png) | 湖天远山 |
| [bow.png](assets/bow.png) | 船头 |
| [shore.png](assets/shore.png) | 岸边林木 |
| [home.png](assets/home.png) | 茅庐 |

复用美术时请注明作者、作品及许可，保留来源链接（如有），并说明是否有修改。以下署名可按实际用途调整。

> 《湖上晚归》岸林图，贾伯斯制作，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。原图见 [shore.png](assets/shore.png)，未修改。

## 第三方资源

| 本地文件 | 作者或来源 | 许可 |
| --- | --- | --- |
| `assets/three.js` | [Three.js r160](https://github.com/mrdoob/three.js/tree/r160)，Three.js Authors | [MIT](assets/three-license.txt) |
| `assets/brush.ttf`、`assets/type.ttf` | [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng)，The Ma Shan Zheng Project Authors。后者为本项目的字体子集 | [SIL OFL 1.1](assets/OFL.txt) |
| `assets/rock_face_03.jpg` | Poly Haven · [Rock Face 03](https://polyhaven.com/a/rock_face_03) | [CC0](https://polyhaven.com/license) |
| `assets/stone_brick_wall_001.jpg` | Poly Haven · [Stone Brick Wall 001](https://polyhaven.com/a/stone_brick_wall_001) | [CC0](https://polyhaven.com/license) |
| `assets/weathered_brown_planks.jpg` | Poly Haven · [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) | [CC0](https://polyhaven.com/license) |
| `assets/dog.ogg` | Broadbeer · [George vuf 1996](https://commons.wikimedia.org/wiki/File:George_vuf_1996.ogg) | 公有领域 |
| `assets/rooster.ogg` | alys · [Medium rooster crowing](https://commons.wikimedia.org/wiki/File:Medium_rooster_crowing.ogg) | 公有领域 |

其余乐音和声效由 `src/world.js` 通过 Web Audio 实时合成。桥、荷花、翠鸟等模型由代码生成，无需另行下载三维模型包。
