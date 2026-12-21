---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-10-16-simin-memory-source

[English](2026-10-16-simin-memory-source.md) | 中文

## 概述

新增带限定归属的 simin-memory 消息来源，用于 dsh-web-app 在 Simin 对话每轮第一步之前记录的长期记忆快照。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-10-16-simin-memory-source
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-09-21-user-question-reply"
    after: "646c564c2596a237eb2655df5ede22b561bddcbadd2f6be0536b795dff5bef01"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-09-21-user-question-reply"
    after: "8affee56048020640031fad131d5f82fb0bd2656b69e19959418734fb293f0a5"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-09-21-user-question-reply"
    after: "195d17195226942e8c14701a6ee4d76039e61158b8b58e8e4e936bbe3ddd375e"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-09-21-user-question-reply"
    after: "2acaa1618a615fe4e96d4bfeddba7fbdbc641537476aed36811149f2aac9ba90"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

已有日志不包含该来源，仍然有效。新来源是普通用户消息上的限定归属，使用 snapshot 形式，并带条目数量和可选的项目名；没有 dsh-web-app 的读取方保留该消息，并根据其内容推导历史。只有 siminMemory 投影读取这个 kind，用于跳过未变化的快照。不改变事件类型或 Session 头。

<a id="verification"></a>
## 验证

pnpm exec vitest run packages/bundle/web-app/tests/simin-memory.spec.ts packages/bundle/web-app/tests/simin-workbench.spec.ts packages/bundle/web-app/tests/web-app.spec.ts：42 个测试通过。pnpm exec tsc -p packages/bundle/web-app/tsconfig.json --noEmit 通过。

<a id="dev-note"></a>
## 开发备注

无。
