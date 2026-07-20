$env:ENV = if ($env:ENV) { $env:ENV } else { "test" }
npx playwright test --grep "@regression"
