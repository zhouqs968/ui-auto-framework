# ITH QD Skill Pitfalls（实战踩坑）

来源：SSO 登录 + 发布物料 + 添加竞价 + **邀请竞价全流程**（`verify:auction-invite-full`）。

## 1. 浮层拦截点击

**现象：** `Click intercepted by .rightPanel-container / .el-drawer / fixed-header`

**解法：**

- 进页/点按钮前跑 `ui.shell.dismissOverlay`（**隐藏** rightPanel，勿整页 `remove` 抽屉容器，否则业务抽屉打不开）
- 关键交互 `{ force: true }`（`ui.button.click` / `clickButton` 已内置）
- 表单定位限定 `.app-container`；抽屉内操作 scope 切到 `.el-drawer:visible`

## 2. 跨域导航丢 baseURL

**现象：** 登录后在 `purchase.*`，相对 path 打回 SSO

**解法：** `ui.nav.goto` 必须完整 URL（含 `/purchaseview`）

- 物料：`.../material/manage/manage/add`
- 竞价：`.../auction/purchaser/project/manage/add`

## 3. 登录未等跳转

**解法：** `ui.sso.login.password` 内 `waitForURL(/purchase|platform|organization|scene|admin/)` + `waitLoadingGone`

## 4. 物料分类是级联

**解法：** `ui.cascader.select`（force + 过滤 + evaluate 点节点 + 校验非空）

## 5. el-select 选项不可见

**解法：** force 点 input → fill 过滤 → evaluate 点选项

## 6. 外网误启 demo

**解法：** `ensureDevServer` 仅 localhost

## 7. submit 假成功

**解法：** `FORM_INVALID` 看校验；编排层 `waitForURL(.../list)` + toast「操作成功」；列表找不到名称时以 URL+toast 为准

## 8. 单 Skill CLI 无会话

**解法：** 同 BrowserContext：`verify:publish-material` / `verify:publish-auction` / `verify:auction-invite-full` / Plan JSON

## 9. 动态表单 / 唯一名

**解法：** 以页面必填与提交校验为准；名称用时间戳后缀

## 10. th-desc + 单选旁数字框填错目标

**现象：** `fillByLabel('最小差价限制')` → `Input of type "radio" cannot be filled`；校验「请输入数字」且 value 仍空

**解法：**

- `fillByLabel` 优先 `.el-input__inner`，跳过 `type=radio`
- 最小差价：点「基数差价」后填同级 `.el-input__inner`；DOM 填不上时走 Vue `formData.miniLimitValue1`（见 verify-publish-auction）
- 单选用 `ui.radio.select`，不要用 fill

## 11. 富文本竞价描述

**现象：** `竞价描述` 是 `th-editor`，无普通 input

**解法：** `fillByLabel` 已支持 `contenteditable` / `.ql-editor`；失败则 evaluate 写 innerHTML + input 事件

## 12. 添加标的抽屉

**现象：** 保存按钮不稳定 / 不在 `.el-drawer` 内；UOM 开时缺「计价单位」

**解法：**

- `ui.button.click` name=`添加标的` wait=`drawer`
- `ui.drawer.confirm` btnName=`保存` + `force`；校验抽屉内 `.el-form-item__error`
- UOM：填「单位转换率」、`ui.select.option`「计价单位」
- 分类 `ui.cascader.select`；单位/税率 `ui.select.option`

## 13. 竞价参与方式与供应商

**解法：**

- 邀请模式须至少一家供应商，否则 toast「请邀请供应商！」
- 弹窗勾选 checkbox **常不触发** `selection-change`：用 Vue 找 `DialogInviteSupplier.dataSource` → `submitBtn()`，并兜底 `AuctionAdd.formData.invitedList.push(row)`（校验 `invitedList.length`，勿用页面任意表格行文本冒充）
- 发布后若未自动审核：`/auction/purchaser/project/audit/list` → 取行 `auctionId` → 直达 `/auction/purchaser/project/audit/audit?auctionId=` → 提交（默认已选审核通过 validity=2）
- **勿** `waitFor('text=审核通过')`：列表状态列有隐藏 span「审核通过」，会误匹配超时

## 14. 抽屉打开后 fill 作用域

**解法：** 仅当可见抽屉内含目标 label 时才 scope drawer；否则用 `.app-container`（避免 rightPanel 误伤）

## 15. 供应商同意邀请与报价

**解法：**

- 邀请列表：`.../auction/supplier/invited`；方案缓存空结果时清 `SCHEME_*` localStorage + 查询刷新
- 同意后等**开始时间**再报价
- 报价入口：list 行解析 `auctionId/needFreight/quotationType/auctionNum/auctionItemType/auctionMemberId` → `.../schedule?...`（缺 `auctionMemberId` →「不合法的参数」）
- 单价：Vue `formData.dataSource[].quotePrice`（el-input-number DOM 填常无效）→【提交报价】

