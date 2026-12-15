import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const viewports = [
  {width:320,height:568}, {width:320,height:740}, {width:375,height:812}, {width:393,height:852},
  {width:430,height:932}, {width:768,height:1024}, {width:1024,height:768},
  {width:1440,height:1000}, {width:844,height:390},
];
const baseline = process.env.SAFARI_CAPTURE_BASELINE === '1';
const routes = ['home','portfolio','about','services','contact'];

for (const viewport of viewports) {
  test.describe(`${viewport.width}px × ${viewport.height}px`, () => {
    test.use({viewport, isMobile:viewport.width<1024, hasTouch:viewport.width<1024, deviceScaleFactor:3});
    test('photos stay inside their frames through lazy loading, scrolling and resizing', async ({page}, testInfo) => {
      test.setTimeout(120000);
      const folder = `shots/safari-layout/${baseline?'before':'after'}/${testInfo.project.name}`;
      mkdirSync(folder,{recursive:true});
      const measurements:unknown[] = [];
      const errors:string[] = [];
      const galleryRequests = new Set<string>();
      if (process.env.BROWSER_TEST_URL && testInfo.project.name === 'webkit') {
        page.on('request', request => {
          const url = new URL(request.url());
          if (request.method() === 'GET' && url.protocol === 'https:' && url.hostname.endsWith('.supabase.co')
              && ['/rest/v1/photos', '/rest/v1/composition'].includes(url.pathname)) galleryRequests.add(url.href);
        });
      }
      page.on('pageerror', error => errors.push(error.message));
      const save = () => writeFileSync(`${folder}/measurements-${viewport.width}x${viewport.height}.json`,JSON.stringify({viewport,engine:testInfo.project.name,baseline,measurements,errors},null,2));
      const screenshot = async (label:string, fullPage=false) => page.screenshot({path:`${folder}/${label}-${viewport.width}x${viewport.height}.jpg`,type:'jpeg',quality:85,scale:'css',fullPage,animations:'disabled'});
      const frames = async (label:string, selector:string, fill:boolean) => {
        const violations = await page.locator(selector).evaluateAll((elements, fill) => elements.flatMap(frame => {
          if (!frame.getClientRects().length || frame.closest('[hidden]')) return [];
          const outer = frame.getBoundingClientRect();
          return [...frame.querySelectorAll('picture,img,.cell')].flatMap(child => {
            const r = child.getBoundingClientRect();
            const sky = child.closest('picture') && getComputedStyle(child.closest('picture')!, '::before');
            const extra = sky && sky.backgroundImage !== 'none' ? parseFloat(sky.height) : 0;
            const covers = r.left <= outer.left + 1 && r.top - extra <= outer.top + 1 &&
              r.right >= outer.right - 1 && r.bottom >= outer.bottom - 1;
            const inside = r.left>=outer.left-1 && r.top>=outer.top-1 && r.right<=outer.right+1 && r.bottom<=outer.bottom+1;
            const fills = Math.abs(r.width-outer.width)<=1 && Math.abs(r.height-outer.height)<=1 && Math.abs(r.x-outer.x)<=1 && Math.abs(r.y-outer.y)<=1;
            const valid = frame.classList.contains('is-pan') ? covers : inside && (!fill || fills);
            return valid ? [] : [{frame:frame.className,child:child.tagName,outer:{x:outer.x,y:outer.y,w:outer.width,h:outer.height},inner:{x:r.x,y:r.y,w:r.width,h:r.height},inside,fills}];
          });
        }), fill);
        measurements.push({label,violations});
        save();
        if (!baseline) expect(violations,label).toEqual([]);
      };
      for (const route of routes) {
        await page.goto(route==='home'?'/':`/${route}.html`);
        await page.evaluate(()=>document.fonts.ready);
        await expect(page.locator('h1')).toBeVisible();
        if (!baseline || route==='home') {
          const photograph = page.locator('.hero__fig img');
          await photograph.evaluate((image:HTMLImageElement) => image.decode());
          for (const size of [viewport, {width:viewport.width,height:Math.max(320, viewport.height-180)}, {width:viewport.height,height:viewport.width}, viewport]) {
            await page.setViewportSize(size);
            await expect(page.locator('.hero__explore')).toBeInViewport({ratio:1});
            await frames(`${route} cover at ${size.width}×${size.height}`,'.hero__fig',true);
          }
        }
        if (route==='services') {
          for (const tier of ['Starter','Essential','Signature','Social']) {
            if (viewport.width <= 760) await page.locator(`[name="package-view"][value="${tier}"]`).check();
            const card=page.locator(`.pkg[data-package="${tier}"]`);
            await card.scrollIntoViewIfNeeded();
            await card.locator('img').evaluate((image:HTMLImageElement)=>image.decode());
            await frames(`Services ${tier}`,'.pkg:not([hidden]) .pkg__fig',true);
          }
        }
        for (const image of await page.locator('.work-tile__photo img,.about__fig img').all()) {
          await image.scrollIntoViewIfNeeded();
          await image.evaluate((image:HTMLImageElement)=>image.decode());
        }
        await frames(`${route} intro`,'.work-tile__photo,.about__fig',false);
        if (!baseline && route === 'portfolio') {
          const frameErrors = await page.locator('.work-tile').evaluateAll(tiles => tiles.map(tile => {
            const {width, height} = tile.querySelector(".work-tile__photo")!.getBoundingClientRect();
            const img = tile.querySelector("img")!;
            // Responsive image intrinsic dimensions are rounded to whole CSS pixels.
            const ratio = width / height;
            return tile.hasAttribute("data-full-frame")
              ? Math.abs(img.naturalHeight - img.naturalWidth / ratio)
              : Math.abs(height - width * 5 / 4);
          }));
          expect(frameErrors.length).toBeGreaterThan(0);
          for (const error of frameErrors) expect(error, `${route} Selected Work frame in pixels`).toBeLessThanOrEqual(1.1);
        }
        if (route==='portfolio') {
          for (const index of [0,4,9]) {
            const cell=page.locator('.pf-cell').nth(index);
            await cell.scrollIntoViewIfNeeded();
            await cell.locator('img').evaluate((image:HTMLImageElement)=>image.decode());
          }
          await frames('Portfolio full-frame images','.pf-cell',false);
        }
        await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
        await screenshot(`${route}-footer`);
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
        const photos=await page.locator('main img').evaluateAll(images=>images.map(image=>({src:image.getAttribute('src'),filename:(image as HTMLImageElement).dataset.filename,loaded:(image as HTMLImageElement).naturalWidth>0})));
        measurements.push({route,overflow,photos});
        if(!baseline) expect(overflow,`${route} horizontal overflow`).toBe(false);
        await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
        await screenshot(route,true);
        if (route==='contact') {
          const burger=page.locator('.burger');
          if(await burger.isVisible()) {
            await burger.click();
            await expect(burger).toHaveAttribute('aria-expanded','true');
            const covered=await page.locator('.site-nav a').evaluateAll(links=>links.filter(link=>{
              const r=link.getBoundingClientRect(), hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
              return r.top<0 || r.bottom>innerHeight+1 || !(hit===link || link.contains(hit));
            }).map(link=>link.textContent));
            measurements.push({label:'menu hit targets',covered});
            if(!baseline) expect(covered).toEqual([]);
            await screenshot('menu');
            await burger.click();
          }
          await page.getByLabel('Name',{exact:true}).fill('Layout review');
          await expect(page.getByLabel('Name',{exact:true})).toHaveValue('Layout review');
          await page.getByLabel('Name',{exact:true}).blur();
        }
      }
      // WebKit also reports a paused provider's CORS diagnostic as a pageerror.
      // Confirm that exact service failure independently, then verify every
      // bundled photograph on the real page. Other errors still fail the test.
      const confirmedOutages = new Map<string, string>();
      for (const url of galleryRequests) {
        const message = url.slice('https://'.length) + ' due to access control checks.';
        if (!errors.some(error => error.includes(message))) continue;
        let providerStatus: string;
        try {
          const response = await page.request.get(url, {timeout: 15000});
          if (response.status() !== 503) continue;
          providerStatus = 'HTTP 503';
        } catch (error) {
          if (!(error instanceof Error && /getaddrinfo ENOTFOUND/.test(error.message))) throw error;
          providerStatus = 'DNS unavailable';
        }
        confirmedOutages.set(message, providerStatus);
      }
      if (confirmedOutages.size) {
        const gallery = await page.context().newPage();
        try {
          await gallery.goto('/portfolio.html');
          const images = gallery.locator('.pf-cell img');
          await expect(images).toHaveCount(30);
          const originalsLoaded = await images.evaluateAll(async elements => {
            const photos = elements as HTMLImageElement[];
            await Promise.all(photos.map(img => { img.loading = 'eager'; return img.decode(); }));
            return photos.every(img => img.naturalWidth > 0 && new URL(img.currentSrc).origin === location.origin);
          });
          expect(originalsLoaded, 'All bundled gallery frames decode during a provider outage').toBe(true);
          measurements.push({providerFailures: Object.fromEntries(confirmedOutages), bundledGallery: await images.count()});
          const statuses = [...new Set(confirmedOutages.values())].join(', ');
          console.warn(`::warning::Photo service ${statuses}. All 30 bundled gallery photographs loaded on the live site.`);
        } finally {
          await gallery.close();
        }
      }
      save();
      if(!baseline) expect(errors.filter(error => ![...confirmedOutages.keys()].some(message => error.includes(message)))).toEqual([]);
    });
  });
}

