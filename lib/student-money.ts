export type MonthlyRefereeEarning = { date: string; competition: "regional" | "escolar"; amount: number };
export type PendingRefereeIncome = { month: string; competition: "regional" | "escolar"; amount: number; sourceKey: string };

export function pendingRefereeIncome(
  earnings: MonthlyRefereeEarning[],
  claimedKeys: string[],
  today = new Date(),
): PendingRefereeIncome[] {
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const claimed = new Set(claimedKeys);
  const cents = new Map<string, number>();
  for (const entry of earnings) {
    const month = entry.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month) || month >= currentMonth || !Number.isFinite(entry.amount)) continue;
    const key = `referee:${entry.competition}:${month}`;
    cents.set(key, (cents.get(key) || 0) + Math.round(entry.amount * 100));
  }
  return [...cents].filter(([key, amount]) => amount > 0 && !claimed.has(key)).map(([sourceKey, amount]) => {
    const [, competition, month] = sourceKey.split(":");
    return { sourceKey, competition: competition as "regional" | "escolar", month, amount: amount / 100 };
  }).sort((a, b) => b.month.localeCompare(a.month) || a.competition.localeCompare(b.competition));
}
