import { studentEventOccurs, studentTaskOccurs, type StudentData } from "@/components/student-hub";

export type StudentReminder = {
  match_id: string;
  match_at: string;
  notify_at: string;
  title: string;
  body: string;
  url: string;
};

const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// The existing push queue also handles student alerts. Its match_at column is
// the end of the occurrence, so reminders remain eligible throughout that day.
export function makeStudentReminders(student: StudentData | undefined, now = new Date()): StudentReminder[] {
  if (!student) return [];
  const reminders: StudentReminder[] = [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const add = (id: string, day: Date, notify: Date, title: string, body: string) => {
    const expires = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    if (notify <= now || expires <= now) return;
    reminders.push({ match_id: id, match_at: expires.toISOString(), notify_at: notify.toISOString(), title, body, url: "/?view=estudiante" });
  };
  // One-off exams can be planned a year ahead; repeaters are rolled forward
  // when the app is opened again to keep the database queue bounded.
  for (let offset = 0; offset < 365; offset++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const date = localDay(day);
    for (const event of student.events || []) {
      if (event.repeat !== "No" && offset >= 45) continue;
      if (!studentEventOccurs(event, date)) continue;
      const [hour, minute] = (event.time || "09:00").split(":").map(Number);
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
      for (const daysBefore of new Set([...(event.reminders || []), ...((event.reminders || []).length ? [0] : [])])) {
        if (!Number.isInteger(daysBefore) || daysBefore < 0 || daysBefore > 30) continue;
        const notify = daysBefore === 0
          ? new Date(start.getTime() - (event.time ? 60 : 0) * 60_000)
          : new Date(day.getFullYear(), day.getMonth(), day.getDate() - daysBefore, 9);
        add(`student:event:${event.id}:${date}:${daysBefore}`, day, notify,
          daysBefore ? `${event.kind} en ${daysBefore} día${daysBefore === 1 ? "" : "s"}` : `${event.kind} hoy`,
          `${event.title}${event.subject ? ` · ${event.subject}` : ""}${event.time ? ` · ${event.time}` : ""}`);
      }
    }
    for (const task of student.tasks || []) {
      if (task.repeat !== "No" && offset >= 45) continue;
      if (!studentTaskOccurs(task, date)) continue;
      add(`student:task:${task.id}:${date}`, day,
        new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8),
        task.important ? "Tarea importante para hoy" : "Tarea para hoy", task.title);
    }
    for (const debt of student.debts || []) {
      if (debt.settled || debt.remind !== date) continue;
      add(`student:debt:${debt.id}:${date}`, day,
        new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9),
        "Recordatorio de dinero", "Tienes un recordatorio personal pendiente en RefFlow.");
    }
  }
  return reminders;
}
