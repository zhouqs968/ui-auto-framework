---
name: run-smoke
description: Runs Playwright smoke tests tagged @smoke in this project. Use when the user asks to run smoke,冒烟, or npm run smoke.
---

# Run Smoke

```bash
npm run smoke
```

Headed:

```bash
npm run test:headed -- --grep @smoke --project=chromium
```

Expect exit code 0. On failure open `reports/html` or Playwright trace.
