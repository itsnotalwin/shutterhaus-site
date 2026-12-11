# Shutterhaus Visuals

Production source: `itsnotalwin/shutterhaus-site`, branch `main`.
Live site: https://shutterhausvisuals.co.za. Vite + TypeScript, generated static
public documents, a separately styled admin, and optional Supabase gallery data.

Read `AGENTS.md` and `README.md` before working. Public styles are in
`src/public.css`, loaded after the shared `src/styles.css`. Keep factual copy,
package configuration, published photo choices, navigation and enquiry behavior
intact during visual maintenance. Generate HTML through `tools/build-pages.py`.

Run `npm ci`, `npm run build`, and `npm test`. `npm run dev` starts development;
`npm run preview` serves the production build. The README lists the browser checks.

The approved Home portrait guides the public design. See [DESIGN.md](DESIGN.md)
for typography, colour, image handling and responsive layouts. Work uses the
published selections and Sessions draws prices from the shared pricing data.
Keep the sole `main` branch and the gated GitHub Pages deployment.
