/** Slovenian count of events: 1 dogodek, 2 dogodka, 3 dogodki, 5 dogodkov (also 101, 102, ...). */
export function dogodki(n: number): string {
  const r = n % 100;
  const word = r === 1 ? 'dogodek' : r === 2 ? 'dogodka' : r === 3 || r === 4 ? 'dogodki' : 'dogodkov';
  return `${n} ${word}`;
}
