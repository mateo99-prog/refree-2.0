import test from "node:test";
import assert from "node:assert/strict";
import { extractExamSubject, extractStudentDate, parseStudentCapture } from "../lib/student-capture.ts";

const today = new Date(2026, 11, 3, 12);

test("recognizes relative dates without using today as a fallback", () => {
  assert.equal(extractStudentDate("Examen mañana", today), "2026-12-04");
  assert.equal(extractStudentDate("Entrega pasado mañana", today), "2026-12-05");
  assert.equal(extractStudentDate("Tarea en 2 semanas", today), "2026-12-17");
  assert.equal(extractStudentDate("Repasar el próximo lunes", today), "2026-12-07");
  assert.equal(extractStudentDate("Examen sin fecha", today), undefined);
});

test("recognizes Spanish calendar dates and year rollover", () => {
  assert.equal(extractStudentDate("Física el 12 de diciembre a las 10:00", today), "2026-12-12");
  assert.equal(extractStudentDate("Entrega 10/01", today), "2027-01-10");
  assert.equal(extractStudentDate("Cita 2027-02-02", today), "2027-02-02");
  assert.equal(extractStudentDate("Examen 31/02/2027", today), undefined);
});

test("classifies a note, task, exam and debt with their dates", () => {
  assert.deepEqual(parseStudentCapture("Nota: dudas de Física", today), { type: "note", title: "dudas de Física" });
  assert.deepEqual(parseStudentCapture("Tarea de mates para mañana", today), { type: "task", title: "Tarea de mates para mañana", date: "2026-12-04", taskKind: "Tarea" });
  assert.deepEqual(parseStudentCapture("Examen de Física el 12 de diciembre a las 10:00", today), { type: "event", title: "Examen de Física el 12 de diciembre a las 10:00", eventKind: "Examen", date: "2026-12-12", time: "10:00" });
  assert.deepEqual(parseStudentCapture("Dani me debe 20 € el viernes", today), { type: "debt", title: "Dani me debe 20 € el viernes", person: "Dani", amount: 20, date: "2026-12-04" });
  assert.equal(parseStudentCapture("Examen de historia", today)?.date, undefined);
});

test("pre-fills only the subject of an exam after reading its date", () => {
  assert.equal(extractExamSubject("Examen de Física el 12 de diciembre"), "Física");
  assert.equal(extractExamSubject("Examen de Matemáticas mañana"), "Matemáticas");
  assert.equal(extractExamSubject("Examen el 10/12"), "");
});
