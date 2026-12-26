# 灵感资源

分类和资源条目统一配置在 manifest.ts，字段定义在 types.ts。library.ts 提供分类查询、资源筛选、缩略图读取及现有编辑器需要的矢量数据，展示组件通过这些入口读取资源。

- elements/ 保存原有六个布片和 A–Z 绣字的 SVG 文件，保留原始路径与布片 ID。
- patterns/ 保存案例封面和专用 JSON 模板。当前番茄枝叶案例取自项目已有原创示例，封面 PNG 和可编辑 JSON 分开保存。
- 每条资源包含 id、name、type、categoryId、thumbnailPath、dataPath。路径相对于本目录，type 使用 element 或 pattern。可选 textileId 沿用原有推荐布料，letter 标记现有绣字资源。
- 新增分类时修改 categories，分类 ID 应保持唯一，all 用于显示全部资源。资源 ID 应全局唯一，categoryId 对应配置中的分类 ID。
- 当前布片 SVG 使用单个闭合 path，支持 nonzero 和 evenodd 填充。绣字使用开放 path，继续以线绣图层添加。
- 新案例在 patterns/ 放置封面，thumbnailPath 指向 PNG、JPEG、WebP 或 SVG，dataPath 指向可编辑 JSON 模板，通过 patterns.ts 校验读取。

本地文件随构建内联，单文件离线版无需请求外部资源。后续切换在线资源时可替换 library.ts 的读取实现，面板组件继续使用资源接口。

## 图案模板

模板根字段为 format（patchwork-template）、templateVersion（当前导出 2，兼容 1）、id、name、categoryId、preview、bounds、dependencies 和 project。project 复用工程结构版本 7，保存 motifs、textiles、layers 与 groups。图层数组记录叠放顺序，路径类型区分布片与开放线条，尺寸由矢量路径确定，transform 记录绝对位置、等比缩放、旋转与镜像。

groups 记录 id、name 与可选 parentId，图层的 groupId 指向直接父编组。编组关系与世界坐标分开保存，组操作提交每个元素的世界变换。单次解组移除选中图案的全部嵌套编组，保留图层次序和变换。手动编组要求图层连续，以保持叠放结果。

fabric 保存材质 ID、填色、纹理 scale、angle 与可选 offsetX、offsetY。stitch 保存 kind、color、width、length、gap、inset 与可选 enabled，针迹密度由针长及间距记录。vectorStroke 保留 SVG 描边颜色、粗细、端点、转角及斜接限制。SVG 原始填色使用 solid，原始开放线条默认保留描边，可在属性中编辑或启用既有针迹。

dependencies.textileIds 明确列出布片资源依赖，实际布纹以受校验的内嵌 PNG 保存。预览使用相对引用或内嵌 PNG。模板导出只保留所选图层及依赖，导入会生成独立图层、几何和编组 ID，相同不可变布纹可共享，保留当前底布。工程版本 1–6 由现有读取入口升级到 7，旧工程没有编组、矢量描边或表现形式时沿用原有行为。新工程应使用本版本应用打开。

完整 SVG 入口位于灵感的图案页，复用 svg.ts 的路径、基础形状、变换和安全校验。支持闭合复合路径、开放路径、基础形状、嵌套编组、不透明 RGB 填色及常用描边，通过属性或行内样式定义外观。元素仿射变换烘焙进矢量几何，构图及角度保持。当前会明确拒绝嵌入样式表、文字、use、图片、渐变、裁剪、蒙版、滤镜、透明度，以及非等比或倾斜变换的描边，可在设计软件中转轮廓或展开外观后导出。脚本、事件、外部引用及外部定义均被拒绝。

## 三种表现形式

图层可选 presentation 为 patchwork（拼布）、applique（贴布绣）或 thread（纯缝线）。未指定时维持旧工程的原始渲染，不改写原有 fabric 和 stitch。modeSettings 按这三个键分别存储 fabric 与 stitch，各模式首次使用时从原设计建立独立配置。拼布隐藏布片边缘针迹，贴布绣使用现有布料与针迹渲染，纯缝线完全跳过布片填充、布片阴影与原始 SVG 描边。独立开放路径在拼布模式中继续保留。

首次纯缝线转换的颜色优先使用 embroidery.color，其次使用当前区域配置的布料颜色或 textile.representativeColor，再回退到原线色。内置布料有代表色，导入布纹会保存缩小采样的平均代表色。已有的纯缝线配置优先保留，不因切换重新设色。

设计师可为图层提供 embroidery，包含 role、enabled、occlusion、color 和可选 paths。role 使用 outline、decoration、open 或 auxiliary。paths 中每项包含 id、name、path、closed、fillRule、role、enabled，使用该图层的局部坐标，路径不会替换或改写原始 motif 或 geometry。各条路径的尺寸与偏移限定在 2048 像素内，总字符及轮廓数量沿用现有边界。显式空 paths 表示该元素不生成纯缝线针迹。

存在 paths 时严格使用这些专用路径，没有 paths 时回退到原始轮廓或开放路径。辅助路径不生成针迹。默认轮廓按原图层叠放关系裁去上方闭合图形遮挡的片段，保留上方镂空区域，内部装饰和独立开放路径默认保留。occlusion 可指定 visible 或 all。遮挡区域复用原有轮廓采样与 Canvas 裁剪，针迹仍由现有 patchNeedles、lineNeedles 与 paintNeedles 生成。曲线遮挡边界采用既有轮廓采样精度。

在图层列表中选择单个组内元素可局部切换，完整编组继续保留。在画布上选择整个编组后可统一切换，多个不同模式的对象显示混合状态。纯缝线属性中提供针迹显示、用途、遮挡轮廓及各专用路径的开关。专用路径几何由模板 JSON 指定。

工程结构 7 保存上述字段并兼容读取 1–6，模板格式 2 兼容读取 1。导出同时保留原始材质和各模式所引用的全部材质依赖，实例化时重映射各模式的资源 ID。切换仅更新模式及配置，既有针迹缓存、专用路径缓存和遮挡裁剪缓存均复用。

## 完整原创资源包（2026-12-08）

packages/ 保存设计师直接导出的 .buyi-resource.json 原文件。manifest 条目增加 dataFormat: 'resource'，dataPath 指向 ./packages/文件名.buyi-resource.json，thumbnailPath 指向由包内 thumbnail 解码得到的同名 PNG 封面，type 沿用 element 或 pattern，决定出现在素材页还是图案页。

patterns.ts 复用 parseResource 验证、缓存并读取包内模板；library.ts 读取由包内 thumbnail 提取的封面，素材卡片通过既有模板添加逻辑创建独立实例。多图层、布纹、针迹、编组和表现形式均保留。旧 SVG 素材及独立模板 JSON 继续使用原有路径。专业人员可人工登记；作者可用根目录入库工具自动登记与构建。工具处理所选文件，不会自动扫描创作文件夹或联网更新用户旧版。燕子为 shouzhuo-swallow，位于素材/动物。

## 自助入库工具

根目录资源入库工具.cmd 提供批量选包与构建流程。自动索引为 managed.json；manifest.ts 将其按 ID 合并到原有条目，保留基础样例顺序。自动条目保留 sourceId 以识别资源包来源，仅包形式的资源可作为更新目标。原始 SVG 样例保持原加载方式。详见根目录资源入库工具使用说明.md。
