"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, GraduationCap, Plus, Search, Trash2 } from "lucide-react";
import { extractExamSubject, parseStudentCapture } from "@/lib/student-capture";
import { pendingRefereeIncome, type MonthlyRefereeEarning } from "@/lib/student-money";
import { accountMovementTotal, adjustSavedAmount, EXPENSE_CATEGORIES, goalPercentage, monthlyFinanceSummary, type AccountTransfer, type ExpenseCategory } from "@/lib/student-finance";

export type StudentTask = { id: string; title: string; kind: string; date: string; repeat: string; important: boolean; done: string[] };
export type StudentEvent = { id: string; title: string; kind: string; date: string; time: string; end: string; subject: string; syllabus: string; grade: string; place: string; notes: string; repeat: string; reminders: number[]; checklist: string[]; done: boolean };
type Task = StudentTask;
type Event = StudentEvent;
type Habit = { id: string; name: string; target: number; icon: string; checks: Record<string, number> };
type Note = { id: string; title: string; body: string; folder: string; pinned: boolean; updated: string };
type Quick = { id: string; text: string; done: boolean };
type Account = { id: string; name: string; balance: number; icon: string };
type Transaction = { id: string; accountId: string; type: "gasto" | "ingreso"; amount: number; title: string; date: string; sourceKey?: string; category?: ExpenseCategory };
type SavingsGoal = { id: string; title: string; target: number; saved: number; targetDate: string };
type Debt = { id: string; direction: "me deben" | "debo"; person: string; amount: number; reason: string; date: string; remind: string; settled: boolean };
type StudyBlock = { id: string; date: string; subject: string; title: string; minutes: number; done: boolean; manual: boolean };
type StudyPrefs = { windows: { start: string; end: string; enabled: boolean }[]; pace: "suave" | "normal" | "intenso"; blockMinutes: number; breakMinutes: number; hardSubjects: string[] };
type Schedule = { subjects: string[]; start: string; lessonMinutes: number; lessons: number; breakAfter: number; breakMinutes: number; slots: Record<string, string> };
export type StudentData = { tasks: Task[]; events: Event[]; habits: Habit[]; notes: Note[]; quick: Quick[]; accounts: Account[]; transactions: Transaction[]; transfers?: AccountTransfer[]; debts: Debt[]; blocks: StudyBlock[]; prefs: StudyPrefs; schedule: Schedule; dismissedIncomeKeys?: string[]; savingsGoals?: SavingsGoal[]; monthlySpendingLimit?: number };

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
const initialEvent = (): Event => ({ id: uid(), title: "", kind: "Examen", date: localDate(), time: "", end: "", subject: "", syllabus: "", grade: "", place: "", notes: "", repeat: "No", reminders: [7, 2, 1], checklist: [], done: false });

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
export function StudentHub({ value, onChange, jump, refereeEarnings = [] }: { value?: StudentData; onChange: (next: StudentData) => void; jump?: { date: string; tab?: "calendario" | "dinero"; create?: boolean; key: number }; refereeEarnings?: MonthlyRefereeEarning[] }) {
  const data = useMemo(() => ({ ...empty, ...value, prefs: { ...defaultPrefs, ...value?.prefs, windows: value?.prefs?.windows || defaultPrefs.windows }, schedule: { ...empty.schedule, ...value?.schedule } }), [value]);
  const [tab, setTab] = useState<"resumen" | "calendario" | "horarios" | "dinero">("resumen");
  const [modal, setModal] = useState<"exam" | "event" | "account" | "transaction" | "transfer" | "schedule" | "goal" | "contribution" | "budget" | null>(null);
  const [event, setEvent] = useState(initialEvent);
  const [examDraft, setExamDraft] = useState({ date: "", subject: "", time: "" });
  const [examDateEdit, setExamDateEdit] = useState(false);
  const [account, setAccount] = useState<Account>({ id: uid(), name: "", balance: 0, icon: "💳" });
  const [transaction, setTransaction] = useState<Transaction>({ id: uid(), accountId: "", type: "gasto", amount: 0, title: "", date: localDate() });
  const [transfer, setTransfer] = useState<AccountTransfer>({ id: uid(), fromAccountId: "", toAccountId: "", amount: 0, date: localDate(), title: "" });
  const [goal, setGoal] = useState<SavingsGoal>({ id: uid(), title: "", target: 0, saved: 0, targetDate: "" });
  const [contribution, setContribution] = useState({ goalId: "", direction: "add" as "add" | "remove", amount: 0 });
  const [budgetDraft, setBudgetDraft] = useState(0);
  const [incomeAccountId, setIncomeAccountId] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [quickText, setQuickText] = useState("");
  const [voiceListening, setVoiceListening] = useState(false);
  const [calendarCursor, setCalendarCursor] = useState(() => new Date());
  const [calendarMode, setCalendarMode] = useState<"Día" | "Semana" | "Mes" | "Año">("Mes");
  const [selectedDate, setSelectedDate] = useState(localDate);
  const [scheduleDraft, setScheduleDraft] = useState(empty.schedule);
  const [subjectText, setSubjectText] = useState("");
  const [captureMessage, setCaptureMessage] = useState("");
  const today = localDate();
  const scheduleSubjects = [...new Set(subjectText.split(",").map(x => x.trim()).filter(Boolean))];
  const change = <K extends keyof StudentData>(key: K, items: StudentData[K]) => onChange({ ...data, [key]: items });
  const openSchedule = () => { setScheduleDraft(data.schedule); setSubjectText(data.schedule.subjects.join(", ")); setModal("schedule"); };
  const openExam = (date = "", subject = "", time = "") => { setExamDraft({ date, subject, time }); setExamDateEdit(!date); setModal("exam"); };
  const openEvent = (item?: Event, kind?: string, date?: string) => { setEvent(item || { ...initialEvent(), kind: kind || "Otro", date: date || "" }); setModal("event"); };
  useEffect(() => {
    if (!jump) return;
    setTab(jump.tab || "calendario");
    setSelectedDate(jump.date);
    setCalendarCursor(parseDate(jump.date));
    if (jump.create) openExam(jump.date);
  }, [jump?.key]);
  const close = () => setModal(null);
  const saveEvent = () => { if (!event.title.trim() || !event.date) return; change("events", [event, ...data.events.filter(x => x.id !== event.id)]); setSelectedDate(event.date); setCalendarCursor(parseDate(event.date)); setTab("calendario"); setCaptureMessage(`Plan guardado para el ${dateLabel(event.date)}.`); close(); };
  const saveExam = () => {
    const subject = examDraft.subject.trim();
    if (!subject || !examDraft.date) return;
    const item = { ...initialEvent(), title: `Examen de ${subject}`, kind: "Examen", subject, date: examDraft.date, time: examDraft.time };
    change("events", [item, ...data.events]);
    setSelectedDate(item.date); setCalendarCursor(parseDate(item.date)); setTab("calendario");
    setCaptureMessage(`Examen de ${subject} guardado para el ${dateLabel(item.date)}.`);
    close();
  };
  const captureQuick = () => {
    const parsed = parseStudentCapture(quickText); if (!parsed) return;
    setCaptureMessage("");
    if (parsed.type === "event" && parsed.eventKind === "Examen") {
      openExam(parsed.date || "", extractExamSubject(parsed.title), parsed.time || "");
      setCaptureMessage(parsed.date ? `Fecha detectada: ${dateLabel(parsed.date)}. Confirma la asignatura.` : "Indica la fecha y la asignatura del examen.");
    } else if (parsed.type === "event" || parsed.type === "task") {
      const kind = parsed.type === "task" ? "Recordatorio" : parsed.eventKind || "Otro";
      if (!parsed.date) {
        setEvent({ ...initialEvent(), title: parsed.title, kind, date: "", time: parsed.time || "" });
        setModal("event"); setCaptureMessage("Indica la fecha antes de guardar el plan. No se añadirá a hoy por defecto.");
      } else {
        change("events", [{ ...initialEvent(), title: parsed.title, kind, date: parsed.date, time: parsed.time || "" }, ...data.events]);
        setSelectedDate(parsed.date); setCalendarCursor(parseDate(parsed.date)); setTab("calendario");
        setCaptureMessage(`Plan añadido al ${dateLabel(parsed.date)}.`);
      }
    } else {
      setCaptureMessage("No se ha añadido nada. Escribe un examen o evento con su fecha.");
      return;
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
  const saveMoney = () => {
    if (modal === "account" && account.name.trim() && Number.isFinite(account.balance)) {
      const movements = accountMovementTotal(account.id, data.transactions, data.transfers);
      change("accounts", [{ ...account, balance: Math.round((account.balance - movements) * 100) / 100 }, ...data.accounts.filter(x => x.id !== account.id)]);
    }
    else if (modal === "transaction" && transaction.amount > 0 && transaction.accountId) change("transactions", [{ ...transaction, type: transaction.sourceKey ? "ingreso" : transaction.type }, ...data.transactions.filter(x => x.id !== transaction.id)]);
    else if (modal === "transfer" && Number.isFinite(transfer.amount) && Math.round(transfer.amount * 100) > 0 && transfer.date && transfer.fromAccountId !== transfer.toAccountId && data.accounts.some(a => a.id === transfer.fromAccountId) && data.accounts.some(a => a.id === transfer.toAccountId))
      change("transfers", [{ ...transfer, amount: Math.round(transfer.amount * 100) / 100, title: transfer.title.trim() }, ...(data.transfers || []).filter(x => x.id !== transfer.id)]);
    else if (modal === "goal" && goal.title.trim() && Number.isFinite(goal.target) && goal.target > 0)
      change("savingsGoals", [{ ...goal, title: goal.title.trim(), target: Math.round(goal.target * 100) / 100 }, ...(data.savingsGoals || []).filter(x => x.id !== goal.id)]);
    else if (modal === "contribution") {
      const currentGoal = (data.savingsGoals || []).find(item => item.id === contribution.goalId);
      if (!currentGoal) return;
      const updated = adjustSavedAmount(currentGoal.saved, contribution.amount, contribution.direction);
      if (updated === null) return;
      change("savingsGoals", (data.savingsGoals || []).map(item => item.id === currentGoal.id ? { ...item, saved: updated } : item));
    }
    else if (modal === "budget" && Number.isFinite(budgetDraft) && budgetDraft >= 0)
      change("monthlySpendingLimit", Math.round(budgetDraft * 100) / 100);
    else return;
    close();
  };
  const balance = (id: string) => Math.round(((data.accounts.find(a => a.id === id)?.balance || 0) + accountMovementTotal(id, data.transactions, data.transfers)) * 100) / 100;
  const currentMonthFinance = monthlyFinanceSummary(data.transactions, today.slice(0, 7));
  const spendingLimit = data.monthlySpendingLimit || 0;
  const openAccount = (item: Account) => { setAccount({ ...item, balance: Math.round(balance(item.id) * 100) / 100 }); setModal("account"); };
  const openTransfer = (item?: AccountTransfer) => {
    setTransfer(item || { id: uid(), fromAccountId: data.accounts[0]?.id || "", toAccountId: data.accounts[1]?.id || "", amount: 0, date: today, title: "" });
    setModal("transfer");
  };
  const availableIncome = pendingRefereeIncome(refereeEarnings, [...data.transactions.map(t => t.sourceKey || ""), ...(data.dismissedIncomeKeys || [])]);
  const dismissIncome = (sourceKey: string) => {
    if (!window.confirm("¿Quitar este botón sin sumar el ingreso? Podrás seguir viendo las ganancias en RefFlow.")) return;
    change("dismissedIncomeKeys", [...new Set([...(data.dismissedIncomeKeys || []), sourceKey])]);
  };
  const depositIncome = (income: (typeof availableIncome)[number]) => {
    const accountId = incomeAccountId || data.accounts[0]?.id;
    if (!accountId || data.transactions.some(t => t.sourceKey === income.sourceKey)) return;
    const monthName = new Date(`${income.month}-01T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
    change("transactions", [{ id: income.sourceKey, sourceKey: income.sourceKey, accountId, type: "ingreso", amount: income.amount, title: `Ganancias ${income.competition === "regional" ? "regionales" : "escolares"} · ${monthName}`, date: today }, ...data.transactions]);
  };
  const upcoming = data.events.filter(e => e.date >= today && !e.done).sort((a, b) => a.date.localeCompare(b.date));
  const alerts = upcoming.filter(e => e.reminders.some(n => addDays(e.date, -n) <= today && e.date >= today));
  const classesToday = Object.entries(data.schedule.slots).filter(([key, subject]) => key.startsWith(`${dayIndex(today)}-`) && subject).length;
  const lessonTime = (index: number) => {
    const [hour, minute] = data.schedule.start.split(":").map(Number);
    const total = hour * 60 + minute + index * data.schedule.lessonMinutes + (data.schedule.breakAfter > 0 && index >= data.schedule.breakAfter ? data.schedule.breakMinutes : 0);
    return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };
  const searchResults = globalSearch.trim() ? [
    ...data.events.filter(e => e.title.toLocaleLowerCase("es").includes(globalSearch.toLocaleLowerCase("es"))).map(e => ({ id: e.id, label: e.title, tab: "calendario" as const, date: e.date })),
  ].slice(0, 15) : [];
  const shareDay = async () => {
    const text = `${dateLabel(selectedDate)}: ${dayEvents(selectedDate).map(e => `${e.title}${e.time ? ` (${e.time})` : ""}`).join(", ") || "Sin planes"}`;
    if (navigator.share) await navigator.share({ title: "Mi día en RefFlow", text }).catch(() => undefined);
    else { await navigator.clipboard.writeText(text); window.alert("Resumen copiado al portapapeles."); }
  };
  const tabs = [{ id: "resumen", label: "Resumen" }, { id: "calendario", label: "Calendario" }, { id: "horarios", label: "Horarios" }, { id: "dinero", label: "Dinero" }] as const;
  const monthStart = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1);
  const gridStart = addDays(localDate(monthStart), -dayIndex(localDate(monthStart)));
  const calendarDays = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const dayEvents = (date: string) => data.events.filter(e => studentEventOccurs(e, date));
  const capturePreview = parseStudentCapture(quickText);

  return <div className="student-hub">
    <header className="student-header"><div><span className="student-eyebrow"><GraduationCap size={17} /> MODO ESTUDIANTE</span><h2>Tu día, organizado</h2><p>Exámenes, horarios y dinero junto a RefFlow.</p></div><button className="student-main-action" onClick={() => openExam()}> <Plus size={18} /> Añadir examen</button></header>
    <nav className="student-tabs" aria-label="Apartados de Estudiante">{tabs.map(x => <button key={x.id} className={tab === x.id ? "active" : ""} onClick={() => setTab(x.id)}>{x.label}</button>)}</nav>
    <div className="student-global-search"><Search size={17} /><input aria-label="Buscar en Estudiante" placeholder="Buscar exámenes y eventos…" value={globalSearch} onChange={e => setGlobalSearch(e.target.value)} />{globalSearch && <button onClick={() => setGlobalSearch("")}>Limpiar</button>}</div>
    {globalSearch && <div className="student-panel student-search-results">{searchResults.map(r => <button className="student-row" key={`${r.tab}-${r.id}`} onClick={() => { setTab(r.tab); if (r.date) setSelectedDate(r.date); setGlobalSearch(""); }}><strong>{r.label}</strong><small>{r.tab} {dateLabel(r.date)}</small></button>)}{searchResults.length === 0 && <p>Sin resultados.</p>}</div>}
    <form className="student-quick student-global-quick" onSubmit={e => { e.preventDefault(); captureQuick(); }}><input aria-label="Apuntar rápidamente" placeholder="Ej.: examen de Física el 12 de diciembre a las 10:00" value={quickText} onChange={e => { setQuickText(e.target.value); setCaptureMessage(""); }} /><button type="button" className="student-voice" onClick={startVoice}>{voiceListening ? "Escuchando…" : "Dictar"}</button><button type="submit">Apuntar</button></form>
    {(capturePreview || captureMessage) && <p className="student-capture-feedback" role="status">{captureMessage || (capturePreview?.type === "event" || capturePreview?.type === "task" ? `${capturePreview.eventKind === "Examen" ? "Detectado examen" : "Detectado evento"}${capturePreview.date ? ` el ${dateLabel(capturePreview.date)}` : "; te pediré la fecha antes de guardarlo"}.` : "Escribe un examen o evento con su fecha.")}</p>}
    {alerts.length > 0 && <div className="student-alerts" role="status">Próximamente: {alerts.slice(0, 3).map(e => `${e.title} (${dateLabel(e.date)})`).join(" · ")}</div>}

    {tab === "resumen" && <div className="student-stack"><div className="student-summary-grid">
      <button onClick={() => setTab("calendario")}><small>PRÓXIMO EXAMEN</small><strong>{upcoming.find(e => e.kind === "Examen") ? dateLabel(upcoming.find(e => e.kind === "Examen")!.date) : "—"}</strong><span>{upcoming.find(e => e.kind === "Examen")?.subject || "Sin exámenes próximos"}</span></button>
      <button onClick={() => setTab("horarios")}><small>CLASES HOY</small><strong>{classesToday}</strong><span>Consulta tu horario semanal</span></button>
      <button onClick={() => setTab("dinero")}><small>DINERO DISPONIBLE</small><strong>{money(data.accounts.reduce((n, a) => n + balance(a.id), 0))}</strong><span>Cuentas y movimientos</span></button>
    </div><div className="student-panel"><h3>Lo próximo</h3>{upcoming.slice(0, 5).map(e => <button className="student-row" key={e.id} onClick={() => openEvent(e)}><span className="student-badge">{dateLabel(e.date)}</span><strong>{e.title}</strong><small>{e.kind}{e.subject ? ` · ${e.subject}` : ""}</small></button>)}{upcoming.length === 0 && <p>No tienes planes próximos. Añade un examen, entrega o cita.</p>}</div></div>}

    {tab === "calendario" && <div className="student-panel"><div className="student-toolbar"><div><h3>{calendarCursor.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</h3><span>Exámenes y eventos</span></div><div className="student-inline"><button aria-label="Mes anterior" onClick={() => setCalendarCursor(new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1))}><ChevronLeft size={18} /></button><button onClick={() => { setCalendarCursor(new Date()); setSelectedDate(today); }}>Hoy</button><button aria-label="Mes siguiente" onClick={() => setCalendarCursor(new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1))}><ChevronRight size={18} /></button></div></div><div className="student-inline student-view-tabs">{(["Día", "Semana", "Mes", "Año"] as const).map(x => <button key={x} className={calendarMode === x ? "active" : ""} onClick={() => setCalendarMode(x)}>{x}</button>)}</div>
      {calendarMode === "Mes" && <div className="student-calendar"><div className="student-weekdays">{days.map(x => <span key={x}>{x}</span>)}</div><div className="student-calendar-grid">{calendarDays.map(date => <button key={date} className={`${date === selectedDate ? "active" : ""} ${parseDate(date).getMonth() !== calendarCursor.getMonth() ? "muted" : ""}`} onClick={() => setSelectedDate(date)}><span>{parseDate(date).getDate()}</span>{dayEvents(date).length > 0 && <i>{dayEvents(date).length}</i>}</button>)}</div></div>}
      {calendarMode === "Semana" && <div className="student-week-list">{Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i - dayIndex(selectedDate))).map(date => <button key={date} onClick={() => setSelectedDate(date)} className={date === selectedDate ? "active" : ""}>{dateLabel(date)} <small>{dayEvents(date).length} planes</small></button>)}</div>}
      {calendarMode === "Año" && <div className="student-year-grid">{Array.from({ length: 12 }, (_, i) => <button key={i} onClick={() => { setCalendarCursor(new Date(calendarCursor.getFullYear(), i, 1)); setCalendarMode("Mes"); }}>{new Date(calendarCursor.getFullYear(), i, 1).toLocaleDateString("es-ES", { month: "long" })}<small>{data.events.filter(e => parseDate(e.date).getFullYear() === calendarCursor.getFullYear() && parseDate(e.date).getMonth() === i).length} planes</small></button>)}</div>}
      <div className="student-toolbar student-day-heading"><h3>{parseDate(selectedDate).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}</h3><div className="student-inline"><button onClick={() => void shareDay()}>Compartir</button><button onClick={() => openEvent(undefined, "Otro", selectedDate)}><Plus size={16} /> Añadir</button></div></div>
      {dayEvents(selectedDate).sort((a, b) => a.time.localeCompare(b.time)).map(e => <button className="student-row" key={e.id} onClick={() => openEvent(e)}><span className="student-badge">{e.time || e.kind}</span><strong>{e.title}</strong><small>{e.subject || e.place}</small></button>)}
      {dayEvents(selectedDate).length === 0 && <p>No hay planes para este día.</p>}
    </div>}

    {tab === "horarios" && <div className="student-panel">
      <div className="student-toolbar"><div><h3>Horario de clases</h3><span>De lunes a viernes · {data.schedule.subjects.length} asignaturas</span></div><button onClick={openSchedule}><Plus size={16} /> Editar horario</button></div>
      <div className="student-timetable-scroll"><div className="student-schedule-grid student-timetable"><span>Hora</span>{days.slice(0, 5).map(day => <strong key={day}>{day}</strong>)}
        {Array.from({ length: data.schedule.lessons }, (_, index) => <div className="student-schedule-row" key={index}><span>{lessonTime(index)}</span>{days.slice(0, 5).map((_, day) => <span className="student-timetable-cell" key={day}>{data.schedule.slots[`${day}-${index}`] || "—"}</span>)}</div>)}
      </div></div>
      {data.schedule.subjects.length === 0 && <p>Añade tus asignaturas y elige qué clase tienes en cada hueco.</p>}
    </div>}


    {tab === "dinero" && <div className="student-stack">
      <div className="student-summary-grid student-money-summary">
        <div><small>LO QUE TIENES</small><strong>{money(data.accounts.reduce((n, a) => n + balance(a.id), 0))}</strong></div>
        <div><small>GASTADO ESTE MES</small><strong>{money(currentMonthFinance.expenses)}</strong></div>
      </div>
      <div className="student-panel">
        <div className="student-toolbar"><div><h3>Objetivos de ahorro</h3><span>Marca una meta y sigue cuánto has apartado</span></div><button onClick={() => { setGoal({ id: uid(), title: "", target: 0, saved: 0, targetDate: "" }); setModal("goal"); }}><Plus size={16} /> Objetivo</button></div>
        {(data.savingsGoals || []).map(item => <article className="student-goal" key={item.id}>
          <div className="student-goal-heading"><div><h4>{item.title}</h4><small>{item.targetDate ? `Fecha orientativa: ${parseDate(item.targetDate).toLocaleDateString("es-ES")}` : "Sin fecha límite"}</small></div><strong>{money(item.saved)} / {money(item.target)}</strong></div>
          <progress aria-label={`Progreso de ${item.title}`} value={goalPercentage(item.saved, item.target)} max="100" />
          <div className="student-goal-foot"><span>{goalPercentage(item.saved, item.target)} % conseguido</span><div className="student-inline"><button type="button" onClick={() => { setContribution({ goalId: item.id, direction: "add", amount: 0 }); setModal("contribution"); }}>Aportar</button><button type="button" disabled={item.saved <= 0} onClick={() => { setContribution({ goalId: item.id, direction: "remove", amount: 0 }); setModal("contribution"); }}>Retirar</button><button type="button" onClick={() => { setGoal(item); setModal("goal"); }}>Editar</button><button type="button" aria-label={`Eliminar objetivo ${item.title}`} onClick={() => { if (window.confirm(`¿Eliminar el objetivo «${item.title}»? No se modificará el saldo de tus cuentas.`)) change("savingsGoals", (data.savingsGoals || []).filter(x => x.id !== item.id)); }}><Trash2 size={16} /></button></div></div>
        </article>)}
        {!data.savingsGoals?.length && <p>¿Para qué quieres ahorrar? Crea un objetivo y registra tus avances.</p>}
        <small className="student-finance-note">Los objetivos son un seguimiento personal: aportar o retirar aquí no cambia el saldo de tus cuentas ni crea un gasto.</small>
      </div>
      <div className="student-panel">
        <div className="student-toolbar"><div><h3>Gastos del mes</h3><span>{new Date(`${today.slice(0, 7)}-01T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" })} · ingresos apuntados: {money(currentMonthFinance.income)}</span></div><button onClick={() => { setBudgetDraft(spendingLimit); setModal("budget"); }}>Límite mensual</button></div>
        {spendingLimit > 0 ? <div className="student-budget-progress"><strong>{money(currentMonthFinance.expenses)} de {money(spendingLimit)}</strong><progress aria-label="Gasto respecto al límite mensual" value={Math.min(currentMonthFinance.expenses, spendingLimit)} max={spendingLimit} /><span>{currentMonthFinance.expenses > spendingLimit ? `Has superado el límite por ${money(currentMonthFinance.expenses - spendingLimit)}.` : `Te quedan ${money(spendingLimit - currentMonthFinance.expenses)} hasta el límite.`}</span></div> : <p>Aún no has establecido un límite mensual de gasto.</p>}
        {currentMonthFinance.categories.length > 0 && <div className="student-category-list"><strong>En qué has gastado</strong>{currentMonthFinance.categories.map(item => <div key={item.category}><span>{item.category}</span><strong>{money(item.amount)}</strong></div>)}</div>}
      </div>
      {availableIncome.length > 0 && <div className="student-panel">
        <div className="student-toolbar"><div><h3>Ganancias pendientes de añadir</h3><span>Meses cerrados · importe neto de RefFlow</span></div></div>
        {data.accounts.length > 0 ? <label className="student-income-account">Sumar a la cuenta<select value={incomeAccountId || data.accounts[0].id} onChange={e => setIncomeAccountId(e.target.value)}>{data.accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label> : <p>Crea una cuenta para poder sumar las ganancias.</p>}
        <div className="student-income-list">{availableIncome.map(item => <div className="student-income-option" key={item.sourceKey}><button type="button" disabled={!data.accounts.length} onClick={() => depositIncome(item)}><strong>Añadir {item.competition === "regional" ? "Regionales" : "Escolares"} · {new Date(`${item.month}-01T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</strong><span>+{money(item.amount)}</span></button><button type="button" className="student-dismiss-income" aria-label={`Quitar botón de ${item.competition} de ${item.month} sin sumar ingresos`} onClick={() => dismissIncome(item.sourceKey)}>Quitar botón</button></div>)}</div>
        <small>«Añadir» suma el ingreso a tu cuenta. «Quitar botón» lo oculta sin sumar nada. Ninguna opción cambia los partidos.</small>
      </div>}
      <div className="student-panel">
        <div className="student-toolbar"><h3>Mis cuentas</h3><button onClick={() => { setAccount({ id: uid(), name: "", balance: 0, icon: "💳" }); setModal("account"); }}><Plus size={16} /> Cuenta</button></div>
        {data.accounts.map(a => <div className="student-row" key={a.id}><span className="student-habit-icon">{a.icon}</span><button className="student-row-main" onClick={() => openAccount(a)}><strong>{a.name}</strong><small>Editar saldo actual</small></button><strong>{money(balance(a.id))}</strong></div>)}
        <div className="student-inline student-actions"><button onClick={() => { setTransaction({ id: uid(), accountId: data.accounts[0]?.id || "", type: "gasto", amount: 0, title: "", date: today }); setModal("transaction"); }}>Apuntar gasto</button><button onClick={() => { setTransaction({ id: uid(), accountId: data.accounts[0]?.id || "", type: "ingreso", amount: 0, title: "", date: today }); setModal("transaction"); }}>Apuntar ingreso</button><button disabled={data.accounts.length < 2} title={data.accounts.length < 2 ? "Necesitas dos cuentas para hacer un traspaso" : undefined} onClick={() => openTransfer()}>Traspasar entre cuentas</button></div>
        {data.accounts.length < 2 && <small className="student-finance-note">Añade una segunda cuenta para poder hacer traspasos.</small>}
        {data.transactions.slice(0, 30).map(t => <div className="student-row student-money-row" key={t.id}><span className="student-badge">{dateLabel(t.date)}</span><strong className="student-row-main">{t.title || t.type}<small>{t.type === "gasto" ? t.category || "Otros" : "Ingreso"}</small></strong><span>{t.type === "gasto" ? "−" : "+"}{money(t.amount)}</span><button type="button" onClick={() => { setTransaction(t); setModal("transaction"); }}>Editar</button><button aria-label="Borrar movimiento" onClick={() => { if (window.confirm("¿Eliminar este movimiento?")) change("transactions", data.transactions.filter(x => x.id !== t.id)); }}><Trash2 size={16} /></button></div>)}
        {(data.transfers || []).length > 0 && <h4 className="student-transfer-heading">Traspasos</h4>}
        {[...(data.transfers || [])].sort((a, b) => b.date.localeCompare(a.date)).map(t => <div className="student-row student-money-row" key={t.id}><span className="student-badge">{dateLabel(t.date)}</span><strong className="student-row-main">{t.title || "Traspaso"}<small>{data.accounts.find(a => a.id === t.fromAccountId)?.name || "Cuenta eliminada"} → {data.accounts.find(a => a.id === t.toAccountId)?.name || "Cuenta eliminada"}</small></strong><span>{money(t.amount)}</span><button type="button" onClick={() => openTransfer(t)}>Editar</button><button type="button" aria-label="Borrar traspaso" onClick={() => { if (window.confirm("¿Eliminar este traspaso? Se devolverá el importe a la cuenta de origen y se restará de la de destino.")) change("transfers", (data.transfers || []).filter(x => x.id !== t.id)); }}><Trash2 size={16} /></button></div>)}
      </div>
    </div>}

    {modal && <div className="student-modal-backdrop" onClick={close}><div className="student-modal" role="dialog" aria-modal="true" aria-label="Editar estudiante" onClick={e => e.stopPropagation()}><div className="student-toolbar"><h3>{({ exam: "Añadir examen", event: "Plan", account: "Cuenta", transaction: "Movimiento", transfer: "Traspaso entre cuentas", schedule: "Horario semanal", goal: "Objetivo de ahorro", contribution: contribution.direction === "add" ? "Aportar al objetivo" : "Retirar del objetivo", budget: "Límite mensual" } as const)[modal]}</h3><button onClick={close}>Cerrar</button></div>
      {modal === "exam" && <form className="student-form" onSubmit={e => { e.preventDefault(); saveExam(); }}>
        {examDraft.date && !examDateEdit ? <div className="student-exam-date"><span>Fecha detectada: <strong>{parseDate(examDraft.date).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}</strong>{examDraft.time ? ` · ${examDraft.time}` : ""}</span><button type="button" onClick={() => setExamDateEdit(true)}>Corregir fecha</button></div> : <label>Fecha del examen<input required type="date" value={examDraft.date} onChange={e => setExamDraft({ ...examDraft, date: e.target.value })} /></label>}
        <label>Asignatura<input required autoFocus value={examDraft.subject} onChange={e => setExamDraft({ ...examDraft, subject: e.target.value })} list="student-exam-subjects" placeholder="Ej.: Física" /></label>
        <datalist id="student-exam-subjects">{data.schedule.subjects.map(subject => <option value={subject} key={subject} />)}</datalist>
        <button className="student-main-action" type="submit">Guardar examen</button>
      </form>}
      {modal === "event" && !event.date && <p className="student-date-needed">Indica una fecha para este plan. No se añadirá al día de hoy automáticamente.</p>}
      {modal === "event" && <form onSubmit={e => { e.preventDefault(); saveEvent(); }} className="student-form"><label>Título<input required value={event.title} onChange={e => setEvent({ ...event, title: e.target.value })} /></label><label>Tipo<select value={event.kind} onChange={e => setEvent({ ...event, kind: e.target.value })}>{["Examen", "Entrega", "Clase", "Proyecto", "Cita", "Cumpleaños", "Deporte", "Quedada", "Trabajo", "Recordatorio", "Otro"].map(x => <option key={x}>{x}</option>)}</select></label><div className="student-two"><label>Fecha<input required type="date" value={event.date} onChange={e => setEvent({ ...event, date: e.target.value })} /></label><label>Hora<input type="time" value={event.time} onChange={e => setEvent({ ...event, time: e.target.value })} /></label></div><label>Asignatura<input value={event.subject} onChange={e => setEvent({ ...event, subject: e.target.value })} /></label><label>Temario o detalles<textarea rows={2} value={event.syllabus} onChange={e => setEvent({ ...event, syllabus: e.target.value })} /></label><label>Lugar<input value={event.place} onChange={e => setEvent({ ...event, place: e.target.value })} /></label><label>Nota obtenida<input value={event.grade} onChange={e => setEvent({ ...event, grade: e.target.value })} /></label><label>Repetir<select value={event.repeat} onChange={e => setEvent({ ...event, repeat: e.target.value })}>{["No", "Cada día", "De lunes a viernes", "Cada semana", "Cada mes", "Cada año"].map(x => <option key={x}>{x}</option>)}</select></label><label>Avisarme antes<select value={event.reminders[0] ?? 0} onChange={e => setEvent({ ...event, reminders: Number(e.target.value) ? [Number(e.target.value)] : [] })}><option value="0">Sin aviso</option><option value="1">1 día</option><option value="2">2 días</option><option value="7">1 semana</option></select></label><label>Notas<textarea rows={2} value={event.notes} onChange={e => setEvent({ ...event, notes: e.target.value })} /></label><label className="student-check"><input type="checkbox" checked={event.done} onChange={e => setEvent({ ...event, done: e.target.checked })} /> Completado</label><div className="student-inline"><button type="submit" className="student-main-action">Guardar</button>{data.events.some(x => x.id === event.id) && <button type="button" onClick={() => { if (window.confirm("¿Eliminar plan?")) { change("events", data.events.filter(x => x.id !== event.id)); close(); } }}>Eliminar</button>}</div></form>}
      {modal === "account" && <form onSubmit={e => { e.preventDefault(); saveMoney(); }} className="student-form"><label>Nombre<input required value={account.name} onChange={e => setAccount({ ...account, name: e.target.value })} /></label><label>Saldo actual<input type="number" step="0.01" value={account.balance} onChange={e => setAccount({ ...account, balance: Number(e.target.value) || 0 })} /></label><label>Tipo<select value={account.icon} onChange={e => setAccount({ ...account, icon: e.target.value })}>{["💳", "💵", "📱", "🐷", "🏦", "🎁"].map(x => <option key={x}>{x}</option>)}</select></label><button type="submit" className="student-main-action">Guardar cuenta</button></form>}
      {modal === "transaction" && <form onSubmit={e => { e.preventDefault(); saveMoney(); }} className="student-form"><label>Tipo<select disabled={Boolean(transaction.sourceKey)} value={transaction.type} onChange={e => setTransaction({ ...transaction, type: e.target.value as Transaction["type"], category: e.target.value === "ingreso" ? undefined : transaction.category })}><option value="gasto">Gasto</option><option value="ingreso">Ingreso</option></select></label>{transaction.type === "gasto" && <label>Categoría<select value={transaction.category || "Otros"} onChange={e => setTransaction({ ...transaction, category: e.target.value as ExpenseCategory })}>{EXPENSE_CATEGORIES.map(category => <option key={category}>{category}</option>)}</select></label>}<label>Cuenta<select required value={transaction.accountId} onChange={e => setTransaction({ ...transaction, accountId: e.target.value })}>{data.accounts.length === 0 && <option value="">Añade una cuenta primero</option>}{data.accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Cantidad (€)<input required type="number" min="0.01" step="0.01" value={transaction.amount || ""} onChange={e => setTransaction({ ...transaction, amount: Number(e.target.value) })} /></label><label>Concepto<input value={transaction.title} onChange={e => setTransaction({ ...transaction, title: e.target.value })} /></label><label>Fecha<input type="date" value={transaction.date} onChange={e => setTransaction({ ...transaction, date: e.target.value })} /></label><button type="submit" className="student-main-action">Guardar movimiento</button></form>}
      {modal === "transfer" && <form onSubmit={e => { e.preventDefault(); saveMoney(); }} className="student-form"><p>El importe sale de una cuenta y entra en otra. No se contabiliza como gasto ni ingreso.</p><label>Cuenta de origen<select required value={transfer.fromAccountId} onChange={e => setTransfer({ ...transfer, fromAccountId: e.target.value })}>{data.accounts.map(a => <option key={a.id} value={a.id}>{a.name} · {money(balance(a.id))}</option>)}</select></label><label>Cuenta de destino<select required value={transfer.toAccountId} onChange={e => setTransfer({ ...transfer, toAccountId: e.target.value })}>{data.accounts.map(a => <option key={a.id} value={a.id}>{a.name} · {money(balance(a.id))}</option>)}</select></label>{transfer.fromAccountId === transfer.toAccountId && <small role="alert" className="student-transfer-warning">Elige dos cuentas diferentes.</small>}<label>Cantidad (€)<input required type="number" min="0.01" step="0.01" value={transfer.amount || ""} onChange={e => setTransfer({ ...transfer, amount: Number(e.target.value) })} /></label><label>Concepto (opcional)<input value={transfer.title} onChange={e => setTransfer({ ...transfer, title: e.target.value })} placeholder="Ej.: de efectivo a banco" /></label><label>Fecha<input required type="date" value={transfer.date} onChange={e => setTransfer({ ...transfer, date: e.target.value })} /></label><button type="submit" disabled={transfer.fromAccountId === transfer.toAccountId || data.accounts.length < 2} className="student-main-action">Guardar traspaso</button></form>}
      {modal === "goal" && <form className="student-form" onSubmit={e => { e.preventDefault(); saveMoney(); }}>
        <label>¿Para qué ahorras?<input required value={goal.title} onChange={e => setGoal({ ...goal, title: e.target.value })} placeholder="Ej.: un viaje" /></label>
        <label>Meta (€)<input required type="number" min="0.01" step="0.01" value={goal.target || ""} onChange={e => setGoal({ ...goal, target: Number(e.target.value) })} /></label>
        <label>Fecha orientativa (opcional)<input type="date" value={goal.targetDate} onChange={e => setGoal({ ...goal, targetDate: e.target.value })} /></label>
        <button type="submit" className="student-main-action">Guardar objetivo</button>
      </form>}
      {modal === "contribution" && <form className="student-form" onSubmit={e => { e.preventDefault(); saveMoney(); }}>
        <p>Objetivo: {(data.savingsGoals || []).find(item => item.id === contribution.goalId)?.title || "—"}. Este registro no modifica el saldo de tus cuentas.</p>
        <label>Cantidad (€)<input autoFocus required type="number" min="0.01" step="0.01" max={contribution.direction === "remove" ? (data.savingsGoals || []).find(item => item.id === contribution.goalId)?.saved : undefined} value={contribution.amount || ""} onChange={e => setContribution({ ...contribution, amount: Number(e.target.value) })} /></label>
        <button type="submit" className="student-main-action">{contribution.direction === "add" ? "Añadir al objetivo" : "Restar del objetivo"}</button>
      </form>}
      {modal === "budget" && <form className="student-form" onSubmit={e => { e.preventDefault(); saveMoney(); }}>
        <p>Se compara con los gastos apuntados durante el mes actual. El contador comienza de nuevo cada mes.</p>
        <label>Límite de gasto mensual (€)<input autoFocus required type="number" min="0" step="0.01" value={budgetDraft} onChange={e => setBudgetDraft(Number(e.target.value))} /></label>
        <small>Pon 0 para quitar el límite.</small>
        <button type="submit" className="student-main-action">Guardar límite</button>
      </form>}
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
