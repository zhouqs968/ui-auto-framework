# ITH QD Skill Catalog

Total registered via `npm run skills:list`. YAML under `skills/`.

## Base

| skillId | inputs |
|---------|--------|
| ui.click | elementId |
| ui.fill | elementId, value |
| ui.assertText | elementId, expected |
| biz.login | username?, password? |

## Auth / shell

| skillId | inputs |
|---------|--------|
| ui.sso.login.password | username, password, baseUrl? |
| ui.sso.login.sms | phone, code |
| ui.sso.login.tab | tabLabel |
| ui.sso.platform.enter | platformName? |
| ui.sso.organization.select | orgName |
| ui.sso.scene.select | sceneName |
| ui.admin.login.password | username, password, baseUrl? |
| ui.wait.loading | timeout? |

## Navigation

| skillId | inputs |
|---------|--------|
| ui.nav.goto | url 或 path（跨域必须完整 URL） |
| ui.nav.menu.click | titles[] |
| ui.nav.menu.search | query |
| ui.nav.hamburger.toggle | — |
| ui.nav.tags.click | title |
| ui.nav.tags.close | title |
| ui.nav.firstMenu.switch | name |
| ui.nav.org.switch | orgName |

## Shell / overlay

| skillId | inputs |
|---------|--------|
| ui.shell.dismissOverlay | — |
| ui.wait.loading | timeout? |

## List / form / dialog

| skillId | inputs |
|---------|--------|
| ui.tabs.select | tabName |
| ui.search.click | — |
| ui.search.reset | — |
| ui.search.fillField | label, value |
| ui.select.option | label, option（el-select） |
| ui.radio.select | label, option（单选） |
| ui.button.click | name, wait?=drawer\|dialog |
| ui.cascader.select | label, option（物料分类等级联） |
| ui.datepicker.set | label, value |
| ui.table.wait | — |
| ui.table.row.clickAction | rowText, action |
| ui.table.row.select | rowText |
| ui.table.batchAction | action |
| ui.pagination.next | — |
| ui.pagination.goto | page |
| ui.dialog.openByButton | buttonName |
| ui.dialog.confirm | btnName? |
| ui.dialog.cancel | — |
| ui.drawer.confirm | btnName?（force；校验抽屉错误） |
| ui.messagebox.confirm | — |
| ui.form.fillByLabel | label, value（`.el-input__inner`/富文本；有抽屉则 scope drawer） |
| ui.form.submit | btnName?（返回 toast/errors） |
| ui.tree.selectNode | nodeLabel |
| ui.upload.file | filePath |
| ui.switch.set | on, rowText? |
| ui.popover.moreAction | rowText, action |
| ui.toast.expect | text |

## Business

| skillId | inputs |
|---------|--------|
| biz.supplier.list.openCreate | — |
| biz.supplier.row.audit | rowKey |
| biz.supplier.row.score | rowKey |
| biz.order.list.create | — |
| biz.order.row.confirm | orderNo |
| biz.order.row.receive | orderNo |
| biz.order.row.detail | orderNo |
| biz.contract.list.create | — |
| biz.contract.tabs.filter | tabLabel |
| biz.contract.row.invalid | rowKey |
| biz.bidding.row.audit | rowKey |
| biz.material.tabs.mode | mode |
| biz.material.list.publish | — |
| biz.material.list.import | — |
| biz.material.row.edit | name |
| biz.asset.list.create | — |
| biz.quality.8d.create | — |
| biz.finance.invoice.audit | rowKey |
| biz.portal.open | path |
| biz.mall.open | path? |

## Verify 脚本（同会话多步）

| npm script | 覆盖 | 样例 |
|------------|------|------|
| `verify:publish-material` | 发布物料 | — |
| `verify:publish-auction` | 公开竞价发布 | `SKILL-AUC-*` |
| `verify:auction-invite-full` | 邀请竞价→结束授标 | `INVITE-AUC-35111750` |
| `verify:apqp-list-ppap` | APQP列表高级搜索/双维度探查 | — |
| `verify:apqp-create-edit` | APQP创建编辑保存提交 | `SKILL-APQP-09237313` |
| `verify:apqp-dual-dim-full` | APQP供应商/物料维度全流程+数据校验 | `APQP20260722000020` / `APQP20260722000021` |
| `verify:apqp-e2e-full` | APQP创建→封面→供应商上传资料 | `APQP20260722000024` |
| `verify:create-contract` | 合同新增→保存草稿 | `SKILL-CT-95406846`（全场景合同） |
| `verify:demand-quick-order` | 需求维护→快速下单 | `SKILL-DEM-47431536` |
