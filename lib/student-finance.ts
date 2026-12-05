export const EXPENSE_CATEGORIES = ["Comida", "Transporte", "Ocio", "Estudios", "Otros"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

type Movement = { type: "gasto" | "ingreso"; amount: number; date: string; category?: string };

export function monthlyFinanceSummary(movements: Movement[], month: string) {
  const categories = new Map<string, number>();
  let incomeCents = 0;
  let expenseCents = 0;
  for (const movement of movements) {
    if (!movement.date.startsWith(month) || !Number.isFinite(movement.amount) || movement.amount < 0) continue;
    const cents = Math.round(movement.amount * 100);
    if (movement.type === "ingreso") incomeCents += cents;
    else {
      expenseCents += cents;
      const category = EXPENSE_CATEGORIES.includes(movement.category as ExpenseCategory) ? movement.category! : "Otros";
      categories.set(category, (categories.get(category) || 0) + cents);
    }
  }
  return {
    income: incomeCents / 100,
    expenses: expenseCents / 100,
    categories: [...categories].map(([category, cents]) => ({ category, amount: cents / 100 })).sort((a, b) => b.amount - a.amount),
  };
}

export function goalPercentage(saved: number, target: number) {
  if (!Number.isFinite(saved) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round(saved / target * 100)));
}

export function adjustSavedAmount(saved: number, amount: number, direction: "add" | "remove") {
  if (!Number.isFinite(saved) || !Number.isFinite(amount) || saved < 0 || amount <= 0) return null;
  const currentCents = Math.round(saved * 100), amountCents = Math.round(amount * 100);
  if (amountCents <= 0 || direction === "remove" && amountCents > currentCents) return null;
  return (currentCents + (direction === "add" ? amountCents : -amountCents)) / 100;
}
