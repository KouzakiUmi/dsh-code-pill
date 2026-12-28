# 兼容性与权限边界

本文针对 **0.8.8** 的代码。六套预设、自定义色板、双 Tab 设置页、图标、字体与持久化能力自 `0.3.0` 起提供，字体能力分类与搜索自 `0.4.0` 起提供；[package.json](../package.json) 的版本字段不构成已发布的证据，实际发布状态以 registry 和 GitHub Release 为准。开发入口见 [开发与验证](development.md)，行为约定见 [DESIGN.md](../DESIGN.md)。

## 2026-12-28 本机 Core `0.4.0-rc.1` 核验

工作区清单保留 `0.2.3-alpha.3`，新增 `0.4.0-rc.1` 为 compatible。版本以 `DSH NEXT/resources/app.asar` 内 `desktop-runtime.json` 的 `release.dshVersion` 为准。桌面壳为 `2.0.30-next`，Electron 为 `44.11.5`，Cordis 为 `4.3.0`，React 为 `19.3.1`。本次未安装或发布工作区包。

| 证据 | 核验范围 |
| --- | --- |
| 本机安装源码 | `client-modules` 的工厂和 `/client` 模块解析、primitives 的 Button/Switch/Input 导出、`settings.section` 列表、`conversation.chat.node` keyed 条目、渲染器读取 `entry.component` 和 `slots/changed` 通知仍可用。`ToolRow` 保留行根属性，`apply_patch` 归入 edit，多文件可打开目标用 `button.fileTargetLink`。已核对 DisclosureRow、PathLabel、fileMention、引用芯片与代码栏标记。 |
| 回复和滚动 | `AssistantNodeView.tsx` 用 running 状态设置 streaming，`AssistantMarkdown.tsx` 把 `data-streaming` 写在回复根上。`ReasoningRow.tsx` 在 think 行内也用它标记摘要，`ReasoningContent.tsx` 请求 compact Markdown。`ChatView.tsx` 的跟随标记在 `data-chat-flow` 外层，`ConversationContent.tsx` 保留 `data-conversation-scroll`。 |
| 安装包模块执行 | [本机检查](../scripts/check-installed-core.mjs) 使用同一 ASAR 的 Cordis 和纯 TS SlotCore。真实 fiber 激活与卸载、注册设置项、延迟注册和撤销助手条目、重新注册及卸载还原均通过。注入桥接、控件和 DOM 用测试桩。 |
| 隔离浏览器 | Chrome `159.0.8154.113` 与 React `19.3.1`，复刻上述结构并验证流式正文、思考区、滚动所有权、多文件按钮、设置与资源清理。 |

RC1 的生产 Electron 聊天与设置整页、真实 Shiki 重排、滚动手势和第三方回复包装组合尚未现场验收。结构探针只覆盖列出的安装版本，插件仍依赖宿主提供可写条目及稳定的局部类名。

## 历史证据及验证边界

