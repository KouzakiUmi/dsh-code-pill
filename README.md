<div align="center">

# Code Pill

**让代码融入阅读，而不是打断阅读。**

DeepSeek Harness 的对话外观插件：行内代码胶囊、语法色与文件标记；聊天里的文件路径、折叠的动作行和思考文字，按需调整。

[![CI](https://github.com/KouzakiUmi/dsh-code-pill/actions/workflows/ci.yml/badge.svg)](https://github.com/KouzakiUmi/dsh-code-pill/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dsh-code-pill?color=916200&label=npm)](https://www.npmjs.com/package/dsh-code-pill)
[![license](https://img.shields.io/badge/license-MIT-68786a)](LICENSE)
[![DSH Core](https://img.shields.io/badge/DSH_Core-0.2.x-68786a)](docs/compatibility.md)

[快速开始](#快速开始) · [功能预览](#功能预览) · [设置指南](docs/settings.md) · [兼容性与权限](docs/compatibility.md) · [开发文档](docs/development.md)

<img src="https://raw.githubusercontent.com/KouzakiUmi/dsh-code-pill/main/assets/banner.png" width="1200" alt="dsh-code-pill：深色背景上，一张展示琥珀色行内代码与文件徽章的代码卡片，叠放一张按类别着色的折叠动作行列表；真实组件的隔离渲染">

<sub>真实组件 · 隔离渲染 · 不是运行中的 DSH 整页截图</sub>

</div>

> [!NOTE]
> **本页为 0.8.7 版本文档。** 字体能力分类与搜索、设置页、六套外观预设和自定义选项见 [更新记录](CHANGELOG.md)。main 与 npm 已发布包不自动等同；实际发布状态以 [npm](https://www.npmjs.com/package/dsh-code-pill) 与 [GitHub Releases](https://github.com/KouzakiUmi/dsh-code-pill/releases) 为准。推送 main 只构建验证包，不会自动发布 npm。

## 快速开始

```console
dsh plugin --profile <profile> add dsh-code-pill
```

`<profile>` 请替换为实际 Profile 名称。**Desktop 使用目标桌面壳提供的 DSH Desktop CLI**，不要从独立的公共 CLI 管理保留的 `desktop` Profile。也可以在 DSH 插件页直接填写 `dsh-code-pill`。

1. **启用并重载**：按部署方式重新打开／重载 DSH，让新客户端模块被加载；只刷新页面不保证 Host 已升级。
2. **直接看效果**：安装后行内代码立即变成胶囊，聊天里的文件路径同样套用胶囊。
3. **按需调整**：打开 **设置 → Code Pill**，在 **代码外观** 里换预设、改颜色、开启 **思考文字彩虹刷入** 或 **折叠动作行着色**；**字体** Tab 管理字体与字号。

更新：`dsh plugin --profile <profile> update dsh-code-pill@latest`。试用 main 构建见 [试用当前 main](#试用当前-main)。

## 功能预览

### 行内代码：一眼区分，不抢正文

轻薄无边框胶囊、克制的语法色和可选文件标记；文件标记不会扩散到普通表达式。

### 折叠动作行：看颜色就知道在做什么（可选）

<img src="https://raw.githubusercontent.com/KouzakiUmi/dsh-code-pill/main/assets/feature-rows.png" width="100%" alt="折叠动作行着色前后对比，深色与浅色各一组：读取、搜索、编辑、命令、思考等按类别给图标和动作名上色，失败显示红色，中断显示琥珀色，已完成和已交付等状态词单独着色">

默认关闭，基础功能自 0.6.0 起提供。当前源码按读取、搜索、写入、命令、思考、会话、代理、任务、提醒、技能、提问、工具与上下文 12 类给图标和动作名上色，覆盖“加载技能”“搜索会话”“已添加工具”等原先未染色的行，未知插件工具也有兜底色。失败与中断更醒目，“已完成”“已交付”等状态词单独着色。描述与参数保持宿主色；类别色和状态色都可按浅色／深色自定义。完整分类见 [设置指南](docs/settings.md)。

### 思考文字彩虹刷入（可选）

<img src="https://raw.githubusercontent.com/KouzakiUmi/dsh-code-pill/main/assets/feature-ink.png" width="100%" alt="思考文字彩虹刷入的四个时间点，深色与浅色各一列：新到的文字先呈彩虹色，约 1.4 秒后落回宿主的正文色，已显示的文字保持原样">

默认关闭，基础功能自 0.6.0 起提供。**0.7.1 起**改为每个新词保持一个固定初始色，然后在约 400ms 内淡回宿主正文色；只保留最近 16 个活跃词，不再逐帧轮换单词色相，也不为动画排队或改变正文追加调度。系统开启“减少动态效果”时自动停用。上图为 0.6.0／0.7.0 的历史效果演示，不代表这次轻量短尾的时间参数。

<sub>上面两张图是对应版本客户端 bundle 在隔离页面里的真实渲染（思考图保留旧版时间参数），使用按宿主 DOM 结构搭建的夹具，不是 DSH 整页截图；这两项功能尚未在真实宿主页面完成整页验收。</sub>

## 不必把对话变成编辑器

短标识符需要的是清楚的引用感，文件名需要的是定位线索，真正的表达式才需要语法颜色。Code Pill 把这三件事分开：

| 阅读动作 | Code Pill 如何处理 |
| --- | --- |
| 扫过一段回复 | 轻薄底色、无边框胶囊，让代码区别于正文，又不过度抢眼 |
| 找到某个文件 | 语言缩写或单色小图标；不为普通表达式贴文件标记 |
| 细读一段代码 | 关键字、字符串、数字与注释分色；路径和术语保持统一颜色 |
| 调整阅读习惯 | 深浅独立色板、字号和间距；先预览，满意后再保存 |

## 六套色板，两种主题

不是给同一张图加滤镜。每套都有独立的浅色与深色配色；预设只是起点，每个颜色都能继续调整。

<img src="https://raw.githubusercontent.com/KouzakiUmi/dsh-code-pill/main/assets/presets.png" width="100%" alt="六套预设对比：琥珀经典、柔和阅读、冷调清晰、编辑器经典、高对比、素雅简约；每套同时展示浅色和深色。">

<sub>展示图由当前客户端 bundle 在隔离 Chromium 页面中真实渲染，并读取源码中的预设；不是生产 DSH 整页截图。</sub>

## 文件标记，想留多少就留多少

关闭、语言文字、小图标、图标＋文字。图标继承当前文字颜色，不加载外部资源；文件标记不会扩散到普通表达式。

<img src="https://raw.githubusercontent.com/KouzakiUmi/dsh-code-pill/main/assets/markers.png" width="100%" alt="四种文件标记模式：关闭、语言文字、小图标、图标加文字。普通代码表达式不加文件图标。">

聊天文件路径同样使用胶囊：覆盖读取／写入／编辑摘要、正文文件引用、搜索结果文件名、读取卡片标题与聊天内路径标签。保留宿主点击和截断；URL、匹配正文、行号、终端输出和附件卡片不受影响，可在设置里整项关闭。聊天路径适配自 0.5.0 起提供，已通过宿主结构夹具回归，尚未完成真实宿主整页验收。

个别消息里，宿主的 Markdown 解析会把成对反引号连同周围正文并进同一个行内代码，整句话被套上代码底色与等宽字体。插件无法改正文子节点，只能在识别出这种形态后降级装饰：文字恢复正文颜色与正文字体，胶囊底色保留（换行折叠时表现为行块底色），识别不出时不做处理。可用设置里的「句子级降级」开关整项关闭。该形态同时存在合法来源（作者用双反引号定界符书写内容带反引号的代码），检测按启发式边界规避大多数误判，但不保证逐字符区分。

## 调到舒服，再应用

在 **设置 → Code Pill** 中使用两个 Tab：**代码外观** 与 **字体**。

代码外观：

- **颜色**：预设卡片直接展示真实胶囊示例；需要微调时，再展开深浅主题的六个文字角色、胶囊底色和徽章颜色。
- **排版**：字号比例、圆角、水平内边距、底色强度。
- **显示**：行内语法着色、文件标记、聊天文件路径、句子级降级、思考文字彩虹刷入、折叠动作行着色、显示平滑，以及保留宿主／使用当前色板的代码块配色。显示平滑默认关闭，开启后生成中的回复逐帧连续揭示：块级格式与文字同帧出现，滚动跟随以宿主为主、插件只补位。
- **管理**：保存并应用、取消草稿、恢复默认、JSON 导入导出。当前源码的保存操作栏吸附在设置滚动区域顶部，滚到下方仍可保存；窄屏自动换行。

**代码外观草稿不改变聊天，选择预设不会重置行为开关。** 字体 Tab 保留 Font Lab 的即时应用模式，支持全局／等宽字体、界面缩放、会话字号、逐部位覆盖、自定义选择器和 CSS 导出；高级字体选择器按需展开。首次读取原 Font Lab 的本浏览器配置，之后独立保存，不修改原插件配置。

设置仅保存到当前浏览器、当前网站地址，不上传、不跨设备自动同步；同源窗口会同步已保存的设置。字体只引用本机字体，不下载或分发字体文件；「读取 / 刷新本机字体」需用户主动点击并授权；只展示本次浏览器提供的字体，不内置字体组合或固定候选。支持英文、汉字样本、ASCII 等宽和未完整识别筛选及搜索；名单只存当前插件会话。合并版本启用前建议停用原 Font Lab，避免两个插件同时覆盖字体；本次源码合并不自动停用或卸载原插件。自定义低对比度配色会提醒，但不禁止保存。

详细操作、默认值和存储范围见 [设置指南](docs/settings.md)。

## 试用当前 main

在 [CI 构建记录](https://github.com/KouzakiUmi/dsh-code-pill/actions/workflows/ci.yml) 中选择成功的 main 构建，下载 `verified-package` artifact 并解压。使用其中的 `dsh-code-pill.tgz`，不要把 GitHub 源码 ZIP 当作插件包。

首次安装与已有插件更新分别使用：

```powershell
dsh plugin --profile <profile> add <tarball 的绝对路径>
dsh plugin --profile <profile> update dsh-code-pill@file:<tarball 的绝对路径>
```

路径含空格时整体加引号。构建包仍可能保留当前版本字段；它不等于对应版本已经正式发布。

## 克制，也包括权限

**不接外部服务，不读账户凭据，不访问主机文件系统，不替换 React 管理的消息子节点。** 插件装饰合格的行内代码、注册 CSS Highlight、注入用户选择的字体／字号／缩放 CSS，并读写浏览器配置；可按需通过浏览器授权读取本机字体族名称及分类所需的字体数据表，仅在客户端解析，不上传、不永久保存字体名单。

默认保留宿主代码块配色。内置预设按白色与 `#1e1e1e` 背景、合成胶囊背景和徽章背景审计，文字对比度达到 4.5:1；这不是对所有宿主主题和自定义颜色的保证。

真实 Chrome 渲染、React 设置交互、Cordis 加载与卸载已有测试证据。验证分层：行内渲染在 Core `0.2.1-alpha.1` 有历史集成验证；当前 Core `0.2.1-alpha.2` 已在桌面 Profile 以本地未发布包、经独立 Chrome 连接真实宿主，完成设置入口、草稿隔离、保存与刷新恢复、文件图标和 41 个真实聊天 code 子节点身份保持的现场验证；生产 Electron 窗口本身尚未直接操作，其他 Core 与浏览器保持未知。包清单当前声明兼容 Core `0.2.3-alpha.3`，该声明以安装树源码契约核对与隔离浏览器测试为依据，尚未在该版本真实宿主现场重新验证。本地验收和 main 源码推送均不等于正式发布，不代表 npm `0.2.0` 已包含这些功能。宿主需提供设置 slot、React 和 UI primitives；能力不足时保留聊天渲染、按能力降级。完整范围见 [兼容性与权限边界](docs/compatibility.md)。

## 进一步了解

| 文档 | 内容 |
| --- | --- |
| [设置指南](docs/settings.md) | 预设、颜色、开关、导入导出与常见问题 |
| [设计说明](DESIGN.md) | 零子节点侵入、增量 Highlight、色板与草稿隔离 |
| [开发与验证](docs/development.md) | 模块结构、测试、构建、打包与发布边界 |
| [兼容性](docs/compatibility.md) | 实测证据、降级、浏览器存储与未覆盖场景 |
| [更新记录](CHANGELOG.md) | 已发布版本与 Unreleased 改动 |

首页插图可通过 `node scripts/render-doc-assets.mjs` 从当前 bundle 重建，详见 [展示资源说明](assets/README.md)。

---

[MIT License](LICENSE) · [报告问题](https://github.com/KouzakiUmi/dsh-code-pill/issues) · [GitHub Releases](https://github.com/KouzakiUmi/dsh-code-pill/releases)
