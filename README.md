<p align="center">
  <img src="docs/assets/readme/helm-workbench.png" alt="HELM 工作台，可关联项目、梳理想法、整理会议，或继续上次的需求讨论" width="920">
</p>

<h1 align="center">HELM产品经理工作台</h1>

<p align="center">
  和 AI 一起，把一句想法写成能验收的需求。<br>
  在同一个项目里比较方案、记录决策、审阅草稿，再把定稿交给研发和测试。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-Apple%20Silicon-24292f?style=flat-square&amp;logo=apple&amp;logoColor=white" alt="macOS · Apple Silicon">
  <img src="https://img.shields.io/badge/Node.js-24%2B-339933?style=flat-square&amp;logo=node.js&amp;logoColor=white" alt="Node.js 24+">
  <img src="https://img.shields.io/badge/pnpm-11.7.0-d97706?style=flat-square&amp;logo=pnpm&amp;logoColor=white" alt="pnpm 11.7.0">
  <img src="https://img.shields.io/badge/Electron-44-297f8c?style=flat-square&amp;logo=electron&amp;logoColor=white" alt="Electron 44">
  <img src="https://img.shields.io/badge/license-MIT-2563eb?style=flat-square" alt="MIT License">
</p>

<p align="center">
  <a href="#your-first-project"><strong>跟做一个项目</strong></a>
  ·
  <a href="#run"><strong>快速安装</strong></a>
  ·
  <a href="https://github.com/MoonPostman1/HELM/issues/new/choose"><strong>反馈问题</strong></a>
</p>

> [!NOTE]
>
> 本仓库提供桌面版源码。下方安装步骤适用于搭载 Apple 芯片的 Mac。首次启动可跳过模型配置，先创建项目、编辑文档或浏览方法地图。

> [!IMPORTANT]
>
> **请使用自己的 API Key。** 项目文件保存在本机。使用 AI 时，所选模型服务会收到你发送的内容和任务所需的上下文，调用可能产生费用。发送前请检查材料中是否包含敏感信息。

<a id="why-use-it"></a>

## HELM 是什么？

HELM 是一款基于 DeepSeek Harness 的产品经理桌面工作台。假设同事提议「会议室老是被重复预订，加个提醒吧」。看到提醒后，第二个人还能继续提交吗？这个选择会改变开发要实现的逻辑，也会改变验收结果。

你可以让 HELM 比较「只提醒」和「拒绝冲突预约」的利弊，在「决策记录」里写下取舍，再把选定的规则写进产品需求文档（PRD）。以后有人问「当初为什么这么定」，打开项目就能找到当时的理由和定稿版本。

<a id="what-you-can-do"></a> <a id="从讨论到交付"></a>

## 五个常用入口

| 入口 | 什么时候用 | 你能得到什么 |
| --- | --- | --- |
| 工作台 | 手头只有一句想法、一份资料或一段会议记录 | 可关联到项目的讨论 |
| 决策记录 | 团队要在多个方案里做取舍 | 待拍板事项和已确认的选择 |
| 需求文档 | 一边讨论，一边核对 AI 改了哪些内容 | 可编辑的草稿和带版本号的定稿 |
| 研发任务 | 把定稿交给研发，避免用错版本 | 附有来源文档、版本和已确认决策的任务书 |
| 验收与复盘 | 核对核心流程、异常、权限和回归结果 | 可保存到项目的验收记录 |

## 本地功能与外部服务

| 场景 | 本地可以做什么 | 什么时候需要连接服务 |
| --- | --- | --- |
| 需求协作 | 手写文档、记录决策、查看定稿版本 | 让 AI 比较方案、起草或评审需求时，需要可用的模型 |
| 会议 | 粘贴会议记录，整理后保存到项目 | 读取日历、妙记摘要及待办需要飞书授权，AI 整理需要模型 |
| 情报 | 在已有条目中按关注词筛选 | 刷新行业资讯和公开 GitHub 仓库的发布动态需要联网 |
| 周报 | 按自然周汇总项目记录，编辑并保存草稿 | 把草稿交给 AI 改写时需要模型 |

