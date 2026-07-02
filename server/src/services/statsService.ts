/** "YYYY-MM-DD" tarihine gün ekler/çıkarır (UTC, tz kaymasız). */
function addDays(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

/**
 * Ardışık gün serisini ve toplam günlük sayısını hesaplar.
 * Seri bugünden geriye sayılır; bugün boşsa dünden başlanır (tam bir gün kaçana
 * kadar seri "canlı" kalır). One-per-day olduğu için toplam = farklı gün sayısı.
 */
export function computeStreak(
  dates: string[],
  today: string,
): { currentStreak: number; totalEntries: number } {
  const set = new Set(dates);
  const totalEntries = set.size;

  let cursor = today;
  if (!set.has(cursor)) {
    cursor = addDays(today, -1);
    if (!set.has(cursor)) return { currentStreak: 0, totalEntries };
  }

  let currentStreak = 0;
  while (set.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }
  return { currentStreak, totalEntries };
}
