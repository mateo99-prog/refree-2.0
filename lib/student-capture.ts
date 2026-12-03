export type StudentCapture = {
  type: "note" | "task" | "event" | "debt";
  title: string;
  date?: string;
  time?: string;
  eventKind?: string;
  taskKind?: string;
  person?: string;
  amount?: number;
};

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-ES");
const iso = (day: Date) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
const shift = (today: Date, count: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + count, 12);
const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const weekdays = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

function calendarDate(day: number, month: number, year: number, today: Date, explicitYear: boolean) {
  if (!explicitYear && new Date(year, month - 1, day, 12) < shift(today, 0)) year += 1;
  const result = new Date(year, month - 1, day, 12);
  return result.getFullYear() === year && result.getMonth() === month - 1 && result.getDate() === day ? iso(result) : undefined;
}

export function extractStudentDate(text: string, today = new Date()): string | undefined {
  const value = plain(text);
  if (/\bpasado manana\b/.test(value)) return iso(shift(today, 2));
  if (/\bmanana\b/.test(value)) return iso(shift(today, 1));
  if (/\bhoy\b/.test(value)) return iso(shift(today, 0));
  const relative = value.match(/\ben\s+(\d+|un|una)\s+(dia|dias|semana|semanas)\b/);
  if (relative) return iso(shift(today, (relative[1] === "un" || relative[1] === "una" ? 1 : Number(relative[1])) * (relative[2].startsWith("semana") ? 7 : 1)));
  const precise = value.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (precise) return calendarDate(Number(precise[3]), Number(precise[2]), Number(precise[1]), today, true);
  const numeric = value.match(/\b(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?\b/);
  if (numeric) {
    const year = numeric[3] ? Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]) : today.getFullYear();
    return calendarDate(Number(numeric[1]), Number(numeric[2]), year, today, Boolean(numeric[3]));
  }
  const named = value.match(/\b(?:el\s+)?(\d{1,2})\s+de\s+([a-z]+)(?:\s+de\s+(20\d{2}))?\b/);
  if (named) {
    const month = months.findIndex((name) => name === named[2] || name.slice(0, 3) === named[2].slice(0, 3));
    if (month >= 0) return calendarDate(Number(named[1]), month + 1, Number(named[3] || today.getFullYear()), today, Boolean(named[3]));
  }
  const weekday = value.match(/\b(?:el\s+|este\s+|proximo\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\s+que\s+viene)?\b/);
  if (weekday) {
    const target = weekdays.indexOf(weekday[1]);
    const difference = (target - today.getDay() + 7) % 7;
    return iso(shift(today, difference || (/proximo|que viene/.test(weekday[0]) ? 7 : 0)));
  }
  return undefined;
}

export function parseStudentCapture(raw: string, today = new Date()): StudentCapture | undefined {
  const title = raw.trim();
  if (!title) return undefined;
  const value = plain(title);
  const date = extractStudentDate(title, today);
  const timeMatch = value.match(/\ba\s+las?\s+(\d{1,2})(?::(\d{2}))?\b/);
  const hour = timeMatch ? Number(timeMatch[1]) : -1;
  const minute = timeMatch ? Number(timeMatch[2] || 0) : 0;
  const time = hour >= 0 && hour < 24 && minute < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : undefined;
  const debt = title.match(/(.+?)\s+me debe\s+([\d.,]+)\s*€/i);
  if (debt) return { type: "debt", title, person: debt[1].trim(), amount: Number(debt[2].replace(",", ".")), date };
  if (/\b(nota|notas|anota|apunta|idea)\b/.test(value)) return { type: "note", title: title.replace(/^(?:nota|anota|apunta|idea)\s*[:\-]?\s*/i, "") || title };
  const eventKinds: [RegExp, string][] = [
    [/\bexamen(es)?\b/, "Examen"], [/\b(entrega|entregar|fecha limite)\b/, "Entrega"],
    [/\b(cumpleanos|cumple)\b/, "Cumpleaños"], [/\b(cita|reunion)\b/, "Cita"],
    [/\b(partido|entrenamiento|deporte)\b/, "Deporte"], [/\b(clase|concierto|evento)\b/, "Otro"],
  ];
  const eventKind = eventKinds.find(([pattern]) => pattern.test(value))?.[1];
  if (eventKind) return { type: "event", title, eventKind, date, time };
  if (/\b(tarea|deberes|recado|pendiente|hacer|estudiar|repasar|comprar|terminar|enviar|recordar)\b/.test(value))
    return { type: "task", title, date, taskKind: /\bdeberes\b/.test(value) ? "Deberes" : /\brecado\b/.test(value) ? "Recado" : "Tarea" };
  return { type: "note", title };
}

export function extractExamSubject(text: string): string {
  return text.replace(/^\s*examen(?:es)?\s*(?:de|del|:)?\s*/i, "")
    .replace(/\s+(?:(?:el|para|este|próximo|en)\s+.*|(?:mañana|hoy|pasado mañana)(?:\s+.*)?)$/i, "")
    .replace(/^(?:el|para)\s+/i, "")
    .replace(/(?:^|\s)\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?.*$/, "")
    .trim();
}
