import {expect, test} from '@playwright/test';

test('Home renders the same static portrait and Work action with or without motion or scripting', async ({page, browser}) => {
  for (const preference of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({reducedMotion: preference});
    await page.goto('/');
    const hero = page.locator('.hero');
    await expect(hero.locator('img')).toHaveAttribute('src', "heroes/img-0239.jpg");
    await expect(hero.getByRole('link', {name:'Explore the series'})).toBeVisible();
    expect(await hero.evaluate(el => el.getAnimations({subtree:true}).length)).toBe(0);
  }

  const native = await browser.newContext({javaScriptEnabled:false,baseURL:new URL(page.url()).origin});
  try {
    const staticPage = await native.newPage();
    await staticPage.goto('/');
    await expect(staticPage.locator('.hero__fig img')).toBeVisible();
    await staticPage.getByRole('link', {name:'Explore the series'}).click();
    await expect(staticPage).toHaveURL(/portfolio\.html$/);
  } finally { await native.close(); }
});
