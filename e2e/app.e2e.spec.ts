import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const QA_SCREENSHOT_DIR = join(process.cwd(), 'test-results', 'bento-qa');

test.describe('INNOVANTA 2.0 Full-Stack BUILD -> VALIDATE -> PROVE End-to-End Certification', () => {
  test('User A and User B complete onboarding, feed, UserPicker workspace, Validation Lab (+10/+5=15 Rep), public /u/[username], Realtime Live DM, and screenshots with zero 500s', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    mkdirSync(QA_SCREENSHOT_DIR, { recursive: true });

    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const serverErrors: string[] = [];
    const pageErrors: string[] = [];
    for (const p of [pageA, pageB]) {
      p.on('response', (res) => {
        if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
      });
      p.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });
    }

    const suffix = Date.now();
    const emailA = `e2e_a_${suffix}@innovanta.test`;
    const emailB = `e2e_b_${suffix}@innovanta.test`;
    const handleA = `alice_${suffix}`;
    const handleB = `bob_${suffix}`;

    // 1. Register User A & User B -> /onboarding -> set @username + skills
    for (const [page, email, name, handle] of [
      [pageA, emailA, 'Alice E2E', handleA],
      [pageB, emailB, 'Bob E2E', handleB],
    ] as const) {
      await page.goto('/auth');
      await page.getByRole('tab', { name: 'Create account' }).click();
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

    // 2. Upgraded Feed (/feed): open composer drawer, publish idea, check segmented tabs
    await pageA.goto('/feed');
    await expect(pageA.getByRole('heading', { level: 1, name: 'Ecosystem Feed' })).toBeVisible();
    await pageA.getByRole('button', { name: /Publish Idea/i }).first().click();
    await pageA.getByPlaceholder('Idea title').fill(`E2E Idea ${suffix}`);
    await pageA
      .getByPlaceholder('Describe the problem, solution, and target impact...')
      .fill('End-to-end verified collaborative builder workflow for INNOVANTA 2.0 v0.2.');
    await pageA.getByRole('button', { name: 'Publish idea', exact: true }).click();
    await expect(pageA.getByText(`E2E Idea ${suffix}`)).toBeVisible({ timeout: 15000 });
    await pageA.getByRole('tab', { name: 'All Activity' }).click();
    await pageA.getByRole('tab', { name: 'Ideas' }).click();

    // 3. Upgraded Workspace (/workspace): Shared project with UserPicker + Milestone + Task board, plus Founder-only project
    await pageA.goto('/workspace');
    await expect(pageA.getByRole('heading', { level: 1, name: 'Project Workspace' })).toBeVisible();
    const projectNameInput = pageA.getByPlaceholder('Project name');
    await expect(
      pageA.getByRole('button', { name: /New Project|Hide Project Form/i }),
    ).toBeVisible({ timeout: 15000 });
    if (!(await projectNameInput.isVisible().catch(() => false))) {
      await pageA.getByRole('button', { name: /New Project/i }).click();
    }
    await projectNameInput.waitFor({ state: 'visible', timeout: 15000 });
    await projectNameInput.fill(`E2E Shared WS ${suffix}`);
    await pageA.getByPlaceholder('slug-lowercase-hyphens').fill(`e2e-shared-${suffix}`);
    await pageA
      .getByPlaceholder('Project description and goals...')
      .fill('Verifying project creation, UserPicker invite, milestone bar, and task board.');
    await pageA.getByRole('button', { name: 'Create project', exact: true }).click();
    await expect(pageA.getByText('Team members (1)')).toBeVisible({ timeout: 15000 });

    await pageA.locator('#workspace-add-member').click();
    await pageA.locator('#workspace-add-member').fill(handleB);
    await pageA.getByRole('option', { name: /Bob E2E/i }).first().click();
    await pageA.getByRole('button', { name: 'Add member' }).click();
    await expect(pageA.getByText('Team members (2)')).toBeVisible({ timeout: 15000 });

    await pageA.getByPlaceholder('New milestone...').fill(`Release Milestone ${suffix}`);
    await pageA.getByRole('button', { name: 'Add milestone' }).click();
    await expect(pageA.getByText(`Release Milestone ${suffix}`, { exact: true })).toBeVisible({
      timeout: 15000,
    });
    await pageA.getByRole('button', { name: 'Mark complete' }).first().click();
    await expect(pageA.getByText('100% complete')).toBeVisible({ timeout: 15000 });

    const desktopTaskBoard = pageA.locator('.lg\\:grid.lg\\:grid-cols-4');
    await pageA.getByPlaceholder('New task title...').fill(`Ship E2E Task ${suffix}`);
    await pageA.getByRole('button', { name: 'Add task' }).click();
    await expect(
      desktopTaskBoard.getByText(`Ship E2E Task ${suffix}`, { exact: true }),
    ).toBeVisible({ timeout: 15000 });
    await desktopTaskBoard.getByRole('button', { name: 'Start' }).first().click();
    await expect(desktopTaskBoard.getByRole('button', { name: 'Review' }).first()).toBeVisible({
      timeout: 15000,
    });

    // Second workspace owned solely by User A so User B is a true independent tester
    const soloProjectName = `E2E Solo Validation ${suffix}`;
    await pageA.getByRole('button', { name: /New Project/i }).click();
    await pageA.getByPlaceholder('Project name').fill(soloProjectName);
    await pageA.getByPlaceholder('slug-lowercase-hyphens').fill(`e2e-solo-${suffix}`);
    await pageA
      .getByPlaceholder('Project description and goals...')
      .fill('Founder-only project for independent Validation Lab testing.');
    await pageA.getByRole('button', { name: 'Create project', exact: true }).click();
    await expect(pageA.getByRole('heading', { level: 2, name: soloProjectName })).toBeVisible({
      timeout: 15000,
    });

    // 4. Validation Lab & Proof-of-Impact (BUILD -> VALIDATE -> PROVE)
    const campaignTitle = `Sprint Validation ${suffix}`;
    await pageA.goto('/validate');
    await expect(pageA.getByRole('heading', { level: 1, name: 'Validation Lab' })).toBeVisible();
    await pageA.getByRole('button', { name: '+ Launch Sprint' }).click();

    const soloOption = pageA.locator('#val-project option', { hasText: soloProjectName });
    await soloOption.waitFor({ state: 'attached', timeout: 15000 });
    const soloOptionVal = await soloOption.getAttribute('value');
    expect(soloOptionVal).toBeTruthy();
    await pageA.locator('#val-project').selectOption(soloOptionVal!);

    await pageA.getByPlaceholder(/Campaign title/i).fill(campaignTitle);
    await pageA
      .getByPlaceholder(/What should testers stress-test/i)
      .fill('Validate mobile onboarding flow and submit reproducible findings.');
    await pageA.getByPlaceholder(/Task title|Mission title/i).fill(`Verify Mobile Onboarding ${suffix}`);
    await pageA
      .getByPlaceholder('Step-by-step test instructions...')
      .fill('Open the onboarding flow on a 390px viewport and verify zero overflow.');
    await pageA
      .getByPlaceholder('Expected verified outcome...')
      .fill('All controls fit cleanly with zero overlap.');
    await pageA.getByRole('button', { name: 'Publish Campaign' }).click();
    await expect(pageA.getByText('Validation campaign created and published.')).toBeVisible({
      timeout: 15000,
    });

    // User B initially has 0 Rep on /profile before verified feedback
    await pageB.goto('/profile');
    await expect(pageB.getByText('0 Rep')).toBeVisible({ timeout: 15000 });

    // User B opens /validate, inspects User A's campaign, and submits findings
    await pageB.goto('/validate');
    const campaignCardB = pageB
      .locator('.md\\:grid-cols-2 > div', { hasText: campaignTitle })
      .filter({ has: pageB.getByRole('button', { name: 'Inspect & Test' }) })
      .first();
    await expect(campaignCardB).toBeVisible({ timeout: 15000 });
    await campaignCardB.getByRole('button', { name: 'Inspect & Test' }).click();

    await pageB.getByRole('button', { name: 'Submit Findings' }).first().click();
    await pageB.getByLabel('Finding severity').selectOption('HIGH');
    await pageB
      .getByPlaceholder(/Describe exact steps/i)
      .fill('Observed tight button wrapping on first step; reproducible in Chromium.');
    await pageB.getByRole('button', { name: 'Submit Test Findings' }).click();
    await expect(pageB.getByText(/Findings submitted/i)).toBeVisible({ timeout: 15000 });
    await expect(pageB.getByText('SUBMITTED', { exact: true }).first()).toBeVisible();

    // User A marks submission HELPFUL (+10 Rep) and logs a linked Shipped Improvement
    await pageA.reload();
    const campaignCardA = pageA
      .locator('.md\\:grid-cols-2 > div', { hasText: campaignTitle })
      .filter({ has: pageA.getByRole('button', { name: 'Inspect & Test' }) })
      .first();
    await campaignCardA.getByRole('button', { name: 'Inspect & Test' }).click();
    await pageA.getByRole('button', { name: /Mark Helpful \(\+10 Rep\)/i }).click();
    await expect(pageA.getByText(/Verified helpful|HELPFUL/i).first()).toBeVisible({
      timeout: 15000,
    });

    await pageA.getByPlaceholder('Improvement title...').fill(`Shipped Button Wrap Fix ${suffix}`);
    await pageA.getByLabel('Link helpful submission').selectOption({ index: 1 });
    await pageA
      .getByPlaceholder('Describe what shipped or changed...')
      .fill('Refined mobile flex-wrap spacing and verified >=36px targets.');
    await pageA.getByRole('button', { name: 'Log Improvement' }).click();
    await expect(pageA.getByText(`Shipped Button Wrap Fix ${suffix}`).first()).toBeVisible({
      timeout: 15000,
    });

    // User B confirms Retest (+5 Rep)
    await pageB.reload();
    const campaignCardB2 = pageB
      .locator('.md\\:grid-cols-2 > div', { hasText: campaignTitle })
      .filter({ has: pageB.getByRole('button', { name: 'Inspect & Test' }) })
      .first();
    await campaignCardB2.getByRole('button', { name: 'Inspect & Test' }).click();
    await pageB.getByRole('button', { name: /Confirm Retest \(\+5 Rep\)/i }).click();
    await pageB
      .getByPlaceholder(/Verify the fix works/i)
      .fill('Retested updated mobile button alignment at 390px and 1280px.');
    await pageB.getByRole('button', { name: /Confirm Retest \(\+5 Rep\)/i }).click();
    await expect(pageB.getByText(/Retested \(\+5 Rep\)/i).first()).toBeVisible({ timeout: 15000 });

    // Verify User B (15 Rep) appears on the live Verified Testers Leaderboard on /validate
    const leaderboardHeadingB = pageB.getByRole('heading', { name: 'Verified Testers Leaderboard' });
    await expect(leaderboardHeadingB).toBeVisible({ timeout: 15000 });
    await expect(pageB.locator(`aside a[href="/u/${handleB}"]`).first()).toBeVisible({
      timeout: 15000,
    });
    await expect(pageB.locator('aside').getByText('15 Rep').first()).toBeVisible({
      timeout: 15000,
    });

    // Verify User B /profile and public /u/<handleB> show 15 Rep, Earned Milestone Badges, and zero email leak
    await pageB.goto('/profile');
    await expect(pageB.getByText('15 Rep')).toBeVisible({ timeout: 15000 });
    await expect(pageB.getByText('First Verified Impact')).toBeVisible();
    await expect(pageB.getByText('Retest Verifier')).toBeVisible();
    await expect(pageB.getByText(/\d+ \/ 4 Earned/)).toBeVisible();
    await expect(pageB.getByText('Earned', { exact: true }).first()).toBeVisible();
    await expect(pageB.getByText(soloProjectName).first()).toBeVisible();

    await pageA.goto(`/u/${handleB}`);
    await expect(pageA.getByRole('heading', { level: 1, name: 'Bob E2E' })).toBeVisible({
      timeout: 15000,
    });
    await expect(pageA.getByText('15 Rep')).toBeVisible({ timeout: 15000 });
    await expect(pageA.getByText('First Verified Impact')).toBeVisible();
    await expect(pageA.getByText('Retest Verifier')).toBeVisible();
    await expect(pageA.getByText('Earned', { exact: true }).first()).toBeVisible();
    await expect(pageA.getByText(soloProjectName).first()).toBeVisible();
    const publicProfileText = await pageA.locator('body').innerText();
    expect(publicProfileText).not.toContain(emailB);

    // 5. Realtime Messaging (/messages): verify Socket.IO status reaches Live and deliver DM
    await pageA.goto('/messages');
    await expect(pageA.getByRole('heading', { name: 'Messages' })).toBeVisible();
    await expect(pageA.getByText('Live', { exact: true }).first()).toBeVisible({ timeout: 15000 });
    await pageA.locator('#msg-participants').click();
    await pageA.locator('#msg-participants').fill(handleB);
    await pageA.getByRole('option', { name: /Bob E2E/i }).first().click();
    await pageA.getByRole('button', { name: 'Create conversation' }).click();
    await pageA.getByPlaceholder('Write a message...').fill(`Hello Bob Live ${suffix}`);
    await pageA.getByRole('button', { name: 'Send' }).click();
    await expect(pageA.getByText(`Hello Bob Live ${suffix}`).first()).toBeVisible({
      timeout: 15000,
    });

    await pageB.goto('/messages');
    await expect(pageB.getByText('Live', { exact: true }).first()).toBeVisible({ timeout: 15000 });
    await pageB.getByRole('button', { name: 'Open', exact: true }).first().click();
    await expect(pageB.getByText(`Hello Bob Live ${suffix}`).first()).toBeVisible({ timeout: 15000 });

    // 6. Verify /discover & /showcase load cleanly + capture desktop (1280x800) & mobile (390x844) QA screenshots
    await pageB.goto('/showcase');
    await expect(pageB.getByRole('heading', { level: 1, name: /Showcase/i })).toBeVisible();
    await pageB.goto('/discover');
    await expect(pageB.getByRole('heading', { level: 1, name: 'Discover' })).toBeVisible();

    const screenshotRoutes: Array<[string, string]> = [
      ['/', 'landing'],
      ['/feed', 'feed'],
      ['/discover', 'discover'],
      ['/validate', 'validate'],
      ['/workspace', 'workspace'],
      ['/profile', 'profile'],
      ['/messages', 'messages'],
    ];

    for (const [route, slug] of screenshotRoutes) {
      await pageA.setViewportSize({ width: 1280, height: 800 });
      await pageA.goto(route);
      await pageA.waitForLoadState('networkidle');
      await pageA.screenshot({
        path: join(QA_SCREENSHOT_DIR, `${slug}-desktop-1280x800.png`),
        fullPage: false,
      });

      await pageA.setViewportSize({ width: 390, height: 844 });
      await pageA.waitForTimeout(150);
      await pageA.screenshot({
        path: join(QA_SCREENSHOT_DIR, `${slug}-mobile-390x844.png`),
        fullPage: false,
      });
    }

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    await ctxA.close();
    await ctxB.close();
  });
});
