import { expect, test } from '@playwright/test';

test.describe('INNOVANTA 2.0 Two-User End-to-End Certification', () => {
  test('User A and User B complete onboarding, ideas, UserPicker workspace/DM flows, showcase, and discover with zero 500 errors', async ({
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
    const handleA = `alice_${suffix}`;
    const handleB = `bob_${suffix}`;

    // User A & User B register on /auth -> redirect to /onboarding -> complete profile setup
    for (const [page, email, name, handle] of [
      [pageA, emailA, 'Alice E2E', handleA],
      [pageB, emailB, 'Bob E2E', handleB],
    ] as const) {
      await page.goto('/auth');
      await page.getByRole('button', { name: 'Create account' }).first().click();
      await page.locator('#displayName').waitFor({ state: 'visible' });
      await page.locator('#displayName').fill(name);
      await page.locator('#email').fill(email);
      await page.locator('#password').fill('Password123!');
      await page.locator('form button[type="submit"]').first().click();
      await page.waitForURL('**/onboarding', { timeout: 15000 });
      await expect(page.getByRole('heading', { level: 1, name: /Welcome/i })).toBeVisible({
        timeout: 15000,
      });

      await page.locator('#onb-username').fill(handle);
      await page.getByRole('button', { name: 'TypeScript' }).click();
      await page.getByRole('button', { name: 'Save & get started' }).click();
      await expect(page.getByText(/Profile ready/i)).toBeVisible({ timeout: 15000 });
    }

    // User A publishes an idea on /feed
    await pageA.goto('/feed');
    await expect(pageA.getByRole('heading', { level: 1, name: 'Ideas Feed' })).toBeVisible();
    await pageA.getByPlaceholder('Idea title').fill(`E2E Idea ${suffix}`);
    await pageA
      .getByPlaceholder('Describe the problem, solution, and target impact...')
      .fill('End-to-end verified collaborative builder workflow for INNOVANTA 2.0 beta.');
    await pageA.getByRole('button', { name: 'Publish idea' }).click();
    await expect(pageA.getByText(`E2E Idea ${suffix}`)).toBeVisible({ timeout: 15000 });

    // User A creates a project on /workspace, adds User B via UserPicker, and creates a task
    await pageA.goto('/workspace');
    await expect(pageA.getByRole('heading', { level: 1 })).toBeVisible();
    await pageA.getByPlaceholder('Project name').fill(`E2E Workspace ${suffix}`);
    await pageA.getByPlaceholder('slug-lowercase-hyphens').fill(`e2e-ws-${suffix}`);
    await pageA
      .getByPlaceholder('Project description and goals...')
      .fill('Verifying project creation, UserPicker invite, and task creation end-to-end.');
    await pageA.getByRole('button', { name: 'Create project' }).click();
    await expect(pageA.getByText(`Team members (1)`)).toBeVisible({ timeout: 15000 });

    await pageA.locator('#workspace-add-member').click();
    await pageA.locator('#workspace-add-member').fill(handleB);
    await pageA.getByRole('option', { name: /Bob E2E/i }).first().click();
    await pageA.getByRole('button', { name: 'Add member' }).click();
    await expect(pageA.getByText(/Team members \(2\)/)).toBeVisible({ timeout: 15000 });

    await pageA.getByPlaceholder('New task title...').fill(`Ship E2E milestone ${suffix}`);
    await pageA.getByRole('button', { name: 'Add task' }).click();
    await expect(pageA.getByText(`Ship E2E milestone ${suffix}`)).toBeVisible({ timeout: 15000 });

    // User A starts a conversation with User B on /messages via UserPicker and sends a message
    await pageA.goto('/messages');
    await expect(pageA.getByRole('heading', { name: 'Messages' })).toBeVisible();
    await pageA.locator('#msg-participants').click();
    await pageA.locator('#msg-participants').fill(handleB);
    await pageA.getByRole('option', { name: /Bob E2E/i }).first().click();
    await pageA.getByRole('button', { name: 'Create conversation' }).click();
    await pageA.getByPlaceholder('Write a message...').fill(`Hello Bob E2E ${suffix}`);
    await pageA.getByRole('button', { name: 'Send' }).click();
    await expect(pageA.getByText(`Hello Bob E2E ${suffix}`)).toBeVisible({ timeout: 15000 });

    // User B verifies /showcase and /discover load cleanly with zero 500s
    await pageB.goto('/showcase');
    await expect(pageB.getByRole('heading', { level: 1, name: /Showcase/i })).toBeVisible();
    await pageB.goto('/discover');
    await expect(pageB.getByRole('heading', { level: 1, name: 'Discover' })).toBeVisible();

    expect(serverErrors).toEqual([]);
    await ctxA.close();
    await ctxB.close();
  });
});
