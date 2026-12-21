# HELM产品经理工作台

HELM 把产品讨论、决策和需求文档放在同一个项目里。你可以从一句想法开始，和 AI 比较几种做法，预览修订，再把确认过的内容交给研发和测试。

[快速启动](#run) · [第一个项目](#your-first-project) · [产品方法](#included-skills) · [数据与配置](#files-and-data) · [开发与许可](#development)

![HELM 工作台，展示演示项目、对话输入框和最近的工作](docs/assets/readme/helm-workbench.png)

<a id="why-use-it"></a> <a id="what-you-can-do"></a>

## 从讨论到交付

| 想解决的问题 | 在 HELM 里怎么做 |
| --- | --- |
| 有个模糊的想法 | 从工作台进入「梳理想法」，写清目标用户、具体场景和要验证的假设。 |
| 团队对范围有分歧 | 在项目资料里点「给我选项」，比较方案，把取舍和理由保存在「决策记录」里。 |
| 需要把讨论变成 PRD | 在「讨论」「对照」「文档」之间切换，先看草稿，再选择采纳、编辑或放弃。 |
| 需要交付研发和测试 | 确认需求定稿后，准备研发任务和验收清单。实际开发、测试和验收由团队执行。 |
| 需要整理日常工作 | 「全部工具」提供会议、情报、周报、方法地图、自动任务和记忆等入口。 |

<a id="run"></a> <a id="run-from-source"></a> <a id="run-the-desktop-app"></a>

## 快速启动

以下步骤适用于 Apple 芯片的 Mac。准备 Git、Xcode 命令行工具、Node.js 24 及以上版本和 pnpm 11.7.0。首次构建需要联网下载依赖和桌面运行时。建议将仓库放在路径较短、可写的目录。

```sh
git clone https://github.com/MoonPostman1/HELM.git
cd HELM
pnpm install --frozen-lockfile
zsh HELM/rebuild.zsh
open ./HELM.app
```

以后可以双击仓库中的 `HELM.app`。启动器依赖同一目录中的构建结果，请将它和源码放在一起。更新源码后，先退出应用，再执行 `zsh HELM/rebuild.zsh`。

首次进入时可先跳过模型配置。要使用 AI 对话，在设置的「API 设置」里选择服务商或添加自定义接口，填写自己的 API Key 和模型名，再测试连接。请求可能产生费用。仓库不提供共享密钥。

<a id="your-first-project"></a>

## 第一个项目

在工作台新建「共享会议室」，输入下面这段话。

> 两个团队经常在同一时间预订同一间会议室。请先列出三个需要核实的问题，再比较“仅提醒冲突”和“直接拒绝冲突”两种方案。把未知信息标成待确认。

1. 补充团队实际的预约方式，选择首版方案，在「决策记录」写下理由。
2. 打开「需求文档」，请 HELM 整理成功流程、冲突提示和例外处理。点「预览草稿」，在「对照」里检查每一处修订。
3. 采纳后确认定稿，打开「验收与复盘」。用两个账号同时预约同一时段，记录预期与实测结果。还没开发的功能保留为待验证。

<a id="included-skills"></a>

## 产品方法

从「全部工具 → 方法地图」选择方法。每个方法都有可以单独阅读的说明。

[项目启动](.agents/skills/aipm-project-initiation/SKILL.md) · [问题定义](.agents/skills/aipm-problem-definition/SKILL.md) · [用户研究](.agents/skills/aipm-user-research/SKILL.md) · [用户分层](.agents/skills/aipm-user-segmentation/SKILL.md) · [产品拆解](.agents/skills/aipm-product-teardown/SKILL.md)

[竞品分析](.agents/skills/aipm-competitive-analysis/SKILL.md) · [需求管理](.agents/skills/aipm-requirements-management/SKILL.md) · [优先级与范围](.agents/skills/aipm-prioritization-scope/SKILL.md) · [用户旅程与协作](.agents/skills/aipm-journey-collaboration/SKILL.md) · [需求文档编写与评审](.agents/skills/aipm-prd-writing-review/SKILL.md)

<a id="files-and-data"></a>

## 数据与配置

按上述方式构建时，项目文档和修订记录保存在 `projects/`，会话、模型配置、记忆及飞书配置保存在 `.simin-local/data/`。备份前请退出应用，连同隐藏文件一起备份这两个目录。它们已列入 Git 忽略规则，请勿强制提交。

- **模型服务**会收到你发送的内容和任务所需的上下文。处理内部资料前，请确认服务商和团队的数据使用规则。
- **飞书**为可选功能。安装 `lark-cli` 并在 `.simin-local/data/feishu/` 配置自己的飞书应用后，可运行[授权助手](HELM/辅助工具/飞书只读授权.command)，再到「整理会议」核对账号和可用权限。缺少授权时可以手动粘贴会议内容。
- **自动任务**可在「全部工具」中设置，按本机应用运行期间的计划执行。关闭应用后，定时检查会暂停。

<a id="development"></a> <a id="credits-and-license"></a>

## 开发与许可

HELM 基于 [Simin Lab](https://github.com/chusimin/Simin-Lab) 和 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 开发。保留上游作者的版权声明和 [MIT 许可证](LICENSE)。依赖及素材的使用条件见[第三方许可](THIRD_PARTY_NOTICES.md)。

[架构说明](docs/architecture.zh.md) · [开发环境](docs/development.zh.md) · [执行安全说明](SAFETY.zh.md) · [反馈问题](https://github.com/MoonPostman1/HELM/issues)
