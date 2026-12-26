# HELM · AI 产品经理工作台

和 AI 一起写需求，逐条审阅修改。定稿后，研发和测试可以从任务和用例回看原文，核对版本和决策。

[快速安装](#run)　·　[跟做一个项目](#your-first-project)　·　[13 个产品方法](#included-skills)　·　[数据与备份](#files-and-data)　·　[反馈问题](https://github.com/MoonPostman1/HELM/issues)

![HELM 工作台。左侧可以梳理想法、整理会议或写需求，下方能继续核对上次的修订，也能打开最近的项目。](docs/assets/readme/helm-workbench.png)

<a id="why-use-it"></a> <a id="what-you-can-do"></a> <a id="从讨论到交付"></a> <a id="界面地图"></a>

## 查余额，还是提交请假单？

员工问「我还有几天年假？」时，只想查余额。如果把查询和申请写成一个动作，研发可能漏掉提交前的确认，测试也容易漏掉连续点两次「确认」的情况。

在 HELM 里，可以先把「哪一步需要员工确认」写进「决策记录」，再打开需求文档的「对照」视图。红线指向原文，右侧旁批列出修改建议。你可以接受第一条、拒绝第二条，等所有建议都处理完，HELM 才会写入采纳的修改。

![年假助手的文档旁批。第一处补充查询范围，第二处把直接提交改为展示日期和时长，等员工确认后再提交。](docs/assets/readme/helm-review.png)

> 截图使用虚构项目。上图展示了保存中断后保留的修订预览。采纳修改后，仍需单独确认定稿。

<a id="run"></a> <a id="run-from-source"></a> <a id="run-the-desktop-app"></a> <a id="快速启动"></a> <a id="启动地图"></a>

## 快速安装

以下步骤适用于搭载 **Apple 芯片的 Mac**。请准备好 Git、Xcode 命令行工具、Node.js 24 或更高版本和 pnpm 11.7.0。首次构建会联网下载依赖和桌面运行环境。

```sh
git clone https://github.com/MoonPostman1/HELM.git
cd HELM
pnpm install --frozen-lockfile
zsh HELM/rebuild.zsh
open ./HELM.app
```

首次启动时，可以在「添加 API Key」后选择「稍后配置」，直接跟做下面的案例。以后双击仓库里的 `HELM.app` 即可。启动器会读取同目录的构建文件，请将它和源码放在一起。

<details>
<summary>没有 pnpm，或想只在项目内安装</summary>

完成上面的 `cd HELM` 后，在 macOS 的 zsh 终端运行下面的命令，再从 `pnpm install` 那一行继续。

```sh
npm install --prefix .helm-local/tools pnpm@11.7.0
source HELM/env.zsh
pnpm --version
```

看到 `11.7.0` 即可继续。新开终端后，在仓库根目录再执行一次 `source HELM/env.zsh` 就能使用本地工具。

</details>

<details>
<summary>连接自己的模型服务</summary>

1. 点击右上角的用户名，选择「API 设置」。在「API 设置与模型」里编辑已有提供商，或点「添加模型提供商」。自部署服务可选「自定义模型 API」。
2. 检查地址、协议和模型名，填入自己的 API Key 后保存。在「测试连接」里点「发送测试」，成功后从输入框下方选择模型。
3. 在工作台关联项目，点「梳理想法」，试着发送下面这段话。

```text
员工问「我下周能请两天假吗？」。
请比较查询余额、预填草稿和提交申请三个动作。
先问我一个会影响权限设计的问题，等我回答再写需求。
```

连接测试会发送一次短请求。使用 AI 时，所选服务商会收到你发送的内容和任务所需的上下文。请求可能产生费用，请先检查附件、项目资料和本次对话带上的记忆。

</details>

<a id="your-first-project"></a> <a id="第一个项目"></a> <a id="使用流程"></a>

## 用两行需求走完一次交付

下面从空白项目开始，**全程可以跳过模型配置**。你会得到一份有版本号的需求文档、两条候选需求和九个待执行的用例。

### 1. 写下两条规则

在工作台点「最近项目」右侧的 **＋**，新建「年假助手」。打开「需求文档」，切到「文档」，点「直接动笔」，粘贴下面两行。

```text
FR-01 查询本人年假余额，不提交申请。
FR-02 确认后提交请假申请。
```

点「采纳草稿」，再点「确认定稿」。如果已有决策，只勾选本版采用的决定。确认后得到 `v0.1`。

### 2. 核对研发任务和用例

打开「研发任务」，展开第二条需求。点「查看定稿原文」可以核对它来自哪一行。切到「评测方案」，看看为什么查询只列了 3 个用例，提交却列了 6 个。

![九个用例的预期结果。查询要核对本人余额、越权和超时。提交还要验证未确认、修改日期和重复确认。](docs/assets/readme/helm-cases.svg)

<details>
<summary>查看桌面应用中第二条需求的研发任务</summary>

![研发任务展开了 R02，显示来源为 PRD.md 的 v0.1 第 4 行，列出实现建议、异常处理和六个用例编号。](docs/assets/readme/helm-tasks.png)

任务和用例来自定稿段落。交给研发前，请核对权限、依赖和验收条件。遇到多份需求文档时，可以在「项目概览」指定本阶段采用的文档。

</details>

### 3. 试存一条模拟记录

在「验收与复盘」点「下一项待验证」，选择「模拟验证」。填写测试环境、实际结果和脱敏凭证位置，点「保存进度」。离开后再回到这个版本，记录还在，**实测通过仍为 0 / 9**。

真实验收时，请在被测系统里逐项操作，核对实际结果并保留凭证。HELM 保存验收记录，业务负责人负责签收。

### 4. 改一个条件，查看复测范围

点「自己编辑」，把第二条改成 `FR-02 确认假期和天数后提交请假申请。`，完成编辑后重新定稿。打开「研发任务 → 版本变化」，`v0.2` 会标出第二条需要调整和复测。上版记录可供查阅，新版需要重新验证。

<a id="included-skills"></a> <a id="产品方法"></a> <a id="技能地图"></a>

## 13 个产品方法

从「全部工具 → 方法地图」选择项目和方法，补充手头的材料，核对草稿后再发送。

![按五类问题选择十三个产品方法，从发现用户困难、立项、确定首版范围、人机协作到评测和复盘。](docs/assets/readme/helm-methods.svg)

<details>
<summary>查看 13 个方法的原文和参考材料</summary>

| 手头的问题 | 方法原文 |
| --- | --- |
| 谁遇到了什么困难？ | [问题定义](.agents/skills/aipm-problem-definition/SKILL.md) · [用户分层](.agents/skills/aipm-user-segmentation/SKILL.md) · [用户研究](.agents/skills/aipm-user-research/SKILL.md) |
| 值得做吗？ | [产品拆解](.agents/skills/aipm-product-teardown/SKILL.md) · [竞品分析](.agents/skills/aipm-competitive-analysis/SKILL.md) · [立项论证](.agents/skills/aipm-project-initiation/SKILL.md) |
| 首版做什么？ | [需求管理](.agents/skills/aipm-requirements-management/SKILL.md) · [优先级与范围](.agents/skills/aipm-prioritization-scope/SKILL.md) |
| 哪些决定交给人？ | [人机协作](.agents/skills/aipm-journey-collaboration/SKILL.md) · [PRD 编写与评审](.agents/skills/aipm-prd-writing-review/SKILL.md) |
| 怎样判断交付质量？ | [AI 评测设计](.agents/skills/aipm-eval-design/SKILL.md) · [交付验收](.agents/skills/aipm-delivery-check/SKILL.md) · [迭代复盘](.agents/skills/aipm-iteration-review/SKILL.md) |

复用时请复制[对应的技能目录](.agents/skills)，保留其中的参考文件。

</details>

接手已有项目时，可在方法地图里点「从已有程序反查需求」，选取本机源码目录。HELM 会列出界面入口、执行逻辑、权限校验和测试定义的相对路径、行号与符号。它只做静态检查，实际行为仍需运行验证。发送草稿前请核对文件名和路径。

<details>
<summary>整理会议、查看情报、写周报和设置自动任务</summary>

- **会议**可以直接粘贴记录。要读取日历和妙记，请先安装 `lark-cli`，在 `.helm-local/data/feishu/` 配置自己的飞书应用，运行[飞书只读授权助手](HELM/辅助工具/飞书只读授权.command)，再回到「整理会议」检查授权。
- **情报**可以按关注词筛选已有条目。刷新公开资讯和 GitHub 发布动态需要联网。
- **周报**按周汇总项目记录，可以手动编辑和保存草稿。使用 AI 改写时才需要模型。
- **自动任务**默认关闭。启用后只在 HELM 运行期间按计划处理，定时任务不会自行调用模型或发送消息。

</details>

<a id="files-and-data"></a> <a id="数据与配置"></a> <a id="文件与服务"></a>

## 数据与备份

用上述脚本启动时，项目文档和版本资料存放在 `projects/`，会话、记忆、模型配置和飞书授权等本机数据存放在 `.helm-local/data/`。

备份前按 **⌘ Q** 完全退出 HELM，复制这两个目录并保留隐藏文件。备份可能含有凭据和私人材料，请勿公开上传。向 AI 发送消息时，模型服务商会收到相关上下文。使用工具前可阅读[执行安全说明](SAFETY.zh.md)。

<a id="问题速查"></a>

<details>
<summary>更新源码，或排查启动、定稿和连接问题</summary>

- **更新源码前**，退出 HELM，回到仓库根目录。更新后重新运行 `pnpm install --frozen-lockfile` 和 `zsh HELM/rebuild.zsh`，再打开 `HELM.app`。
- **看不到研发任务时**，先检查依据文档是否选对，是否还有待审修订，定稿后有没有修改。处理完修订后重新确认定稿。
- **模型连接失败时**，检查 API Key、模型权限和额度，再核对服务地址、协议和模型名。反馈时请遮盖密钥、账号和项目内容。

</details>

<a id="development"></a> <a id="credits-and-license"></a> <a id="开发与许可"></a> <a id="开发与来源"></a>

## 开发与许可

HELM 基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 开发，使用 [Heroicons](https://github.com/tailwindlabs/heroicons) 图标。项目沿用 [MIT 许可证](LICENSE) 并保留上游版权声明。依赖和素材的许可见[第三方声明](THIRD_PARTY_NOTICES.md)。

[开发指南](docs/development.zh.md) · [架构说明](docs/architecture.zh.md) · [上游贡献指南](CONTRIBUTING.zh.md) · [提交问题](https://github.com/MoonPostman1/HELM/issues)
