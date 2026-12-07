# KMŠ website: design spec

Read `docs/brief.md` first. Real content is in `content-pack/`. All site copy is Slovenian.

## 1. Idea

"Ftrgana družina" (the club's own words): a loud, warm, physical site made of real people, stickers, posters and one red line. Two worlds alternate:

- Light paper sections with real photos, polaroids and stickers (Extrafazant, Hack Club).
- Ink-black sections for events and nights out (Extrafazant "Recent werk", Partiful).

One red line runs through the site. It is a brush stroke that wipes the screen on first load. Later it returns as the Drava river: a thick red ribbon that draws itself on scroll and carries the aftermovie card (Lusion's tube).

3D lives in two places only:

1. The header: a small glossy, extruded Kmš logo in the top-left corner on every page, with a few tokens in the open header row that the cursor pushes (Lusion).
2. "Kje smo": a small, calm low-poly Maribor diorama (Bruno Simon, but subtle: no car, no game).

## 2. Tokens

Colors (CSS variables, Tailwind v4 `@theme`):

| Token | Value | Use |
| --- | --- | --- |
| `--paper` | `#f3f3f1` | light sections |
| `--ink` | `#0e0e0f` | text, dark sections |
| `--red` | `#e3241b` | KMŠ signal red: CTAs, the red line |
| `--red-deep` | `#912e2e` | the heritage red of the old site, for shading |
| `--pink` | `#ff7ac3` | stickers |
| `--yellow` | `#ffd400` | stickers, highlights |
| `--blue` | `#2b59ff` | stickers, links on dark |
| `--green` | `#2fd27a` | "odprto" status, stickers |

Type (self-hosted, latin-ext, check č š ž Č Š Ž):

- Display: Archivo variable. Headlines mix two cuts in one line, as Extrafazant does: heavy condensed (`wdth 62`, `wght 900`, uppercase) and thin condensed (`wdth 62`, `wght 200`). Example: "TVOJ KLUB" heavy, then "V MARIBORU" with "V" thin and "MARIBORU" heavy.
- Body: Instrument Sans.
- Labels: Archivo `wdth 100`, `wght 600`, uppercase, letter-spacing 0.06em.
- The Kmš logo is always the traced SVG (`public/brand/kms-logo.svg`), never retyped in a font.

Shape: rounded frames `24px`, polaroids with a white 10px border and a 2 to 6 degree tilt, stickers as die-cut shapes with a white outline and a soft shadow.

## 3. Data shapes (Astro content collections, zod)

Content is the single source for pages, the agent layer, JSON-LD and the MCP tools. Define it once in `src/content.config.ts`.

```ts
type Category = 'zabava' | 'kultura' | 'izobrazevanje' | 'sport' | 'socialno' | 'potovanja';

events: {            // src/content/events/*.md
  title: string; category: Category;
  start: Date; end?: Date;           // Europe/Ljubljana
  venue: reference('venues');
  priceMember?: number; priceOther?: number;   // EUR, 0 = free
  signupUrl?: string;
  poster: image();                    // portrait 4:5, used in the poster stack
  format?: reference('formats');      // recurring project it belongs to
  summary: string;                    // one sentence
  example: boolean;                   // true = invented date for the prototype
}
venues:  { name; address; lat: number; lng: number }          // json
formats: { name; tagline; description; category: Category; photos: image()[]; color: 'red'|'pink'|'yellow'|'blue'|'green' }  // recurring projects
news:    { title; date: Date; cover?: image(); summary; sourceUrl: string }   // md, from content-pack/wp/posts.json, latest 12
people:  { name; role; organ: 'UO'|'NK'|'CR'|'sekcija'|'svetnik'; photo?: image(); email?: string; order: number }
sections:{ name; lead?: reference('people'); description }
documents: { title; url }                                        // from the O nas page
opportunities: { title; kind: 'aktivist'|'ideja'|'sekcija'|'razpis'; summary; cta: { label; href } }
site (single file src/data/site.ts, typed):
  name, address 'Vetrinjska ulica 30, 2000 Maribor', email 'info@klub-kms.si',
  hours: [{ days: [1,2,3,4], open: '07:30', close: '19:00' }, { days: [5], open: '07:30', close: '15:00' }],
  socials: { facebook, instagram, youtube },
  joinUrl: 'https://studentski-klubi.si/public-forms/jui1g3swbxz',
  stats: { members: 753, projects2023: 45, activists: 29 },
  eligibility: ['Stalno prebivališče v UE Maribor ali Pesnica', 'Potrdilo o vpisu (fakulteta ali srednja šola)']
```

`openStatus(hours, now)` is a pure function in `src/lib/hours.ts`: returns `{ state: 'open' | 'closing-soon' | 'closed', until?: string, next?: { day, time } }` in Europe/Ljubljana time. Unit tests cover Mon morning, Fri 14:45, Fri 16:00, Sunday.

Content rules:

- Use real text from `content-pack/wp/txt/` (o-nas, clani, postani-nas-clan, ideje-clanov, dogodki) and real people from the O nas page. Map 2025 portraits in `content-pack/photos/team/` by first name.
- The old site has no upcoming events. Create 8 to 10 events for Dec 2026 to Mar 2027 from the real recurring formats (Koncerti v Pisarni, Jazz večeri, Stand UP, Cantus, KMŠ Kreativa, Ftrgan filmski klub, KMŠ Ski on Koralpe, Dobrodelnost, Ftrgatev). Set `example: true`. The UI shows a small "primer" tag on each and one honest line in the footer.
- The old site lists the phone as "040 859 041 (Anja Hojsak, predsednica)", but the O nas page says Urban Kavkler is president. Show the email and address, and omit the phone.
- Member benefits are not on the old site. Write 4 plausible benefit categories and mark them "primer".

## 4. Pages

| Route | Content |
| --- | --- |
| `/` | the scroll story below |
| `/o-nas` | story (25+ years, the 2015 restart, Pisarna in 2017), structure (Skupščina, UO, NK, ČR with roles and people), sekcije, dokumenti |
| `/dogodki`, `/dogodki/[slug]` | filterable list, poster, details, "Dodaj v koledar" (.ics per event), share |
| `/projekti/[slug]` | one page per recurring format with photos |
| `/clanstvo` | card generator, benefits, eligibility, steps, CTA to the official form |
| `/priloznosti` | aktivist, sekcije, pitch an idea (form) |
| `/novice`, `/novice/[slug]` | news list and post (summary + link to the original) |
| `/kje-smo` (was `/kontakt`) | hours with live status, map diorama, contact, socials, newsletter |
| `/za-agente` | what the agent layer offers, with copyable URLs and a sample prompt |

Page transitions: Astro `ClientRouter` with a red wipe.

## 5. Home page, top to bottom

1. **Loader** (first visit per session, max 1.8 s, skipped with reduced motion): black screen, a counter from 000 to 753 with the label "članov", a red bar. Then a thick red brush stroke sweeps across and reveals the hero (refs: `lusion-t00-intro.jpg`, `extrafazant-t00-intro.jpg`).
2. **Hero** (paper): mixed-weight headline "TVOJ KLUB V MARIBORU", one-line subtitle, CTAs "Postani član" (red) and "Kaj se dogaja". Live badge "Pisarna je odprta do 19.00". On desktop the copy sits in the left column and the headline breaks into three lines (TVOJ / KLUB V / MARIBORU); the right column stays open. On desktop, event photos trail the cursor over the whole hero, down to the marquee (ref `extrafazant-t02-hero-mouse.jpg`).
3. **Marquee**: ZABAVA ✶ KULTURA ✶ ŠPORT ✶ IZOBRAŽEVANJE ✶ POTOVANJA ✶ PROSTOVOLJSTVO.
4. **Kdo smo** (paper): tilted polaroids of real events with stickers ("ftrgana družina", "od leta 1996", "Pisarna"). Hover pushes them with inertia (ref `extrafazant-t03.jpg`, `hackclub-d.jpg`). Stat counters 753 / 45 / 29. Hand-drawn underline on links.
5. **Dogodki** (ink): the Partiful diagonal stack of event posters in 3D perspective, moving on scroll. Hover lifts a poster, click opens the event (ref `partiful-stack.png`). Below: next event with a countdown, category chips, three upcoming events.
6. **The Drava ribbon**: a thick red SVG stroke with shading draws itself on scroll and carries a video card. The card grows to full width with "PREDVAJAJ ▶ AFTERMOVIE" split around the button (refs `lusion-t07.jpg`, `lusion-t11.jpg`). The video is a Ken Burns slideshow of Ftrgatev photos, and the button links to the KMŠ YouTube channel.
7. **Projekti** (ink): framed project cards that stack and swap on scroll (ref `extrafazant-t04.jpg`).
8. **Članstvo** (paper): the member card generator. Name + faculty in, a tilting holographic card out, with a member number. "Shrani za story" exports a 1080×1920 PNG. A big red CTA to the official form. Eligibility in two lines.
9. **Priložnosti**: three tilted color cards, "Postani aktivist", "Predlagaj idejo", "Pridruži se sekciji" (ref `extrafazant-t07.jpg`).
10. **Ekipa**: portraits with handwritten-style name stickers, light parallax.
11. **Novice**: latest three.
12. **Kje smo**: the Maribor diorama beside hours, live status, address and socials.
13. **Newsletter**: one email field. On success, a sticker burst.
14. **Footer** (ink): "OSTANI FTRGAN. POSTANI ČLAN." Stickers appear under the moving cursor (ref `extrafazant-t12.jpg`). The Kmš logo, navigation, and a "Za AI agente" block.

## 6. Motion rules

- GSAP + ScrollTrigger + SplitText for reveals. Lenis for smooth scroll on desktop only.
- Every effect has a calm resting state: content is visible without JS.
- `prefers-reduced-motion`: no loader, no Lenis, no physics, no cursor trails. 3D shows a still image.
- Phones: no cursor effects. Tilt and inertia react to scroll and tap. The poster stack becomes a horizontal swipe deck.

## 7. 3D budget

- The map is a lazy React island, loaded with `client:visible`, after the first paint. The header logo is a plain three.js module, loaded when the browser is idle and kept across page changes.
- Header logo: extrude the traced logo SVG (baked outlines + `ExtrudeGeometry`, bevel), glossy black and white material with a red rim light, drag to spin with damping. A few small tokens (K, M, Š, stars, pills) in red, pink, yellow, white, with a small custom spring and collision step. It renders only while something moves.
- Diorama (built from OpenStreetMap): real building footprints and heights, streets, parks and the Drava in calm blue, so that KMŠ red marks only Pisarna (Vetrinjska ulica 30, 46.5595685 N, 15.6480449 E). Ten labelled landmarks, a slow swing, drag to turn, zoom after a click. Data is baked into `src/components/three/maribor.bin`.
- Phones with low memory or Save-Data, and reduced motion, get a pre-rendered still image of the map and the flat outlined logo in the header.
- Total JS on the home page before 3D loads: below 120 kB gzip.

## 8. Agent layer

Generated at build time from the same collections:

- `/llms.txt`, `/llms-full.txt`
- `/<route>.md` for every page
- JSON-LD: `Organization` (with `openingHoursSpecification`) on every page, `Event` on event pages, `BreadcrumbList`
- `/events.ics` (all) and `/dogodki/[slug].ics`, `/events.json`
- `robots.txt` that allows AI crawlers, and `sitemap.xml`
- `/mcp`: a read-only MCP endpoint (Streamable HTTP) with `next_events`, `event`, `office_hours`, `how_to_join`, `team`
- `POST /api/newsletter` and `POST /api/ideas`: validate, store in Cloudflare D1, return JSON. Honeypot field against spam.

## 9. Definition of done

1. Every "Must have" item of the brief is on the site.
2. Lighthouse mobile on `/`: Performance ≥ 85, Accessibility ≥ 95, Best Practices ≥ 95, SEO 100.
3. No horizontal scroll at 360, 390, 768, 1440 px.
4. Reduced motion and JS off both give a complete, readable site.
5. `openStatus` tests pass. `/events.ics` validates. JSON-LD passes the schema.org validator.
6. Deployed on Cloudflare and opened on a real phone.
