import { test, expect, type Page } from '@playwright/test';

async function followCover(page: Page, hash: string) {
  const action = page.locator('.hero__explore');
  await expect(action).toHaveAttribute('href', new RegExp(hash + '$'));
  await action.click();
  await expect(page).toHaveURL(url => url.hash === hash);
  const section = page.locator(hash);
  await expect(section).toBeInViewport();
  await expect.poll(() => section.evaluate(el => {
    const header = document.querySelector('.site-header')!.getBoundingClientRect();
    return el.getBoundingClientRect().top - header.bottom;
  }), {message: hash + ' clears the navigation'}).toBeGreaterThanOrEqual(-1);
}

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'Desktop' : 'Without JavaScript', () => {
    test.use({javaScriptEnabled, viewport:{width:1440, height:900}});
    test('each cover opens its section below the navigation', async ({page}) => {
      const header = page.locator('.site-header');
      for (const [route, hash] of Object.entries({
        portfolio:'#collections', services:'#packages', about:'#story', contact:'#enquiry',
      })) {
        await page.goto('/' + route + '.html');
        await expect(header).not.toHaveClass(/\bis-solid\b/);
        await followCover(page, hash);
        if (javaScriptEnabled) {
          await expect(header).toHaveClass(/\bis-solid\b/);
          await expect(header).toBeInViewport({ratio:1});
        }
      }
    });
  });
}

test('the booking shortcut leads straight to the form while Contact opens its cover', async ({page}) => {
  await page.goto('/');
  await page.locator('.header-book').click();
  await expect(page).toHaveURL(/contact\.html#enquiry$/);
  await expect(page.getByLabel('Name', {exact:true})).toBeInViewport({ratio:1});
  await page.locator('.site-nav').getByRole('link', {name:'Contact'}).click();
  await expect(page).toHaveURL(/contact\.html$/);
  await expect(page.locator('.hero__explore')).toBeInViewport({ratio:1});
});

for (const width of [320, 390, 768, 1000]) {
  test(`drawer traps focus, closes with Escape and scrim, releases desktop at ${width}`, async ({ page }) => {
    await page.setViewportSize({width, height:844});
    await page.goto('/contact.html');
    const button = page.locator('.burger');
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('.site-nav a').first()).toBeFocused();
    await expect(page.locator('main')).toHaveJSProperty('inert',true);
    await page.locator('.site-nav a').last().focus();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.site-nav a').last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await expect(page.locator('main')).toHaveJSProperty('inert',false);
    await button.click();
    await page.locator('.site-nav').click({position:{x:5,y:650}});
    await expect(button).toHaveAttribute('aria-expanded','false');
    await button.click();
    await page.setViewportSize({width:1440,height:1000});
    await expect(page.locator('main')).toHaveJSProperty('inert',false);
    await expect(page.locator('.site-nav')).toHaveJSProperty('inert',false);
    await expect(page.locator('html')).not.toHaveClass(/nav-locked/);
  });
}

for (const path of ['/portfolio.html']) {
  test(`keyboard lightbox opens, steps, traps focus and restores opener on ${path}`, async ({page}) => {
    await page.goto(path);
    const cell=page.locator('.pf-cell').first();
    await cell.focus();
    await page.keyboard.press('Enter');
    const dialog=page.getByRole('dialog', {name:'Photo viewer'});
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('button',{name:'Close',exact:true})).toBeFocused();
    const image=dialog.locator('.lb__img');
    const source=await image.getAttribute('src');
    await page.keyboard.press('ArrowRight');
    await expect(image).not.toHaveAttribute('src',source!);
    await page.keyboard.press('ArrowLeft');
    await expect(image).toHaveAttribute('src',source!);
    await expect(page.getByRole('button',{name:'Zoom in',exact:true})).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button',{name:'Zoom in',exact:true})).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button',{name:'Close',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(cell).toBeFocused();
    await expect(page.locator('.shell')).toHaveJSProperty('inert',false);
  });
}

