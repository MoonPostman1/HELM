---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-10-16-simin-memory-source

English | [中文](2026-10-16-simin-memory-source.zh.md)

## Summary

Adds a qualified simin-memory message source for the Simin long-term memory snapshot that dsh-web-app logs before the first step of a Simin turn.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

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
## Compatibility

Existing logs contain no such source and remain valid. The new source is qualified attribution on an ordinary user message with snapshot form, item counts, and an optional project name; readers without dsh-web-app preserve the message and derive history from its content. Only the siminMemory projection reads this kind, to skip repeating an unchanged snapshot. No event type or Session header changes.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/bundle/web-app/tests/simin-memory.spec.ts packages/bundle/web-app/tests/simin-workbench.spec.ts packages/bundle/web-app/tests/web-app.spec.ts: 42 tests passed. pnpm exec tsc -p packages/bundle/web-app/tsconfig.json --noEmit passed.

<a id="dev-note"></a>
## Dev Note

None.
