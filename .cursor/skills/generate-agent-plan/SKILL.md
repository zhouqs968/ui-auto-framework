---
name: generate-agent-plan
description: 使用桌面级 Cursor Agent 生成 PlanStep JSON 测试计划
---

# 生成 Agent 计划

1. 配置 `CURSOR_API_KEY`
2. 确认 `.env.test` 中 `AGENT_RUNTIME=local`
3. 执行：

```bash
npm run agent:plan -- "验证默认账号登录成功并断言提示为登录成功"
```

输出文件：`reports/plans/*.json`
