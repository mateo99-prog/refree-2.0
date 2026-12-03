import test from "node:test";
import assert from "node:assert/strict";
import { pendingRefereeIncome } from "../lib/student-money.ts";

const earnings = [
  { date: "2026-11-08", competition: "regional", amount: 25.48 },
  { date: "2026-11-22", competition: "regional", amount: 31.52 },
  { date: "2026-11-15", competition: "escolar", amount: 12.5 },
  { date: "2026-12-02", competition: "regional", amount: 40 },
];

test("closed months offer one income per competition, not the current month", () => {
  const pending = pendingRefereeIncome(earnings, [], new Date(2026, 11, 3));
  assert.equal(pending.length, 2);
  assert.deepEqual(pending.find(item => item.competition === "regional"), { sourceKey: "referee:regional:2026-11", month: "2026-11", competition: "regional", amount: 57 });
  assert.equal(pending.find(item => item.competition === "escolar")?.amount, 12.5);
});

test("claimed income disappears while the other competition remains", () => {
  const pending = pendingRefereeIncome(earnings, ["referee:regional:2026-11"], new Date(2026, 11, 3));
  assert.deepEqual(pending.map(item => item.sourceKey), ["referee:escolar:2026-11"]);
});
