import { formatPrice } from "./pricing";
import { SITE } from "./config";
import { escapeHtml, icon } from "./layout";
import { DEMO_PHOTOS } from "./demo";
import { pictureFor, bestDerivative } from "./pages";
import type { Photo } from "./types";
import type { PricingTier } from "./config";

/**
 * The about route: prose on the left, a tall portrait on the right, exactly
 * the reference's two-column split. The portrait is the photographer's own
 * frame if one is marked as such, otherwise the first gallery image — a
 * missing image would collapse the column and reflow the whole page.
 */
export function aboutPage(photos: Photo[]): string {
  const a = SITE.about;
  // Keep the photographer’s own beach frame beside his biography.
  const shot = photos.find((p) => p.filename === a.photo)
    ?? DEMO_PHOTOS.find((p) => p.filename === a.photo);

  const fig = shot
    ? `<figure class="about__fig">
         <picture>${pictureFor(shot.url, "(max-width: 500px) 90vw, (max-width: 759px) 460px, (max-width: 1536px) 48vw, 640px", shot.width)}
           <img src="${escapeHtml(bestDerivative(shot.url, "jpg", shot.width))}" alt="${escapeHtml(shot.alt || shot.filename || "")}"
                loading="eager" decoding="async"
                style="aspect-ratio:${shot.width ?? 1200}/${shot.height ?? 1600}" />
         </picture>
       </figure>`
    : `<div class="about__fig about__fig--none" aria-hidden="true"></div>`;

  return `<section class="page about">
    <div class="about-intro">
      <header class="about-heading">
        <h1 class="about__h">Behind<br> the lens.</h1>
        <p class="about-byline">Alwin Newman · Photographer</p>
      </header>
      <div class="about-portrait">${fig}</div>
      <div class="about-story__copy">
        <div class="prose about__prose">${a.body.map(para => `<p>${escapeHtml(para)}</p>`).join("")}</div>
        <a class="cta" href="./contact.html">${escapeHtml(a.cta)} ${icon("arrow-right", 18)}</a>
      </div>
    </div>
  </section>`;
}

/** The four session cards share Work's portrait frames. */
export function servicesPage(photos: Photo[] = []): string {
  const p = SITE.pricing;
  if (!p.show) return `<section class="page"><div class="empty"><p>Packages coming soon.</p></div></section>`;

  // Prefer the configured photograph, then use the existing gallery rotation.
  const shotFor = (t: PricingTier, i: number): Photo | undefined => {
    if (t.photo) {
      const pinned = photos.find((p) => p.filename === t.photo) ?? DEMO_PHOTOS.find((p) => p.filename === t.photo);
      if (pinned) return pinned;
    }
    return photos.length ? photos[i % photos.length] : undefined;
  };

  const card = (t: PricingTier, i: number): string => {
    const ph = shotFor(t, i + 1);
    // A landscape source needs more pixels across than the portrait crop shows.
    const cropScale = ph?.width && ph.height ? Math.max(1, ph.width / ph.height / .8) : 1;
    const [phone, tablet, desktop, wide] = [100, 46, 23, 347].map(width => Math.ceil(width * cropScale));
    const sizes = `(max-width: 760px) ${phone}vw, (max-width: 1000px) ${tablet}vw, (max-width: 1536px) ${desktop}vw, ${wide}px`;
    return `<article class="pkg${t.popular ? " pkg--pop" : ""}" data-package="${escapeHtml(t.name)}">
    <div class="pkg__header"><h2 class="pkg__name">${escapeHtml(t.name)}</h2><p class="pkg__price">${escapeHtml(formatPrice(t.price))}</p></div>
    <div class="pkg__summary"><p class="pkg__spec">${escapeHtml(t.spec)}</p>
      <span class="pkg__quantity">${t.editedPhotos} edited photos</span>
      ${t.popular ? '<span class="pkg__flag">Most popular</span>' : ""}</div>
    <a class="cta cta--line" href="./contact.html?package=${encodeURIComponent(t.name)}">Enquire about ${escapeHtml(t.name)} ${icon("arrow-right", 18)}</a>
    ${ph ? `<figure class="pkg__fig" style="--focal:${escapeHtml(t.focal ?? "50% 28%")}"><picture>${pictureFor(ph.url, sizes, ph.width)}
        <img src="${escapeHtml(bestDerivative(ph.url, "jpg", ph.width))}" alt="${escapeHtml(ph.alt || ph.filename || "")}"
             loading="lazy" decoding="async" /></picture></figure>` : ""}
    <p class="pkg__desc">${escapeHtml(t.fit)}</p>
    <ul class="pkg__list">
      ${t.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
    </ul>
  </article>`;
  };

  return `<section class="page services">
    <header class="shead">
      <h1 class="shead__h">Book a session.</h1>
      <p class="shead__p">${escapeHtml(p.intro)}</p>
    </header>
    <div class="section-label"><h2>Choose your session</h2><span>ZAR</span></div>
    <fieldset class="package-picker"><legend>Choose your session</legend>${p.tiers.map(t => `<label><input type="radio" name="package-view" id="package-${escapeHtml(t.name.toLowerCase())}" value="${escapeHtml(t.name)}"${t.popular ? ' checked' : ''} /><span class="package-picker__choice"><span>${escapeHtml(t.name)}</span><span class="package-picker__price">${escapeHtml(formatPrice(t.price))} · ${escapeHtml(t.spec.split(" · ")[0])}</span></span></label>`).join("")}</fieldset>
    <div class="pkgrow">${p.tiers.map(card).join("")}</div>

    <section class="invest">
      <h2 class="invest__h">Booking deposit</h2>
      <div><p class="invest__p">${escapeHtml(p.depositNote)}</p><a class="cta cta--line" href="./contact.html">Ask about a session ${icon("arrow-right", 18)}</a></div>
    </section>

    <div class="sterms">
      <h2 class="sterms__h">${escapeHtml(p.addonsTitle)}</h2>
      <ul class="addons">
        ${p.addons
          .map(
            (a) =>
              `<li><span>${escapeHtml(a.label)}</span><span class="addons__p">${escapeHtml(a.price)}</span></li>`,
          )
          .join("")}
      </ul>
    </div>

    <div class="sterms sterms--terms">
      <h2 class="sterms__h">Booking terms</h2>
      <ul class="terms">
        ${p.terms.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
      </ul>
    </div>
  </section>`;
}