test('package selection, draft recovery and rotation retain an enquiry', async ({page}) => {
  await page.goto('/services.html');
  const social=page.locator('.pkg').filter({has:page.getByRole('heading',{name:'Social',exact:true})});
  await expect(social.locator('.pkg__price')).toHaveText('R3,500');
  await social.getByRole('link',{name:'Enquire about Social'}).click();
  await expect(page).toHaveURL(/contact\.html\?package=Social#enquiry$/);
  await expect(page.locator('#cform-kind')).toHaveValue('Social');
  await expect(page.locator('#cform-kind')).toBeInViewport({ratio:1});
  await page.getByLabel('Name',{exact:true}).fill('Review visitor');
  await page.getByLabel('Email',{exact:true}).fill('review@example.com');
  await page.getByLabel('Message',{exact:true}).fill('Please help me plan a portrait session.');
  await page.locator('#cform-kind').selectOption('Signature');
  await page.reload();
  await expect(page.locator('#cform-kind')).toHaveValue('Signature');
  await expect(page.getByLabel('Name',{exact:true})).toHaveValue('Review visitor');
  await expect(page.getByLabel('Message',{exact:true})).toHaveValue('Please help me plan a portrait session.');
  for(const viewport of [{width:390,height:844},{width:844,height:390},{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    await page.evaluate(()=>dispatchEvent(new Event('orientationchange')));
    await expect(page.getByLabel('Message',{exact:true})).toHaveValue('Please help me plan a portrait session.');
  }
});

test('validation and honeypot block sends; failure retains draft; retry sends once', async ({page}) => {
  let sends=0;
  let succeed=false;
  await page.route('https://formspree.io/**',async route=>{
    sends++;
    await new Promise(resolve=>setTimeout(resolve,300));
    await route.fulfill({status:succeed?200:500,contentType:'application/json',body:succeed?'{"ok":true}':'{"error":"test failure"}'});
  });
  await page.goto('/contact.html');
  await page.getByRole('button',{name:'Send message'}).click();
  await expect(page.getByLabel('Name',{exact:true})).toBeFocused();
  expect(sends).toBe(0);
  await page.getByLabel('Name',{exact:true}).fill('Test visitor');
  await page.getByLabel('Email',{exact:true}).fill('bad-address');
  await page.getByLabel('Message',{exact:true}).fill('A local test, never delivered.');
  await page.getByRole('button',{name:'Send message'}).click();
  await expect(page.getByLabel('Email',{exact:true})).toHaveAttribute('aria-invalid','true');
  expect(sends).toBe(0);
  await page.getByLabel('Email',{exact:true}).fill('review@example.com');
  await page.locator('[name=_website]').evaluate((el:HTMLInputElement)=>el.value='spam');
  await page.getByRole('button',{name:'Send message'}).click();
  expect(sends).toBe(0);
  await page.locator('[name=_website]').evaluate((el:HTMLInputElement)=>el.value='');
  // The live anti-spam flow resets a rejected bot submission.
  await page.getByLabel('Name',{exact:true}).fill('Test visitor');
  await page.getByLabel('Email',{exact:true}).fill('review@example.com');
  await page.getByLabel('Message',{exact:true}).fill('A local test, never delivered.');
  await page.getByRole('button',{name:'Send message'}).click();
  await expect(page.locator('#cform-note')).toContainText("That didn't send");
  await expect(page.getByLabel('Message',{exact:true})).toHaveValue('A local test, never delivered.');
  await expect(page.locator('#cform-note')).toBeFocused();
  await page.keyboard.press('Tab');
  const fallback = page.getByRole('link',{name:'email this enquiry'});
  await expect(fallback).toBeFocused();
  await page.getByLabel('Message',{exact:true}).fill('Morning light & portraits?');
  const email = new URL((await fallback.getAttribute('href'))!);
  expect(email.searchParams.get('body')).toContain('Morning light & portraits?');
  expect(email.searchParams.get('body')).toContain('Test visitor (review@example.com)');
  expect(email.searchParams.get('subject')).toBe('Photography enquiry');
  succeed=true;
  await page.locator('form').evaluate((form:HTMLFormElement)=>{form.requestSubmit();form.requestSubmit();});
  await expect(page.locator('#cform-note')).toContainText('Thanks, got it');
  expect(sends).toBe(2);
  await expect(page.getByLabel('Message',{exact:true})).toHaveValue('');
  expect(await page.evaluate(()=>sessionStorage.getItem('shutterhaus-enquiry-draft-v1'))).toBeNull();
});

test('drawer navigation and legacy links reach real pages',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.getByRole('button',{name:'Open menu'}).click();
 await page.getByRole('navigation',{name:'Primary'}).getByRole('link',{name:'Sessions'}).click();
 await expect(page).toHaveURL(/services.html$/);
 await expect(page.locator('.pkg')).toHaveCount(4);
 for(const route of ['/#/photo','/index.html#/portfolio']) {
  await page.goto(route);await expect(page.locator('.pf-cell')).toHaveCount(30);
 }
});


test('skip link focuses content without changing the homepage',async({page})=>{
 await page.goto('/');
 await page.keyboard.press('Tab');
 await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(page.locator('main')).toBeFocused();
 await expect(page.locator('.hero')).toBeVisible();
});

for(const route of ['/#/contact','/#/portfolio']) {
 test(`skip link preserves legacy route ${route}`,async({page})=>{
  await page.goto(route);
  const title=await page.locator('h1').textContent();
  await page.keyboard.press('Tab');await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await expect(page.locator('h1')).toHaveText(title!);
  expect(new URL(page.url()).hash).toBe(route.slice(1));
  await followCover(page, route === '/#/contact' ? '#enquiry' : '#collections');
  await expect(page.locator('h1')).toHaveText(title!);
 });
}

test('fresh session links win over old drafts, including a second visit to the same package', async ({page}) => {
  await page.goto('/contact.html');
  const kind = page.getByRole('combobox', {name:'Session'});
  await expect(kind).toHaveValue('Not sure yet');
  await page.getByLabel('Name', {exact:true}).fill('Returning visitor');
  await page.getByLabel('Message').fill('Can we shoot on Saturday?');
  await kind.selectOption('Essential');
  for (let visit = 0; visit < 2; visit++) {
    await page.goto('/services.html');
    await page.getByRole('link', {name:'Enquire about Signature'}).click();
    await expect(kind).toHaveValue('Signature');
    await expect(page.getByLabel('Message')).toHaveValue('Can we shoot on Saturday?');
    await kind.selectOption('Social');
    await page.reload();
    await expect(kind).toHaveValue('Social');
  }
  await page.goto('/contact.html?package=Retired');
  await expect(kind).toHaveValue('Social');
  await expect(page.getByLabel('Name',{exact:true})).toHaveValue('Returning visitor');
});

test('a failed photo can be skipped and retried from the keyboard', async ({page}) => {
  await page.goto('/portfolio.html');
  const opener = page.locator('.pf-cell').first();
  const original = (await opener.locator('img').getAttribute('data-full'))!;
  let blocked = true;
  await page.route(new URL(original, page.url()).href, route => blocked ? route.abort() : route.continue());
  await opener.click();
  const dialog = page.getByRole('dialog',{name:'Photo viewer'});
  const retry = dialog.getByRole('button',{name:'Retry photograph'});
  await expect(dialog.getByRole('status')).toContainText('couldn’t load');
  await expect(retry).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Zoom in'})).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('button',{name:'Zoom in'})).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(retry).toBeVisible();
  blocked = false;
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button',{name:'Zoom in'})).toBeVisible();
  await expect(retry).toBeHidden();
  await expect(dialog.locator('.lb__cap')).toHaveText('01 / 30');
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

test('phone visitors can compare prices, enquire, reach direct contact and find every collection', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/services.html');
  await followCover(page, '#packages');
  for (const tier of ['Starter','Essential','Signature','Social']) {
    const choice = page.getByRole('radio', {name:new RegExp(tier + '.*R')});
    await choice.check();
    const selected = page.locator('.pkg:visible');
    await expect(selected.locator('.pkg__spec')).toBeInViewport({ratio:1});
    await expect(selected.getByRole('link',{name:'Enquire about ' + tier})).toBeInViewport({ratio:1});
  }
  await page.goto('/contact.html');
  await followCover(page, '#enquiry');
  for (const name of ['alwin@shutterhausvisuals.co.za','WhatsApp']) {
    await expect(page.locator('.contact__channels').getByRole('link',{name})).toBeInViewport({ratio:1});
  }
  await page.goto('/portfolio.html');
  await followCover(page, '#collections');
  await expect(page.getByRole('link', {name:'Families',exact:true})).toBeInViewport({ratio:1});
  const more = page.locator('summary').filter({hasText:'Show 20 more photographs'});
  await more.click();
  await expect(more).toHaveAccessibleName('Show fewer photographs');
  await more.click();
  await expect(more).toHaveAccessibleName('Show 20 more photographs');
});

test('phone viewer uses a sharp preview and loads the original for zoom', async ({browser, baseURL}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: {width:390, height:844},
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('/portfolio.html');
    const frame = page.locator('.pf-cell').first();
    const original = (await frame.locator('img').getAttribute('data-full'))!;
    await frame.tap();
    const viewer = page.getByRole('dialog', {name:'Photo viewer'});
    const image = viewer.locator('.lb__img');
    const zoom = viewer.getByRole('button', {name:'Zoom in'});
    await expect(zoom).toBeVisible();
    await expect(image).toHaveAttribute('src', /-\d+w\.webp$/);
    await zoom.tap();
    await expect(image).toHaveJSProperty('src', new URL(original, page.url()).href);
    await expect(image).toHaveJSProperty('naturalHeight', 2400);
    const thumbnails = viewer.getByRole('group', {name:'Nearby photographs'});
    await expect(thumbnails.getByRole('button')).toHaveCount(5);
    const third = thumbnails.getByRole('button', {name:/View photograph 3:/});
    await third.tap();
    await expect(third).toHaveAttribute('aria-current','true');
    await expect(viewer.locator('.lb__cap')).toHaveText('03 / 10');
    await expect(zoom).toBeVisible();
    await viewer.getByRole('button', {name:'Close',exact:true}).tap();
    await expect(frame).toBeFocused();
  } finally { await context.close(); }
});

test('the first keyboard activation closes the viewer after a touch swipe', async ({browser, baseURL, browserName}) => {
  test.skip(browserName !== 'chromium', 'Synthetic touch gestures use Chromium DevTools');
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('/portfolio.html');
    const frame = page.locator('.pf-cell').first();
    await frame.tap();
    const dialog = page.getByRole('dialog', { name: 'Photo viewer' });
    await expect(dialog.locator('.lb__img')).toBeVisible();
    const viewport = (await dialog.locator('.lb__viewport').boundingBox())!;
    const x = viewport.x + viewport.width * .8;
    const y = viewport.y + viewport.height * .5;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x - viewport.width * .6 * step / 8, y }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(dialog.locator('.lb__cap')).toHaveText('02 / 10');
    const close = dialog.getByRole('button', { name: 'Close', exact: true });
    await close.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(frame).toBeFocused();
  } finally {
    await context.close();
  }
});

