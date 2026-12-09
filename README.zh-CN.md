# Pixel-Perfect UI Clone｜截图转可编辑 HTML/CSS，附浏览器验收

给 Coding Agent 一张截图或导出的设计稿，得到可编辑的前端代码，以及对页面布局、指标数值、筛选和图表提示的本地验收报告。可以从零开发，也可以把已有项目改到与参考图对齐。

[中文演示与案例](https://patshin.github.io/pixel-perfect-ui-clone/zh/) · [skills.sh 安装页](https://www.skills.sh/patshin/pixel-perfect-ui-clone/pixel-perfect-ui-clone) · [English](README.md) · [MIT](LICENSE)

```bash
npx skills add patshin/pixel-perfect-ui-clone --skill pixel-perfect-ui-clone
```

在项目目录中运行，按提示选择 Agent。附上一张自有或获准复刻的参考图，然后告诉它：

> 按这张截图修改当前项目，保留数值、单位、筛选和图表提示。在参考视口渲染，修复偏差，最后把仍未对齐的地方标给我。

## 整图匹配 99.27%，不良率却错了十倍

[![浏览器实测看板。参考页面不良率为 1.44%，错误页面为 14.40%。原始测试的全图匹配率为 99.27%。](docs/media/examples/dashboard-card.png)](https://patshin.github.io/pixel-perfect-ui-clone/zh/#case)

参考图显示 **1.44%**，错误页面显示 **14.40%**。连指标区域的匹配率也达到 **99.12%**。精确文本检查和独立的业务断言均检出错误，表格区域匹配率也跌至 **97.30%**。

[切换参考页面与错误页面](https://patshin.github.io/pixel-perfect-ui-clone/zh/#case) · [复现这 3,946 个像素的差异](docs/cases/wrong-decimal/) · [原始测量值](docs/cases/wrong-decimal/result.json)

## 试一次只给截图的前端还原

实现端只收到一张原创物流看板截图和筛选要求。原始 HTML 和筛选状态的参考图在实现完成前均未提供。成品使用真实按钮和表格，可以查看、修改源码。

| Chromium 158 实测 | 结果 |
| --- | --- |
| 默认页，640 × 384 | 245,760 个像素中有 0 个差异 |
| 同视口筛选页，参考图用于盲测 | 245,760 个像素中有 0 个差异 |
| 360 CSS px 窄屏 | 无横向溢出，筛选保留两行，键盘重置恢复三行 |

这是一个使用系统字体和纯色组件的小样本，结果仅适用于上述状态。[操作看板](https://patshin.github.io/pixel-perfect-ui-clone/cases/dispatch-board/) · [实现、验证脚本与复现说明](docs/cases/dispatch-board/) · [原始结果](docs/cases/dispatch-board/result.json)

## 哪些任务适合用

| 手上的材料 | 可验收的结果 |
| --- | --- |
| 网页截图、拍屏或从 Figma、MasterGo 导出的设计图 | 可编辑的 HTML/CSS/JavaScript，附固定视口的参考图、实际图、差异图和叠加图 |
| 已有 React、Vue 等前端，以及目标参考图 | 保留项目框架和数据流，检查局部改动是否影响周边布局、筛选和图表提示 |
| 中文看板、密集表格、带小数和单位的 KPI | 精确核对文字、数值、行距，以及筛选前后的指标、表格和图表 |
| 同一页面的多个视口或状态 | 对有参考图的状态测像素；其他状态检查布局、溢出与交互 |

截图中不可见的计算规则需要项目代码或需求依据。宿主模型负责看图和修改代码，本地工具负责渲染与验收。

## 安装与本地验证

安装器需要 Node.js 22.20+。本地工具需要 Node.js 20+、Python 3.11+ 和可启动的 Chrome 或 Chromium。若要安装到当前项目的 Codex，在上方命令末尾加上 `--agent codex --copy --yes`。从仓库根目录可以运行：

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs setup
node skills/pixel-perfect-ui-clone/scripts/pph.mjs doctor --launch
node docs/cases/dispatch-board/verify.mjs
```

Linux 上已通过 50 项契约检查、12 项图像工具检查、17 项真实 Chromium 用例。默认验收标准为整图 ≥98%、关键区域 ≥99%、关键几何误差 ≤2 CSS px，并要求适用的内容和交互检查全部通过。宿主 Agent 有独立的数据处理政策。

[安装与排障](docs/installation.md) · [实测范围](docs/verification.md) · [公开安装记录](docs/publication-check.json) · [隐私边界](docs/privacy.md) · [常见问题](docs/faq.md) · [Agent 执行说明](skills/pixel-perfect-ui-clone/SKILL.md) · [贡献可复现案例](CONTRIBUTING.md) · [致谢](docs/credits.md)