| 层级 | 已知事实 | 不能据此声称 |
| --- | --- | --- |
| 历史 DSH 集成 | 原有行内渲染在 Core `0.2.1-alpha.1` / Cordis `4.0.5-alpha.1` 上有历史验证；包清单（`dsh.compatibility.dshReleases`）在 0.8.7 标记 Core `0.2.3-alpha.3`（桌面运行时 `desktop-runtime.json` 所载 dshVersion，壳 `2.0.25-next`，Cordis `4.2.0-alpha.2`，宿主客户端 React 19.3.1）为 compatible，依据 0.8.7 的安装树源码契约核对与隔离浏览器测试，真实宿主整页验收另行记录 | Core `0.2.3-alpha.3` 已完成真实宿主整页验收；旧 Core 或其他 Core 自动兼容 |
| 历史宿主现场 | 桌面 Profile 安装本地未发布包、独立 Chrome 连接真实宿主（Core `0.2.1-alpha.2`）：设置 slots 入口、草稿隔离、保存实际聊天色板、三个真实文件节点的图标、语法关闭后 Range 清空、导出 JSON、刷新恢复均通过；41 个真实聊天 code 子节点身份未被改写；深/浅标题颜色与宿主正文对齐 | 生产 Electron 窗口本身已被直接操作；npm `0.2.0` 已包含这些功能 |
| 浏览器渲染 | 真实 Chrome 测试检查最终 bundle 的颜色、Highlight ranges、徽章、主题、动态节点与卸载；新增设置/动态测试已在本机通过 | 所有浏览器、桌面壳、宿主主题都通过；测试夹具等于生产消息页 |
| 设置页测试 | [settings-browser.test.mjs](../tests/settings-browser.test.mjs) 使用真实 React/ReactDOM，Button、Switch、Input 和 slots 为结构测试替身；新增保存栏验证使用嵌套 overflow 滚动容器，检查宽屏／窄屏下滚到下方和表单末尾仍能保存 | 控件样式等于生产宿主真实控件；顶部吸附已部署到生产实例；完整设置导航、生产 Shiki 高亮器已端到端验证 |
| Cordis 生命周期 | 已使用本机实际安装的 Cordis 入口运行 [client-smoke.test.mjs](../tests/client-smoke.test.mjs)，真实 fiber 加载与卸载检查通过；DOM 为最小桩 | 此测试覆盖真实 settings.section、宿主所有服务、热更新的全部现场行为 |
| 历史 DSH 安装 | 上述现场验证使用本地未发布的工作区包；通过桌面配套 CLI 更新 desktop 的插件来源与 lockfile，未修改宿主安装代码、未手改 Profile 配置；验证页临时外观已恢复 | npm 包已发布；其他 Profile 已部署；所有客户端缓存均已刷新 |

本表历史证据来自 2026-10-12 与 2026-11-30 的本地工作区验收，不等于对已发布包在每个宿主环境上的重新验证；这些能力自 `0.3.0` 起随 npm 与 GitHub Release 发布；当前版本和 dist-tag 以 npm registry 为准。

桌面应用壳版本不等于 Core 版本。实际 Core 导出契约和 UI 模块应按目标环境核验；其他 Core 版本保持“未知”，不把历史声明升级为全面兼容保证。包声明 Node `>=18`，开发/CI 使用 Node 24，未建立各 Node 版本的完整测试矩阵。

Font Lab 合并版本的浏览器内行为已由隔离 Chrome + React 测试覆盖；字体族读取授权、生产终端与 CSS zoom 弹窗仍缺现场验收证据，不能据此宣称已在所有宿主或其余 Profile 部署。

聊天路径适配（0.5.0）基于本地宿主源码结构，已在隔离 Chrome 中验证路径、点击保持、动态归属、配置与卸载；未进行真实宿主整页验收。少量 CSS-module 局部名回退仍需随宿主升级回归。

0.8.4 已按本机 Core `0.2.2-rc.1` 安装树逐项核对：工具行 ToolRow 根、`TOOL_VARIANTS`（含 read/write/edit）、`fileLink`/`summary` 局部名、`settings.section` slots、`conversation.chat.node` 的 `assistant-step` 条目、滚动端口与跟随意图标记、`data-chat-flow-kind="context"`（动态路由值，仍输出）、bash 行 `data-sample` 与 `--dsw-alias-*` 令牌均保留；读取标题归属行扩展为同时接受 `data-variant="read"`。两项不可本地核对：宿主 primitives 包实体不随 npm 分发，MarkdownText 的 `fileMention` 局部名与 `data-ref-chip` 的现行替代标记只能现场回归；DisclosureRow 头/行 DOM 是否随 0.2.2-rc.1 的新 props（rowClassName 等）变化同样未验证。宿主 Cordis 依赖为 4.1.0，本机实际入口的加载与卸载检查通过。