test('the Work wall opens the full photograph without JavaScript', async ({browser, baseURL}) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('/portfolio.html');
    const frame = page.locator('.pf-cell').first();
    const original = (await frame.locator('img').getAttribute('data-full'))!;
    const photoURL = new URL(original, page.url()).href;
    await frame.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(photoURL);
  } finally {
    await context.close();
  }
});

test('the photograph stops at both edges and the section waits for its action', async ({page}) => {
  test.setTimeout(60000);
  await page.setViewportSize({width:1440,height:900});
  for (const [route, hash] of Object.entries({
    index:'', portfolio:'#collections', about:'#story', services:'#packages', contact:'#enquiry',
  })) {
    await page.goto('/' + route + '.html');
    const photo = page.locator('.hero__fig');
    const button = page.locator('.hero__explore');
    await expect(page.locator('html')).toHaveClass(/cover-locked/);
    await page.evaluate(() => document.fonts.ready);
    const initial = await button.boundingBox();
    const position = () => photo.evaluate(el => el.scrollTop);
    const max = await photo.evaluate(el => el.scrollHeight - el.clientHeight);
    expect(max).toBeGreaterThan(0);
    if (route === 'portfolio') expect(await position()).toBe(0);
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 3000);
    await expect.poll(position).toBe(max);
    await page.mouse.wheel(0, 3000);
    await page.keyboard.press('Home');
    await expect.poll(position).toBe(0);
    await page.keyboard.press('End');
    await expect.poll(position).toBe(max);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await button.boundingBox()).toEqual(initial);
    if (hash) {
      await followCover(page,hash);
      await expect(page.locator('html')).not.toHaveClass(/cover-locked/);
      await page.goBack();
      await expect(page.locator('html')).toHaveClass(/cover-locked/);
      await expect(button).toBeInViewport({ratio:1});
    }
  }
});

