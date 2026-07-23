---
name: ith-qd-playwright-skills
description: Runs and composes ITH QD atomic Playwright Skills (ui.*/biz.*) against ith-sso/ith-admin/ith-purchase. Use for ITH QD, SSO, Element UI, material/auction/bidding flows, npm run skill, PlanStep, verify publish material/auction, auction invite full.
---

# ITH QD Playwright Skills

## Rules

- 仅用已注册 Skills（多步 Plan / verify 脚本；禁止 MCP 手点冒充）
- 作用域：`.app-container`；有业务抽屉时切 drawer
- 跨域导航必须完整 purchase URL
- 密码不入库不打明文日志

## Apps

| App | Base | 例 |
|-----|------|----|
| ith-sso | `/ssoview` | `http://sso.ith-test.srmcloud.com/` |
| ith-purchase | `/purchaseview` | `http://purchase.ith-test.srmcloud.com/purchaseview` |

## 发布物料（已验证）

```bash
npm run verify:publish-material
```

login → goto `.../material/manage/manage/add` → dismissOverlay → fill/cascader/select → submit → list

## 添加竞价·公开（已验证）

```bash
$env:HEADLESS='false'; npm run verify:publish-auction
# plan: reports/plans/verify-publish-auction.json
```

1. `ui.sso.login.password`
2. `ui.nav.goto` → `.../auction/purchaser/project/manage/add`
3. `ui.shell.dismissOverlay` + `ui.wait.loading`
4. `ui.form.fillByLabel` 竞价名称；`ui.radio.select` 项目类型/参与方式=公开
5. `ui.button.click` 添加标的 wait=drawer → 填标的 → `ui.drawer.confirm`
6. `ui.datepicker.set` 发布/开始/报价截止；最小差价 Vue `miniLimitValue1`
7. `ui.form.fillByLabel` 竞价描述 → `ui.form.submit` → list

## 邀请竞价全流程→结束授标（已验证）

```bash
$env:HEADLESS='false'; npm run verify:auction-invite-full
# scripts/verify-auction-invite-full.ts
# 样例：INVITE-AUC-35111750
```

| 阶段 | 角色 | 要点 |
|------|------|------|
| 发布 | 采购 18256563133 | 参与方式=邀请；邀商写入 `formData.invitedList`（勿仅点 checkbox）；标的+时间+最小差价+描述→submit |
| 审批 | 采购 | `.../audit/audit?auctionId=` 直达；默认 validity=2；点提交 |
| 同意+报价 | 供应商 19710002017 | `.../auction/supplier/invited` 同意 → 等开始时间 → list 取 auctionId/auctionMemberId → schedule 报价大厅 Vue 写 quotePrice→提交报价 |
| 开标授标 | 采购 | 等截止 → 开标 → `.../manage/award?auctionId=` → 勾选/授标数量 → 授标 → 确认授标结果 → 结束授标 |

## 需求维护→快速下单（已验证）

```bash
$env:HEADLESS='false'; npm run verify:demand-quick-order
# 样例：DDD-202607201754 / SKILL-DEM-47431536
```

维护需求(`/demand/add`) → BPM同意 → 需求清单【快速下单】→ 填供应商/地址/单价 → 订单列表

账号：采购 `18256563133`；供应商 `19710002017`（供应商10024）。保证金=0 跳过缴纳。

## 手动添加合同·保存草稿（已验证）

```bash
$env:HEADLESS='false'; npm run verify:create-contract
# 默认类型「全场景合同」；覆盖：$env:CONTRACT_TYPE='草莓粥合同'
# 样例：SKILL-CT-95406846
```

login → 选类型（默认全场景，bindProduct=1 须注入物料）→ Vue 填表 + 选乙方 →【保存草稿】→ Tab「草稿」

## Compose 通则

Login → dismissOverlay → wait → goto/menu → form → submit → **断言 URL+toast**

双角色必须两个 BrowserContext；跨阶段等发布时间/开始/截止。

## Pitfalls

[pitfalls.md](pitfalls.md) · [catalog.md](catalog.md)