0.8.6 已按本机 Core `0.2.2-rc.3`（壳 `2.0.23-next`，Electron 44.7.0，Cordis 4.1.0，以 `desktop-runtime.json` 的 dshVersion 为准）安装树源码逐项复核：ToolRow 根三属性（`data-variant`/`data-tool`/`data-state`）、`TOOL_VARIANTS` 的 read/write/edit 覆盖、DisclosureRow「根 > 头 > 行」三层结构（rowClassName 只追加类名）、会话根 `data-chat-following-tail` 与 `data-conversation-scroll` 端口、`data-chat-flow-kind` 动态路由值与 `assistant-step` 条目、think 行 `data-variant="think"`/`data-state` 与 `data-streaming`/`data-markdown-variant="compact"` 标记、`fileMention`/`fileLink` 局部名及图片引用成功时移除 title 的语义、`data-ref-chip`、PathLabel、代码栏横幅、搜索/读取/diff/终端容器与 `--dsw-alias-*` 令牌均保留。桌面 ASAR 含 primitives 源码，0.8.4 未能本地核对的两项（`fileMention` 现行形态、`data-ref-chip`）本次已补源码核对；真实宿主的点击与渲染现场回归仍缺。新增宿主变体映射（pwsh→bash、cordis_runtime_inspect→read、run_code→code）不改变路径判定与类别兜底边界。包清单 `dshReleases` 同步更新为 `0.2.2-rc.3`，该声明以源码契约核对与隔离浏览器测试为依据。另记录一项现场观察：运行态回复根节点带 `data-streaming`（AssistantNodeView 按 `status==='running'` 传入），落在显示平滑的跳过列表内，揭示队列在该宿主上不接管运行态回复正文——这是 0.8.3 思考区保护的既有语义，收窄跳过范围属独立任务。

0.8.7 已按本机 Core `0.2.3-alpha.3`（壳 `2.0.25-next`，Electron 44.11.5，Cordis `4.2.0-alpha.2`，宿主客户端 React 19.3.1，以 `desktop-runtime.json` 的 dshVersion 为准）完成升级适配：逐项对照宿主升级指南（`0.2.2-rc.3` → `0.2.3-alpha.2` 五段）中与 Web Client 相关的破坏性变更，并按安装树源码复核。React 19：插件仅使用 `createElement`/`useState`/`useSyncExternalStore`，宿主模块表提供的 React 由 18.3 升为 19.3 不改变行为；测试夹具 devDependencies 同步升到 React 19.3.1，React 19 移除 UMD 构建后浏览器测试改经 [react-page.mjs](../tests/fixtures/react-page.mjs) 按 CJS 依赖链注入真实 React（`flushSync` 自 react-dom 共享层补齐），全部测试套件在 React 19 下通过。ui-primitives/ui-slots/ui-dockkit 改为 `immediately` 动态插件包：宿主保证浏览器模块表中 `require('<包名>')` 与 `require('<包名>/client')` 等价且有测试守住，插件按官方推荐把 primitives 引用迁移到 `@deepseek-ai/dsh-client-ui-primitives/client`。Factory/hoc 层/list 三处新增 DOM 包裹（`[data-slot-factory]`/`[data-slot-children]`/`[data-slot-item]`）不影响插件：`conversation.chat.node` 是 keyed slot，出口直接包内容（已核宿主 `scoped-slots.tsx`），插件 CSS 的直接子元素选择器全部位于自身命名空间。`apply_patch` 默认跟随 edit 出现：宿主已将其归入 `data-variant="edit"`（TOOL_VARIANTS），动作行分类与路径变体无需新增映射。浏览器 `apply` 接收 SyncedConfig 不影响插件（配置全部来自自身 localStorage store）；`settings.section` 注册保留（条目仍显示在设置中，另出现在插件页面）；`slots` 的 inject/entries/register 与 `slots/changed`、`StoredEntry` 的 `component`/`options.key` 均保留。包清单 `dshReleases` 同步更新为 `0.2.3-alpha.3`。真实宿主整页验收（含 React 19 运行态控制台确认）仍缺。

当前动作行分类适配依据本次核对的宿主标准 DisclosureRow、技能／Cordis 独立头部及聊天 context 标记；隔离测试覆盖全部已映射工具、未知工具兜底与双主题。这不代表任意第三方插件自建卡片也自动兼容；没有这些语义标记和头部结构时不猜测正文。新增分类和顶部保存栏的本地构建未据此扩大 Core 兼容声明，也不意味着已经安装到正在运行的实例。

