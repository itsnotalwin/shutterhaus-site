import {test,expect} from '@playwright/test';
import {readFileSync,mkdirSync} from 'node:fs';
const routes=['home','portfolio','about','services','contact'];
for(const width of [320,390,430,768,1024,1440,1920]) {
 test(`all five pages: layout, media, semantics and SEO at ${width}`,async({page})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width,height:width<760?844:1000});
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const route of routes) {
   await page.goto(route==='home'?'/':`/${route}.html`);
   await expect(page.locator('h1')).toHaveCount(1);
   await page.evaluate(()=>document.fonts.ready);
   const portrait = page.locator('.hero__fig img');
   await expect(portrait).toHaveAttribute('loading', 'eager');
   await expect(portrait).toHaveAttribute('fetchpriority', 'high');
   await page.evaluate(async()=>{document.querySelectorAll('img').forEach(i=>i.loading='eager');await Promise.all([...document.images].filter(i=>!i.closest('.lb')).map(i=>i.decode()));});
   // Let the intentional image reveal finish before comparing pixels.
   await page.waitForTimeout(300);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${route} overflow`).toBe(true);
   await expect(portrait).toHaveCSS('object-fit', 'cover');
   await expect(page.locator('.hero h1')).toBeInViewport({ratio:1});
   await expect(page.locator('.hero__explore')).toBeInViewport({ratio:1});
   const edges = await portrait.evaluate(image => {
    const {left, top, right, bottom} = image.getBoundingClientRect();
    return [left, top, innerWidth - right, innerHeight - bottom];
   });
   expect(edges.every(edge => Math.abs(edge) <= 1), `${route} cover gaps: ${edges}`).toBe(true);
   if (route === 'home') {
    const wide = await page.evaluate(() => matchMedia('(min-width: 760px) and (min-aspect-ratio: 6/5)').matches);
    const file = wide ? '22-img-0239-home-landscape.webp' : `22-img-0239-${width<760?800:1200}w.webp`;
    await expect(portrait).toHaveJSProperty('currentSrc', new URL('gallery/' + file, page.url()).href);
    const ratio = await portrait.evaluate((img: HTMLImageElement) => img.naturalWidth/img.naturalHeight);
    expect(ratio).toBeCloseTo(wide ? 1536/1024 : 2065/2400, 2);
    const detail = await page.locator('.hero__fig').evaluate(el => getComputedStyle(el, '::after').backgroundImage);
    if (wide) expect(detail).toContain('22-img-0239.jpg');
   }
   const images=await page.locator('main img').evaluateAll(images=>(images as HTMLImageElement[])
     .filter(el=>!el.closest('[aria-hidden=true]')).map(el=>({ok:el.naturalWidth>0,alt:el.alt})));
   expect(images.every(i=>i.ok&&i.alt.length>0),`${route} media/alt`).toBe(true);
   const monochrome = await page.locator('main picture img').evaluateAll(photos => photos.every(photo =>
     getComputedStyle(photo).filter === 'grayscale(1)' && getComputedStyle(photo.closest('picture')!).filter === 'none'));
   expect(monochrome, route + ' photograph treatment').toBe(true);
   const clipped=await page.locator('h1,h2,.cta,.cform input,.cform select').evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.textContent));
   expect(clipped,`${route} clipped text`).toEqual([]);
   const canonical=route==='home'?'https://shutterhausvisuals.co.za/':`https://shutterhausvisuals.co.za/${route}.html`;
   await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',canonical);
   await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content',canonical);
   expect(await page.locator('script[type="application/ld+json"]').evaluate(el=>!!JSON.parse(el.textContent||'{}'))).toBe(true);
   await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
   if(process.env.CAPTURE_REVIEW){
    mkdirSync('shots/public',{recursive:true});
    await page.screenshot({path:`shots/public/${route}-${width}.png`,fullPage:true});
   }
  }
  expect(errors).toEqual([]);
 });
}

test.describe('high-density portrait cover', () => {
 test.use({viewport:{width:390,height:844},deviceScaleFactor:3});
 test('uses the original when the display can show its detail', async ({page}) => {
  for (const [path, file, width, height] of [
   ['/', '22-img-0239.jpg', 2065, 2400],
   ['/portfolio.html', '32-img-0404.jpg', 1600, 2400],
   ['/about.html', '14-img-0026.jpg', 1600, 2400],
   ['/services.html', '42-img-0095.jpg', 1920, 2400],
   ['/contact.html', '35-img-0482.jpg', 1920, 2400],
  ] as const) {
   await page.goto(path);
   const portrait = page.locator('.hero__fig img');
   await expect(portrait).toHaveJSProperty('currentSrc', new URL('gallery/' + file, page.url()).href);
   await expect(portrait).toHaveJSProperty('naturalWidth', width);
   await expect(portrait).toHaveJSProperty('naturalHeight', height);
  }
 });
});