/**
 * Spam trap for the contact form.
 *
 * The Formspree endpoint (`SITE.contact.formEndpoint`) accepts an unauthenticated
 * POST from anyone who has read the bundle — the id is public by design, which
 * is how Formspree works. Verified live: an empty POST returns
 * `{"error":"Can't send an empty form"}`, a validation error rather than an
 * auth wall, so the request reaches the handler. With no captcha, that is an
 * open relay into Alwin's inbox.
 *
 * This is a honeypot: a field a person cannot see or focus, so only an
 * automated filler completes it. wireContact() drops the submission if it
 * arrives filled, WITHOUT telling the sender — replying "sent!" to a bot just
 * teaches it to try again with the field empty.
 *
 * HONEST LIMITS, so this is not oversold: the check runs in the browser, so a
 * determined bot that reads the script bypasses it. It stops the naive scraper
 * that fills every input it finds, which is the overwhelming majority. Real
 * protection needs Cloudflare Turnstile in front of the endpoint — worth doing
 * when the domain is moved to Cloudflare for the HTTPS redirect anyway.
 *
 * `aria-hidden` + `tabindex="-1"` + `autocomplete="off"` keep it out of the
 * accessibility tree and off the tab order; it must not be a trap for anyone
 * using a screen reader or a keyboard.
 */
const HONEYPOT_FIELD =
  `<label class="hp" aria-hidden="true">Leave this field empty` +
  `<input name="_website" type="text" tabindex="-1" autocomplete="off" /></label>`;

export function contactPage(_photos: Photo[] = []): string {
  const c = SITE.contact;
  const pricing = SITE.pricing;
  const wa = SITE.social.find((x) => x.id === "whatsapp")?.url ?? "";

  return `<section class="page contact">
    <div class="contact__col">
      <div class="contact__main">
        <h1 class="contact__h">Let’s work<br> together.</h1>
        <p class="contact__p">Tell me what you have in mind and which dates suit you. I’ll check availability with you. Your booking deposit secures the date.</p>
        <div class="contact__channels">
          <a href="mailto:${escapeHtml(c.email)}">${icon("mail",18)}<span>${escapeHtml(c.email).replace("@", "@<wbr>")}</span></a>
          ${wa ? `<a href="${escapeHtml(wa)}" target="_blank" rel="noopener">${icon("whatsapp",18)}WhatsApp</a>` : ""}
        </div>
      </div>
      <div class="contact__form-panel">
        <div>
          <form class="cform" id="cform" action="${escapeHtml(c.formEndpoint)}" method="post">
            <fieldset class="cform__fields" aria-label="Enquiry details">
              <label class="field field--half"><span>Name</span><input name="name" type="text" required autocomplete="name" /></label>
              <label class="field field--half"><span>Email</span><input name="email" type="email" required autocomplete="email" /></label>
              <label class="field field--select"><span id="cform-kind-label">Session</span><select name="kind" id="cform-kind" aria-labelledby="cform-kind-label">
                <option value="Not sure yet">Not sure yet</option>
                ${pricing.tiers.map(t => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)} package (${escapeHtml(formatPrice(t.price))})</option>`).join("")}
                <option value="Something else">Something else</option>
              </select></label>
              <label class="field"><span>Message</span><textarea name="message" rows="4" required></textarea></label>
              ${HONEYPOT_FIELD}
            </fieldset>
            <button type="submit"><span class="cform__submit-label">Send message</span>${icon("arrow-right", 18)}</button>
          </form>
          <p class="cform__note" id="cform-note" tabindex="-1" role="status" aria-atomic="true"></p>
        </div>
      </div>
      <div class="contact__details">
        <p><span class="detail-label">Location</span>${escapeHtml(c.location)}</p>
        <p><span class="detail-label">Hours</span>${escapeHtml(c.hours)}</p>
      </div>
    </div>
  </section>`;
}
