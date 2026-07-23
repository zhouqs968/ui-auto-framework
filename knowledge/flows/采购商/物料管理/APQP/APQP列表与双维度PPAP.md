# APQP 列表 / 双维度 PPAP

环境：`http://sso.ith-test.srmcloud.com/`  
采购：`18256563133` / `a111111`

## 路由

| 页 | path |
|----|------|
| 列表 | `/worstSupplier/purchase/advancedProduct` |
| 新增 | `/worstSupplier/purchase/advancedProduct/add` |
| 编辑 | `/worstSupplier/purchase/advancedProduct/edit` |
| 详情 | `/worstSupplier/purchase/advancedProduct/detail` |
| 上传封面 | `/worstSupplier/purchase/advancedProduct/uploadCover` |
| 上传资料 | `/worstSupplier/purchase/advancedProduct/uploadDoc` |
| PPAP列表 | `/worstSupplier/purchase/PPAP` |
| 供应商APQP列表 | `/worstSupplier/supplier/advancedProduct` |
| 供应商上传资料 | `/worstSupplier/supplier/advancedProduct/uploadDoc` |

## 自动化（已验证）

命令：`npm run verify:apqp-list-ppap`

| 项 | 结果 |
|----|------|
| 列表进页 | 通过；含「配置维度」列 |
| 高级搜索按钮 | 有【高级】 |
| 名称查询「螺」 | 命中 `APQP20260717000003` / 供应商10024 / 按物料维度 |
| 新增双维度 | 「按供应商维度」「按物料维度」均可见 |
| 供应商维度 PPAP | 资料类型表：资料类型名称/描述/是否必填/计划提交日期/示例附件 |
| 物料维度 | 物料表：物料编码/名称/规格属性/资料类型数量；有选择物料入口 |

## 创建/编辑（已验证）

命令：`npm run verify:apqp-create-edit`

样例：`SKILL-APQP-09237313` / `APQP20260722000006`

| 项 | 结果 |
|----|------|
| 基本信息「配置维度」 | 有；字段 `configDimension`：1=供应商 / 2=物料 |
| 供应商维度 PPAP | 资料类型表（名称/描述/必填/计划日期/示例）+【新增资料类型】 |
| 物料维度 PPAP | 物料表（编码/名称/规格/资料类型数量）+【选择物料】 |
| 保存草稿 | toast「操作成功！」→ 列表状态「草稿」 |
| 编辑再提交 | `/edit?id=` → 提交成功 → 状态「待上传封面」 |

## 双维度全流程（已验证）

命令：`npm run verify:apqp-dual-dim-full`

| 维度 | 样例 | 编号 | 断言 |
|------|------|------|------|
| 供应商 | `SKILL-APQP-S-375843` | `APQP20260722000020` | 列表/详情：供应商10024、按供应商维度、28 条 PPAP、状态待上传封面 |
| 物料 | `SKILL-APQP-M-405291` | `APQP20260722000021` | 列表/详情：按物料维度；物料 `53454712312313123`/`米` + 28 条 PPAP |

路由：`/worstSupplier/purchase/advancedProduct`  
踩坑：见 pitfalls §19

## 整体流程（已验证）

命令：`npm run verify:apqp-e2e-full`

样例：`SKILL-APQP-E2E-340201` / `APQP20260722000024`

| 阶段 | 角色 | 结果 |
|------|------|------|
| 创建提交 | 采购 `18256563133` | 供应商维度、supplierUpload=是 → 待上传封面 |
| 上传 PSW 封面 | 采购 | toast 成功 → 待供应商上传资料 |
| 上传 PPAP 必填资料 | 供应商 `19710002017` | 5 项必填 → 上传资料待审核 |
| 详情校验 | 采购 | 名称/供应商/维度/封面区/必填附件 `apqp-sample.xlsx` |

路由：采购列表 `/worstSupplier/purchase/advancedProduct`；供应商列表 `/worstSupplier/supplier/advancedProduct`  
踩坑：见 pitfalls §19/§20