test('real pinned sources, gallery order and package facts survive',async({page})=>{
 await page.goto('/');
 await expect(page.locator('.hero__fig img')).toHaveAttribute('src',/22-img-0239/);
 await expect(page.locator('main img')).toHaveCount(1);
 await expect(page.locator('footer')).toHaveCount(0);
 await page.goto('/about.html');
 await expect(page.locator('.hero__fig img')).toHaveAttribute('src',/14-img-0026/);
 await expect(page.locator('.about__fig img')).toHaveAttribute('src',/55-metal-detector/);
 await page.goto('/portfolio.html');
 await expect(page.locator('.hero__fig img')).toHaveAttribute('src',/32-img-0404/);
 await expect(page.locator('.pf-cell')).toHaveCount(30);
 await page.setViewportSize({width:1440,height:1000});await page.reload();
 const expected=JSON.parse(readFileSync('tests/fixtures/portfolio-order.json','utf8'));
 const current=await page.locator('.pf-cell img').evaluateAll(images=>images.map(el=>el.getAttribute('src')));
 expect(current).toEqual(expected);
 await page.goto('/services.html');
 expect(await page.locator('.pkg__price').allTextContents()).toEqual(['R800','R2,000','R2,500','R3,500']);
 expect(await page.locator('.pkg__quantity').allTextContents()).toEqual(['15 edited photos','20 edited photos','40 edited photos','40 edited photos']);
 expect(await page.locator('.pkg__list li').count()).toBe(11);
 await expect(page.locator('.terms li')).toHaveCount(6);
 await expect(page.locator('.addons li')).toHaveCount(5);
});

test('reduced motion, self-hosted type and signed-out admin gate',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/');
 await page.evaluate(()=>document.fonts.ready);
 expect(await page.locator('h1').evaluate(el=>getComputedStyle(el).fontFamily)).toContain('Instrument Serif');
 expect(await page.locator('.hero__fig img').evaluate(el=>getComputedStyle(el).transitionDuration)).toBe('0s');
 await expect(page.locator('link[href*="fonts.googleapis"]')).toHaveCount(0);
 await page.goto('/admin.html');
 await expect(page.locator('#app')).not.toBeEmpty();
 await expect(page.locator('#app')).toContainText(/Google|isn't connected yet/);
 await expect(page.locator('#app')).not.toContainText("isn't on the admin allowlist");
});

test('the Home action leads to Work and collection links open real Shutterhaus work', async ({page}) => {
 await page.goto('/');
 await page.getByRole('link', {name: 'Explore the series'}).click();
 await expect(page).toHaveURL(/portfolio\.html$/);
 for (const label of ['Portraits','On location','Social content','Landscapes','Families']) {
  await page.goto('/portfolio.html');
  await page.locator('.hero__explore').click();
  await page.locator('.work-tile').filter({hasText:label}).click();
  await expect(page.locator('h1')).toHaveText(label + '.');
  await expect(page.locator('.hero')).toHaveCount(0);
  const photo = page.locator('.pf-cell').first();
  await expect(photo).toBeVisible();
  await expect(photo.locator('img')).toHaveAttribute('src',/gallery/);
  await photo.click();
  await expect(page.locator('.lb')).toBeVisible();
  await expect(page.locator('.lb__img')).toHaveCSS('filter','grayscale(1)');
  await page.keyboard.press('Escape');
  await expect(photo).toBeFocused();
 }
});


test('a short phone viewport fits the homepage portrait and action', async ({page}) => {
 await page.setViewportSize({width: 320, height: 568});
 await page.goto('/');
 await page.evaluate(() => document.fonts.ready);
 const photo = (await page.locator('.hero__fig').boundingBox())!;
 const action = (await page.getByRole('link', {name: 'Explore the series'}).boundingBox())!;
 expect(photo.width).toBe(320);
 expect(action.y).toBeGreaterThan(photo.y);
 expect(action.y + action.height).toBeLessThanOrEqual(568);
 expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(568);
});

