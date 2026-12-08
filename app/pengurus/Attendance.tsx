"use client";

import { useEffect, useState, type FormEvent } from "react";

type Course = "web" | "ai";
type Status = "hadir" | "izin" | "alpa" | null;
type Registration = { id: string; memberId: string; name: string; course: Course };
type Meeting = { id: string; course: Course; studyGroup: string; date: string; week: number; topic: string };
type Participant = { registrationId: string; memberId: string; name: string; meetingId: string; status: Status };
type Overview = { meetings: Meeting[]; participants: Participant[] };
const courseNames = { web: "Web/FS", ai: "DS/AI" };
const weeks = Array.from({ length: 16 }, (_, i) => i + 1);

async function request<T>(onAccessDenied: () => void, method = "GET", body?: object): Promise<T> {
  const response = await fetch("/api/pengurus/presensi", {
    method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) onAccessDenied();
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error || "Data presensi belum dapat diakses.");
  }
  return response.json() as Promise<T>;
}

function dateLabel(day: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(day + "T00:00:00Z"));
}

function MeetingForm({ course, students, busy, onCancel, onCreate }: {
  course: Course; students: Registration[]; busy: boolean; onCancel: () => void;
  onCreate: (body: Meeting & { participants: string[] }) => Promise<void>;
}) {
  const [meetingId] = useState(() => crypto.randomUUID());
  const [selected, setSelected] = useState<string[]>([]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void onCreate({
      id: meetingId, course, studyGroup: String(data.get("studyGroup") || ""), week: Number(data.get("week")),
      date: String(data.get("date") || ""), topic: String(data.get("topic") || ""), participants: selected,
    });
  }
  return <form className="ma-attendance-form" onSubmit={submit}>
    <h3>Pertemuan baru · {courseNames[course]}</h3>
    <div className="ma-attendance-fields">
      <label>Study group<input name="studyGroup" maxLength={64} placeholder={course === "web" ? "Mis. FS-01" : "Mis. AI-01"} required /></label>
      <label>Pekan kegiatan<select name="week">{weeks.map(week => <option key={week} value={week}>Pekan {week}</option>)}</select></label>
      <label>Tanggal pertemuan<input type="date" name="date" required /></label>
      <label>Topik pertemuan<input name="topic" maxLength={120} required /></label>
    </div>
    <fieldset><legend>Peserta study group</legend>
      <p>Pilih semua anggota grup, termasuk yang berhalangan hadir.</p>
      <div className="ma-attendance-choices">{students.map(student => <label key={student.id}>
        <input type="checkbox" checked={selected.includes(student.id)} onChange={event => setSelected(event.target.checked ?
          [...selected, student.id] : selected.filter(value => value !== student.id))} />
        <span>{student.name} <small>{student.memberId}</small></span>
      </label>)}</div>
    </fieldset>
    <div className="ma-controls"><button className="ma-primary" disabled={busy || !selected.length}>Buat pertemuan</button>
      <button type="button" className="ma-light" disabled={busy} onClick={onCancel}>Batal</button></div>
  </form>;
}

