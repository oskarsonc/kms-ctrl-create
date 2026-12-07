# KMŠ CTRL+CREATE: brief

## Goal

A new website prototype for Klub mariborskih študentov (KMŠ), made for the CTRL+CREATE competition.

## Scoring

| Criterion | Weight |
| --- | --- |
| UX and navigation | 25 % |
| Visuals and creativity | 25 % |
| Content and fit with KMŠ identity | 20 % |
| Function and technical quality | 20 % |
| Mobile | 10 % |

## Must have (from the brief)

1. Home page that quickly explains what KMŠ is and what it offers young people.
2. About the club, how it works, and the team: Upravni odbor, Častno razsodišče, Nadzorna komisija.
3. Events, projects, and current news.
4. Membership, benefits, ways to get involved. An attractive path to the official join form: https://studentski-klubi.si/public-forms/jui1g3swbxz
5. Opportunities for young people, taking part, pitching ideas.
6. Contact, opening hours, social links.
7. Newsletter sign-up.
8. Optional: Pisarna (Vetrinjska ulica 30) and other content from the site and socials.

## Design decisions

- Design references: Extrafazant (extrafazant.nl), Hack Club (hackclub.com), Lusion (lusion.co), Bruno Simon (bruno-simon.com, subtle only), the Partiful diagonal poster stack (partiful.com), and a 3D Kmš logo you can spin.
- Stack: Astro 6, React islands, Tailwind v4, GSAP (ScrollTrigger, SplitText, DrawSVG-style SVG strokes, Inertia) + Lenis, react-three-fiber for 3D, Cloudflare Workers.
- The site is friendly to AI agents: many students ask an AI assistant first.

## Current site facts (klub-kms.si)

WordPress 5.6 (Dec 2020), Enfold theme, jQuery 3.5, MasterSlider, a custom `kms_event_manager` plugin whose API stops in 2018, an Instagram feed plugin. The home page "Napovednik dogodkov" is empty. The desktop page blocked a headless browser with a security check.
