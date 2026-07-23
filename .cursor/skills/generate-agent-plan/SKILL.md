---
name: generate-agent-plan
description: Generates PlanStep JSON test plans with desktop Cursor Agent (AGENT_RUNTIME=local) for this UI framework. Use when the user asks for agent plan, PlanStep, npm run agent:plan, or natural-language to skill sequence.
---

# Generate Agent Plan

## Prerequisites

- `.env` has `CURSOR_API_KEY`
- `.env.test` has `AGENT_RUNTIME=local`

## Run

```bash
npm run agent:plan -- "<自然语言需求>"
```

Output: `reports/plans/*.json`

## Validate

Plan must match `src/agent/plan-schema.ts` (`meta` + `steps[]` with `skillId`, `skillVersion`, `args`, `onFail`).

## Execute

```bash
npm run agent:run -- reports/plans/<file>.json
```

On Schema/LLM failure: Fallback to fixed Playwright path; do not free-form click.

## 编排约束（实战）

- 多步同会话；物料 `verify-publish-material.json`；竞价 `verify-publish-auction.json`
- 登录后跨域 `ui.nav.goto` 全 URL；表单前 `dismissOverlay`（隐藏 rightPanel）
- 单选 `ui.radio.select`；级联 `ui.cascader.select`；最小差价勿 fill 到 radio
- 提交后断言 list URL / toast「操作成功」
- 踩坑 [pitfalls.md](../ith-qd-playwright-skills/pitfalls.md)
