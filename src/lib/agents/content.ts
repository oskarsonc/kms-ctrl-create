import { getCollection } from 'astro:content';
import { site } from '../../data/site';
import { hoursLines } from '../hours';
import { eventTimes } from './time';
import { guideMarkdown } from './guide';
import { absolute, exampleNote, joinSteps, organs, type AgentEvent, type MarkdownPage } from './model';

export async function agentContent(base: string | URL) {
  const [events, venues, formats, news, people, sections, documents, opportunities] = await Promise.all([
    getCollection('events'), getCollection('venues'), getCollection('formats'), getCollection('news'),
    getCollection('people'), getCollection('sections'), getCollection('documents'), getCollection('opportunities'),
  ]);
  const eventData: AgentEvent[] = events.sort((a,b) => +a.data.start - +b.data.start).map(e => {
    const venue = venues.find(v => v.id === e.data.venue.id);
    if (!venue) throw new Error(`Missing venue: ${e.id}`);
    return { slug: e.id, title: e.data.title, category: e.data.category, ...eventTimes(e.data.start, e.data.end), summary: e.data.summary, body: e.body ?? '',
      example: e.data.example, ...(e.data.example && { note: exampleNote }), url: absolute(`/dogodki/${e.id}`, base), calendarUrl: absolute(`/dogodki/${e.id}.ics`, base),
      venue: venue.data, priceMember: e.data.priceMember, priceOther: e.data.priceOther,
      ...(e.data.signupUrl && { signupUrl: absolute(e.data.signupUrl, base) }),
    };
  });
  const link = (path: string, title: string) => `[${title}](${absolute(path, base)})`;
  const eventList = eventData.map(e => `- ${link(`/dogodki/${e.slug}`, e.title)} — ${e.start} (${e.when}); ${e.summary}${e.example ? ' (primer)' : ''}`).join('\n');
  const sortedNews = news.sort((a,b) => +b.data.date - +a.data.date);
  const newsList = sortedNews.map(n => `- ${link(`/novice/${n.id}`, n.data.title)} — ${n.data.date.toISOString().slice(0,10)}; ${n.data.summary}`).join('\n');
  const team = Object.entries(organs).map(([id, name]) => ({ id, name,
    people: people.filter(p => p.data.organ === id).sort((a,b) => a.data.order - b.data.order).map(p => ({ name: p.data.name, role: p.data.role, ...(p.data.email && { email: p.data.email }) })),
  }));
  const teamText = team.map(o => `## ${o.name}\n\n${o.people.map(p => `- ${p.name}: ${p.role}${p.email ? ` (${p.email})` : ''}`).join('\n')}`).join('\n\n');
  const contact = `${site.address.full}\n\nE-pošta: ${site.email}\n\n${hoursLines(site.hours).map(h => `- ${h.days}: ${h.time}`).join('\n')}\n\nČasovni pas: Europe/Ljubljana.\n\n${Object.entries(site.socials).map(([name,url]) => `- [${name}](${url})`).join('\n')}`;
  const pages: MarkdownPage[] = [
    { path: '/', title: site.name, summary: site.description, body: `${site.tagline}\n\n${site.stats.members} članov; ${site.stats.projects2023} projektov v letu 2023; ${site.stats.activists} aktivistov.\n\n## Dogodki\n\n${eventList}\n\n## Članstvo\n\n${link('/clanstvo','Postani član')}\n\n## Projekti\n\n${formats.map(f => `- ${link(`/projekti/${f.id}`,f.data.name)}: ${f.data.description}`).join('\n')}\n\n## Novice\n\n${newsList}\n\n## Kontakt\n\n${contact}` },
    { path: '/o-nas', title: 'O nas', summary: site.tagline, body: `${site.description}\n\nUstanovljeno: ${site.founded}.\n\n${teamText}\n\n## Sekcije\n\n${sections.map(s => `- ${s.data.name}: ${s.data.description}`).join('\n')}\n\n## Dokumenti\n\n${documents.map(d => `- ${link(d.data.url,d.data.title)}`).join('\n')}` },
    { path: '/dogodki', title: 'Dogodki', summary: 'Prihodnji dogodki KMŠ s časi, kraji in cenami.', body: eventList },
    { path: '/projekti', title: 'Projekti', summary: 'Redni projekti KMŠ.', body: formats.map(f => `- ${link(`/projekti/${f.id}`,f.data.name)}: ${f.data.tagline}`).join('\n') },
    { path: '/clanstvo', title: 'Članstvo', summary: 'Pogoji in prijava v KMŠ.', body: `## Pogoji\n\n${site.eligibility.map(e => `- ${e}`).join('\n')}\n\n## Koraki\n\n${joinSteps.map((s,i) => `${i+1}. ${s}`).join('\n')}\n\n${link(site.joinUrl,'Uradna prijavnica')}\n\n## Ugodnosti\n\n${site.benefits.map(b => `- ${b.title}${b.example ? ' (primer)' : ''}: ${b.description}`).join('\n')}` },
    { path: '/priloznosti', title: 'Priložnosti', summary: 'Sodeluj, predlagaj idejo ali se pridruži sekciji.', body: opportunities.map(o => `## ${o.data.title}\n\n${o.data.summary}\n\n${link(o.data.cta.href,o.data.cta.label)}`).join('\n\n') },
    { path: '/novice', title: 'Novice', summary: 'Novice in obvestila KMŠ.', body: newsList },
    { path: '/kje-smo', title: 'Kje smo', summary: site.address.full, body: contact },
    { path: '/za-agente', title: 'Za AI agente', summary: 'Markdown, JSON, iCalendar in MCP.', body: guideMarkdown(base) },
    ...eventData.map(e => ({ path: `/dogodki/${e.slug}`, title: e.title, summary: e.summary, body: `Kdaj: ${e.when}\n\nZačetek: ${e.start} (${e.startLocal})\n\n${e.end ? `Konec: ${e.end} (${e.endLocal})\n\n` : ''}Kraj: ${e.venue.name}, ${e.venue.address}\n\nKategorija: ${e.category}\n\n${e.priceMember !== undefined ? `Cena za člane: ${e.priceMember} EUR\n\n` : ''}${e.priceOther !== undefined ? `Cena za druge: ${e.priceOther} EUR\n\n` : ''}${e.signupUrl ? link(e.signupUrl,'Prijava')+'\n\n' : ''}${link(e.calendarUrl,'Dodaj v koledar')}\n\n${e.body}` })),
    ...formats.map(f => ({ path: `/projekti/${f.id}`, title: f.data.name, summary: f.data.tagline, body: `${f.data.description}\n\n${f.body ?? ''}\n\n## Dogodki\n\n${eventData.filter(e => events.find(x => x.id === e.slug)?.data.format?.id === f.id).map(e => `- ${link(e.url,e.title)}`).join('\n')}` })),
    ...sortedNews.map(n => ({ path: `/novice/${n.id}`, title: n.data.title, summary: n.data.summary, body: `Datum: ${n.data.date.toISOString().slice(0,10)}\n\n${n.body ?? ''}\n\n${link(n.data.sourceUrl,'Izvirna objava')}` })),
  ];
  return { events: eventData, pages, team };
}
