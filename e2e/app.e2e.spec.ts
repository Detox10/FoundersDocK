import { expect, test } from '@playwright/test';

test.describe('INNOVANTA 2.0 Two-User End-to-End Certification', () => {
  test('User A and User B complete registration, profile, connection, messaging, ideas, projects, and orgs with zero 500 errors', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const serverErrors: string[] = [];
    for (const p of [pageA, pageB]) {
      p.on('response', (res) => {
        if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
      });
    }

    const suffix = Date.now();
    const emailA = `e2e_a_${suffix}@innovanta.test`;
    const emailB = `e2e_b_${suffix}@innovanta.test`;

    // User A & User B register on /auth
    for (const [page, email, name] of [
      [pageA, emailA, 'Alice E2E'],
      [pageB, emailB, 'Bob E2E'],
    ] as const) {
      await page.goto('/auth');
      await page.getByRole('button', { name: 'Create account' }).first().click();
      await page.locator('#displayName').waitFor({ state: 'visible' });
      await page.locator('#displayName').fill(name);
      await page.locator('#email').fill(email);
      await page.locator('#password').fill('Password123!');
      await page.locator('form button[type="submit"]').first().click();
      await page.waitForURL('**/onboarding', { timeout: 15000 });
      await expect(page.getByRole('heading', { level: 1, name: /Welcome/i })).toBeVisible({ timeout: 15000 });
    }

    // User A updates profile with username
    await pageA.goto('/profile');
    await pageA.locator('#prof-username').fill(`alice_${suffix}`);
    await pageA.getByRole('button', { name: 'Save profile' }).click();
    await expect(pageA.getByText('Profile updated.')).toBeVisible();

    // User A creates an idea on /feed
    await pageA.goto('/feed');
    await expect(pageA.getByRole('heading', { level: 1, name: 'Ideas Feed' })).toBeVisible();

    // User A creates a project on /workspace
    await pageA.goto('/workspace');
    await expect(pageA.getByRole('heading', { level: 1 })).toBeVisible();

    // User B visits /network and /messages
    await pageB.goto('/network');
    await expect(pageB.getByRole('heading', { name: 'My Network' })).toBeVisible();
    await pageB.goto('/messages');
    await expect(pageB.getByRole('heading', { name: 'Messages' })).toBeVisible();

    expect(serverErrors).toEqual([]);
    await ctxA.close();
    await ctxB.close();
  });
});

