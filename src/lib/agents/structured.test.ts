import { expect, it } from 'vitest';
import { z } from 'zod';
import { site } from '../../data/site';
import { organizationJsonLd, eventJsonLd, breadcrumbJsonLd, jsonLdText } from './structured';
const url = z.url();
const postal = z.object({'@type':z.literal('PostalAddress'),streetAddress:z.string()});
const geo = z.object({'@type':z.literal('GeoCoordinates'),latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)});
const offer = z.object({'@type':z.literal('Offer'),price:z.number().nonnegative(),priceCurrency:z.literal('EUR'),url,availability:z.literal('https://schema.org/InStock')});
it('validates schema.org Organization, office hours and absence of placeholder phone', () => {
  const data = organizationJsonLd('https://example.org');
  z.object({'@type':z.literal('Organization'),address:postal,location:z.object({'@type':z.literal('Place'),geo,openingHoursSpecification:z.array(z.object({'@type':z.literal('OpeningHoursSpecification'),dayOfWeek:z.array(url),opens:z.string().regex(/^\d\d:\d\d$/),closes:z.string().regex(/^\d\d:\d\d$/)}))})}).parse(data);
  expect((data.location.openingHoursSpecification as any[]).map(h => h.opens)).toEqual(site.hours.map(h => h.open));
  expect(JSON.stringify(data)).not.toContain(site.phone.value);
  expect(data).not.toHaveProperty('telephone');
});
it('validates Event nested schema.org types and retains both prices including zero', () => {
  const data = eventJsonLd({ slug:'test',title:'Test',category:'kultura',start:'2027-01-01T20:00:00Z',summary:'Opis',body:'',example:true,url:'https://example.org/dogodki/test',calendarUrl:'https://example.org/dogodki/test.ics',venue:{name:'Pisarna',address:'Maribor',lat:46,lng:15},priceMember:0,priceOther:5 },'https://example.org','/poster.jpg');
  z.object({'@type':z.literal('Event'),startDate:z.iso.datetime(),eventStatus:z.literal('https://schema.org/EventScheduled'),eventAttendanceMode:z.literal('https://schema.org/OfflineEventAttendanceMode'),location:z.object({'@type':z.literal('Place'),address:postal,geo}),offers:z.array(offer),organizer:z.object({'@type':z.literal('Organization'),url})}).parse(data);
  expect((data.offers as any[]).map(o => o.price)).toEqual([0,5]);
});
it('validates breadcrumbs and protects JSON script content', () => {
  const data = breadcrumbJsonLd([{name:'Dogodki',href:'/dogodki'}],'https://example.org');
  z.object({'@type':z.literal('BreadcrumbList'),itemListElement:z.array(z.object({'@type':z.literal('ListItem'),position:z.number().int().positive(),name:z.string(),item:url}))}).parse(data);
  expect(jsonLdText({name:'</script>'})).not.toContain('<');
});
