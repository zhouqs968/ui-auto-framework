import { Page, TestInfo } from '@playwright/test';

export async function captureFailure(page: Page, testInfo: TestInfo): Promise<void> {
  if (testInfo.status === testInfo.expectedStatus) return;
  await testInfo.attach('failure-page', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
}
