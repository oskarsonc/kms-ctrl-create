// Shared queries over the content collections, so pages, the agent layer and MCP tools agree.
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';

export type EventEntry = CollectionEntry<'events'>;
export type PersonEntry = CollectionEntry<'people'>;

/** All events, soonest first. */
export async function getEvents(): Promise<EventEntry[]> {
  const events = await getCollection('events');
  return events.sort((a, b) => a.data.start.getTime() - b.data.start.getTime());
}

/** Events that have not ended at `now`. On static pages `now` is the build time. */
export async function getUpcomingEvents(now = new Date(), limit?: number): Promise<EventEntry[]> {
  const upcoming = (await getEvents()).filter((e) => (e.data.end ?? e.data.start).getTime() >= now.getTime());
  return limit ? upcoming.slice(0, limit) : upcoming;
}

export async function getEventWithRefs(event: EventEntry) {
  const venue = await getEntry(event.data.venue);
  const format = event.data.format ? await getEntry(event.data.format) : undefined;
  return { event, venue, format };
}

export async function getNews(limit?: number) {
  const news = (await getCollection('news')).sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
  return limit ? news.slice(0, limit) : news;
}

export async function getPeopleByOrgan(organ: PersonEntry['data']['organ']) {
  return (await getCollection('people', (p) => p.data.organ === organ)).sort((a, b) => a.data.order - b.data.order);
}

/** One entry per real person (people can hold several roles), in role order, with a photo first. */
export async function getTeam({ withPhotoOnly = false } = {}) {
  const all = (await getCollection('people')).sort((a, b) => a.data.order - b.data.order);
  const byName = new Map<string, { person: PersonEntry; roles: string[] }>();
  for (const p of all) {
    const seen = byName.get(p.data.name);
    if (seen) {
      seen.roles.push(p.data.role);
      if (!seen.person.data.photo && p.data.photo) seen.person = p;
    } else byName.set(p.data.name, { person: p, roles: [p.data.role] });
  }
  const team = [...byName.values()];
  return withPhotoOnly ? team.filter((t) => t.person.data.photo) : team;
}

export async function getSections() {
  const sections = await getCollection('sections');
  return Promise.all(
    sections.map(async (s) => ({ section: s, lead: s.data.lead ? await getEntry(s.data.lead) : undefined })),
  );
}

export async function getFormats() {
  return (await getCollection('formats')).sort((a, b) => a.data.name.localeCompare(b.data.name, 'sl'));
}

export async function getEventsForFormat(formatId: string) {
  return (await getEvents()).filter((e) => e.data.format?.id === formatId);
}
