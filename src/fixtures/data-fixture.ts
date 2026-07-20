import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { test as base } from './base-fixture';

type DataFixtures = {
  loginData: { valid: { username: string; password: string } };
};

export const test = base.extend<DataFixtures>({
  loginData: async ({}, use) => {
    const file = path.resolve('tests/data/login.yaml');
    const raw = fs.readFileSync(file, 'utf8');
    const data = yaml.load(raw) as DataFixtures['loginData'] & { invalid: unknown };
    await use({ valid: data.valid });
  },
});

export { expect } from '@playwright/test';
