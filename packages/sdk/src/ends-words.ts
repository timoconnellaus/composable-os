const DAY = 24 * 60 * 60 * 1000;

/** How long a membership has left, in words (stage 990). `today` and `ends` are `YYYY-MM-DD`. */
export function endsWords(today: string, ends: string): string | null {
  const days = Math.round((Date.parse(ends) - Date.parse(today)) / DAY);
  if (days < 0) return null;
  if (days === 0) return "Ends today";
  if (days === 1) return "Ends tomorrow";
  return `Ends in ${days} days`;
}
