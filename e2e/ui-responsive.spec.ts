import { expect, test } from '@playwright/test';

test.describe('INNOVANTA 2.0 UI-004 Floating Glass Dock, Responsive & Reduced-Motion Smoke', () => {
  test('renders floating bottom-center glass island dock without horizontal overflow on desktop and mobile', async ({
    browser,
  }) => {
    const desktopCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const desktopPage = await desktopCtx.newPage();

    await desktopPage.goto('/');
    await expect(
      desktopPage.getByRole('heading', { level: 1, name: 'Build something that matters.' }),
    ).toBeVisible();
    await expect(desktopPage.getByText('BUILD · VALIDATE · PROVE')).toBeVisible();
    const desktopLandingOverflow = await desktopPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopLandingOverflow).toBe(false);

    await desktopPage.goto('/feed');
    await expect(desktopPage.getByRole('heading', { level: 1, name: 'Ecosystem Feed' })).toBeVisible();
    await expect(desktopPage.getByRole('tab', { name: 'Ideas' })).toBeVisible();
    await expect(desktopPage.getByRole('tab', { name: 'Active Projects' })).toBeVisible();
    await expect(desktopPage.getByRole('tab', { name: 'All Activity' })).toBeVisible();
    await desktopPage.getByRole('tab', { name: 'Active Projects' }).click();
    await desktopPage.getByRole('tab', { name: 'All Activity' }).click();
    await desktopPage.getByRole('tab', { name: 'Ideas' }).click();
    const desktopFeedOverflow = await desktopPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopFeedOverflow).toBe(false);
    const desktopNav = desktopPage.getByRole('navigation', { name: 'Primary Bento navigation' });
    await expect(desktopNav).toBeVisible();
    await expect(desktopNav.getByRole('link', { name: /Validate/i })).toBeVisible();

    await desktopPage.getByRole('button', { name: 'More routes' }).click();
    await expect(desktopPage.getByRole('region', { name: 'All ecosystem routes' })).toBeVisible();
    await desktopPage.keyboard.press('Escape');
    await expect(desktopPage.getByRole('region', { name: 'All ecosystem routes' })).toBeHidden();

    await desktopPage.getByRole('button', { name: 'Open global search' }).click();
    await expect(desktopPage.getByRole('dialog', { name: 'Search INNOVANTA 2.0' })).toBeVisible();
    await desktopPage.keyboard.press('Escape');
    await expect(desktopPage.getByRole('dialog', { name: 'Search INNOVANTA 2.0' })).toBeHidden();

    await desktopPage.goto('/onboarding');
    await expect(desktopPage.getByRole('heading', { level: 1, name: /Welcome/i })).toBeVisible();
    const desktopOnboardingOverflow = await desktopPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopOnboardingOverflow).toBe(false);

    for (const [route, heading] of [
      ['/discover', 'Discover'],
      ['/validate', 'Validation Lab'],
      ['/workspace', 'Project Workspace'],
      ['/showcase', 'Product & Impact Showcase'],
      ['/profile', 'Builder Profile'],
    ] as const) {
      await desktopPage.goto(route);
      await expect(desktopPage.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      const overflow = await desktopPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }

    await desktopPage.goto('/discover');
    await expect(desktopPage.getByRole('tab', { name: 'Builders' })).toBeVisible();
    await expect(desktopPage.getByRole('tab', { name: 'Projects' })).toBeVisible();
    await expect(desktopPage.getByRole('tab', { name: 'Opportunities' })).toBeVisible();
    await desktopCtx.close();

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto('/');
    await expect(
      mobilePage.getByRole('heading', { level: 1, name: 'Build something that matters.' }),
    ).toBeVisible();
    const mobileLandingOverflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileLandingOverflow).toBe(false);

    await mobilePage.goto('/feed');
    await expect(mobilePage.getByRole('heading', { level: 1, name: 'Ecosystem Feed' })).toBeVisible();
    await expect(mobilePage.getByRole('tab', { name: 'Ideas' })).toBeVisible();
    const mobileFeedOverflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileFeedOverflow).toBe(false);

    await mobilePage.goto('/messages');
    await expect(mobilePage.getByRole('heading', { level: 1, name: 'Messages' })).toBeVisible();
    await expect(
      mobilePage.getByRole('navigation', { name: 'Floating dock navigation' }),
    ).toBeVisible();
    const mobileOverflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);

    await mobilePage.goto('/onboarding');
    await expect(mobilePage.getByRole('heading', { level: 1, name: /Welcome/i })).toBeVisible();
    const mobileOnboardingOverflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOnboardingOverflow).toBe(false);

    for (const [route, heading] of [
      ['/discover', 'Discover'],
      ['/validate', 'Validation Lab'],
      ['/workspace', 'Project Workspace'],
      ['/showcase', 'Product & Impact Showcase'],
      ['/profile', 'Builder Profile'],
    ] as const) {
      await mobilePage.goto(route);
      await expect(mobilePage.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }
    await mobileCtx.close();
  });
});
