// Single source of truth for pages, the agent layer, JSON-LD and MCP tools (docs/design.md section 3).
import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORIES, STICKER_COLORS } from './data/taxonomy';

const category = z.enum(CATEGORIES);

/** Event start and end are written with an explicit offset, Europe/Ljubljana local time. */
const events = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/events' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      category,
      start: z.coerce.date(),
      end: z.coerce.date().optional(),
      venue: reference('venues'),
      priceMember: z.number().min(0).optional(),
      priceOther: z.number().min(0).optional(),
      signupUrl: z.url().optional(),
      poster: image(),
      format: reference('formats').optional(),
      summary: z.string(),
      example: z.boolean(),
    }),
});

const venues = defineCollection({
  loader: file('./src/content/venues.json'),
  schema: z.object({
    name: z.string(),
    address: z.string(),
    lat: z.number(),
    lng: z.number(),
  }),
});

/** Recurring projects, such as Ftrgatev or Koncerti v Pisarni. */
const formats = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/formats' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      tagline: z.string(),
      description: z.string(),
      category,
      photos: z.array(image()).min(1),
      color: z.enum(STICKER_COLORS),
    }),
});

const news = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/news' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      cover: image().optional(),
      summary: z.string(),
      sourceUrl: z.url(),
    }),
});

/** One entry per person and role. A person with two roles has two entries. */
const people = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/people' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      role: z.string(),
      organ: z.enum(['UO', 'NK', 'CR', 'sekcija', 'svetnik']),
      photo: image().optional(),
      email: z.email().optional(),
      order: z.number(),
    }),
});

const sections = defineCollection({
  loader: file('./src/content/sections.json'),
  schema: z.object({
    name: z.string(),
    lead: reference('people').optional(),
    description: z.string(),
  }),
});

const documents = defineCollection({
  loader: file('./src/content/documents.json'),
  schema: z.object({
    title: z.string(),
    url: z.url(),
  }),
});

const opportunities = defineCollection({
  loader: file('./src/content/opportunities.json'),
  schema: z.object({
    title: z.string(),
    kind: z.enum(['aktivist', 'ideja', 'sekcija', 'razpis']),
    summary: z.string(),
    cta: z.object({ label: z.string(), href: z.string() }),
  }),
});

export const collections = { events, venues, formats, news, people, sections, documents, opportunities };
