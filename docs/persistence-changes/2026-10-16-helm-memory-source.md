---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-10-16-helm-memory-source

English | [中文](2026-10-16-helm-memory-source.zh.md)

## Summary

Adds a qualified helm-memory message source for the HELM long-term memory snapshot that dsh-web-app logs before the first step of a HELM turn.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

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
## Compatibility

Existing logs contain no such source and remain valid. The new source is qualified attribution on an ordinary user message with snapshot form, item counts, and an optional project name; readers without dsh-web-app preserve the message and derive history from its content. Only the helmMemory projection reads this kind, to skip repeating an unchanged snapshot. No event type or Session header changes.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/bundle/web-app/tests/helm-memory.spec.ts packages/bundle/web-app/tests/helm-workbench.spec.ts packages/bundle/web-app/tests/web-app.spec.ts: 42 tests passed. pnpm exec tsc -p packages/bundle/web-app/tsconfig.json --noEmit passed.

<a id="dev-note"></a>
## Dev Note

None.