test('Work can be panned horizontally on narrow screens and fits exactly at 3:2', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/portfolio.html');
  const photo = page.locator('.hero__fig');
  const pan = page.getByRole('slider', {name:'Pan photograph'});
  await expect(pan).toHaveAttribute('aria-orientation','horizontal');
  const max = await photo.evaluate(el => el.scrollWidth - el.clientWidth);
  const left = () => photo.evaluate(el => el.scrollLeft);
  expect(await left()).toBeGreaterThan(0);
  await page.mouse.move(200,300);
  await page.mouse.wheel(0,1500);
  await expect.poll(left).toBe(max);
  await page.mouse.down();
  await page.mouse.move(300,300,{steps:4});
  await page.mouse.up();
  await expect.poll(left).toBe(max-100);
  await pan.focus();
  await page.keyboard.press('Home');
  await expect.poll(left).toBe(0);
  await page.setViewportSize({width:1350,height:900});
  await expect(pan).toBeHidden();
  await expect(page.locator('html')).toHaveClass(/cover-locked/);
  await followCover(page,'#collections');
});

test('rotating Work preserves the focused collection while the grid changes', async ({page}) => {
  await page.setViewportSize({width:844, height:390});
  await page.goto('/portfolio.html');
  await followCover(page, '#collections');
  const tile = page.locator('.work-tile').first();
  await tile.focus();
  const image = await tile.locator('img').elementHandle();
  for (const size of [{width:393,height:852}, {width:844,height:390}]) {
    await page.setViewportSize(size);
    await expect(page.locator('.pf-more')).toHaveCount(size.width <= 760 ? 1 : 0);
    await expect(tile).toBeFocused();
    expect(await image.evaluate(img => img.isConnected)).toBe(true);
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/collection=portraits/);
});