## 16. 开标 / 授标 / 结束

**解法：**

- 等报价截止后再开标
- 授标页：`.../manage/award?auctionId=&quotationType=&auctionNum=`；展开行勾选、授标数量=采购数量 → 底部【授标】→【确认授标结果】→【结束授标】
- 双角色：采购/供应商分两个 BrowserContext

## 17. page.evaluate + tsx `__name is not defined`

**现象：** evaluate 回调带 TS 类型注解或具名嵌套 `function` 时，tsx 注入 `__name`，浏览器报错

**解法：** evaluate 内只用纯 JS、匿名箭头、无类型注解；复杂逻辑用**字符串 IIFE** `page.evaluate(\`(() => { ... })()\`)`，避免 tsx 注入 `__name`

## 18. 采购需求维护 → 需求清单快速下单

**现象 / 根因：**

| 现象 | 根因 |
|------|------|
| `/demandApply/add` → 404 | 正确路由是 `/purchaseManage/demand/add`；列表按钮「添加采购需求」 |
| 「选择物料」不出现 | 等 `purchaseOrderNo` 生成后再点 |
| 表单「请选择部门」UI 选不中 | 动态 `base-form-parser`；提交可走 `/member/purchase/purchasedemand/submitPurchase` 兜底 |
| 需求清单搜不到新单 | 未审批；BPM `/member/bpm/batchtaskcomplete` 同意后才进待处理 |
| 「创建订单」要价目匹配 | 用「快速下单」→ `/order/fillOrder/quick` |
| 下单卡在页上 | 必填：供应商、地址、单据类型、付款条件、单价/税率；`billingType=1` 免付款计划；合同类型/模板按配置补齐 |

**解法：** `npm run verify:demand-quick-order`；样例 `DDD-202607201754` / `SKILL-DEM-47431536`

## 19. APQP 双维度全流程

| 现象 | 根因 / 解法 |
|------|-------------|
| 供应商选了仍报「请选择供应商」 | th-dialog；用 `selectSupplier()` + `handleSupplierSelected(row)`，勿只点可能命中隐藏 dialog 的按钮 |
| 物料维度提交「不合法的参数」 | 假 `productId` / 无 `documentTypeList`；须真实物料 + `cloneDefaultDocumentTypeListForMaterial()` |
| 物料弹窗勾选超时 | `el-table.toggleRowSelection(data[0], true)` →【确定】；或 `dialogSelectMaterial.show` |
| `configDimension` 点 radio 不生效 | Vue `$set(formData, 'configDimension', 1\|2)` + `handleConfigDimensionChange` |
| evaluate `__name` | 见 §17；`page.evaluate` 用字符串 IIFE |

## 20. APQP 整体流程（封面 + 资料）

| 现象 | 解法 |
|------|------|
| 资料附件 accept 不含 `.txt` | 用 `.xlsx`/`.png`（accept: jpg/png/doc/xls…） |
| 多行必填逐个 setInputFiles 偶发漏行 | 先上传 1 个 → Vue 复制 `uploadFileList` 到全部 `isRequired===1` |
| 封面后「待供应商上传资料」 | 供应商账号进 `/worstSupplier/supplier/advancedProduct` 点【上传资料】 |
| 终态 | 供应商提交后列表为「上传资料待审核」 |

## 21. 手动添加合同（保存草稿）

| 现象 | 根因 / 解法 |
|------|-------------|
| 选类型后必填不清 | finishConf 动态；ith-test「草莓粥合同」必填含 title / importTplId / isDearPrice / 起止日 / buySigndate / currenyCode |
| GET mysellers 空列表 | 供应商弹窗走 thListMixin **POST**；用 `DialogSelectSupplier.show` + 点【选择】 |
| LC 提交卡付款计划 | 默认 `billingType=2`；改 `'1'` 实收实付并清空 `billAccountRespDTOList` |
| 草稿仍校验失败 | `onSubmit(0/1)` 校验相同，草稿不绕过 |
| evaluate `__name` | 见 §17；字符串 IIFE |
| 全场景合同 bindProduct=1 | 物料必填；LC 仅 `FRAMEWORK` 显物料按钮，其它类型需 `addtemporaryproduct` 注入 |
| 假物料无 productId → 500 | 须临时物料 API 或选已有物料 |
| 点保存草稿无请求 | `getMaterialValidate` 异步 validate 同步 return 常误 false；脚本内打补丁后再 `onSubmit(0)` |

**解法：** `CONTRACT_TYPE=全场景合同 npm run verify:create-contract`；样例 `SKILL-CT-95406846`