export default function Attendance({ onAccessDenied, registrations }: { onAccessDenied: () => void; registrations: Registration[] }) {
  const [data, setData] = useState<Overview | null>(null);
  const [course, setCourse] = useState<Course>("web");
  const [selected, setSelected] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    request<Overview>(() => { if (active) onAccessDenied(); }).then(result => { if (active) setData(result); })
      .catch(issue => { if (active) setError(issue.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [onAccessDenied, refresh]);
  const students = registrations.filter(person => person.course === course);
  const meetings = data?.meetings.filter(item => item.course === course) ?? [];
  const meeting = meetings.find(item => item.id === selected) ?? meetings[0];
  const people = data?.participants.filter(person => person.meetingId === meeting?.id) ?? [];
  const weekByMeeting = new Map(data?.meetings.map(item => [item.id, item.week]));
  const attended = new Map<string, Set<number>>();
  for (const person of data?.participants ?? []) {
    const week = weekByMeeting.get(person.meetingId);
    if (person.status !== "hadir" || !week) continue;
    const personWeeks = attended.get(person.memberId) ?? new Set<number>();
    personWeeks.add(week);
    attended.set(person.memberId, personWeeks);
  }
  async function create(body: Meeting & { participants: string[] }) {
    setBusy(true); setError(""); setNotice("");
    try {
      await request(onAccessDenied, "POST", body);
      setData(await request<Overview>(onAccessDenied));
      setSelected(body.id); setCreating(false); setNotice("Pertemuan tersimpan. Presensi peserta dapat diisi.");
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Pertemuan belum dapat disimpan."); }
    finally { setBusy(false); }
  }
  async function record(person: Participant, status: Status) {
    setBusy(true); setError(""); setNotice("");
    try {
      await request(onAccessDenied, "PATCH", { meetingId: person.meetingId, registrationId: person.registrationId, status, previous: person.status });
      setData(old => old && ({ ...old, participants: old.participants.map(row =>
        row.registrationId === person.registrationId && row.meetingId === person.meetingId ? { ...row, status } : row) }));
      setNotice("Presensi " + person.name + " tersimpan.");
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Presensi belum dapat disimpan."); }
    finally { setBusy(false); }
  }
  return <section className="ma-roster ma-attendance" aria-labelledby="ma-attendance-title">
    <div className="ma-roster-top"><h2 id="ma-attendance-title">Presensi pertemuan</h2>
      <button type="button" className="ma-light" disabled={busy} onClick={() => { setNotice(""); setRefresh(value => value + 1); }}>Muat ulang presensi</button>
    </div>
    <p className="ma-attendance-hint">Catat kehadiran setiap pertemuan. Target anggota minimal satu kali hadir per pekan kegiatan selama 16 pekan.</p>
    <div className="ma-filters" aria-label="Kelas presensi" role="group">
      {(["web", "ai"] as const).map(item => <button key={item} disabled={busy || creating} aria-pressed={item === course}
        onClick={() => { setCourse(item); setSelected(""); setNotice(""); }}>{courseNames[item]}</button>)}
    </div>
    {error && <p className="ma-error" role="alert">{error}</p>}
    {notice && <p className="ma-success" role="status">{notice}</p>}
    {!data && busy && <p role="status">Memuat presensi…</p>}
    {data && <>
      {creating ? <MeetingForm course={course} students={students} busy={busy} onCancel={() => setCreating(false)} onCreate={create} /> :
        <div className="ma-attendance-tools">
          {meetings.length > 0 && <label>Riwayat pertemuan<select value={meeting?.id} onChange={event => {
            setSelected(event.target.value); setNotice("");
          }} disabled={busy}>{meetings.map(item => <option key={item.id} value={item.id}>
            {dateLabel(item.date)} · Pekan {item.week} · {item.studyGroup} · {item.topic}
          </option>)}</select></label>}
          <button type="button" className="ma-primary" onClick={() => { setCreating(true); setNotice(""); }} disabled={busy || !students.length}>Tambah pertemuan</button>
        </div>}
      {!creating && !meeting && <p className="ma-empty">{students.length ? "Belum ada pertemuan untuk kelas ini." : "Belum ada peserta terdaftar untuk dibuatkan pertemuan."}</p>}
      {!creating && meeting && <div className="ma-scroll"><table aria-label={"Presensi " + meeting.studyGroup}>
        <thead><tr><th scope="col">Peserta {meeting.studyGroup}</th><th scope="col">Presensi</th></tr></thead>
        <tbody>{people.map(person => <tr key={person.registrationId}><th scope="row">{person.name}<small>{person.memberId}</small></th>
          <td><select aria-label={"Presensi " + person.name + " " + person.memberId} value={person.status ?? ""} disabled={busy}
            onChange={event => void record(person, event.target.value === "" ? null : event.target.value as Status)}>
            <option value="">Belum dicatat</option><option value="hadir">Hadir</option><option value="izin">Izin</option><option value="alpa">Alpa</option>
          </select></td></tr>)}</tbody>
      </table></div>}
      {students.length > 0 && <details className="ma-attendance-recap"><summary>Rekap kehadiran mingguan · {courseNames[course]}</summary>
        <table aria-label="Jumlah pekan hadir"><thead><tr><th scope="col">Peserta</th><th scope="col">Pekan hadir</th><th scope="col">Total</th></tr></thead>
          <tbody>{students.map(student => {
            const present = [...(attended.get(student.memberId) ?? [])].sort((a, b) => a - b);
            return <tr key={student.id}><th scope="row">{student.name}<small>{student.memberId}</small></th>
              <td>{present.join(", ") || "—"}</td><td>{present.length}/16</td></tr>;
          })}</tbody></table></details>}
    </>}
  </section>;
}
