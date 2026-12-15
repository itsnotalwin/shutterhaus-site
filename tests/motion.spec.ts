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

test('Home stays still on desktop and phone, including after wheel and keyboard input', async ({page}) => {
  await page.goto('/');
  const figure = page.locator('.hero__fig');
  for (const size of [{width:1440,height:900},{width:390,height:844}]) {
    await page.setViewportSize(size);
    await expect(page.locator('.hero__position')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveClass(/cover-locked/);
    const before = await figure.locator('img').boundingBox();
    await page.mouse.move(200,400);
    await page.mouse.wheel(0,500);
    await page.keyboard.press('End');
    expect(await figure.locator('img').boundingBox()).toEqual(before);
    expect(await figure.evaluate(el=>[el.scrollTop,el.scrollLeft,scrollY])).toEqual([0,0,0]);
  }
  await page.locator('.hero__explore').click();
  await expect(page.locator('.hero__position')).toBeVisible();
});

test('wheel steps ease towards one target and yield immediately to direct input', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/services.html');
  const figure = page.locator('.hero__fig.is-pan');
  await expect(figure).toBeVisible();
  await page.emulateMedia({reducedMotion:'no-preference'});
  const samples = await figure.evaluate(async el => {
    const next = () => new Promise(resolve=>requestAnimationFrame(resolve));
    await next(); await next();
    const wheel = () => el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:80}));
    wheel(); wheel();
    const positions = [el.scrollTop];
    for (let i=0; i<60 && el.scrollTop<160; i++) {
      await next();
      positions.push(el.scrollTop);
    }
    return positions;
  });
  expect(samples[0]).toBe(0);
  expect(new Set(samples).size).toBeGreaterThan(4);
  expect(samples).toEqual([...samples].sort((a,b)=>a-b));
  expect(samples.at(-1)).toBe(160);
  const wheel = {bubbles:true,cancelable:true,deltaY:80};
  await figure.dispatchEvent('wheel',wheel);
  const slider = page.getByRole('slider', {name:'Pan photograph'});
  await slider.evaluate((control:HTMLInputElement)=>{
    control.value='40';
    control.dispatchEvent(new Event('input'));
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await figure.evaluate(el=>el.scrollTop)).toBe(40);
  await figure.dispatchEvent('wheel',wheel);
  expect(await figure.evaluate(el=>el.scrollTop)).toBe(120);
  await page.keyboard.press('ArrowDown');
  expect(await figure.evaluate(el=>el.scrollTop)).toBe(168);
});
