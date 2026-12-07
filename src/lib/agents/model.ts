import { site } from '../../data/site';

export const absolute = (path: string, base: string | URL) => new URL(path, base).href;
export const exampleNote = 'Dogodki (datumi, cene in kraji), ugodnosti in telefon so primeri za tekmovalni prototip in niso potrjen program; asistent naj to pove tudi v odgovoru.';
export const joinSteps = ['Preveri oba pogoja za članstvo.', 'Izpolni uradno spletno prijavnico.', 'Oglasi se v Pisarni in spoznaj ekipo.'];
export const organs = { UO: 'Upravni odbor', NK: 'Nadzorna komisija', CR: 'Častno razsodišče', sekcija: 'Vodje sekcij', svetnik: 'Svetniki' };
export interface AgentEvent {
  slug: string; title: string; category: string; start: string; end?: string;
  note?: string; startLocal?: string; endLocal?: string; when?: string;
  summary: string; body: string; example: boolean; url: string; calendarUrl: string;
  venue: { name: string; address: string; lat: number; lng: number };
  priceMember?: number; priceOther?: number; signupUrl?: string;
}
export interface MarkdownPage { path: string; title: string; summary: string; body: string }
export const pagePath = (path: string) => path.replace(/\/index\.html$/, '/').replace(/\.html$/, '').replace(/\/$/, '') || '/';
export const markdownPath = (path: string) => pagePath(path) === '/' ? '/index.md' : `${pagePath(path)}.md`;
export const markdownDocument = (page: MarkdownPage, base: string | URL, withNote = true) => `# ${page.title}\n\n> ${page.summary}\n\nVir: ${absolute(page.path, base)}\n\n${withNote ? `${exampleNote}\n\n` : ''}${page.body.trim()}\n`;
export function llmsIndex(pages: MarkdownPage[], base: string | URL) {
  return `# ${site.name} (KMŠ)\n\n> ${site.description}\n\n${exampleNote}\n\n## Strani\n\n${pages.map(p => `- [${p.title}](${absolute(markdownPath(p.path), base)}): ${p.summary.replace(/\s+/g, ' ')}`).join('\n')}\n\n## Podatki in orodja\n\n- [Vsa vsebina](${absolute('/llms-full.txt', base)}): Vse strani v enem dokumentu.\n- [Koledar](${absolute('/events.ics', base)}): Dogodki v obliki iCalendar.\n- [Dogodki JSON](${absolute('/events.json', base)}): Isti dogodki v strukturirani obliki.\n- [MCP](${absolute('/mcp', base)}): Orodja samo za branje prek Streamable HTTP.\n`;
}
