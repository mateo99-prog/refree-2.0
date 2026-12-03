import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_DAILY_SUMMARY_TIMES, makeDailySummaries } from "../lib/daily-summary.ts";

test("uses each weekday's selected hour and includes games and events", () => {
  const rows = makeDailySummaries({
    matches: [{ date: "2026-12-04", time: "18:30", home: "Toledo", away: "Cuenca" }],
    eventsForDay: date => date === "2026-12-04" ? [{ title: "Examen de Física", time: "10:00" }] : [],
    classesForDay: weekday => weekday === 4 ? ["Matemáticas"] : [],
    times: ["07:00", "07:15", "07:30", "07:45", "08:15", "09:00", "10:00"],
    now: new Date(2026, 11, 3, 12),
    daysAhead: 3,
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].match_id, "daily:2026-12-04");
  assert.equal(new Date(rows[0].notify_at).getHours(), 8);
  assert.match(rows[0].body, /Toledo – Cuenca/);
  assert.match(rows[0].body, /Examen de Física/);
  assert.match(rows[0].body, /Matemáticas/);
  assert.equal(rows[1].match_id, "daily:2026-12-05");
  assert.equal(new Date(rows[1].notify_at).getHours(), 9);
  assert.match(rows[1].body, /no tienes actividades/);
});

test("skips today's elapsed time and keeps a distinct daily id", () => {
  const rows = makeDailySummaries({ matches: [], eventsForDay: () => [], times: DEFAULT_DAILY_SUMMARY_TIMES, now: new Date(2026, 11, 3, 12), daysAhead: 2 });
  assert.deepEqual(rows.map(row => row.match_id), ["daily:2026-12-04"]);
});