思考文字彩虹刷入依赖 CSS Custom Highlight API、`StaticRange` 与 `color-mix()`；缺任一能力时该选项静默不生效。当前源码的轻量短尾优先使用原生 `Intl.Segmenter` 分词，缺失时降级为有界词段；合成开关对照统计高亮更新次数、区间峰值和回调耗时，不把该统计冒充生产桌面 FPS 或已安装后的性能验收。本机验证使用 Chrome 155（隔离页面，复刻宿主思考行与流式 Markdown 的 DOM 契约）；本机桌面壳的 Chromium 版本来自安装包字符串，不等于已在其真实聊天页验收。

折叠动作行着色的类别与状态色是纯 CSS，依赖宿主 `data-variant`／`data-tool`／`data-state` 与 DisclosureRow 的固定子结构（取自本机已安装宿主源码，宿主改动结构时可能失效且不报错）；完成状态词另需 CSS Custom Highlight 与 `StaticRange`。同样只在隔离 Chrome 夹具中验证，未在真实聊天页验收。

显示平滑依赖 `conversation.chat.node` 中可包装的 `assistant-step` 条目与宿主 React；缺少这些能力时不启用。`data-conversation-scroll` 滚动端口只影响底部跟随：找不到端口时仍按帧揭示文字，但不做滚动跟随与手动阅读判定。会话根上的 `data-chat-following-tail` 是宿主的跟随意图标记；存在时滚动位置完全由宿主决定，插件只在其缺席时补齐帧间增长。它在开启后暂时改写运行中回复的现有 Text 节点内容以控制揭示进度，并在块级结构尚无可见文字时给该块加 `data-dshcp-smooth-hold` 以隐藏绘制（不移除节点、不改变挂载与布局归属，关闭或卸载时全部撤下），不是默认管线的只读文字装饰。真实 React/Chromium 结构测试覆盖逐帧揭示、滚动所有权、块级结构不先于文字出现、进入会话不重播、宿主重排节点结构时不重播已显示文字、开关和清理，但尚未在真实宿主整页验收，也不据此声称与其他回复接管类插件组合可用。

## 宿主能力与降级

客户端入口依赖宿主 `window.__ModuleLoader__`。设置页通过 `settings.section` 注册，读取 slots 服务，并复用宿主 React 与 `@deepseek-ai/dsh-client-ui-primitives` 的 Button、Switch、Input；集成实现见 [settings-ui.js](../src/settings-ui.js)。

- **没有 slots**：可在支持服务注入的宿主等待 slots；没有相关契约时不注册设置页。
- **缺少 UI/React 模块或必需控件**：不注册设置页，聊天默认渲染仍继续，不加载额外 React 副本。若当前 origin 已有有效保存配置，渲染仍可恢复它；“没有设置页”不等于删除配置。
- **body 尚未就绪**：渲染启动安全返回空清理函数；不把这个安全返回当成稍后自动初始化的承诺。
- **缺少 CSS Custom Highlight API**：保留胶囊文字和可选文件标记，不做 token 染色。
- **多 Text 或非单一 Text 子节点**：不拆解/重写 React 内容，安全回落为 plain；Highlight 染色只用于一个 Text 子节点。
- **forced-colors 高对比度**：颜色由系统接管，不强行保留自定义 RGB；不以普通深浅截图推断其实际可读性。

渲染器只装饰合格的行内 code，不处理 pre、链接、按钮、内含交互/SVG 子节点或设置预览区域；目前使用 body 观察 fallback，不承诺仅命中某个已核实的稳定聊天根。实现见 [client-main.js](../src/client-main.js)。tokenizer 是启发式扫描，不是完整语言解析器；路径、普通标识符和不明确表达式优先保守处理。

代码块默认 `host`，不覆盖宿主主题；选择 `preset` 才生成 Shiki CSS 变量。变量测试与设置预览不是生产宿主完整 Shiki 渲染验证，也不能保证与所有其他主题插件的覆盖顺序兼容。

## 浏览器存储与隐私

