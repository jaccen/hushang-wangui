# 湖上晚归 · An Evening on West Lake

**北宋 · 林逋　｜　贾伯斯制作**

> 卧枕船舷归思清，望中浑恐是蓬瀛。  
> 桥横水木已秋色，寺倚云峰正晚晴。  
> 翠羽湿飞如见避，红蕖香袅似相迎。  
> 依稀渐近诛茅地，鸡犬林萝隐隐声。

![红蕖一景，湖面、荷花与归舟](docs/preview.jpg)

从船头出发，穿桥、过荷塘，再沿栈桥走到茅庐门前。四联诗对应四处停靠点。你可以停舟看倒影，伸手点出水纹，或在靠岸时听一声犬吠。

## 进入湖上

**[直接进入湖上晚归](https://jaccen.github.io/hushang-wangui/)**　·　[轻量体验](https://jaccen.github.io/hushang-wangui/?lite=1)

打开网页即起航，第一次轻触或按键后开启声音。左上角可返回题画。支持 WebGL 2 的设备会在场景加载成功后切换到实时三维画面。如遇图形接口不可用、贴图加载失败或绘制上下文丢失，网页会保留兼容模式，无需更改浏览器设置。

兼容模式会自动播放从原三维场景逐帧渲染的连续航线。小舟从桥前出发，经过荷塘，最后步行上岸，全程约 67 秒。桌面端优先使用 2560 × 1440 画面，网络较慢时尝试 1920 × 1080。移动端、轻量体验和离线单文件使用 1080p。航线本身无声，诗句、环境音、点水、落叶与翠鸟由网页控制。兼容模式只能在当前镜头内有限环顾。

如果浏览器拦截自动播放，请轻触画面。视频加载时或无法解码时会显示沿途预渲染的图片，桌面端优先加载 4K 图片。自行部署时建议使用支持 HTTP Range 请求的静态服务器，以便跳转章节。

离线游览时双击 **offline.html**。该单文件已内嵌运行资源，能够单独复制到其他电脑。在线入口 **index.html** 按需读取同一仓库的资源，在本地双击会自动转到同目录下的离线版。

发布到 GitHub Pages 时，将本目录的内容放在仓库根目录，选择部署分支的根目录作为站点来源。入口为 `index.html`。请在浏览器中打开站点，仓库的文件预览页只会展示源码。

| 操作 | 体验 |
| --- | --- |
| 点击底部的枕舟、秋桥、红蕖、归庐 | 跳到相应诗句和场景 |
| 点击左下角的情境按钮 | 轻叩船舷、摇落秋叶、惊起翠羽、静听鸡犬 |
| 拖动鼠标或手指，轻点水面 | 环顾四周，激起涟漪 |
| 空格或播放键 | 停舟、继续，到达终点后重游 |
| W / S、↑ / ↓ 或滚轮 | 临时前进或后退，松开后恢复原来的航行或暂停状态 |
| A / D 或 ← / → | 在航线和栈桥范围内横移 |
| R 或双击 | 回正视角 |
| H 或眼睛图标 | 显示或隐藏操作界面，保留署名 |

## 场景如何工作

- **画面**　Three.js r160 管理相机、几何体和材质。远山、岸林、船头和茅庐采用分层图像。石桥、荷塘、翠鸟与栈桥使用实时几何体。活动范围沿预设路线展开，止于茅庐门前。
- **水面**　先用镜像相机绘制倒影纹理，再用主相机绘制场景。水面着色器结合波纹、视角和点击位置改变反射效果。
- **声音**　Web Audio 实时合成乐音和环境声，鸡鸣与犬吠来自本地录音。首次交互后开始播放。
- **创作与运行**　图像在制作阶段生成。运行时使用已打包的资源，不调用远程生成服务。

## 修改与构建

| 路径 | 内容 |
| --- | --- |
| [src/scene.html](src/scene.html) | 页面模板、样式、诗文和操作界面 |
| [src/world.js](src/world.js) | 场景、着色器、路线、声音和交互 |
| [assets/](assets/) | 原始图像、纹理、录音、字体、Three.js 和第三方许可 |
| [tools/render_route.py](tools/render_route.py) | 从当前离线版渲染无声航线，使用 Chromium WebCodecs 和 FFmpeg。更新后重新构建 |
| [tools/render_views.py](tools/render_views.py) | 从已构建的离线版重新渲染桌面兼容画面，需要 Playwright 和 WebGL 2。完成后再运行构建脚本以更新离线包 |
| [tools/build.py](tools/build.py) | 生成在线入口及离线单文件 |
| [tools/smoke.py](tools/smoke.py) · [tools/benchmark.py](tools/benchmark.py) | 离线交互测试与 GPU 计时 |
| [docs/performance.md](docs/performance.md) | 性能记录与 WebAssembly 选型分析 |

请修改源文件后再构建。直接编辑 `index.html` 或 `offline.html` 的改动会在下次构建时被覆盖。普通构建只用 Python 3 标准库，默认复用仓库里的字体子集。

```sh
python tools/build.py
python tools/build.py --check
```

若新增了汉字，可从原字体重建子集并同步更新页面。

```sh
python -m pip install fonttools
python tools/build.py --refresh-font
```

可选测试需要 Playwright 和支持 WebGL 的 Chromium。GPU 计时还需驱动支持相应的 WebGL 扩展。

```sh
python -m pip install playwright
python -m playwright install chromium
python tools/smoke.py
python tools/benchmark.py
```

## 署名与许可

原创代码使用 [MIT](LICENSE)。本项目的五幅自有美术图及预览图中的自有美术部分使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)。第三方代码、字体、纹理和录音各有独立许可。详见[素材来源与许可](CREDITS.md)。

本仓库收录完整的网页互动体验。独立剪辑的旁白影片、渲染中间件和公众号稿件不在本仓库中。