// Native browser toolbars are outside Playwright's page surface. Exercise the
// CSS insets they expose, including the landscape notch and home indicator.
test('393px and 844px safe areas keep menu controls whole and page backgrounds continuous', async ({page}, testInfo) => {
  test.skip(baseline, 'Previous CSS is captured without current safe-area assertions');
  test.setTimeout(120000);
  const folder=`shots/safari-layout/after/${testInfo.project.name}`;
  mkdirSync(folder,{recursive:true});
  const results:unknown[]=[];
  for(const viewport of [{width:393,height:852},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    for(const route of routes) {
      await page.goto(route==='home'?'/':`/${route}.html`);
      await page.evaluate(async portrait=>{
        const insets={'--sat':portrait?'59px':'0px','--sab':'34px','--sal':portrait?'0px':'44px','--sar':portrait?'0px':'44px'};
        for(const [name,value] of Object.entries(insets))document.documentElement.style.setProperty(name,value);
        await document.fonts.ready;
      },viewport.width<760);
      const unsafe = await page.locator('.hero h1, .hero__explore').evaluateAll(controls => {
        const css = getComputedStyle(document.documentElement);
        const inset = (name:string) => parseFloat(css.getPropertyValue(name));
        const header = document.querySelector('.site-header')!.getBoundingClientRect();
        return controls.filter(control => {
          const rect = control.getBoundingClientRect();
          return rect.top < header.bottom || rect.bottom > innerHeight - inset('--sab') ||
            rect.left < inset('--sal') || rect.right > innerWidth - inset('--sar');
        }).map(control => control.textContent);
      });
      expect(unsafe, `${route} cover text and action stay inside the safe area`).toEqual([]);
      await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      const geometry=await page.evaluate(()=>({
        rootBottom:getComputedStyle(document.documentElement).paddingBottom,
        bodyBottom:getComputedStyle(document.body).paddingBottom,
        bottomGap:document.documentElement.scrollHeight-(document.querySelector('.shell')!.getBoundingClientRect().bottom+scrollY),
        overflow:document.documentElement.scrollWidth>innerWidth+1,
      }));
      expect(geometry.rootBottom).toBe('0px');expect(geometry.bodyBottom).toBe('0px');
      expect(Math.abs(geometry.bottomGap)).toBeLessThanOrEqual(1);expect(geometry.overflow).toBe(false);
      await page.screenshot({path:`${folder}/safe-footer-${route}-${viewport.width}.jpg`,type:'jpeg',quality:85,scale:'css'});
      const button=page.locator('.burger');await button.click();
      await expect(button).toHaveAttribute('aria-expanded','true');
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content','#252525');
      // Wait for the line rotation before measuring the final close glyph.
      await page.waitForTimeout(220);
      const menu=await page.evaluate(()=>{
        const nav=document.querySelector('.site-nav')!,button=document.querySelector('.burger')!;
        const outer=button.getBoundingClientRect(),r=nav.getBoundingClientRect();
        const lines=[...button.querySelectorAll('.burger__bars i')].map(line=>{const b=line.getBoundingClientRect();return{opacity:getComputedStyle(line).opacity,x:b.x+b.width/2,y:b.y+b.height/2,inside:b.left>=outer.left&&b.right<=outer.right&&b.top>=outer.top&&b.bottom<=outer.bottom};});
        return {bottom:r.bottom,height:innerHeight,controlVisible:outer.top>=0&&outer.bottom<=innerHeight&&outer.left>=0&&outer.right<=innerWidth,art:getComputedStyle(nav,'::after').content,background:getComputedStyle(document.documentElement).backgroundColor,lines};
      });
      expect(Math.abs(menu.bottom-menu.height)).toBeLessThanOrEqual(1);
      expect(menu.art).toBe('none');expect(menu.background).toBe('rgb(37, 37, 37)');
      expect(menu.controlVisible,`${route} close button stays in the viewport after scrolling`).toBe(true);
      expect(menu.lines.every(l=>l.inside)).toBe(true);
      expect(menu.lines).toHaveLength(3);
      expect(menu.lines[1].opacity).toBe('0');
      expect(Math.abs(menu.lines[0].x-menu.lines[2].x)).toBeLessThan(0.5);
      expect(Math.abs(menu.lines[0].y-menu.lines[2].y)).toBeLessThan(0.5);
      await page.screenshot({path:`${folder}/safe-menu-${route}-${viewport.width}.jpg`,type:'jpeg',quality:85,scale:'css'});
      await button.click();await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content','#f6f6f6');
      if (route === 'portfolio') {
        await page.locator('.pf-cell').first().click();
        const viewer = page.getByRole('dialog', {name:'Photo viewer'});
        const zoom = viewer.getByRole('button', {name:'Zoom in'});
        await expect(zoom).toBeVisible();
        const bounds = await viewer.evaluate(dialog => ({
          close: dialog.querySelector('.lb__x')!.getBoundingClientRect().top,
          previous: dialog.querySelector('.lb__nav--p')!.getBoundingClientRect().top,
          nextBottom: dialog.querySelector('.lb__nav--n')!.getBoundingClientRect().bottom,
          photoBottom: dialog.querySelector('.lb__img')!.getBoundingClientRect().bottom,
          insetTop: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')),
          insetBottom: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')),
          height: innerHeight,
        }));
        expect(bounds.close).toBeGreaterThanOrEqual(bounds.insetTop);
        expect(bounds.nextBottom).toBeLessThanOrEqual(bounds.height - bounds.insetBottom);
        expect(bounds.photoBottom).toBeLessThanOrEqual(bounds.previous);
        await zoom.click();
        await expect(viewer.getByRole('button', {name:'Zoom out'})).toHaveAttribute('aria-pressed', 'true');
        await viewer.getByRole('button', {name:'Next', exact:true}).click();
        await expect(zoom).toBeVisible();
        await viewer.getByRole('button', {name:'Close', exact:true}).click();
        await expect(page.locator('.pf-cell').first()).toBeFocused();
      }
      results.push({route,viewport,geometry,menu});
    }
  }
  writeFileSync(`${folder}/safe-area-geometry.json`,JSON.stringify(results,null,2));
});
