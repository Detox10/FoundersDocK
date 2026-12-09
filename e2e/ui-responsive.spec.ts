import { expect, test } from '@playwright/test';

test.describe('FoundersDocK Collapsible Sidebar, Opt-In Orbital Hub, Command Bar, Responsive & Reduced-Motion Smoke', () => {
  test('renders collapsible desktop sidebar, opt-in orbital hub, actionable command bar, and mobile bottom nav + More drawer without overflow', async ({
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
    await expect(desktopPage.getByText('Launch → Get Tested → Build Proof')).toBeVisible();
    await expect(desktopPage.getByRole('link', { name: /Start Validating/i }).first()).toBeVisible();
    await expect(desktopPage.getByRole('link', { name: /Explore Builders/i })).toBeVisible();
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

    const sidebarNav = desktopPage.getByRole('navigation', { name: 'Primary sections' });
    await expect(sidebarNav).toBeVisible();
    for (const label of ['Validate', 'Discover', 'My Projects', 'Leaderboard', 'Profile', 'Cohorts']) {
      await expect(sidebarNav.getByRole('link', { name: label })).toBeVisible();
    }

    await desktopPage.getByRole('button', { name: 'Switch to Orbital Hub navigation' }).click();
    const hubTrigger = desktopPage.getByRole('button', { name: 'Open orbital navigation hub' });
    await expect(hubTrigger).toBeVisible();
    await hubTrigger.hover();
    const desktopNav = desktopPage.getByRole('navigation', { name: 'Orbital quick navigation' });
    await expect(desktopNav).toBeVisible();
    for (const label of ['Validate', 'Discover', 'My Projects', 'Leaderboard', 'Profile', 'Cohorts']) {
      await expect(desktopNav.getByRole('link', { name: label })).toBeVisible();
    }
    const validateOrbitalLink = desktopNav.getByRole('link', { name: 'Validate' });
    await validateOrbitalLink.hover();
    await expect(desktopPage.getByText('Get real feedback on your product')).toBeVisible();

    const searchOrbitalBtn = desktopNav.getByRole('button', { name: 'Search' });
    await expect(searchOrbitalBtn).toBeVisible();
    await searchOrbitalBtn.click();
    const commandDialog = desktopPage.getByRole('dialog', { name: 'FoundersDocK Command Bar' });
    await expect(commandDialog).toBeVisible();
    await expect(commandDialog.getByRole('option', { name: /Launch Sprint/i })).toBeVisible();
    await expect(commandDialog.getByRole('option', { name: /Leaderboard/i })).toBeVisible();
    await expect(commandDialog.getByRole('option', { name: /Cohorts/i })).toBeVisible();
    await desktopPage.keyboard.press('Escape');
    await expect(commandDialog).toBeHidden();
    await desktopPage.getByRole('button', { name: 'Return to sidebar navigation' }).click();
    await expect(sidebarNav).toBeVisible();

    await desktopPage.goto('/onboarding');
    await expect(desktopPage.getByRole('heading', { level: 1, name: /Welcome/i })).toBeVisible();
    const desktopOnboardingOverflow = await desktopPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopOnboardingOverflow).toBe(false);

    for (const [route, heading] of [
      ['/auth', 'Account & Session'],
      ['/discover', 'Discover'],
      ['/validate', 'Validation Lab'],
      ['/workspace', 'Project Workspace'],
      ['/leaderboard', 'Verified Leaderboard'],
      ['/cohorts', 'Cohorts & Batch Sprints'],
      ['/showcase', 'Product & Impact Showcase'],
      ['/profile', 'Builder Profile'],
      ['/report/00000000-0000-4000-8000-000000000000', 'Validation Report'],
    ] as const) {
      await desktopPage.goto(route);
      await expect(desktopPage.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      const overflow = await desktopPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }

    await desktopPage.goto('/validate');
    await expect(desktopPage.getByText('New here? How FoundersDocK works in 3 simple steps')).toBeVisible();
    const validateInfoBtn = desktopPage.getByRole('button', { name: 'Learn more about Validation Lab' });
    await validateInfoBtn.hover();
    await expect(desktopPage.getByRole('tooltip')).toBeVisible();
    await desktopPage.keyboard.press('Escape');

    await desktopPage.goto('/discover');
    await expect(desktopPage.getByRole('tab', { name: 'Builders' })).toBeVisible();
    await expect(desktopPage.getByRole('tab', { name: 'Projects' })).toBeVisible();
    await expect(desktopPage.getByRole('tab', { name: 'Opportunities' })).toBeVisible();
    await desktopPage.getByRole('tab', { name: 'Projects' }).click();
    await expect(desktopPage.getByRole('tablist', { name: 'Project view mode' })).toBeVisible();
    await desktopPage.getByRole('tab', { name: 'List' }).click();
    await desktopPage.getByRole('tab', { name: 'Lasso' }).click();
    // Note: when projects.length === 0 in unauthenticated/empty state, empty canvas card renders;
    // verify either the canvas region or empty canvas card renders without fallback notice
    await expect(desktopPage.getByText('Lasso needs a bigger screen')).toHaveCount(0);
    await expect(
      desktopPage
        .getByRole('region', {
          name: 'Interactive project lasso canvas. Draw a loop or press Tab and Space to select projects.',
        })
        .or(desktopPage.getByText('No public projects on canvas yet')),
    ).toBeVisible();
    await desktopPage.getByRole('tab', { name: 'Grid' }).click();
    const discoverProjectsOverflow = await desktopPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(discoverProjectsOverflow).toBe(false);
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
    const bottomNav = mobilePage.getByRole('navigation', { name: 'Mobile bottom navigation' });
    await expect(bottomNav).toBeVisible();
    for (const label of ['Validate', 'Discover', 'Workspace', 'Profile']) {
      await expect(bottomNav.getByRole('link', { name: label })).toBeVisible();
    }
    const moreBtn = bottomNav.getByRole('button', { name: 'More navigation' });
    await expect(moreBtn).toBeVisible();
    await moreBtn.click();
    const mobileMoreDialog = mobilePage.getByRole('dialog', { name: 'More navigation routes' });
    await expect(mobileMoreDialog).toBeVisible();
    for (const label of ['Feed', 'Leaderboard', 'Cohorts', 'Showcase', 'Network', 'Opportunities', 'Organizations', 'Messages', 'Notifications']) {
      await expect(mobileMoreDialog.getByRole('link', { name: label })).toBeVisible();
    }
    await expect(mobileMoreDialog.getByRole('button', { name: /Quick Search/i })).toBeVisible();
    await mobileMoreDialog.getByRole('button', { name: 'Close more menu' }).click();
    await expect(mobileMoreDialog).toBeHidden();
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
      ['/auth', 'Account & Session'],
      ['/discover', 'Discover'],
      ['/validate', 'Validation Lab'],
      ['/workspace', 'Project Workspace'],
      ['/leaderboard', 'Verified Leaderboard'],
      ['/cohorts', 'Cohorts & Batch Sprints'],
      ['/showcase', 'Product & Impact Showcase'],
      ['/profile', 'Builder Profile'],
      ['/report/00000000-0000-4000-8000-000000000000', 'Validation Report'],
    ] as const) {
      await mobilePage.goto(route);
      await expect(mobilePage.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }

    await mobilePage.goto('/discover');
    await mobilePage.getByRole('tab', { name: 'Projects' }).click();
    await mobilePage.getByRole('tab', { name: 'Lasso' }).click();
    await expect(mobilePage.getByText('Lasso needs a bigger screen')).toBeVisible();
    const mobileLassoFallbackOverflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileLassoFallbackOverflow).toBe(false);
    await mobileCtx.close();
  });
});
