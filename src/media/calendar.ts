const DAYS = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

/** Kalenderdatum för en börsdag: dag 0 = måndag 4 januari 2027, helger hoppas över. */
export function gameDateObj(day: number): Date {
  const weeks = Math.floor(day / 5);
  const rest = day % 5;
  const d = new Date(Date.UTC(2027, 0, 4));
  d.setUTCDate(d.getUTCDate() + weeks * 7 + rest);
  return d;
}

export function gameDate(day: number): string {
  const d = gameDateObj(day);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
