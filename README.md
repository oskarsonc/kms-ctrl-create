# KMŠ website prototype (CTRL+CREATE)

Prototip nove spletne strani Kluba mariborskih študentov, izdelan za natečaj CTRL+CREATE.

- Delujoča stran: https://kms-ctrl-create.os-kar.workers.dev
- Vsebina je v slovenščini. Večina dogodkov, ugodnosti in telefonska številka so primeri (oznaka »primer«).
- Zagon: Node 22.12 ali novejši in pnpm, nato `pnpm install` in `pnpm dev`. Stran se odpre na http://localhost:4321. Ob prvem zagonu Vite pripravi odvisnosti in lahko enkrat izpiše napako »Invalid hook call«. Takrat stran samo osvežite.

The rest of this file is the developer guide. Spec: `docs/brief.md` and `docs/design.md`. Astro 6, React islands, Tailwind v4, GSAP + Lenis, react-three-fiber, Cloudflare Workers.

```sh
pnpm install
pnpm dev                 # local dev server
pnpm exec wrangler d1 migrations apply kms --local   # once, for the newsletter and idea forms
pnpm build && pnpm preview --port 4329
pnpm test                # vitest (src/**/*.test.ts)
pnpm check               # astro check (types)
node scripts/check-site.mjs http://localhost:4329 [--shots shots] [--reduced-motion]
```

pnpm only installs versions that are at least 14 days old (`pnpm-workspace.yaml`).

## Where things are

| Path | What |
| --- | --- |
| `src/content.config.ts` | Content collections (spec section 3). Do not import it from page code: it pulls Node-only loaders into the workerd prerender. |
| `src/content/` | Events, formats, news (Markdown), people (YAML), venues, sections, documents, opportunities (JSON). |
| `src/data/site.ts` | Club facts: address, hours, socials, join URL, stats, eligibility, benefits, nav. |
| `src/data/taxonomy.ts` | Categories and sticker colors, safe to import anywhere. |
| `src/lib/content.ts` | Shared queries (`getEvents`, `getUpcomingEvents`, `getTeam`, ...). |
| `src/lib/hours.ts` | `openStatus(hours, now)` and Slovenian labels, Europe/Ljubljana time. |
| `src/lib/format.ts` | Date, price and category formatting. |
| `src/lib/motion.ts` | GSAP + ScrollTrigger registration, Lenis (desktop only), `onPage()` lifecycle, red page wipe. |
| `src/styles/global.css` | Tokens (`@theme`), fonts, `display-heavy`, `display-thin`, `label`, `container-site`. |
| `src/layouts/Base.astro` | Head, Open Graph, JSON-LD, header, mobile tab bar, footer, ClientRouter. |
| `src/components/ui/` | `Sticker`, `Polaroid`, `MixedHeadline`, `Button`, `Tag`. |
| `src/components/home/` | One component per home page section (spec section 5), each a `<section>` with a stable id. |
| `src/components/three/` | 3D: the header logo (`headerScene.ts`, mounted by `Header.astro` into `#header-3d`) and the map (`#kje-smo-3d`, `#kontakt-3d`). |
| `public/brand/` | Traced logo SVGs (`scripts/trace-logo.mjs`). |
| `scripts/` | Logo tracing, news import, poster rendering, site check. |

Example data (`example: true`, shown with a "primer" tag): most events, member benefits, the phone number.
