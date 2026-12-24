---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-10-16-helm-memory-source

[English](2026-10-16-helm-memory-source.md) | 中文

## 概述

新增带限定归属的 helm-memory 消息来源，用于 dsh-web-app 在 HELM 对话每轮第一步之前记录的长期记忆快照。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-10-16-helm-memory-source
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-09-21-user-question-reply"
    after: "c03926bfdf7cb9bfccc48b3e458bf60dea148e96cd4cf0b354a4da6de0b7266f"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-09-21-user-question-reply"
    after: "8194f0d23abf379653248a909e2065232c48e28b6f57cb93ed247225cd558e16"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-09-21-user-question-reply"
    after: "cc52116f5041360aac1e95c550cbe6882cb2a9d4771edf328759f4edce4daab1"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-09-21-user-question-reply"
    after: "4f2bd86822590f35a9ec15bb0a1c95220b4d2ed8574f54b40db12972e6ec2a9f"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

已有日志不包含该来源，仍然有效。新来源是普通用户消息上的限定归属，使用 snapshot 形式，并带条目数量和可选的项目名；没有 dsh-web-app 的读取方保留该消息，并根据其内容推导历史。只有 helmMemory 投影读取这个 kind，用于跳过未变化的快照。不改变事件类型或 Session 头。

<a id="verification"></a>
## 验证

pnpm exec vitest run packages/bundle/web-app/tests/helm-memory.spec.ts packages/bundle/web-app/tests/helm-workbench.spec.ts packages/bundle/web-app/tests/web-app.spec.ts：42 个测试通过。pnpm exec tsc -p packages/bundle/web-app/tsconfig.json --noEmit 通过。

<a id="dev-note"></a>
## 开发备注

无。
