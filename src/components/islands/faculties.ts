// Choices for "Fakulteta ali šola" on the member card. Short names are the official ones from the
// Statut Univerze v Mariboru (UM FERI, UM EPF, ...).

export type StickerTone = 'red' | 'pink' | 'yellow' | 'blue' | 'green' | 'ink';

export interface Faculty {
  id: string;
  /** Text on the sticker. */
  short: string;
  full: string;
  tone: StickerTone;
}

export const FACULTIES: Faculty[] = [
  { id: 'feri', short: 'FERI', full: 'Fakulteta za elektrotehniko, računalništvo in informatiko', tone: 'blue' },
  { id: 'epf', short: 'EPF', full: 'Ekonomsko-poslovna fakulteta', tone: 'yellow' },
  { id: 'ff', short: 'FF', full: 'Filozofska fakulteta', tone: 'pink' },
  { id: 'pef', short: 'PEF', full: 'Pedagoška fakulteta', tone: 'green' },
  { id: 'pf', short: 'PF', full: 'Pravna fakulteta', tone: 'red' },
  { id: 'mf', short: 'MF', full: 'Medicinska fakulteta', tone: 'ink' },
  { id: 'fs', short: 'FS', full: 'Fakulteta za strojništvo', tone: 'yellow' },
  { id: 'fnm', short: 'FNM', full: 'Fakulteta za naravoslovje in matematiko', tone: 'blue' },
  { id: 'fgpa', short: 'FGPA', full: 'Fakulteta za gradbeništvo, prometno inženirstvo in arhitekturo', tone: 'pink' },
  { id: 'fkkt', short: 'FKKT', full: 'Fakulteta za kemijo in kemijsko tehnologijo', tone: 'green' },
  { id: 'fzv', short: 'FZV', full: 'Fakulteta za zdravstvene vede', tone: 'red' },
  { id: 'fov', short: 'FOV', full: 'Fakulteta za organizacijske vede', tone: 'ink' },
  { id: 'fl', short: 'FL', full: 'Fakulteta za logistiko', tone: 'blue' },
  { id: 'ft', short: 'FT', full: 'Fakulteta za turizem', tone: 'yellow' },
  { id: 'fvv', short: 'FVV', full: 'Fakulteta za varnostne vede', tone: 'green' },
  { id: 'fe', short: 'FE', full: 'Fakulteta za energetiko', tone: 'pink' },
  { id: 'fkbv', short: 'FKBV', full: 'Fakulteta za kmetijstvo in biosistemske vede', tone: 'red' },
  { id: 'ss', short: 'Srednja šola', full: 'Srednja šola', tone: 'ink' },
];

/** The free-text choice for any school that has no sticker. */
export const OTHER_ID = 'drugo';