test('bookmarked collections open the on-location photographs with and without scripting', async ({page,browser}) => {
 const oldLink = '/portfolio.html?collection=studio#edit-studio';
 await page.goto(oldLink);
 await expect(page).toHaveURL(/collection=on-location#edit-on-location$/);
 await expect(page.locator('h1')).toHaveText('On location.');
 expect(await page.locator('.pf-cell').count()).toBeGreaterThan(4);
 const context = await browser.newContext({javaScriptEnabled:false,baseURL:new URL(page.url()).origin});
 try {
  const native = await context.newPage();
  await native.goto(oldLink);
  const collection = native.locator('#edit-on-location');
  await expect(collection).toBeVisible();
  expect(await collection.locator('a[href*="gallery/"]').count()).toBeGreaterThan(4);
 } finally { await context.close(); }
});

test('collection covers preserve the pictured faces on phones and wide screens', async ({page}) => {
 // Face bounds measured in the original photographs, in fractions of the frame.
 const bounds = {
  portraits: [0.28, 0.021, 0.75, 0.39],
  'on-location': [0.25, 0.20, 0.66, 0.52],
  landscapes: [0, 0, 1, 1],
  families: [0.075, 0.06, 0.93, 0.70],
  social: [0.35, 0.025, 0.64, 0.21],
 };
 for (const width of [320, 390, 768, 1440]) {
  await page.setViewportSize({width,height:900});
  for (const route of ['/portfolio.html']) {
   await page.goto(route);
   const tiles = page.locator('.work-tile');
   await tiles.locator('img').evaluateAll(images => Promise.all((images as HTMLImageElement[]).map(img => { img.loading = 'eager'; return img.decode(); })));
   const visibleFaces = await tiles.evaluateAll((elements, bounds) => elements.map(el => {
    const id = el.getAttribute('data-cover') || el.getAttribute('data-collection')!;
    const image = el.querySelector('img')!;
    const rect = image.getBoundingClientRect();
    const css = getComputedStyle(image);
    const [x, y] = css.objectPosition.split(' ').map(percent => parseFloat(percent)/100);
    const padLeft = parseFloat(css.paddingLeft), padTop = parseFloat(css.paddingTop);
    const width = rect.width - padLeft - parseFloat(css.paddingRight);
    const height = rect.height - padTop - parseFloat(css.paddingBottom);
    const scale = (css.objectFit === 'contain' ? Math.min : Math.max)(width/image.naturalWidth, height/image.naturalHeight);
    const w = image.naturalWidth*scale, h = image.naturalHeight*scale;
    const left = padLeft+(width-w)*x, top = padTop+(height-h)*y;
    const subject = image.dataset.filename === '2-20240718114526-img-0124.jpg' ? 'on-location'
     : image.dataset.filename === '5-img-0086.jpg' ? 'portraits' : id;
    const [x1, y1, x2, y2] = bounds[subject as keyof typeof bounds];
    return {id,inside: left+w*x1 >= -1 && top+h*y1 >= -1 && left+w*x2 <= rect.width+1 && top+h*y2 <= rect.height+1};
   }), bounds);
   expect(visibleFaces.filter(photo => !photo.inside), route + ' at ' + width).toEqual([]);
  }
 }
});

test('hero portraits keep hair and chin in frame and clear of text and controls', async ({page}) => {
  // Head bounds in the original photo, as fractions from the top left.
  const portraits = {
    portfolio: [.30, .20, .55, .45],
    about: [.32, .29, .57, .56],
    services: [.38, .13, .63, .42],
  };
  const sizes = [[320,568], [390,844], [430,932], [568,320], [844,390], [768,1024],
    [1024,768], [1366,768], [1440,900], [1920,1080], [2560,1080], [3440,1440]];
  for (const [route, bounds] of Object.entries(portraits)) {
    await page.goto('/' + route + '.html');
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of sizes) {
      await page.setViewportSize({width, height});
      // A resize can replace the selected srcset candidate during decode.
      // Wait for the browser to finish the change before measuring the photo.
      await page.waitForFunction(() => {
        const img = document.querySelector<HTMLImageElement>('.hero__fig img');
        return img?.complete && img.naturalWidth > 0;
      });
      const problems = await page.locator('.hero__fig img').evaluate((img: HTMLImageElement, bounds) => {
        const css = getComputedStyle(img);
        const box = img.getBoundingClientRect();
        const pad = parseFloat(css.paddingLeft);
        const w = box.width - pad - parseFloat(css.paddingRight);
        const scale = Math.max(w / img.naturalWidth, box.height / img.naturalHeight);
        const iw = img.naturalWidth * scale, ih = img.naturalHeight * scale;
        const [x, y] = css.objectPosition.split(' ').map(v => parseFloat(v) / 100);
        const ox = box.left + pad + (w - iw) * x, oy = box.top + (box.height - ih) * y;
        const left = ox + bounds[0]*iw, top = oy + bounds[1]*ih;
        const right = ox + bounds[2]*iw, bottom = oy + bounds[3]*ih;
        const errors = [];
        if (left < box.left + pad || right > box.left + pad + w || top < 0 || bottom > innerHeight)
          errors.push('cropped head');
        const overlaps = (r: DOMRect) => r.left < right && r.right > left && r.top < bottom && r.bottom > top;
        const title = document.createRange();
        title.selectNodeContents(document.querySelector('.hero h1')!);
        if ([...title.getClientRects()].some(overlaps)) errors.push('title');
        for (const el of document.querySelectorAll('.hero__explore, .site-header a, .burger')) {
          if (getComputedStyle(el).visibility === 'visible' && overlaps(el.getBoundingClientRect()))
            errors.push(el.className);
        }
        return errors;
      }, bounds);
      expect.soft(problems, route + ' at ' + width + 'x' + height).toEqual([]);
    }
  }
});
