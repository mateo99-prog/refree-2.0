export const DEFAULT_DAILY_SUMMARY_TIMES = ["08:00", "08:00", "08:00", "08:00", "08:00", "09:00", "09:00"];

type SummaryMatch = { date: string; time: string; home: string; away: string };
type SummaryEvent = { title: string; time?: string };

export type DailySummary = {
  match_id: string;
  match_at: string;
  notify_at: string;
  title: string;
  body: string;
  url: string;
};

const localDay = (day: Date) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;

function describe(items: string[], label: string) {
  if (!items.length) return "";
  return `${label}: ${items.slice(0, 2).join(", ")}${items.length > 2 ? ` y ${items.length - 2} más` : ""}`;
}

export function makeDailySummaries({
  matches,
  eventsForDay,
  classesForDay,
  times,
  now = new Date(),
  daysAhead = 90,
}: {
  matches: SummaryMatch[];
  eventsForDay: (date: string) => SummaryEvent[];
  classesForDay?: (weekday: number) => string[];
  times: readonly string[];
  now?: Date;
  daysAhead?: number;
}): DailySummary[] {
  const byDay = new Map<string, SummaryMatch[]>();
  for (const match of matches) byDay.set(match.date, [...(byDay.get(match.date) || []), match]);
  const rows: DailySummary[] = [];
  for (let offset = 0; offset < daysAhead; offset++) {
    // Noon avoids a missing or repeated midnight when daylight saving changes.
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
    const weekday = (day.getDay() + 6) % 7;
    const time = times[weekday] || DEFAULT_DAILY_SUMMARY_TIMES[weekday];
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) continue;
    const [hour, minute] = time.split(":").map(Number);
    const notify = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
    if (notify <= now) continue;
    const date = localDay(day);
    const games = [...(byDay.get(date) || [])].sort((a, b) => a.time.localeCompare(b.time));
    const events = [...eventsForDay(date)].sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    const classes = classesForDay?.(weekday) || [];
    const parts = [
      describe(games.map(game => `${game.time || "Partido"} ${game.home} – ${game.away}`), "Partidos"),
      describe(events.map(event => `${event.time ? `${event.time} ` : ""}${event.title}`), "Eventos"),
      describe(classes, "Clases"),
    ].filter(Boolean);
    const fullBody = parts.join(" · ") || "Hoy no tienes actividades programadas.";
    const body = fullBody.length > 220 ? `${fullBody.slice(0, 217)}…` : fullBody;
    rows.push({
      match_id: `daily:${date}`,
      // The push queue uses match_at as expiry; do not deliver a stale daily plan hours later.
      match_at: new Date(notify.getTime() + 2 * 60 * 60_000).toISOString(),
      notify_at: notify.toISOString(),
      title: `Tu día en RefFlow · ${day.toLocaleDateString("es-ES", { weekday: "long" })}`,
      body,
      url: "/?view=calendario",
    });
  }
  return rows;
}
