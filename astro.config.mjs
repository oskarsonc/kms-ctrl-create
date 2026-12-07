// @ts-check
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const eventsDir = new URL('./src/content/events/', import.meta.url);
const exampleEventPaths = new Set(readdirSync(eventsDir).filter(file => file.endsWith('.md') && /^example:\s*true\s*$/m.test(readFileSync(new URL(file, eventsDir), 'utf8').split('---')[1] ?? '')).map(file => `/dogodki/${file.slice(0, -3)}`));

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://kms-ctrl-create.os-kar.workers.dev',
  output: 'static',
  adapter: cloudflare({
    // Optimizes images with sharp while prerendering. Keep Node-only modules (such as
    // astro/loaders via content.config.ts) out of page code: prerendering runs in workerd.
    imageService: 'compile',
  }),
  integrations: [react(), sitemap({ filter: page => !exampleEventPaths.has(new URL(page).pathname) })],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  trailingSlash: 'never',
  // The office page was /kontakt; old links keep working.
  redirects: { '/kontakt': '/kje-smo' },
  // /o-nas.html is served at /o-nas on Cloudflare, so URLs stay without a trailing slash.
  build: { format: 'file' },
  vite: {
    plugins: [tailwindcss()],
  },
});
