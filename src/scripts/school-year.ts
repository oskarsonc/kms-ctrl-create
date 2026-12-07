/** School year for a date, such as "2026/27". A new one starts on 1 September. */
export function schoolYear(date = new Date()): string {
  const y = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
  return `${y}/${String(y + 1).slice(2)}`;
}
