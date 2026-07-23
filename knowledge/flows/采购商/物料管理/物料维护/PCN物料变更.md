# PCN物料变更

菜单：【物料管理】-【物料维护】-【PCN物料变更】  
path：`/material/manage/change/list`  
源码：`views/material/manage/change/**`

## 路由

| 页 | path |
|----|------|
| 列表 | `/material/manage/change/list` |
| 发起变更 | `.../add` |
| 详情 | `.../detail?applyId=` |
| 审核 | `.../audit?applyId=` |

查询方案：`SCHEME_BUY_QA_MATERIAL_CHANGE`  
列表：`POST /member/qa/materialchange/buylist`

## 列表列

物料编码 · 供应商 · 联系人名称/电话/邮箱 · 预计开始实施日期 · 希望客户回复日期 · 审核状态 · 审批状态

## 工具 / 行操作

| 操作 | 权限 | 条件 |
|------|------|------|
| 新增 | `material:change:add` | — |
| 查看 | — | — |
| 审核 | `material:change:audit` | `bitOper==1` 且 `checkStatus==2` |

## 新增

finishConf：`SCHEME_BUY_QA_MATERIAL_CHANGE`（字段动态）。  
弹窗可选供应商/物料，写入 `supplierName`/`productNumeric` 等。  
保存：`POST /member/qa/materialchange/buyaddmaterialchange`

## 审核

详情 finishConf：`SCHEME_BUY_QA_MATERIAL_CHANGE_DETAIL`。  
`POST /member/qa/materialchange/approval`：通过 4 / 不通过 3（不通过必填 `checkReason`）。

## 供应商端

列表 `/material/supplier/change/list`；新增/编辑/详情见供应商菜单手册。
