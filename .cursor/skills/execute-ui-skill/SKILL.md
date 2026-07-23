---
name: execute-ui-skill
description: Executes registered Playwright Skills via npm run skill, or multi-step Plan verification (material/auction/invite-full). Use when running skillId, ui.*/biz.*, verify publish material/auction, auction invite full.
---

# Execute UI Skill

## 单步

```bash
npm run skills:list
npm run skill -- <skillId> '<jsonArgs>'
```

## 多步（同一会话）

```bash
npm run verify:publish-material
$env:HEADLESS='false'; npm run verify:publish-auction
$env:HEADLESS='false'; npm run verify:auction-invite-full
$env:HEADLESS='false'; npm run verify:demand-quick-order
```

| 脚本 | 覆盖 |
|------|------|
| `verify:publish-material` | 发布物料 |
| `verify:publish-auction` | 公开竞价发布 |
| `verify:auction-invite-full` | 邀请竞价：发布→审批→同意→报价→开标→授标→结束 |
| `verify:demand-quick-order` | 维护需求→BPM审批→需求清单快速下单 |
| `verify:apqp-create-edit` | APQP 配置维度+双PPAP交互+保存/提交 |
| `verify:apqp-dual-dim-full` | APQP 供应商/物料维度各提一单并校验列表+详情 |
| `verify:apqp-e2e-full` | APQP 创建→上传封面→供应商上传资料→待审核 |
| `verify:create-contract` | 合同列表新增→选类型（默认全场景合同）→填表→保存草稿 |

## 真实环境

- 非 localhost 不启 demo
- SSO `baseUrl` + 业务页完整 URL
- 进页/点按钮前 `ui.shell.dismissOverlay`（隐藏 rightPanel，勿拆掉抽屉骨架）

## 失败对照

| 症状 | 处理 |
|------|------|
| Click intercepted | dismissOverlay + force |
| 分类选不中 | `ui.cascader.select` |
| radio 被 fill | 改 `ui.radio.select`；数字框用 `.el-input__inner` |
| 最小差价「请输入数字」 | Vue `formData.miniLimitValue1` |
| 竞价描述填不上 | 富文本 contenteditable |
| 添加标的打不开 | dismiss 勿 remove 抽屉；button wait=drawer |
| 请邀请供应商 | Vue 写 `formData.invitedList`（checkbox 常无效） |
| 审批页找不到审核通过 | 勿等列表隐藏文案；`/audit/audit?auctionId=` |
| 报价不合法参数 | schedule 须带 `auctionMemberId` 等全量 query |
| submit 后仍在 /add | FORM_INVALID / toast；等 list URL |
| 第二次 skill 未登录 | Plan/verify 脚本 |
| page.evaluate `__name` | evaluate 内勿写 TS 类型/具名嵌套函数（tsx 注入） |

详见 [pitfalls.md](../ith-qd-playwright-skills/pitfalls.md)

## 执行成功后

按 [.cursor/rules/post-success-knowledge-skills.mdc](../../rules/post-success-knowledge-skills.mdc) 更新 pitfalls、知识库、SKILL。
