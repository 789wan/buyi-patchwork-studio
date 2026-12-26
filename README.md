# 布间 · 拼布工作台

## 粉丝下载使用

**[下载布间离线使用包](https://github.com/789wan/buyi-patchwork-studio/releases/latest/download/buyi-offline.zip)** · [查看所有版本](https://github.com/789wan/buyi-patchwork-studio/releases)

下载 ZIP 后完整解压，使用电脑端 Chrome 或 Edge 打开 `patchwork-studio.html`。粉丝无需安装 Node.js，也无需下载源码。请使用“保存工程”保留可继续编辑的作品文件。

本仓库公开应用源码；按作者选择，暂不新增项目许可证，具体授权状态见文末。

用于二维拼布、贴布绣和轮廓刺绣设计的本地工作台，基于 React、TypeScript、Vite、Fabric.js、SVG 和 Canvas 2D。包含桌面编辑器、设计师资源制作入口及小红书小工具适配源码。

## 运行

需要 Node.js 20.19.x 及以上的 20.x，或 22.12 及以上版本，以及 npm。在项目根目录执行：

```sh
npm ci
npm run dev
```

打开终端显示的地址。设计师入口在地址后加 `/#designer`。

## 功能

- 手绘布片、基础几何、SVG 素材和可编辑组合图案。
- 拼布、贴布绣、纯缝线三种表现形式，布纹、格纹颜色和多种针法。
- 图层、编组、移动、旋转、镜像、撤销及重做。
- 本地工程和资源包导入导出、PNG 导出及实际尺寸纸样 PDF。
- 本地资源制作与入库工具、小红书 Free / Pro 分级构建。

需要迁移作品或浏览器中的设计师本地库时，请先导出工程及资源包。

## 构建

```sh
npm run build
npm run build:offline
```

网页构建位于 `dist/`。离线工作台为 `dist/patchwork-studio.html`，设计师版为 `dist/designer-studio.html`，分发时保留第三方许可声明。

小红书适配构建命令：

```sh
npm run build:xhs
npm run pack:free
npm run pack:pro
npm run pack:both
```

`build:xhs` 输出到 `dist-xhs/`；分级 ZIP 输出到 `releases/`。配置为 `release/editions.json`，当前 appId 为空且升级跳转关闭，实际发布需自行配置并完成平台和设备验收。

## 资源维护与文档

安装依赖后运行 `npm run resources`，Windows 也可双击 `资源入库工具.cmd`。工具用于正式资源入库和分级打包，更新时会生成本地 HTML、构建目录和自动备份。

- [日常维护指南](日常维护指南.md)
- [原创素材与图案制作及上传规范](原创素材与图案制作及上传规范.md)
- [资源入库工具使用说明](资源入库工具使用说明.md)
- [纸样导出使用说明](纸样导出使用说明.md)
- [小红书双版本操作手册](docs/第四阶段-资源更新与一键打包.md)
- [高级版引导与上线步骤](高级版引导与上线步骤.md)
- [技术架构](ARCHITECTURE.md)
- [资源格式与扩展](src/resources/README.md)

## 目录

| 路径 | 用途 |
| --- | --- |
| `src/` | 编辑器、渲染、几何、读写和平台适配 |
| `src/resources/` | 素材、图案、封面及资源索引 |
| `scripts/` | 构建、发布、资源管理及针对性测试 |
| `release/` | 分级配置，与生成目录 `releases/` 不同 |
| `verification/` | 开发验证页面与脚本 |
| `licenses/` | 第三方许可 |

源码包不含依赖、自动备份、临时文件、历史验收产物及预生成的应用。依赖通过 `npm ci` 安装，应用通过构建命令生成。

## 开发检查

需要时可自行执行：

```sh
npm run typecheck
node --test scripts/audit-artifact.test.mjs scripts/editions.test.mjs scripts/resource-manager/core.test.mjs
```

2026-12-26：类型检查、21 项现有测试、生产构建和离线构建已通过。部分浏览器脚本另需 Playwright、Chrome 及归档样例，完整桌面浏览器和平台验收尚未完成。详细范围见 [发布验证记录](docs/发布验证记录.md)。

## 授权状态

项目作者选择暂不添加根目录 LICENSE。本仓库公开源码供查看，尚未授予通用开源许可证所规定的修改、再分发或商业使用权；代码和原创素材的其他授权请联系作者确认。第三方许可见 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) 和 `licenses/`。
