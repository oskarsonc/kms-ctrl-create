import type { HoursRule } from '../lib/hours';

/** A value that is a stand-in for the prototype. The UI shows a "primer" tag next to it. */
export interface Example<T> {
  value: T;
  example: true;
}

export interface Benefit {
  title: string;
  description: string;
  example: boolean;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface Site {
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  founded: number;
  address: { street: string; postalCode: string; city: string; country: string; full: string };
  geo: { lat: number; lng: number };
  email: string;
  phone: Example<string>;
  hours: HoursRule[];
  socials: { facebook: string; instagram: string; youtube: string };
  joinUrl: string;
  formerSite: string;
  stats: { members: number; projects2023: number; activists: number };
  eligibility: string[];
  benefits: Benefit[];
  nav: NavItem[];
  partners: { name: string; url: string }[];
}

export const site: Site = {
  name: 'Klub mariborskih študentov',
  shortName: 'KMŠ',
  tagline: 'Ftrgana družina mladih iz Maribora',
  description:
    'Klub mariborskih študentov (KMŠ) je skupnost mladih, ki že od leta 1996 popestri in izboljša študentski vsakdan v Mariboru: dogodki, koncerti, izobraževanja, šport, potovanja in prostovoljstvo.',
  founded: 1996,
  address: {
    street: 'Vetrinjska ulica 30',
    postalCode: '2000',
    city: 'Maribor',
    country: 'SI',
    full: 'Vetrinjska ulica 30, 2000 Maribor',
  },
  geo: { lat: 46.5595685, lng: 15.6480449 },
  email: 'info@klub-kms.si',
  // No public phone number yet: show a placeholder, tagged "primer".
  phone: { value: '040 000 000', example: true },
  hours: [
    { days: [1, 2, 3, 4], open: '07:30', close: '19:00' },
    { days: [5], open: '07:30', close: '15:00' },
  ],
  socials: {
    facebook: 'https://www.facebook.com/KlubMariborskihStudentov/',
    instagram: 'https://www.instagram.com/klubmariborskihstudentov/',
    youtube: 'https://www.youtube.com/channel/UC2d1WdMgAftMEOMJWur_iBg',
  },
  joinUrl: 'https://studentski-klubi.si/public-forms/jui1g3swbxz',
  formerSite: 'https://www.klub-kms.si/',
  stats: { members: 753, projects2023: 45, activists: 29 },
  eligibility: ['Stalno prebivališče v UE Maribor ali Pesnica', 'Potrdilo o vpisu (fakulteta ali srednja šola)'],
  // The old site has no list of member benefits. These four are plausible examples.
  benefits: [
    {
      title: 'Popusti na dogodkih',
      description: 'Nižja cena vstopnic za Ftrgatev, koncerte in izlete, kot je KMŠ Ski.',
      example: true,
    },
    {
      title: 'Brezplačne delavnice',
      description: 'KMŠ Kreativa, predavanja v Pisarni in izobraževanja brez kotizacije.',
      example: true,
    },
    {
      title: 'Pisarna kot tvoj prostor',
      description: 'Prostor za učenje, delo in druženje na Vetrinjski ulici 30.',
      example: true,
    },
    {
      title: 'Ugodnosti pri partnerjih',
      description: 'Popusti pri lokalnih partnerjih v Mariboru, ob predložitvi članske izkaznice.',
      example: true,
    },
  ],
  nav: [
    { label: 'Dogodki', href: '/dogodki' },
    { label: 'O nas', href: '/o-nas' },
    { label: 'Članstvo', href: '/clanstvo' },
    { label: 'Priložnosti', href: '/priloznosti' },
    { label: 'Kje smo', href: '/kje-smo' },
    { label: 'Novice', href: '/novice' },
  ],
  partners: [
    { name: 'm:job', url: 'https://www.mjob.si/' },
    { name: 'Zveza ŠKIS', url: 'https://skis-zveza.si/' },
    { name: 'Študentska organizacija Slovenije', url: 'http://www.studentska-org.si/' },
    { name: 'Zveza ŠKVS', url: 'https://www.facebook.com/ZvezaSKVS' },
  ],
};
