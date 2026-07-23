---
name: add-ith-qd-skill
description: Adds a new ITH QD atomic Playwright Skill (YAML + TypeScript). Use when adding skills, fixing overlay/cascader/radio/desc-item issues, or converting recordings to ui.*/biz.*.
---

# Add ITH QD Skill

## Checklist

```
- [ ] skillId：ui.* / biz.*
- [ ] YAML + handler（ui-skills / biz-skills）
- [ ] catalog.md + catalog.yaml
- [ ] 新踩坑 → pitfalls.md
- [ ] typecheck && skills:list
- [ ] verify 脚本同会话验证
- [ ] 执行成功后按 `.cursor/rules/post-success-knowledge-skills.mdc` 沉淀 pitfalls / 知识库 / SKILL
```

## Naming

- 级联 `ui.cascader.*`；单选 `ui.radio.*`；按钮+等抽屉 `ui.button.click`
- 勿把 radio/数字框塞进 `fillByLabel` 误点

## Handler rules

- 复用 `element-ui.ts`；有抽屉时 scope drawer
- `dismissOverlay`：**隐藏** rightPanel，禁止乱删 `.el-drawer__wrapper`
- fill：优先 `.el-input__inner`，跳过 radio；富文本走 contenteditable
- 下拉/级联：force + evaluate；选后校验非空
- 提交返回 toast/errors；编排层等 list URL
- 登录 `waitForURL`；外网勿启 demo

## Selector priority

1. role / placeholder / `#id`
2. `.app-container` 或可见 drawer 内 label → `.el-input__inner`
3. `.el-dialog:visible` / table / cascader panel
4. Element class 最后

## 参考

- [pitfalls.md](../ith-qd-playwright-skills/pitfalls.md)
- `reports/plans/verify-publish-material.json`
- `reports/plans/verify-publish-auction.json`
- `scripts/verify-auction-invite-full.ts`（邀请竞价全流程）
