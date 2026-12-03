"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, GraduationCap, Plus, Search, Trash2 } from "lucide-react";
import { extractStudentDate, parseStudentCapture } from "@/lib/student-capture";

export type StudentTask = { id: string; title: string; kind: string; date: string; repeat: string; important: boolean; done: string[] };
export type StudentEvent = { id: string; title: string; kind: string; date: string; time: string; end: string; subject: string; syllabus: string; grade: string; place: string; notes: string; repeat: string; reminders: number[]; checklist: string[]; done: boolean };
type Task = StudentTask;
type Event = StudentEvent;
type Habit = { id: string; name: string; target: number; icon: string; checks: Record<string, number> };
type Note = { id: string; title: string; body: string; folder: string; pinned: boolean; updated: string };
type Quick = { id: string; text: string; done: boolean };
type Account = { id: string; name: string; balance: number; icon: string };
type Transaction = { id: string; accountId: string; type: "gasto" | "ingreso"; amount: number; title: string; date: string };
type Debt = { id: string; direction: "me deben" | "debo"; person: string; amount: number; reason: string; date: string; remind: string; settled: boolean };
type StudyBlock = { id: string; date: string; subject: string; title: string; minutes: number; done: boolean; manual: boolean };
type StudyPrefs = { windows: { start: string; end: string; enabled: boolean }[]; pace: "suave" | "normal" | "intenso"; blockMinutes: number; breakMinutes: number; hardSubjects: string[] };
type Schedule = { subjects: string[]; start: string; lessonMinutes: number; lessons: number; breakAfter: number; breakMinutes: number; slots: Record<string, string> };
export type StudentData = { tasks: Task[]; events: Event[]; habits: Habit[]; notes: Note[]; quick: Quick[]; accounts: Account[]; transactions: Transaction[]; debts: Debt[]; blocks: StudyBlock[]; prefs: StudyPrefs; schedule: Schedule };

const days = ["L", "M", "X", "J", "V", "S", "D"];
const defaultPrefs: StudyPrefs = { windows: days.map((_, i) => ({ start: i < 5 ? "16:15" : "10:30", end: i < 5 ? "19:15" : "13:00", enabled: true })), pace: "normal", blockMinutes: 45, breakMinutes: 10, hardSubjects: [] };
const empty: StudentData = { tasks: [], events: [], habits: [], notes: [], quick: [], accounts: [], transactions: [], debts: [], blocks: [], prefs: defaultPrefs, schedule: { subjects: [], start: "08:15", lessonMinutes: 55, lessons: 6, breakAfter: 3, breakMinutes: 30, slots: {} } };
const uid = () => crypto.randomUUID();
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseDate = (s: string) => new Date(`${s}T12:00:00`);
const addDays = (s: string, n: number) => { const d = parseDate(s); d.setDate(d.getDate() + n); return localDate(d); };
const dayIndex = (s: string) => (parseDate(s).getDay() + 6) % 7;
const money = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
const dateLabel = (s: string) => s ? parseDate(s).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "Sin fecha";
const initialTask = (): Task => ({ id: uid(), title: "", kind: "Tarea", date: "", repeat: "No", important: false, done: [] });
const initialEvent = (): Event => ({ id: uid(), title: "", kind: "Examen", date: localDate(), time: "", end: "", subject: "", syllabus: "", grade: "", place: "", notes: "", repeat: "No", reminders: [7, 2, 1], checklist: [], done: false });
const occurrence = (task: Task, date: string) => task.date === date || Boolean(task.date && date >= task.date && (task.repeat === "Cada día" || task.repeat === "L a V" && dayIndex(date) < 5 || task.repeat === "Semanal" && dayIndex(task.date) === dayIndex(date) || task.repeat === "Cada mes" && parseDate(task.date).getDate() === parseDate(date).getDate()));

export function studentEventOccurs(event: StudentEvent, date: string) {
  if (!event.date || date < event.date || event.done) return false;
  if (date === event.date) return true;
  const start = parseDate(event.date), day = parseDate(date);
  switch (event.repeat) {
    case "Cada día": return true;
    case "De lunes a viernes": return dayIndex(date) < 5;
    case "Cada semana": return dayIndex(date) === dayIndex(event.date);
    case "Cada mes": return day.getDate() === start.getDate();
    case "Cada año": return day.getMonth() === start.getMonth() && day.getDate() === start.getDate();
    default: return false;
  }
}
export function studentTaskOccurs(task: StudentTask, date: string) {
  return Boolean(task.date && date >= task.date && occurrence(task, date) && !task.done.includes(date));
}

