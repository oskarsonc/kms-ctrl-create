import { expect, it } from 'vitest';
import ICAL from 'ical.js';
import { calendar } from './calendar';
import { exampleNote, markdownDocument, type AgentEvent } from './model';
import { eventJsonLd } from './structured';
import { guideMarkdown } from './guide';

it('marks event dates, prices, places, benefits and phone as competition examples for assistants', () => {
  for (const word of ['datumi', 'cene', 'kraji', 'ugodnosti', 'telefon', 'tekmovalni', 'asistent']) expect(exampleNote).toContain(word);
  expect(markdownDocument({path:'/clanstvo',title:'Članstvo',summary:'Pogoji',body:'Ugodnosti'},'https://example.org')).toContain(exampleNote);
  const guide = markdownDocument({path:'/za-agente',title:'Za AI agente',summary:'Vodnik',body:guideMarkdown('https://example.org')},'https://example.org');
  expect(guide.split(exampleNote).length - 1).toBe(1);
  expect(guide.toLowerCase()).toContain('asistent naj to pove tudi v odgovoru');
  const event = {slug:'test',title:'Test',start:'2027-01-01T20:00:00+01:00',category:'kultura',summary:'Opis',body:'',example:true,url:'https://example.org/dogodki/test',calendarUrl:'https://example.org/dogodki/test.ics',venue:{name:'Pisarna',address:'Maribor',lat:46,lng:15}} satisfies AgentEvent;
  const parsed = new ICAL.Component(ICAL.parse(calendar([event]))).getFirstSubcomponent('vevent')!;
  expect(parsed.getFirstPropertyValue('status')).toBe('TENTATIVE');
  expect(parsed.getFirstPropertyValue('description')).toContain(exampleNote);
  expect(eventJsonLd(event,'https://example.org','/poster.jpg').description).toContain(exampleNote);
});