新增设置持久化意味着权限描述必须从旧版“只改 DOM/CSS”扩展为：**读写插件自己的浏览器 localStorage 外观配置**。key 为 `dsh-code-pill.settings.v1`，配置格式 `version: 1`；实现见 [settings-ui.js](../src/settings-ui.js) 与 [settings-core.cjs](../src/settings-core.cjs)。

- 存储范围是当前浏览器配置环境、当前 origin（协议、主机、端口），不是 DSH profile、账户或云端配置；不同 origin/设备不会自动同步。
- 清除网站数据会丢失配置；隐私模式、存储禁用或配额限制可能导致读取/保存失败。读取无效值回落默认并提示；保存失败保留草稿、不应用到聊天、不声称已保存。
- 保存后通过同 origin 的 storage 事件更新其他页面；已有编辑草稿不被强行覆盖。更改草稿不影响真实聊天，导入也只进入草稿，显式保存才生效。
- 导出是配置 JSON 文本，不含聊天内容、账户或凭据。导入严格校验版本、字段、枚举、范围与颜色，不接受任意 CSS、脚本或远程资源。
- localStorage 不是加密秘密库；同 origin 中具备执行权限的其他脚本可能访问它，不应把敏感信息填入外观配置。

字体 Tab 额外使用 `dsh-code-pill.fonts.v1`，首次兼容读取原 `dsh-font-lab/v1`。字体为即时应用：保存失败时本页仍生效并反馈未持久化，与代码外观草稿模式不同。用户主动点击「读取 / 刷新本机字体」后才请求浏览器 Local Font Access 权限，在浏览器内读取字体数据表进行分类，不上传、下载、复制或分发字体文件。候选名单只存本次插件会话，不永久缓存，不读取旧 `dsh-font-lab/fonts` 名单。语言为字符样本覆盖，等宽为默认字面 95 个可打印 ASCII 度量；未知或各字面有差异时不确证能力。浏览器可以只提供允许的字体子集。用户自定义选择器可影响整个页面字体；总开关与卸载会清理本插件覆盖，但不会清理其他插件样式。

## 零外网与主机边界

| 能力 | 当前插件行为 |
| --- | --- |
| 外网请求 | 无 fetch/XHR/WebSocket、外部服务、遥测或 CDN 资源；图标为本地单色 SVG mask |
| 主机文件系统 | 无 host FS 访问；[lib/index.js](../lib/index.js) 的 apply 是空操作 |
| 命令执行 | 无插件运行时命令，无 preinstall/install/postinstall/prepare 生命周期脚本 |
| 凭据/Profile | 不读取环境变量、账户凭据或主机 profile；只读写上述浏览器外观配置 |
| DOM/CSS | 读取页面 code 文本以判断行内模式，添加 class/data、样式与 Highlight 注册项；不上传文本，不替换消息子节点 |

这些是**插件运行时**边界，不包括开发依赖安装、npm 发布或 DSH 下载包本身。构建、测试和打包工具在工作区读写文件；发布脚本访问 registry，不能混同为插件有外网或 hostFS 能力。

## 未覆盖与风险

- 生产 Electron 窗口本身尚未直接操作；生产完整设置导航与 Shiki 链路仍缺最终验收。
- 默认浏览器测试为 Chrome；Edge 通道可选不等于已通过，Firefox/WebKit 及其他宿主/Core 未验证。
- [color-audit.mjs](../scripts/color-audit.mjs) 按白色与 `#1e1e1e` 页面背景、默认底色强度和徽章背景审计；不保证任意宿主背景或用户自定义颜色均满足对比度。自定义低对比度可保存，仅警告。
- 色盲模拟是辅助检查，不是医学验证；forced-colors 的系统配色与布局仍应现场检查。
- 浏览器禁用/清除存储会影响持久化；同 origin 的脚本访问和第三方主题变量覆盖应按目标宿主的实际安全与样式环境评估。

兼容性判断应保留“历史宿主证据 / 当前独立测试 / 尚未现场安装”的分层，不能用单一 compatible 字段替代这些边界。
