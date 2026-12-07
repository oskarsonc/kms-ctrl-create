import type { BreadcrumbList, Event, Organization, WithContext } from 'schema-dts';
import { site } from '../../data/site';
import { absolute, exampleNote, type AgentEvent } from './model';
export const jsonLdText = (data: unknown) => JSON.stringify(data).replace(/</g,'\\u003c');
const days = ['', 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'] as const;
export const postalAddress = () => ({ '@type': 'PostalAddress' as const, streetAddress: site.address.street, postalCode: site.address.postalCode, addressLocality: site.address.city, addressCountry: site.address.country });
export function organizationJsonLd(base: string | URL) {
  return { '@context': 'https://schema.org', '@type': 'Organization', '@id': absolute('/#organization',base), name: site.name, alternateName: site.shortName,
    description: site.description, url: absolute('/',base), logo: absolute('/brand/kms-logo-full.svg',base), email: site.email, foundingDate: String(site.founded), address: postalAddress(),
    location: { '@type': 'Place', name: 'Pisarna KMŠ', address: postalAddress(), geo: { '@type': 'GeoCoordinates', latitude: site.geo.lat, longitude: site.geo.lng },
    openingHoursSpecification: site.hours.map(h => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days.map(d => `https://schema.org/${days[d]}` as const), opens: h.open, closes: h.close })),
    },
    sameAs: Object.values(site.socials),
  } satisfies WithContext<Organization>;
}
export function eventJsonLd(e: AgentEvent, base: string | URL, image: string): WithContext<Event> {
  const offers = ([['Člani',e.priceMember],['Drugi',e.priceOther]] as const).filter(([,price]) => price !== undefined).map(([name,price]) => ({ '@type': 'Offer' as const, name, price: price!, priceCurrency: 'EUR', url: e.signupUrl ?? e.url, availability: 'https://schema.org/InStock' as const }));
  return { '@context': 'https://schema.org', '@type': 'Event', name: e.title, description: `${e.summary}${e.example ? ' '+exampleNote : ''}`, startDate: e.start, ...(e.end && { endDate: e.end }),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', image: [absolute(image,base)], url: e.url,
    location: { '@type': 'Place', name: e.venue.name, address: { '@type': 'PostalAddress', streetAddress: e.venue.address }, geo: { '@type': 'GeoCoordinates', latitude: e.venue.lat, longitude: e.venue.lng } },
    organizer: { '@type': 'Organization', '@id': absolute('/#organization',base), name: site.name, url: absolute('/',base) }, ...(offers.length && { offers }),
  };
}
export function breadcrumbJsonLd(items: {name: string; href: string}[], base: string | URL): WithContext<BreadcrumbList> {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{name:'Domov',href:'/'},...items].map((item,i) => ({ '@type': 'ListItem', position: i+1, name: item.name, item: absolute(item.href,base) })) };
}
