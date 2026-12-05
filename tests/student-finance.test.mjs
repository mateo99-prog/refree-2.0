import test from "node:test";
import assert from "node:assert/strict";
import { adjustSavedAmount, goalPercentage, monthlyFinanceSummary } from "../lib/student-finance.ts";

test("monthly income and expenses stay separate and old uncategorized expenses are shown", () => {
  const summary = monthlyFinanceSummary([
    { type: "ingreso", amount: 25.55, date: "2026-12-01" },
    { type: "gasto", amount: 3.45, date: "2026-12-02", category: "Comida" },
    { type: "gasto", amount: 2.05, date: "2026-12-03" },
    { type: "gasto", amount: 100, date: "2026-11-30" },
  ], "2026-12");
  assert.equal(summary.income, 25.55);
  assert.equal(summary.expenses, 5.5);
  assert.deepEqual(summary.categories, [{ category: "Comida", amount: 3.45 }, { category: "Otros", amount: 2.05 }]);
});

test("goal contributions and withdrawals do not overdraw the tracked amount", () => {
  assert.equal(adjustSavedAmount(10.2, 0.3, "add"), 10.5);
  assert.equal(adjustSavedAmount(10.5, 0.5, "remove"), 10);
  assert.equal(adjustSavedAmount(10, 11, "remove"), null);
  assert.equal(adjustSavedAmount(10, -1, "add"), null);
  assert.equal(goalPercentage(25, 100), 25);
  assert.equal(goalPercentage(120, 100), 100);
});
