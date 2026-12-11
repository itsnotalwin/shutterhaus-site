import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Read-only deployment smoke test. Never submits an enquiry or edits photos.
const origin = new URL(process.env.LIVE_URL ?? 'https://shutterhausvisuals.co.za/');
const expected = process.env.EXPECTED_SHA;
assert.ok(expected, 'EXPECTED_SHA identifies the release to verify');
async function get(path) {
  const url = new URL(path, origin);
  url.searchParams.set('release', expected);
  const response = await fetch(url, {signal: AbortSignal.timeout(15000)});
  assert.ok(response.ok, `${url.pathname}: HTTP ${response.status}`);
  return response;
}

// Pages/CDN propagation can lag the deployment acknowledgement briefly.
let released = false;
for (let attempt = 0; attempt < 12; attempt++) {
  try {
    const release = await (await get('release.json')).json();
    if (release.commit === expected) { released = true; break; }
  } catch { /* Retry until the new release is served. */ }
  await new Promise(resolve => setTimeout(resolve, 5000));
}
assert.ok(released, `Live domain must serve release ${expected}`);
console.log(`PASS live release ${expected}`);

const assets = new Set();
for (const route of ['index', 'portfolio', 'about', 'services', 'contact', 'admin']) {
  const html = await (await get(`${route}.html`)).text();
  assert.match(html, /<title>[^<]*Shutterhaus/i, `${route}: page title`);
  if (route === 'index') {
    const path = 'gallery/22-img-0239.jpg';
    const hero = html.match(/<figure class="hero__fig\b[^"]*"[^>]*><picture>[\s\S]*?<img[^>]+src="([^"]+)"/);
    assert.equal(new URL(hero?.[1] ?? '/', origin).pathname, new URL(path, origin).pathname, 'Homepage uses the full portrait');
    assert.match(html, /gallery\/22-img-0239-home-landscape\.webp/, 'Homepage keeps the wide composition');
    const phonePath = 'gallery/22-img-0239-800w.webp';
    assert.ok(html.includes(phonePath), 'Homepage advertises the phone portrait');
    const phone = Buffer.from(await (await get(phonePath)).arrayBuffer());
    assert.ok(phone.equals(await readFile(new URL('../public/' + phonePath, import.meta.url))), 'CDN serves the responsive phone photograph');
    const widePath = 'gallery/22-img-0239-home-landscape.webp';
    const wide = Buffer.from(await (await get(widePath)).arrayBuffer());
    assert.ok(wide.equals(await readFile(new URL('../public/' + widePath, import.meta.url))), 'CDN serves the approved wide composition');
    const served = Buffer.from(await (await get(path)).arrayBuffer());
    const original = await readFile(new URL('../public/' + path, import.meta.url));
    assert.ok(served.equals(original), 'CDN serves the original JPEG bytes');
    console.log('PASS full-resolution homepage photograph');
  }
  if (route !== 'admin') assert.match(html, /<h1[\s>]/, `${route}: pre-rendered heading`);
  if (route === 'contact') assert.match(html, /action="https:\/\/formspree\.io\/f\/xjyklqkp"/, 'Contact endpoint');
  if (route === 'admin') assert.match(html, /noindex/, 'Admin stays out of search');
  for (const match of html.matchAll(/(?:src|href)="([^"]*assets\/[^"?#]+\.(?:js|css))"/g)) assets.add(match[1]);
  console.log(`PASS live ${route}.html`);
}
for (const asset of assets) {
  const response = await get(asset);
  assert.match(response.headers.get('content-type') ?? '', asset.endsWith('.css') ? /text\/css/ : /javascript/, asset);
}
console.log(`PASS ${assets.size} live JavaScript and stylesheet assets`);
