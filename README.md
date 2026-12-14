# 鹏企创新先锋营校企合作布局（pionner-camp）

深圳十区校企合作布局矢量图与在线可视化编辑器（纯前端，支持直接导出独立矢量 SVG 与 2x 高清 PNG）。

- **在线编辑与预览（GitHub Pages）**：https://sztuopenhardware.github.io/pionner-camp/
- **主矢量成果文件**：[`鹏企创新先锋营校企合作布局.svg`](./鹏企创新先锋营校企合作布局.svg)

## 核心特性

1. **深圳 10 区完整行政区划**：覆盖 `01 坪山区` 至 `10 大鹏新区`，右下角同步展示全部 10 区徽章及三色分类图例。
2. **圆形主徽章内嵌**：对 `鹏企创新先锋营.jpg` 进行圆形无底色抠图并内嵌为独立 SVG 资源。
3. **可视化在线维护**：访问 [在线编辑器](https://sztuopenhardware.github.io/pionner-camp/) 或本地双击打开 `layout-editor.html`，即可增删街道/企业、上传企业 Logo、拖拽标注位置，并一键导出 SVG / 高清 PNG / JSON。
4. **结构化数据驱动**：修改 [`enterprises-data.json`](./enterprises-data.json) 后运行 `node scripts/build.mjs` 即可同步重新生成 SVG 与网页编辑器。

详见 [`使用说明.md`](./使用说明.md)。
