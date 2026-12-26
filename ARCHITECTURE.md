# 拼布创意设计原型 · 技术架构

状态：第一阶段原型 0.5 · 布艺成品工作台  
日期：2026-11-30

## 可行性与开源方案

| 方案 | 许可与可复用部分 | 本项目决定 |
| --- | --- | --- |
| Fabric.js | MIT。自带 Canvas 对象、选择与变换控件、对象堆叠以及 SVG 导入和重复图案接口。 | 采用。复用画布交互和公共 SVG 路径辅助函数，布艺外观由下文的 Canvas 2D 模块负责。参见 [许可](https://github.com/fabricjs/fabric.js/blob/master/LICENSE)、[核心概念](https://www.fabricjs.com/docs/core-concepts/)、[Pattern](https://www.fabricjs.com/api/classes/pattern/) 和 [SVG 导入接口](https://www.fabricjs.com/api/functions/loadsvgfromstring/)。 |
| SVG-Edit | MIT。浏览器 SVG 编辑器，可复用 SVG 画布、导入导出与通用编辑能力。 | 调研参考。采用整套编辑器会形成第二套场景与事件系统，工艺渲染仍须定制。参见 [仓库](https://github.com/SVG-Edit/svgedit) 和 [许可](https://github.com/SVG-Edit/svgedit/blob/master/LICENSE-MIT.txt)。 |
| Excalidraw | MIT。成熟的手绘白板，具备图元操作和工程编辑流程。 | 调研参考。其场景围绕白板图元组织，严格裁切布纹和按轮廓铺针仍须接入另一套工艺渲染。参见 [仓库与许可](https://github.com/excalidraw/excalidraw)。 |
| Penpot | MPL-2.0。完整矢量设计平台。 | 调研参考。整个平台迁入会扩大工程范围，若分发对 MPL 覆盖文件的修改，还需按该许可履行相应义务。参见 [仓库与许可](https://github.com/penpot/penpot)。 |
| Konva | MIT。具备 Canvas 场景对象、选择变换、图案填充和裁切能力。 | 可行替代，本阶段遵循 Fabric.js 技术栈，仅保留为调研记录。参见 [仓库](https://github.com/konvajs/konva) 和 [许可](https://github.com/konvajs/konva/blob/master/LICENSE)。 |
| Clipper.js | BSL-1.0。以多边形偏移计算外轮廓内缩和孔洞外扩。 | 采用。统一处理弧线离散、凹角、孔洞和有效针迹区域。参见 [ClipperOffset](https://www.angusj.com/clipper2/Docs/Units/Clipper.Offset/Classes/ClipperOffset/_Body.htm)。 |
| 浏览器 SVG 和 Canvas 2D | SVG 测量轮廓弧长和路径点，Canvas 裁切、平铺和输出像素。 | 采用。用浏览器内建能力实现布艺效果，省去额外路径测量和合成依赖。参见 [SVGGeometryElement](https://developer.mozilla.org/en-US/docs/Web/API/SVGGeometryElement)、[CanvasPattern](https://developer.mozilla.org/en-US/docs/Web/API/CanvasPattern) 和 [Canvas fill](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/fill)。 |

React、Vite 为 MIT，TypeScript 为 Apache-2.0。开工时选正式发行版本、核对 Node 兼容性和所选版本公告、提交 npm lockfile。使用这套开源技术可以支持商业用途，交付时保留实际使用版本及素材所需的许可证和署名。[React](https://github.com/react/react/blob/main/LICENSE) · [Vite](https://github.com/vitejs/vite/blob/main/LICENSE) · [TypeScript](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) · [Fabric.js 发行记录](https://github.com/fabricjs/fabric.js/releases)

技术判断为可行。通用交互、路径长度采样、纹理填充和 PNG 编码都有现成接口。需要原型实测的是异形填充、针迹在闭合点和尖角的排列，以及编辑视图与导出视图的坐标一致性。本次源码整理未运行验证。

## 系统与模块关系

单个 Vite 前端应用。React 呈现编辑器界面，用 `useReducer` 管理工程和历史。Fabric 画布持有互动对象，负责选择、拖动、等比缩放、旋转、镜像状态和显示顺序。工程数据是唯一持久状态。

```mermaid
flowchart TD
    UI[React 编辑界面] -->|编辑动作| Doc[工程数据与历史]
    IO[SVG 导入与工程文件] -->|校验后提交| Doc
    Doc -->|布片与变换| View[Fabric 编辑画布]
    View -->|手势结束| Doc
    View -->|绘制布片| Render[Canvas 2D 布片渲染]
    Doc -->|画板与图层| PNG[PNG 导出]
    PNG -->|复用绘制| Render
    Render --> Geo[路径与针迹几何]
```

| 路径 | 职责 |
| --- | --- |
| 项目根目录 | `README.md`、本文件、工程配置与实际启动说明。 |
| `src/app/` | React 界面、素材选择、属性、图层和文件入口。 |
| `src/editor/` | 工程类型、编辑命令、历史和 React 状态接入。类型与命令保持为可独立调用的 TypeScript。 |
| `src/canvas/` | Fabric 初始化与释放、布片对象适配、手绘草稿交互和画板坐标转换。 |
| `src/geometry/` | 规范化路径、手绘路径拟合、轮廓采样、内缩与六种针迹几何。SVG 路径辅助 API 集中在这里。 |
| `src/render/` | 纹理平铺、阴影、毛丝、针线和布片合成。输入包含已解码的布纹和针迹数据，通过 Canvas 2D 绘制。 |
| `src/io/` | SVG 文件校验与解析、工程 JSON 读写和校验、PNG 编码与下载。 |
| `src/assets/` | 原创 SVG、程序化布纹和样稿素材。 |

`io` 调用几何和渲染模块，画布适配层调用相同渲染模块。针法逻辑不读取 React 状态或 Fabric 对象。Fabric 生命周期集中处理，React 重挂载和打开工程时释放旧资源与监听。首轮用一个工程、一套数据模型和一套渲染流程。

## 数据模型与坐标

| 数据 | 第一版字段与规则 |
| --- | --- |
| 工程 | `schemaVersion`、画板宽高与底布引用、图案表、布料表、统一图层数组，图层从底到顶。旧工程可迁移到版本 4，缺少布形字段时仍采用整幅画布。当前选中项、缓存、交互手势和撤销栈留在会话中。 |
| 图案素材 | 稳定 ID、名称、归一化路径及 `fillRule`。保留曲线和各个闭合子路径，图形局部原点定在边界框中心。同一图案可被多个布片使用。 |
| 布料素材 | 稳定 ID、名称、平铺单元及尺寸。保存工程时包含实际使用的布料像素与几何，便于离线恢复。 |
| 布片 | 稳定 ID、图案引用、位置、等比缩放、旋转、水平和垂直镜像。每片独立拥有布料设置和针法设置。 |
| 线绣 | 稳定 ID、一个或多个开放局部路径、针法与线材参数。共享布片的变换与历史机制。 |
| 布料设置 | 布料引用、平铺比例、纹理角度。重复纹样锚定在布片局部原点，布片移动时纹理一起移动。 |
| 针法设置 | 类型、颜色、线宽、针长、间距和布边留量。缺少留量的旧工程按 0 读取。针迹几何从轮廓和参数重新生成，颜色变化时复用几何，线宽变化时重建纤维细节。 |

布片变换围绕同一几何中心。位置使用画板单位，布纹和针法以布片局部设计单位绘制，整片等比缩放时线和纹理一起缩放。旋转和镜像应用于整个布片。画布显示比例仅影响编辑视图，PNG 以实际画板尺寸输出。镜像使用独立标志，变换过程中保持正缩放值。

## SVG 入口

首版计划支持一个根 SVG、`viewBox`、常见图形或分组的仿射 `transform`，以及闭合的 `path`、`polygon`、`rect`、`circle`、`ellipse`。保留可检测的 `nonzero` 与 `evenodd` 填充规则，复合路径首轮验证互不交叉的外轮廓和孔洞。

先按允许的标签和属性读取本地 SVG，提取几何和坐标，再转成内部闭合路径。路径语法使用 Fabric 的公共路径工具，基础图形转换为路径，规范化变换后再采样。浏览器测量用自己构造的安全 SVG 路径节点。导入先完整解析与校验，再作为一笔编辑提交。源文件只作为几何输入，布艺外观由原型重新建立。

首轮收窄到几何导入。外链、脚本、事件属性、内嵌图片、文本、滤镜、蒙版、外部 CSS 和引用式图形超出支持范围。处理未知元素、开放路径和超出规模限制的输入时显示可理解的提示。针对任意自交或相交轮廓，首轮只承诺文档列出的测试几何。参见 [Fabric 路径规范化工具](https://www.fabricjs.com/api/fabric/namespaces/util/functions/makepathsimpler/)。

## 手绘入口

两种手绘模式共用指针覆盖层和画板坐标映射。手绘布片在松开时把二次曲线闭合，复用 SVG 图案规范化和布片流程。手绘缝线保存开放的二次曲线路径，绘制中用相同线色和针距预览，提交时按弧长排针并绘制落针暗点与纤维高光。手绘覆盖层使用原生十字光标，按动画帧更新针脚预览。每笔都是独立图层，预览、画布与 PNG 共用针线绘制。A–Z 使用原创多笔画路径，每个字母保存为一层。

## 布纹与布边

用同一份规范化几何创建 `Path2D`。通过 `createPattern` 重复布纹，以 `CanvasPattern.setTransform` 在布片局部空间设平铺尺度和纹理旋转，再按 `fillRule` 填充。布纹可使用原创程序化无缝瓦片，首轮用素色亚麻和方向清晰的格纹辅助检查。缓存解码后的布纹和 `Path2D`，每次互动不重复解析 SVG。参见 [CanvasPattern.setTransform](https://developer.mozilla.org/en-US/docs/Web/API/CanvasPattern/setTransform)。

同一布片按接触阴影、确定性布边毛丝、布纹填充、轻微边缘明暗、针线的顺序绘制。边缘明暗限制在布片内。布边毛丝基于裁切轮廓取样，并使用布料瓦片的代表色绘制。布片间按图层排序整体绘制。禁止把针迹随布料烘焙入同一素材。

Fabric 适配初选一个固定几何边界的布片对象，局部绘制入口调用共享渲染函数。先验证关闭 Fabric 对象缓存时控件、缩放及外溢效果的表现。若自定义对象与选择或坐标不稳定，在适配层比较原生 Path/Group 方案，保持工程结构与针迹算法独立。首轮先记录真实表现，再决定是否需要更多缓存策略。

## 针迹几何

裁切路径保留原尺寸并承担布纹裁切。设定留边后，以对应 SVG 填充规则合并所采样的轮廓，再由 Clipper.js 对布料区域求内缩轮廓。孔洞向布料一侧扩展，针迹在内缩边上重新按弧长排列。特别窄的轮廓尝试较小内缩，仍无空间时省略对应针迹。

基于每条闭合子路径单独计算长度，沿弧长取样获取点和局部切向。用填充规则判断哪边属于布料，避免把非可见的内部子路径当成布边，也让孔洞的包边方向与外轮廓分别正确。曲线针段沿采样点走向，明显转角按段取样。每条闭合边把可容纳的针数分布到整圈，避免在闭合点重复画一针。对零长度、小于有效针长的轮廓和近零切向采取跳过或保守降级，设采样量上限并写入测试记录。

| 针法 | 预览几何 | 参数含义 |
| --- | --- | --- |
| 平针 | 沿轮廓画分段短线，中间留出可见空白。 | 针长是单段目标长度，间距是相邻针之间的目标空白。 |
| 回针 | 每隔一个步长落针，按回退方向连接到上一落针位置附近，连续线由独立短段组成。 | 针长控制段长。间距为零时针脚相接，正值会在接点留出小空白。 |
| 茎绣 | 绕中线略微错开的重叠针段。 | 针长控制重叠段的步进。 |
| 链式绣 | 连续的闭合线圈。 | 针长控制每一圈的纵向尺寸。 |
| 缎面绣 | 垂直于行进方向排列的密针。 | 针长控制绣带宽度，间距控制相邻丝线。 |
| 包边针 | 依切向和法向生成单独的斜针，每针从内侧跨到外侧。 | 针长控制跨边线段目标长度，间距控制沿边排列的疏密。 |

首版以二维正面辨识为准。平针和回针在直线部分的主要视觉区别是分段方式和默认间距，验收时使用默认参数对照。针线颜色和粗细与针迹类型独立。工艺外观参考 [平针](https://rsnstitchbank.org/stitch/running-stitch)、[回针](https://rsnstitchbank.org/stitch/back-stitch) 和 [包边](https://rsnstitchbank.org/stitch/overcast-stitch)。

## 历史、工程文件与导出

- 历史采用有限长度的不可变工程快照，初步以最近 50 笔作为工程参数。共享未更改的素材和数据引用，避免反复复制图片字节。画布手势中 Fabric 显示临时状态，手势结束提交一次。滑杆可实时预览，完成一次调整后提交。撤销后发生新编辑时清空重做分支。
- 保存带 `schemaVersion` 的自包含 JSON。写入图案几何、画板、图层、每片参数和工程使用的紧凑布纹瓦片。打开时校验版本、尺寸、有限数值、枚举、引用和输入容量，完成必要的布纹解码后整体替换当前工程。文件坏损、版本未知或素材失败时保留当前工程，打开成功后为新工程开始历史记录。取消或晚到的导入结果不能覆盖更新的工程。
- 导出通过临时 HTML Canvas 以画板本身的坐标和变换，按相同图层顺序调用布片绘制函数，再以 `toBlob('image/png')` 输出。文件使用内置或工程内嵌纹理，避免跨域纹理影响 PNG 编码。PNG 导出与工程保存是两个入口。参见 [Canvas toBlob](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob) 和 [跨域图像与画布](https://developer.mozilla.org/en-US/docs/Web/HTML/How_to/CORS_enabled_image)。

## 优先验证的风险

| 风险 | 首轮验证 |
| --- | --- |
| 布纹裁切或原点偏移 | 用格纹对照旋转和缩放，用凹形和带孔图案观察边界。拖动、旋转或镜像时比对同一布纹锚点。 |
| 闭合点重复、尖角跨接、内外侧反转 | 固定样本覆盖圆、凹叶、尖角、孔洞、小轮廓。放大检查不同针法在原始和镜像状态的边缘。 |
| 变换与导出不同步 | 使用同一固定工程对照浏览器画板内容与 PNG，检查图层、画板尺寸和布片位置，去除视口缩放和设备像素比的影响。 |
| 性能和过大输入 | 对导入文件、路径数量、画板尺寸与每片采样量设工程上限。渲染验证使用小型画板和十余片布片，记录所用浏览器、测试条件及实际互动表现，再决定阈值。 |

## 布形与桌面

画板保留原有矩形坐标系，布形和裁边模式作为底布属性存储。布形使用同一条闭合轮廓控制底布填充、图层裁切、手绘入口和 PNG 输出。换布形不修改图层坐标；超出布面的内容仅被裁切预览。桌面效果独立于作品图层，场景 PNG 增加桌面边距，标准布片 PNG 保持原画板尺寸并支持透明像素。
