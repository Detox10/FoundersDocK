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
    await expect(desktopPage.getByRole('heading', { level: 1 })).toBeVisible();
    const desktopLandingOverflow = await desktopPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopLandingOverflow).toBe(false);

    await desktopPage.goto('/feed');
    await expect(desktopPage.getByRole('heading', { level: 1, name: 'Ideas Feed' })).toBeVisible();
    const dock = desktopPage.getByRole('navigation', { name: 'Floating dock navigation' });
    await expect(dock).toBeVisible();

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
    await desktopCtx.close();

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const mobilePage = await mobileCtx.newPage();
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
    await mobileCtx.close();
  });
});