「全部工具」里的自动任务默认关闭。开启后，HELM 在本机按计划处理晨间简报、情报监控、会后整理、周报或需求变更检查。退出应用后暂停，定时任务不会自动调用模型或发送消息。

## 运行环境

| 组件 | 准备工作 |
| --- | --- |
| 系统 | macOS，Apple 芯片（arm64） |
| 构建工具 | Git 和 Xcode 命令行工具 |
| Node.js | 建议使用 24 或更高版本 |
| pnpm | 仓库固定使用 `11.7.0` |

首次构建需要联网下载依赖和桌面运行时。建议将仓库放在路径较短、当前用户可写的目录中。

<a id="run"></a> <a id="run-from-source"></a> <a id="run-the-desktop-app"></a> <a id="快速启动"></a>

## 快速安装

在终端依次运行以下命令。

```sh
git clone https://github.com/MoonPostman1/HELM.git
cd HELM
pnpm install --frozen-lockfile
zsh HELM/rebuild.zsh
open ./HELM.app
```

看到左侧的「工作台」「我的项目」「待确认」和「全部工具」，就可以开始了。以后直接双击仓库里的 `HELM.app`。启动器依赖同目录下的构建结果，请将它和源码放在一起。

更新源码前先按 `⌘ Q` 退出 HELM。更新后在仓库根目录重新运行上面最后三条命令。

### 连接模型

1. 按 `⌘ K` 搜索「API 设置」，打开「API 设置与模型」。
2. 选择已有提供商并点「编辑」，或点「添加模型提供商」。使用自部署服务时选「自定义模型 API」，核对接口地址、协议和模型名。
3. 填写凭据并保存。点「测试连接」→「发送测试」，看到「连接成功」后，在对话框下方选择模型。

连接测试会发送一次短请求，不附带项目内容。如果失败，先检查 API Key 和模型访问权限，再核对地址、协议和可用额度。

### 接入飞书（可选）

只想整理一段文字时，在工作台点「整理会议」，粘贴记录即可。

要读取飞书数据，先安装 `lark-cli`，在 `.simin-local/data/feishu/` 初始化自己的飞书应用配置。双击仓库中的[飞书只读授权助手](HELM/辅助工具/飞书只读授权.command)，在授权页核对账号和权限。回到「整理会议」点「检查授权」，然后选择「读取日历」或「读取妙记」。

如果飞书提示没有应用使用权限，请让管理员核对应用的可用范围。导入妙记还需要当前账号有权查看对应的记录。

<a id="your-first-project"></a> <a id="第一个项目"></a>

## 上手案例 · 共享会议室预约

```text
梳理想法 → 比较方案 → 记录决策 → 确认定稿 → 生成研发任务书 → 记录验收结果
```

### 1. 先把问题问清楚

在「我的项目」里点「新建项目」，命名为「共享会议室」。回到工作台，点「关联项目」选中它，再点「梳理想法」。补充下面的场景后发送。

```text
两个团队经常订到同一间会议室的同一时段。
请先问我最影响判断的一个问题，等我回答再继续。
比较“仅提醒冲突”和“拒绝冲突预约”两种方案。
列出各自适用的场景、代价和建议，把缺少证据的地方标成待确认。
```

演练时，可以补充一个假设情境，例如「前台需要临时协调场地，两个团队都拿到了成功通知」。实际立项前，请用真实的预约记录核对冲突次数、操作顺序和影响，不要把假设当作调研结论。

### 2. 记录首版取舍

回到「共享会议室」项目，进入「决策记录」，添加「同一时段能否重复预约」，点「去拍板」。在「你的决定」里写下「首版拒绝冲突预约，避免两个团队都收到成功通知」。点「确认拍板」，检查这条记录是否显示为「已决定」。

### 3. 写出可以测试的规则

进入「需求文档」，在「讨论」视图发送下面的要求。

```text
首版只处理单次预约，暂不支持周期预约和审批。
同一间会议室的时段有重叠时，拒绝后提交的预约。
上一场结束时间等于下一场开始时间时，允许预约。
两个账号同时抢订同一空闲时段时，只允许一个成功。
请写一份简短的 PRD，包含成功流程、冲突提示和验收条件。
用 10:00–11:00 的已有预约举例，说明哪些请求应该成功。
```

