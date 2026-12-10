[![Pixel-Perfect UI Clone。橙色金属、纸张与玻璃组成的界面印版。](docs/media/identity/cover.jpg)](https://patshin.github.io/pixel-perfect-ui-clone/zh/)

# Pixel-Perfect UI Clone｜截图转可编辑前端

把界面截图或导出的设计稿交给 Coding Agent，从零实现可交互的前端，或调整已有项目中的组件。用本地浏览器对照参考图，并检查点击、筛选和切换视口后的表现。

[动手试一个例子](https://patshin.github.io/pixel-perfect-ui-clone/zh/screenshot-to-html/) · [skills.sh 安装页](https://www.skills.sh/patshin/pixel-perfect-ui-clone/pixel-perfect-ui-clone) · [English](README.md) · [MIT](LICENSE)

```bash
npx skills add patshin/pixel-perfect-ui-clone --skill pixel-perfect-ui-clone
```

> 按附件截图修改这个项目，沿用现有组件和数据流。在参考视口渲染，操作页面控件，并标出还未对齐的地方。

## 用一张截图试用

从一个三行物流看板开始：切换参考图和真实 HTML，点击筛选，查看源码。实例附带原始 PNG、可复制的需求，以及实现完成后用于验收的第二种状态。

[打开交互实例](https://patshin.github.io/pixel-perfect-ui-clone/zh/screenshot-to-html/) · [下载参考 PNG](https://patshin.github.io/pixel-perfect-ui-clone/media/examples/dispatch-reference.png) · [查看实测结果](docs/cases/dispatch-board/result.json)

## 哪些任务适合用

| 手上的材料 | 可验收的结果 |
| --- | --- |
| 网页截图、拍屏或从 Figma、MasterGo 导出的设计图 | 可编辑的 HTML/CSS/JavaScript，附固定视口的参考图、实际图、差异图和叠加图 |
| 已有 React、Vue 等前端，以及目标参考图 | 保留项目框架和数据流，检查局部改动是否影响周边布局、筛选和图表提示 |
| 中文看板、密集表格、带小数和单位的 KPI | 精确核对文字、数值、行距，以及筛选前后的指标、表格和图表 |
| 同一页面的多个视口或状态 | 对有参考图的状态测像素；其他状态检查布局、溢出与交互 |

截图中不可见的计算规则需要项目代码或需求依据。宿主模型负责看图和修改代码，本地工具负责渲染与验收。

## 输入是模糊截图时

可以在原始分辨率测量表格和面板的直边，或将几种可能的数字、单位、中文标签渲染后与原图逐像素核对。候选无法区分时，报告会保留歧义。清晰原图仅供实验验收。

[模糊输入、清晰还原与盲测结果](docs/cases/blurred-reference/) · [局部测量用法](skills/pixel-perfect-ui-clone/references/blurred-regions.md)

[查看中文看板原图、真实聊天收件和 iPad 实拍盲测](docs/cases/native-chat-tablet/README.zh-CN.md)

## 安装与本地验证

安装器需要 Node.js 22.20+。本地工具需要 Node.js 20+、Python 3.11+ 和可启动的 Chrome 或 Chromium。若要安装到当前项目的 Codex，在上方命令末尾加上 `--agent codex --copy --yes`。从仓库根目录可以运行：

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs setup
node skills/pixel-perfect-ui-clone/scripts/pph.mjs doctor --launch
node docs/cases/dispatch-board/verify.mjs
```

Linux 上已通过 50 项契约检查、12 项图像工具检查、17 项真实 Chromium 用例。默认验收标准为整图 ≥98%、关键区域 ≥99%、关键几何误差 ≤2 CSS px，并要求适用的内容和交互检查全部通过。宿主 Agent 有独立的数据处理政策。

[安装与排障](docs/installation.md) · [实测范围](docs/verification.md) · [公开安装记录](docs/publication-check.json) · [隐私边界](docs/privacy.md) · [常见问题](docs/faq.md) · [Agent 执行说明](skills/pixel-perfect-ui-clone/SKILL.md) · [贡献可复现案例](CONTRIBUTING.md) · [致谢](docs/credits.md)

## 浏览器如何检出错误

一个合成看板把 1.44% 错误地显示为 14.40%，整图匹配率仍有 99.27%。精确文本检查和独立业务断言都检出了错误。 [按步骤定位和修复](https://patshin.github.io/pixel-perfect-ui-clone/zh/visual-regression/)