export function StudentHub({ value, onChange, jump }: { value?: StudentData; onChange: (next: StudentData) => void; jump?: { date: string; tab?: "calendario" | "dinero"; create?: boolean; key: number } }) {
  const data = useMemo(() => ({ ...empty, ...value, prefs: { ...defaultPrefs, ...value?.prefs, windows: value?.prefs?.windows || defaultPrefs.windows }, schedule: { ...empty.schedule, ...value?.schedule } }), [value]);
  const [tab, setTab] = useState<"resumen" | "calendario" | "tareas" | "insti" | "habitos" | "notas" | "dinero">("resumen");
  const [modal, setModal] = useState<"task" | "event" | "habit" | "account" | "transaction" | "debt" | "prefs" | "schedule" | null>(null);
  const [task, setTask] = useState(initialTask);
  const [event, setEvent] = useState(initialEvent);
  const [habit, setHabit] = useState<Habit>({ id: uid(), name: "", target: 1, icon: "📚", checks: {} });
  const [account, setAccount] = useState<Account>({ id: uid(), name: "", balance: 0, icon: "💳" });
  const [transaction, setTransaction] = useState<Transaction>({ id: uid(), accountId: "", type: "gasto", amount: 0, title: "", date: localDate() });
  const [debt, setDebt] = useState<Debt>({ id: uid(), direction: "me deben", person: "", amount: 0, reason: "", date: localDate(), remind: "", settled: false });
  const [search, setSearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [quickText, setQuickText] = useState("");
  const [voiceListening, setVoiceListening] = useState(false);
  const [notesMode, setNotesMode] = useState<"notas" | "rapidas">("notas");
  const [folder, setFolder] = useState("Todas");
  const [selectedNote, setSelectedNote] = useState("");
  const [calendarCursor, setCalendarCursor] = useState(() => new Date());
  const [calendarMode, setCalendarMode] = useState<"Día" | "Semana" | "Mes" | "Año">("Mes");
  const [selectedDate, setSelectedDate] = useState(localDate);
  const [prefsDraft, setPrefsDraft] = useState(defaultPrefs);
  const [scheduleDraft, setScheduleDraft] = useState(empty.schedule);
  const [subjectText, setSubjectText] = useState("");
  const [hardSubjectsText, setHardSubjectsText] = useState("");
  const [captureMessage, setCaptureMessage] = useState("");
  const today = localDate();
  const scheduleSubjects = [...new Set(subjectText.split(",").map(x => x.trim()).filter(Boolean))];
  const change = <K extends keyof StudentData>(key: K, items: StudentData[K]) => onChange({ ...data, [key]: items });
  const openSchedule = () => { setScheduleDraft(data.schedule); setSubjectText(data.schedule.subjects.join(", ")); setModal("schedule"); };
  const openPrefs = () => { setPrefsDraft(data.prefs); setHardSubjectsText(data.prefs.hardSubjects.join(", ")); setModal("prefs"); };
  const openTask = (item?: Task) => { setTask(item || initialTask()); setModal("task"); };
  const openEvent = (item?: Event, kind?: string, date?: string) => { setEvent(item || { ...initialEvent(), kind: kind || "Examen", date: date || today }); setModal("event"); };
  useEffect(() => {
    if (!jump) return;
    setTab(jump.tab || "calendario");
    setSelectedDate(jump.date);
    setCalendarCursor(parseDate(jump.date));
    if (jump.create) openEvent(undefined, "Examen", jump.date);
  }, [jump?.key]);
  const close = () => setModal(null);
  const saveTask = () => { if (!task.title.trim()) return; change("tasks", [task, ...data.tasks.filter(x => x.id !== task.id)]); close(); };
  const saveEvent = () => { if (!event.title.trim() || !event.date) return; change("events", [event, ...data.events.filter(x => x.id !== event.id)]); setSelectedDate(event.date); setCalendarCursor(parseDate(event.date)); setTab("calendario"); setCaptureMessage(`Plan guardado para el ${dateLabel(event.date)}.`); close(); };
  const addQuick = () => { const text = quickText.trim(); if (!text) return; change("quick", [{ id: uid(), text, done: false }, ...data.quick]); setQuickText(""); };
  const captureQuick = () => {
    const parsed = parseStudentCapture(quickText); if (!parsed) return;
    setCaptureMessage("");
    if (parsed.type === "event") {
      if (!parsed.date) {
        setEvent({ ...initialEvent(), title: parsed.title, kind: parsed.eventKind || "Otro", date: "", time: parsed.time || "" });
        setModal("event"); setCaptureMessage("Indica la fecha antes de guardar el plan. No se añadirá a hoy por defecto.");
      } else {
        change("events", [{ ...initialEvent(), title: parsed.title, kind: parsed.eventKind || "Otro", date: parsed.date, time: parsed.time || "" }, ...data.events]);
        setSelectedDate(parsed.date); setCalendarCursor(parseDate(parsed.date)); setTab("calendario");
        setCaptureMessage(`Plan añadido al ${dateLabel(parsed.date)}.`);
      }
    } else if (parsed.type === "task") {
      change("tasks", [{ ...initialTask(), title: parsed.title, kind: parsed.taskKind || "Tarea", date: parsed.date || "" }, ...data.tasks]);
      setTab("tareas"); setCaptureMessage(parsed.date ? `Tarea para el ${dateLabel(parsed.date)}.` : "Tarea añadida sin fecha.");
    } else if (parsed.type === "debt" && parsed.person && Number.isFinite(parsed.amount)) {
      change("debts", [{ id: uid(), direction: "me deben", person: parsed.person, amount: parsed.amount || 0, reason: parsed.title, date: today, remind: parsed.date || "", settled: false }, ...data.debts]);
      setTab("dinero"); setCaptureMessage("Recordatorio añadido en Dinero.");
    } else {
      const note: Note = { id: uid(), title: parsed.title, body: "", folder: "Ideas", pinned: false, updated: new Date().toISOString() };
      change("notes", [note, ...data.notes]); setSelectedNote(note.id); setFolder("Todas"); setNotesMode("notas"); setTab("notas");
      setCaptureMessage("Nota añadida.");
    }
    setQuickText("");
  };
  const startVoice = () => {
    type Recognition = { lang: string; onresult: ((e: { results: { [key: number]: { [key: number]: { transcript: string } } } }) => void) | null; onend: (() => void) | null; start: () => void };
    const speechWindow = window as typeof window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Speech = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Speech) { window.alert("El dictado no está disponible en este navegador."); return; }
    const recognition = new Speech(); recognition.lang = "es-ES";
    recognition.onresult = e => setQuickText(e.results[0][0].transcript);
    recognition.onend = () => setVoiceListening(false);
    setVoiceListening(true); recognition.start();
  };
  const quickTask = () => { const title = quickText.trim(); if (!title) return; const date = extractStudentDate(title) || ""; change("tasks", [{ ...initialTask(), title, date }, ...data.tasks]); setQuickText(""); };
  const saveMoney = () => {
    if (modal === "account" && account.name.trim()) change("accounts", [account, ...data.accounts.filter(x => x.id !== account.id)]);
    else if (modal === "transaction" && transaction.amount > 0 && transaction.accountId) change("transactions", [transaction, ...data.transactions.filter(x => x.id !== transaction.id)]);
    else if (modal === "debt" && debt.amount > 0 && debt.person.trim()) change("debts", [debt, ...data.debts.filter(x => x.id !== debt.id)]);
    else return;
    close();
  };
  const balance = (id: string) => (data.accounts.find(a => a.id === id)?.balance || 0) + data.transactions.filter(t => t.accountId === id).reduce((sum, t) => sum + (t.type === "ingreso" ? t.amount : -t.amount), 0);
  const upcoming = data.events.filter(e => e.date >= today && !e.done).sort((a, b) => a.date.localeCompare(b.date));
  const alerts = upcoming.filter(e => e.reminders.some(n => addDays(e.date, -n) <= today && e.date >= today));
  const dueTasks = data.tasks.filter(t => !t.done.includes(today) && (occurrence(t, today) || !t.date)).length;
  const todaysHabits = data.habits.filter(h => (h.checks[today] || 0) >= h.target).length;
  const scheduledToday = data.blocks.filter(b => b.date === today);
  const matchesSearch = (s: string) => s.toLocaleLowerCase("es").includes(search.toLocaleLowerCase("es"));
  const searchResults = globalSearch.trim() ? [
    ...data.events.filter(e => e.title.toLocaleLowerCase("es").includes(globalSearch.toLocaleLowerCase("es"))).map(e => ({ id: e.id, label: e.title, tab: "calendario" as const, date: e.date })),
    ...data.tasks.filter(t => t.title.toLocaleLowerCase("es").includes(globalSearch.toLocaleLowerCase("es"))).map(t => ({ id: t.id, label: t.title, tab: "tareas" as const, date: t.date })),
    ...data.notes.filter(n => `${n.title} ${n.body}`.toLocaleLowerCase("es").includes(globalSearch.toLocaleLowerCase("es"))).map(n => ({ id: n.id, label: n.title || "Sin título", tab: "notas" as const, date: "" })),
  ].slice(0, 15) : [];
  const shareDay = async () => {
    const text = `${dateLabel(selectedDate)}: ${dayEvents(selectedDate).map(e => `${e.title}${e.time ? ` (${e.time})` : ""}`).join(", ") || "Sin planes"}`;
    if (navigator.share) await navigator.share({ title: "Mi día en RefFlow", text }).catch(() => undefined);
    else { await navigator.clipboard.writeText(text); window.alert("Resumen copiado al portapapeles."); }
  };
  const planStudy = () => {
    const sources = upcoming.filter(e => ["Examen", "Entrega"].includes(e.kind));
    const created: StudyBlock[] = [];
    for (const e of sources) {
      const daysBefore = e.kind === "Examen" ? 7 : 3;
      for (let offset = daysBefore; offset >= 1; offset--) {
        const date = addDays(e.date, -offset);
        if (date < today || !data.prefs.windows[dayIndex(date)]?.enabled) continue;
        const intensity = data.prefs.pace === "suave" ? .7 : data.prefs.pace === "intenso" ? 1.4 : 1;
        const minutes = Math.round(Math.min(data.prefs.blockMinutes, (offset <= 2 ? 60 : 35) * intensity * (data.prefs.hardSubjects.includes(e.subject) ? 1.5 : 1)));
        created.push({ id: uid(), date, subject: e.subject || e.title, title: `Preparar ${e.title}`, minutes, done: false, manual: false });
      }
    }
    change("blocks", [...data.blocks.filter(b => b.manual || b.done), ...created]);
  };
  const tabs = [{ id: "resumen", label: "Resumen" }, { id: "calendario", label: "Calendario" }, { id: "tareas", label: "Tareas" }, { id: "insti", label: "Insti" }, { id: "habitos", label: "Hábitos" }, { id: "notas", label: "Notas" }, { id: "dinero", label: "Dinero" }] as const;
  const monthStart = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1);
  const gridStart = addDays(localDate(monthStart), -dayIndex(localDate(monthStart)));
  const calendarDays = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const dayEvents = (date: string) => data.events.filter(e => studentEventOccurs(e, date));
  const selectedNoteData = data.notes.find(n => n.id === selectedNote);
  const capturePreview = parseStudentCapture(quickText);

  return <div className="student-hub">
    <header className="student-header"><div><span className="student-eyebrow"><GraduationCap size={17} /> MODO ESTUDIANTE</span><h2>Tu día, organizado</h2><p>Estudio, planes y vida diaria, junto a RefFlow.</p></div><button className="student-main-action" onClick={() => openEvent()}> <Plus size={18} /> Añadir plan</button></header>
    <nav className="student-tabs" aria-label="Apartados de Estudiante">{tabs.map(x => <button key={x.id} className={tab === x.id ? "active" : ""} onClick={() => setTab(x.id)}>{x.label}</button>)}</nav>
    <div className="student-global-search"><Search size={17} /><input aria-label="Buscar en Estudiante" placeholder="Buscar planes, tareas o notas…" value={globalSearch} onChange={e => setGlobalSearch(e.target.value)} />{globalSearch && <button onClick={() => setGlobalSearch("")}>Limpiar</button>}</div>
    {globalSearch && <div className="student-panel student-search-results">{searchResults.map(r => <button className="student-row" key={`${r.tab}-${r.id}`} onClick={() => { setTab(r.tab); if (r.date) setSelectedDate(r.date); if (r.tab === "notas") setSelectedNote(r.id); setGlobalSearch(""); }}><strong>{r.label}</strong><small>{r.tab} {dateLabel(r.date)}</small></button>)}{searchResults.length === 0 && <p>Sin resultados.</p>}</div>}
    <form className="student-quick student-global-quick" onSubmit={e => { e.preventDefault(); captureQuick(); }}><input aria-label="Apuntar rápidamente" placeholder="Ej.: examen de Física el 12 de diciembre a las 10:00" value={quickText} onChange={e => { setQuickText(e.target.value); setCaptureMessage(""); }} /><button type="button" className="student-voice" onClick={startVoice}>{voiceListening ? "Escuchando…" : "Dictar"}</button><button type="submit">Apuntar</button></form>
    {(capturePreview || captureMessage) && <p className="student-capture-feedback" role="status">{capturePreview ? `Se guardará como ${capturePreview.type === "event" ? capturePreview.eventKind?.toLowerCase() : capturePreview.type === "task" ? "tarea" : capturePreview.type === "debt" ? "deuda" : "nota"}${capturePreview.date ? ` el ${dateLabel(capturePreview.date)}` : capturePreview.type === "event" ? "; te pediré la fecha antes de guardarlo" : capturePreview.type === "task" ? " sin fecha" : ""}.` : captureMessage}</p>}
    {alerts.length > 0 && <div className="student-alerts" role="status">Próximamente: {alerts.slice(0, 3).map(e => `${e.title} (${dateLabel(e.date)})`).join(" · ")}</div>}

    {tab === "resumen" && <div className="student-stack"><div className="student-summary-grid">
      <button onClick={() => setTab("tareas")}><small>TAREAS PENDIENTES</small><strong>{dueTasks}</strong><span>Para hoy o sin fecha</span></button>
      <button onClick={() => setTab("insti")}><small>ESTUDIO HOY</small><strong>{scheduledToday.reduce((n, b) => n + b.minutes, 0)} min</strong><span>{scheduledToday.filter(b => b.done).length} de {scheduledToday.length} bloques hechos</span></button>
      <button onClick={() => setTab("habitos")}><small>HÁBITOS</small><strong>{todaysHabits}/{data.habits.length}</strong><span>Completados hoy</span></button>
    </div><div className="student-panel"><h3>Lo próximo</h3>{upcoming.slice(0, 5).map(e => <button className="student-row" key={e.id} onClick={() => openEvent(e)}><span className="student-badge">{dateLabel(e.date)}</span><strong>{e.title}</strong><small>{e.kind}{e.subject ? ` · ${e.subject}` : ""}</small></button>)}{upcoming.length === 0 && <p>No tienes planes próximos. Añade un examen, entrega o cita.</p>}</div></div>}

    {tab === "calendario" && <div className="student-panel"><div className="student-toolbar"><div><h3>{calendarCursor.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</h3><span>Clases, exámenes, entregas y planes</span></div><div className="student-inline"><button aria-label="Mes anterior" onClick={() => setCalendarCursor(new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1))}><ChevronLeft size={18} /></button><button onClick={() => { setCalendarCursor(new Date()); setSelectedDate(today); }}>Hoy</button><button aria-label="Mes siguiente" onClick={() => setCalendarCursor(new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1))}><ChevronRight size={18} /></button></div></div><div className="student-inline student-view-tabs">{(["Día", "Semana", "Mes", "Año"] as const).map(x => <button key={x} className={calendarMode === x ? "active" : ""} onClick={() => setCalendarMode(x)}>{x}</button>)}</div>
      {calendarMode === "Mes" && <div className="student-calendar"><div className="student-weekdays">{days.map(x => <span key={x}>{x}</span>)}</div><div className="student-calendar-grid">{calendarDays.map(date => <button key={date} className={`${date === selectedDate ? "active" : ""} ${parseDate(date).getMonth() !== calendarCursor.getMonth() ? "muted" : ""}`} onClick={() => setSelectedDate(date)}><span>{parseDate(date).getDate()}</span>{dayEvents(date).length > 0 && <i>{dayEvents(date).length}</i>}{Object.keys(data.schedule.slots).some(k => k.startsWith(`${dayIndex(date)}-`)) && <small>Clase</small>}</button>)}</div></div>}
      {calendarMode === "Semana" && <div className="student-week-list">{Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i - dayIndex(selectedDate))).map(date => <button key={date} onClick={() => setSelectedDate(date)} className={date === selectedDate ? "active" : ""}>{dateLabel(date)} <small>{dayEvents(date).length} planes</small></button>)}</div>}
      {calendarMode === "Año" && <div className="student-year-grid">{Array.from({ length: 12 }, (_, i) => <button key={i} onClick={() => { setCalendarCursor(new Date(calendarCursor.getFullYear(), i, 1)); setCalendarMode("Mes"); }}>{new Date(calendarCursor.getFullYear(), i, 1).toLocaleDateString("es-ES", { month: "long" })}<small>{data.events.filter(e => parseDate(e.date).getFullYear() === calendarCursor.getFullYear() && parseDate(e.date).getMonth() === i).length} planes</small></button>)}</div>}
      <div className="student-toolbar student-day-heading"><h3>{parseDate(selectedDate).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}</h3><div className="student-inline"><button onClick={() => void shareDay()}>Compartir</button><button onClick={() => openEvent(undefined, "Otro", selectedDate)}><Plus size={16} /> Añadir</button></div></div>
      {Object.entries(data.schedule.slots).filter(([key]) => key.startsWith(`${dayIndex(selectedDate)}-`)).sort().map(([key, subject]) => <div className="student-row" key={key}><span className="student-badge">Clase</span><strong>{subject}</strong></div>)}
      {dayEvents(selectedDate).sort((a, b) => a.time.localeCompare(b.time)).map(e => <button className="student-row" key={e.id} onClick={() => openEvent(e)}><span className="student-badge">{e.time || e.kind}</span><strong>{e.title}</strong><small>{e.subject || e.place}</small></button>)}
      {dayEvents(selectedDate).length === 0 && <p>No hay planes para este día.</p>}
      <button className="student-secondary" onClick={openSchedule}>Editar horario fijo</button>
    </div>}

    {tab === "tareas" && <div className="student-panel"><div className="student-toolbar"><div><h3>Tareas</h3><span>{data.tasks.filter(t => !t.done.includes(today)).length} pendientes</span></div><button onClick={() => openTask()}><Plus size={16} /> Nueva tarea</button></div><form className="student-quick" onSubmit={e => { e.preventDefault(); quickTask(); }}><input aria-label="Añadir pendiente" placeholder="Añadir pendiente (hoy o mañana)…" value={quickText} onChange={e => setQuickText(e.target.value)} /><button type="submit">Añadir</button></form><div className="student-inline student-filter"><Search size={16} /><input aria-label="Buscar tareas" placeholder="Buscar tareas" value={search} onChange={e => setSearch(e.target.value)} /></div>
      {data.tasks.filter(t => matchesSearch(t.title)).sort((a, b) => Number(a.done.includes(today)) - Number(b.done.includes(today))).map(t => <div className="student-row" key={t.id}><input type="checkbox" aria-label={`Completar ${t.title}`} checked={t.done.includes(today)} onChange={() => change("tasks", data.tasks.map(x => x.id === t.id ? { ...x, done: x.done.includes(today) ? x.done.filter(d => d !== today) : [...x.done, today] } : x))} /><button className="student-row-main" onClick={() => openTask(t)}><strong>{t.important ? "★ " : ""}{t.title}</strong><small>{t.kind} · {t.repeat !== "No" ? t.repeat : dateLabel(t.date)}</small></button></div>)}{data.tasks.length === 0 && <p>Escribe arriba para crear tu primera tarea.</p>}</div>}

    {tab === "insti" && <div className="student-stack"><div className="student-panel"><div className="student-toolbar"><div><h3>Plan de estudio</h3><span>Próximo examen: {upcoming.find(e => e.kind === "Examen")?.title || "ninguno"}</span></div><button onClick={() => openEvent(undefined, "Examen")}><Plus size={16} /> Examen</button></div><div className="student-inline student-actions"><button onClick={openPrefs}>Preferencias</button><button onClick={openSchedule}>Horario de clases</button><button className="student-main-action" onClick={planStudy}>Generar plan</button></div><p>El plan reparte bloques antes de los exámenes y entregas según tus horas y ritmo. Puedes añadir o mover bloques a mano.</p></div>
      {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map(date => <div className="student-panel student-study-day" key={date}><div className="student-toolbar"><h3>{date === today ? "Hoy" : dateLabel(date)} <small>{data.prefs.windows[dayIndex(date)]?.enabled ? `${data.prefs.windows[dayIndex(date)].start}–${data.prefs.windows[dayIndex(date)].end}` : "Descanso"}</small></h3><button onClick={() => change("blocks", [...data.blocks, { id: uid(), date, subject: "", title: "Estudio libre", minutes: data.prefs.blockMinutes, done: false, manual: true }])}><Plus size={16} /> Bloque</button></div>{data.blocks.filter(b => b.date === date).map(b => <div className="student-row" key={b.id}><input type="checkbox" aria-label={`Completar ${b.title}`} checked={b.done} onChange={() => change("blocks", data.blocks.map(x => x.id === b.id ? { ...x, done: !x.done } : x))} /><input aria-label="Nombre del bloque" value={b.title} onChange={e => change("blocks", data.blocks.map(x => x.id === b.id ? { ...x, title: e.target.value } : x))} /><input aria-label="Minutos" type="number" min="5" max="240" value={b.minutes} onChange={e => change("blocks", data.blocks.map(x => x.id === b.id ? { ...x, minutes: Number(e.target.value) || 5 } : x))} /><button aria-label="Mover un día" onClick={() => change("blocks", data.blocks.map(x => x.id === b.id ? { ...x, date: addDays(x.date, 1), manual: true } : x))}>+1 día</button><button aria-label="Quitar bloque" onClick={() => change("blocks", data.blocks.filter(x => x.id !== b.id))}><Trash2 size={16} /></button></div>)}{!data.blocks.some(b => b.date === date) && <p>Sin bloques.</p>}</div>)}
    </div>}

    {tab === "habitos" && <div className="student-panel"><div className="student-toolbar"><div><h3>Hábitos</h3><span>{todaysHabits} de {data.habits.length} completados hoy</span></div><button onClick={() => { setHabit({ id: uid(), name: "", target: 1, icon: "📚", checks: {} }); setModal("habit"); }}><Plus size={16} /> Nuevo hábito</button></div>{data.habits.map(h => <div className="student-row" key={h.id}><span className="student-habit-icon">{h.icon}</span><button className="student-row-main" onClick={() => { setHabit(h); setModal("habit"); }}><strong>{h.name}</strong><small>{h.checks[today] || 0} de {h.target} hoy · {Object.values(h.checks).filter(v => v >= h.target).length} días completados</small></button><button onClick={() => change("habits", data.habits.map(x => x.id === h.id ? { ...x, checks: { ...x.checks, [today]: Math.min(x.target, (x.checks[today] || 0) + 1) } } : x))}>+1</button></div>)}{data.habits.length === 0 && <p>Empieza por algo pequeño: leer, beber agua o hacer ejercicio.</p>}</div>}

    {tab === "notas" && <div className="student-panel"><div className="student-toolbar"><h3>Notas</h3><button onClick={() => { const n: Note = { id: uid(), title: "", body: "", folder: "Sin carpeta", pinned: false, updated: new Date().toISOString() }; change("notes", [n, ...data.notes]); setSelectedNote(n.id); setNotesMode("notas"); }}><Plus size={16} /> Nueva nota</button></div><div className="student-inline student-view-tabs"><button className={notesMode === "notas" ? "active" : ""} onClick={() => setNotesMode("notas")}>Notas</button><button className={notesMode === "rapidas" ? "active" : ""} onClick={() => setNotesMode("rapidas")}>Rápidas</button></div>
      {notesMode === "rapidas" ? <><form className="student-quick" onSubmit={e => { e.preventDefault(); addQuick(); }}><input aria-label="Nota rápida" placeholder="Apunta algo y pulsa Intro" value={quickText} onChange={e => setQuickText(e.target.value)} /><button type="submit">Añadir</button></form>{data.quick.map(q => <div className="student-row" key={q.id}><input type="checkbox" checked={q.done} aria-label={`Completar ${q.text}`} onChange={() => change("quick", data.quick.map(x => x.id === q.id ? { ...x, done: !x.done } : x))} /><span className="student-row-main">{q.text}</span><button aria-label="Quitar nota rápida" onClick={() => change("quick", data.quick.filter(x => x.id !== q.id))}><Trash2 size={16} /></button></div>)}</> : <><div className="student-inline student-view-tabs">{["Todas", "Ideas", "Listas", "Trabajo", "Clases"].map(f => <button key={f} className={folder === f ? "active" : ""} onClick={() => setFolder(f)}>{f}</button>)}</div><div className="student-notes-layout"><div className="student-note-list">{data.notes.filter(n => folder === "Todas" || n.folder === folder).sort((a, b) => Number(b.pinned) - Number(a.pinned)).map(n => <button className={selectedNote === n.id ? "active" : ""} key={n.id} onClick={() => setSelectedNote(n.id)}>{n.pinned ? "📌 " : ""}{n.title || "Sin título"}<small>{n.folder}</small></button>)}</div>{selectedNoteData ? <div className="student-editor"><input aria-label="Título de la nota" placeholder="Título" value={selectedNoteData.title} onChange={e => change("notes", data.notes.map(n => n.id === selectedNote ? { ...n, title: e.target.value, updated: new Date().toISOString() } : n))} /><select aria-label="Carpeta" value={selectedNoteData.folder} onChange={e => change("notes", data.notes.map(n => n.id === selectedNote ? { ...n, folder: e.target.value } : n))}>{["Sin carpeta", "Ideas", "Listas", "Trabajo", "Clases"].map(f => <option key={f}>{f}</option>)}</select><textarea aria-label="Contenido de la nota" placeholder="Escribe aquí…" rows={12} value={selectedNoteData.body} onChange={e => change("notes", data.notes.map(n => n.id === selectedNote ? { ...n, body: e.target.value, updated: new Date().toISOString() } : n))} /><div className="student-inline"><button onClick={() => change("notes", data.notes.map(n => n.id === selectedNote ? { ...n, pinned: !n.pinned } : n))}>{selectedNoteData.pinned ? "Desfijar" : "Fijar"}</button><button onClick={() => { change("tasks", [{ ...initialTask(), title: selectedNoteData.title || "Revisar nota" }, ...data.tasks]); setTab("tareas"); }}>A Tareas</button><button onClick={() => { if (!window.confirm("¿Eliminar esta nota?")) return; change("notes", data.notes.filter(n => n.id !== selectedNote)); setSelectedNote(""); }}>Borrar</button></div></div> : <p>Elige una nota o crea una nueva.</p>}</div></>}
    </div>}

    {tab === "dinero" && <div className="student-stack"><div className="student-summary-grid"><div><small>LO QUE TIENES</small><strong>{money(data.accounts.reduce((n, a) => n + balance(a.id), 0))}</strong></div><div><small>ME DEBEN</small><strong>{money(data.debts.filter(d => !d.settled && d.direction === "me deben").reduce((n, d) => n + d.amount, 0))}</strong></div><div><small>DEBO</small><strong>{money(data.debts.filter(d => !d.settled && d.direction === "debo").reduce((n, d) => n + d.amount, 0))}</strong></div></div><div className="student-panel"><div className="student-toolbar"><h3>Mis cuentas</h3><button onClick={() => { setAccount({ id: uid(), name: "", balance: 0, icon: "💳" }); setModal("account"); }}><Plus size={16} /> Cuenta</button></div>{data.accounts.map(a => <div className="student-row" key={a.id}><span className="student-habit-icon">{a.icon}</span><button className="student-row-main" onClick={() => { setAccount(a); setModal("account"); }}><strong>{a.name}</strong><small>Saldo actual</small></button><strong>{money(balance(a.id))}</strong></div>)}<div className="student-inline student-actions"><button onClick={() => { setTransaction({ id: uid(), accountId: data.accounts[0]?.id || "", type: "gasto", amount: 0, title: "", date: today }); setModal("transaction"); }}>Apuntar gasto</button><button onClick={() => { setTransaction({ id: uid(), accountId: data.accounts[0]?.id || "", type: "ingreso", amount: 0, title: "", date: today }); setModal("transaction"); }}>Apuntar ingreso</button></div>{data.transactions.slice(0, 20).map(t => <div className="student-row" key={t.id}><span className="student-badge">{dateLabel(t.date)}</span><strong className="student-row-main">{t.title || t.type}</strong><span>{t.type === "gasto" ? "−" : "+"}{money(t.amount)}</span><button aria-label="Borrar movimiento" onClick={() => { if (window.confirm("¿Eliminar este movimiento?")) change("transactions", data.transactions.filter(x => x.id !== t.id)); }}><Trash2 size={16} /></button></div>)}</div><div className="student-panel"><div className="student-toolbar"><h3>Me deben · Debo</h3><button onClick={() => { setDebt({ id: uid(), direction: "me deben", person: "", amount: 0, reason: "", date: today, remind: "", settled: false }); setModal("debt"); }}><Plus size={16} /> Apuntar</button></div>{data.debts.map(d => <div className="student-row" key={d.id}><input type="checkbox" aria-label={`Marcar pagado ${d.person}`} checked={d.settled} onChange={() => change("debts", data.debts.map(x => x.id === d.id ? { ...x, settled: !x.settled } : x))} /><button className="student-row-main" onClick={() => { setDebt(d); setModal("debt"); }}><strong>{d.person} · {money(d.amount)}</strong><small>{d.direction} · {d.reason || dateLabel(d.date)}</small></button></div>)}{data.debts.length === 0 && <p>Sin deudas pendientes.</p>}</div></div>}

    {modal && <div className="student-modal-backdrop" onClick={close}><div className="student-modal" role="dialog" aria-modal="true" aria-label="Editar estudiante" onClick={e => e.stopPropagation()}><div className="student-toolbar"><h3>{({ task: "Tarea", event: "Plan o examen", habit: "Hábito", account: "Cuenta", transaction: "Movimiento", debt: "Deuda", prefs: "Preferencias de estudio", schedule: "Horario semanal" } as const)[modal]}</h3><button onClick={close}>Cerrar</button></div>
      {modal === "event" && !event.date && <p className="student-date-needed">Indica una fecha para este plan. No se añadirá al día de hoy automáticamente.</p>}
      {modal === "task" && <form onSubmit={e => { e.preventDefault(); saveTask(); }} className="student-form"><label>Qué tienes que hacer<input required value={task.title} onChange={e => setTask({ ...task, title: e.target.value })} /></label><label>Tipo<select value={task.kind} onChange={e => setTask({ ...task, kind: e.target.value })}>{["Tarea", "Deberes", "Recado"].map(x => <option key={x}>{x}</option>)}</select></label><label>Fecha<input type="date" value={task.date} onChange={e => setTask({ ...task, date: e.target.value })} /></label><label>Repetir<select value={task.repeat} onChange={e => setTask({ ...task, repeat: e.target.value })}>{["No", "Cada día", "Semanal", "L a V", "Cada mes"].map(x => <option key={x}>{x}</option>)}</select></label><label className="student-check"><input type="checkbox" checked={task.important} onChange={e => setTask({ ...task, important: e.target.checked })} /> Importante</label><div className="student-inline"><button type="submit" className="student-main-action">Guardar</button>{data.tasks.some(t => t.id === task.id) && <button type="button" onClick={() => { if (window.confirm("¿Eliminar tarea?")) { change("tasks", data.tasks.filter(t => t.id !== task.id)); close(); } }}>Eliminar</button>}</div></form>}
      {modal === "event" && <form onSubmit={e => { e.preventDefault(); saveEvent(); }} className="student-form"><label>Título<input required value={event.title} onChange={e => setEvent({ ...event, title: e.target.value })} /></label><label>Tipo<select value={event.kind} onChange={e => setEvent({ ...event, kind: e.target.value })}>{["Examen", "Entrega", "Clase", "Proyecto", "Cita", "Cumpleaños", "Deporte", "Quedada", "Trabajo", "Recordatorio", "Otro"].map(x => <option key={x}>{x}</option>)}</select></label><div className="student-two"><label>Fecha<input required type="date" value={event.date} onChange={e => setEvent({ ...event, date: e.target.value })} /></label><label>Hora<input type="time" value={event.time} onChange={e => setEvent({ ...event, time: e.target.value })} /></label></div><label>Asignatura<input value={event.subject} onChange={e => setEvent({ ...event, subject: e.target.value })} /></label><label>Temario o detalles<textarea rows={2} value={event.syllabus} onChange={e => setEvent({ ...event, syllabus: e.target.value })} /></label><label>Lugar<input value={event.place} onChange={e => setEvent({ ...event, place: e.target.value })} /></label><label>Nota obtenida<input value={event.grade} onChange={e => setEvent({ ...event, grade: e.target.value })} /></label><label>Repetir<select value={event.repeat} onChange={e => setEvent({ ...event, repeat: e.target.value })}>{["No", "Cada día", "De lunes a viernes", "Cada semana", "Cada mes", "Cada año"].map(x => <option key={x}>{x}</option>)}</select></label><label>Avisarme antes<select value={event.reminders[0] ?? 0} onChange={e => setEvent({ ...event, reminders: Number(e.target.value) ? [Number(e.target.value)] : [] })}><option value="0">Sin aviso</option><option value="1">1 día</option><option value="2">2 días</option><option value="7">1 semana</option></select></label><label>Notas<textarea rows={2} value={event.notes} onChange={e => setEvent({ ...event, notes: e.target.value })} /></label><label className="student-check"><input type="checkbox" checked={event.done} onChange={e => setEvent({ ...event, done: e.target.checked })} /> Completado</label><div className="student-inline"><button type="submit" className="student-main-action">Guardar</button>{data.events.some(x => x.id === event.id) && <button type="button" onClick={() => { if (window.confirm("¿Eliminar plan?")) { change("events", data.events.filter(x => x.id !== event.id)); close(); } }}>Eliminar</button>}</div></form>}
      {modal === "habit" && <form onSubmit={e => { e.preventDefault(); if (!habit.name.trim()) return; change("habits", [habit, ...data.habits.filter(x => x.id !== habit.id)]); close(); }} className="student-form"><label>Nombre<input required value={habit.name} onChange={e => setHabit({ ...habit, name: e.target.value })} /></label><label>Veces al día<input type="number" min="1" max="12" value={habit.target} onChange={e => setHabit({ ...habit, target: Number(e.target.value) || 1 })} /></label><label>Icono<select value={habit.icon} onChange={e => setHabit({ ...habit, icon: e.target.value })}>{["📚", "💧", "🏋️", "🌙", "❤️", "⭐", "🏃"].map(x => <option key={x}>{x}</option>)}</select></label><div className="student-inline"><button type="submit" className="student-main-action">Guardar</button>{data.habits.some(x => x.id === habit.id) && <button type="button" onClick={() => { if (window.confirm("¿Eliminar hábito?")) { change("habits", data.habits.filter(x => x.id !== habit.id)); close(); } }}>Eliminar</button>}</div></form>}
      {modal === "account" && <form onSubmit={e => { e.preventDefault(); saveMoney(); }} className="student-form"><label>Nombre<input required value={account.name} onChange={e => setAccount({ ...account, name: e.target.value })} /></label><label>Saldo inicial<input type="number" step="0.01" value={account.balance} onChange={e => setAccount({ ...account, balance: Number(e.target.value) || 0 })} /></label><label>Tipo<select value={account.icon} onChange={e => setAccount({ ...account, icon: e.target.value })}>{["💳", "💵", "📱", "🐷", "🏦", "🎁"].map(x => <option key={x}>{x}</option>)}</select></label><button type="submit" className="student-main-action">Guardar cuenta</button></form>}
      {modal === "transaction" && <form onSubmit={e => { e.preventDefault(); saveMoney(); }} className="student-form"><label>Tipo<select value={transaction.type} onChange={e => setTransaction({ ...transaction, type: e.target.value as Transaction["type"] })}><option value="gasto">Gasto</option><option value="ingreso">Ingreso</option></select></label><label>Cuenta<select required value={transaction.accountId} onChange={e => setTransaction({ ...transaction, accountId: e.target.value })}>{data.accounts.length === 0 && <option value="">Añade una cuenta primero</option>}{data.accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Cantidad (€)<input required type="number" min="0.01" step="0.01" value={transaction.amount || ""} onChange={e => setTransaction({ ...transaction, amount: Number(e.target.value) })} /></label><label>Concepto<input value={transaction.title} onChange={e => setTransaction({ ...transaction, title: e.target.value })} /></label><label>Fecha<input type="date" value={transaction.date} onChange={e => setTransaction({ ...transaction, date: e.target.value })} /></label><button type="submit" className="student-main-action">Guardar movimiento</button></form>}
      {modal === "debt" && <form onSubmit={e => { e.preventDefault(); saveMoney(); }} className="student-form"><label>Tipo<select value={debt.direction} onChange={e => setDebt({ ...debt, direction: e.target.value as Debt["direction"] })}><option>me deben</option><option>debo</option></select></label><label>Quién<input required value={debt.person} onChange={e => setDebt({ ...debt, person: e.target.value })} /></label><label>Cantidad (€)<input required type="number" min="0.01" step="0.01" value={debt.amount || ""} onChange={e => setDebt({ ...debt, amount: Number(e.target.value) })} /></label><label>Por qué<input value={debt.reason} onChange={e => setDebt({ ...debt, reason: e.target.value })} /></label><label>Recordar el día<input type="date" value={debt.remind} onChange={e => setDebt({ ...debt, remind: e.target.value })} /></label><button type="submit" className="student-main-action">Guardar deuda</button></form>}
      {modal === "prefs" && <div className="student-form"><p>Horas disponibles para estudiar cada día</p>{days.map((label, i) => <div className="student-pref-row" key={i}><label><input type="checkbox" checked={prefsDraft.windows[i]?.enabled ?? true} onChange={e => setPrefsDraft({ ...prefsDraft, windows: prefsDraft.windows.map((w, j) => j === i ? { ...w, enabled: e.target.checked } : w) })} /> {label}</label><input aria-label={`Inicio ${label}`} type="time" value={prefsDraft.windows[i]?.start || "16:15"} onChange={e => setPrefsDraft({ ...prefsDraft, windows: prefsDraft.windows.map((w, j) => j === i ? { ...w, start: e.target.value } : w) })} /><input aria-label={`Fin ${label}`} type="time" value={prefsDraft.windows[i]?.end || "19:15"} onChange={e => setPrefsDraft({ ...prefsDraft, windows: prefsDraft.windows.map((w, j) => j === i ? { ...w, end: e.target.value } : w) })} /></div>)}<label>Ritmo<select value={prefsDraft.pace} onChange={e => setPrefsDraft({ ...prefsDraft, pace: e.target.value as StudyPrefs["pace"] })}><option value="suave">Suave</option><option value="normal">Normal</option><option value="intenso">Intenso</option></select></label><div className="student-two"><label>Bloque (min)<input type="number" min="15" max="120" value={prefsDraft.blockMinutes} onChange={e => setPrefsDraft({ ...prefsDraft, blockMinutes: Number(e.target.value) || 45 })} /></label><label>Descanso (min)<input type="number" min="0" max="30" value={prefsDraft.breakMinutes} onChange={e => setPrefsDraft({ ...prefsDraft, breakMinutes: Number(e.target.value) || 0 })} /></label></div><label>Asignaturas que cuestan más (separadas por comas)<input value={hardSubjectsText} onChange={e => setHardSubjectsText(e.target.value)} /></label><button className="student-main-action" onClick={() => { change("prefs", { ...prefsDraft, hardSubjects: [...new Set(hardSubjectsText.split(",").map(x => x.trim()).filter(Boolean))] }); close(); }}>Guardar preferencias</button></div>}
      {modal === "schedule" && <div className="student-form">
        <p>Horario de clases fijo (lunes a viernes)</p>
        <div className="student-two">
          <label>Primera clase<input type="time" value={scheduleDraft.start} onChange={e => setScheduleDraft({ ...scheduleDraft, start: e.target.value })} /></label>
          <label>Minutos por clase<input type="number" min="20" max="120" value={scheduleDraft.lessonMinutes} onChange={e => setScheduleDraft({ ...scheduleDraft, lessonMinutes: Number(e.target.value) || 55 })} /></label>
          <label>Clases al día<input type="number" min="1" max="10" value={scheduleDraft.lessons} onChange={e => setScheduleDraft({ ...scheduleDraft, lessons: Math.min(10, Number(e.target.value) || 6) })} /></label>
          <label>Recreo tras clase<input type="number" min="0" max="10" value={scheduleDraft.breakAfter} onChange={e => setScheduleDraft({ ...scheduleDraft, breakAfter: Number(e.target.value) || 0 })} /></label>
          <label>Recreo (min)<input type="number" min="0" max="90" value={scheduleDraft.breakMinutes} onChange={e => setScheduleDraft({ ...scheduleDraft, breakMinutes: Number(e.target.value) || 0 })} /></label>
        </div>
        <label>Asignaturas (separadas por comas)
          <input value={subjectText} onChange={e => setSubjectText(e.target.value)} placeholder="Matemáticas, Física, Historia…" />
        </label>
        <small>Escribe una coma entre asignaturas; después podrás seleccionarlas en cada clase.</small>
        <div className="student-schedule-grid"><span />{days.slice(0, 5).map(d => <strong key={d}>{d}</strong>)}
          {Array.from({ length: scheduleDraft.lessons }, (_, i) => <div className="student-schedule-row" key={i}><span>{i + 1}ª</span>{days.slice(0, 5).map((_, day) => <select aria-label={`${days[day]} ${i + 1}ª`} key={day} value={scheduleDraft.slots[`${day}-${i}`] || ""} onChange={e => setScheduleDraft({ ...scheduleDraft, slots: { ...scheduleDraft.slots, [`${day}-${i}`]: e.target.value } })}><option value="">—</option>{scheduleSubjects.map(s => <option key={s}>{s}</option>)}</select>)}</div>)}
        </div>
        <button className="student-main-action" onClick={() => { change("schedule", { ...scheduleDraft, subjects: scheduleSubjects, slots: Object.fromEntries(Object.entries(scheduleDraft.slots).filter(([, subject]) => scheduleSubjects.includes(subject))) }); close(); }}>Guardar horario</button>
      </div>}
    </div></div>}
  </div>;
}