点「预览草稿」，在「对照」里核对规则。草稿可以采纳、自己编辑或放弃。如果 HELM 提交了逐条修订，先接受或拒绝每一处修改。切到「文档」通读全文，点「确认定稿」并确认版本。

### 4. 交付研发，留下验收依据

打开「研发任务」，核对来源文档、版本号和决策，再点「保存为新文档」。如果还看不到任务书，回到「需求文档」检查是否已经定稿、是否还有待处理的修订。

研发完成后，在实际预约系统里逐项测试。假设 A 会议室已有一场 10:00–11:00 的预约，其余时段和 B 会议室均空闲。每次测试前恢复到这一状态。

| 测试动作 | 预期结果 |
| --- | --- |
| 预约 A 室 10:30–11:30 | 拒绝，提示时段冲突，原预约不变 |
| 预约 A 室 11:00–12:00 | 允许，两场预约首尾相接 |
| 预约空闲的 B 室 10:00–11:00 | 允许，不同会议室互不影响 |
| 两个账号同时抢订 A 室 14:00–15:00 | 只生成一条有效预约，另一方收到冲突提示 |

回到「验收与复盘」，填写测试环境、实测结果和未通过项，再保存验收记录。上述场景需要团队在预约系统中实际执行，**尚未验证的项目保持未勾选**。

<a id="included-skills"></a> <a id="产品方法"></a>

## 10 种产品方法

在「全部工具」→「方法地图」选择项目和方法。选中方法后，先补充手头的材料，再发送给 AI。下表中的链接可以直接打开每种方法的原文。

| 你想解决的问题 | 可选方法 |
| --- | --- |
| 谁遇到了什么问题，有哪些证据？ | [问题定义](.agents/skills/aipm-problem-definition/SKILL.md) · [用户分层](.agents/skills/aipm-user-segmentation/SKILL.md) · [用户研究](.agents/skills/aipm-user-research/SKILL.md) |
| 现有方案怎么做，值得立项吗？ | [产品拆解](.agents/skills/aipm-product-teardown/SKILL.md) · [竞品分析](.agents/skills/aipm-competitive-analysis/SKILL.md) · [立项论证](.agents/skills/aipm-project-initiation/SKILL.md) |
| 首版该做什么，什么可以延后？ | [需求管理](.agents/skills/aipm-requirements-management/SKILL.md) · [优先级与范围](.agents/skills/aipm-prioritization-scope/SKILL.md) |
| 哪些动作需要人确认，需求是否写清楚？ | [人机协作](.agents/skills/aipm-journey-collaboration/SKILL.md) · [PRD 编写与评审](.agents/skills/aipm-prd-writing-review/SKILL.md) |

<a id="files-and-data"></a> <a id="数据与配置"></a>

## 本地数据与备份

使用上面的桌面启动器时，以下路径均相对于仓库根目录。

| 内容 | 默认位置 |
| --- | --- |
| 项目文档、决策和版本记录 | `projects/` |
| 会话和模型配置 | `.simin-local/data/home/` |
| 记忆 | `.simin-local/data/memory/` |
| 飞书配置 | `.simin-local/data/feishu/` |

备份时先退出 HELM，完整复制 `projects/` 和 `.simin-local/data/`，包括隐藏文件。两个目录已列入 [Git 忽略规则](.gitignore)。备份可能包含凭据和私人资料，请勿公开上传。

<a id="credits-and-license"></a> <a id="开发与许可"></a>

## 许可与致谢

HELM 基于 [Simin Lab](https://github.com/chusimin/Simin-Lab) 和 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 开发，沿用 [MIT 许可证](LICENSE) 并保留上游版权声明。依赖与素材的许可见[第三方声明](THIRD_PARTY_NOTICES.md)。

<a id="development"></a>

## 反馈与贡献

遇到问题时，请在 [GitHub Issues](https://github.com/MoonPostman1/HELM/issues) 说明系统版本、复现步骤、预期和实际结果。附上截图或日志前，请遮盖密钥、账号、项目名称和私人内容。

[开发环境](docs/development.zh.md) · [架构说明](docs/architecture.zh.md) · [执行安全说明](SAFETY.zh.md) · [上游贡献指南](CONTRIBUTING.zh.md)
