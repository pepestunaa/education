"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Brand from "../../Brand";
import LoginForm from "../../LoginForm";
import { CampusProfile, readCatalog, type Catalog, type Registration } from "../../MemberAccount";
import { courseCodes, courseDetails, courseHref, courseNames, type Course } from "@/lib/courses";
import { days, parseAvailability, type TimeSlot } from "@/lib/schedule";

type AvailabilityRow = TimeSlot & { id: number };
const emptyAvailability = { day: "", start: "", end: "" };

function EnrollmentSteps({ reviewing }: { reviewing: boolean }) {
  return <ol className="enrollment-steps" aria-label="Tahap pendaftaran">
    <li aria-current={reviewing ? undefined : "step"}>
      <span aria-hidden="true">1</span> Isi data
    </li>
    <li aria-current={reviewing ? "step" : undefined}>
      <span aria-hidden="true">2</span> Periksa dan konfirmasi
    </li>
  </ol>;
}

function EnrollmentSummary({ course, contact, availability }: {
  course: Course;
  contact: string;
  availability: TimeSlot[];
}) {
  return <dl className="enrollment-summary">
    <div className="enrollment-summary-item">
      <dt>Kelas</dt>
      <dd><span className={`enrollment-code enrollment-code-${course}`}>{courseCodes[course]}</span> {courseNames[course]}</dd>
    </div>
    <div className="enrollment-summary-item">
      <dt>WhatsApp</dt><dd>{contact}</dd>
    </div>
    <div className="enrollment-summary-item enrollment-summary-time">
      <dt>Waktu luang (WIB)</dt>
      <dd><ul className="enrollment-time-list">
        {availability.map(slot => <li key={`${slot.day}-${slot.start}-${slot.end}`}>
          <strong>{slot.day}</strong> <span>{slot.start}–{slot.end}</span>
        </li>)}
      </ul></dd>
    </div>
  </dl>;
}

function EnrollmentForm({ course, existing, onSaved, onRefresh }: {
  course: Course;
  existing: Registration | null;
  onSaved: (registration: Registration) => void;
  onRefresh: (error: string) => void;
}) {
  const [contact, setContact] = useState(existing?.contact ?? "");
  const [slots, setSlots] = useState<AvailabilityRow[]>(() =>
    (existing?.availability.length ? existing.availability : [emptyAvailability])
      .map((slot, id) => ({ ...slot, id })),
  );
  const [committed, setCommitted] = useState(false);
  const [attendanceAcknowledged, setAttendanceAcknowledged] = useState(false);
  const [review, setReview] = useState<TimeSlot[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(slots.length);
  const reviewTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (review) reviewTitle.current?.focus();
  }, [review]);

  function updateSlot(id: number, field: keyof TimeSlot, value: string) {
    setSlots(rows => rows.map(row => row.id === id ? { ...row, [field]: value } : row));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!review) {
      const availability = parseAvailability(slots);
      if (!availability) {
        setError("Periksa waktu luangmu. Jam selesai harus setelah jam mulai dan rentang pada hari yang sama tidak boleh bertumpuk.");
        return;
      }
      setReview(availability);
      return;
    }
    if (!committed || !attendanceAcknowledged) {
      setError("Centang kedua persetujuan sebelum melanjutkan.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/registrations", {
        method: existing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course, contact, availability: review, committed, attendanceAcknowledged }),
      });
      const body = await response.json().catch(() => null) as { registration?: Registration; error?: string } | null;
      if (response.ok && body?.registration) {
        onSaved(body.registration);
      } else {
        const reason = body?.error || "Data belum tersimpan. Coba lagi.";
        setError(reason);
        if (response.status === 401 || response.status === 409) onRefresh(reason);
      }
    } catch {
      setError("Data belum tersimpan. Periksa koneksimu, lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="enrollment-form" method="post" onSubmit={submit}>
    <EnrollmentSteps reviewing={review !== null}/>
    {review ? <>
      <section className="enrollment-review" aria-labelledby="enrollment-review-title">
        <h3 id="enrollment-review-title" ref={reviewTitle} tabIndex={-1}>Periksa data pendaftaran</h3>
        <EnrollmentSummary course={course} contact={contact} availability={review}/>
      </section>
      <fieldset className="enrollment-terms">
        <legend>Persetujuan kelas</legend>
        <label className="enrollment-agreement">
          <input type="checkbox" checked={committed} required onChange={event => setCommitted(event.target.checked)}/>
          <span><strong>Saya bersedia mengikuti study group.</strong>
            <span>Saya akan mengikuti kelompok yang sama selama enam bulan dengan target 16 pertemuan, hadir minimal sekali per pekan kegiatan, menyiapkan materi, dan berdiskusi dengan saling menghargai.</span>
          </span>
        </label>
        <label className="enrollment-agreement">
          <input type="checkbox" checked={attendanceAcknowledged} required
            onChange={event => setAttendanceAcknowledged(event.target.checked)}/>
          <span><strong>Saya memahami ketentuan kehadiran.</strong>
            <span>Pengurus mencatat kehadiran di setiap pertemuan. Jika berhalangan, saya akan menghubungi pendamping.</span>
          </span>
        </label>
      </fieldset>
    </> : <>
    <div className="mcc-fields enrollment-contact">
      <label>Nomor WhatsApp<input type="tel" autoComplete="tel" placeholder="081234567890"
        value={contact} onChange={event => setContact(event.target.value)} maxLength={25} required/>
        <small>Pengurus memakai nomor ini untuk menghubungimu soal study group.</small>
      </label>
    </div>

    <fieldset className="enrollment-availability">
      <legend>Waktu luang</legend>
      <p>Isi hari dan rentang jam (WIB) saat kamu biasanya tersedia setiap minggu. Kamu bisa menambahkan beberapa rentang.</p>
      {slots.map((slot, index) => <div className="enrollment-slot" key={slot.id}>
        <div className="enrollment-slot-header">
          <span>Jadwal {index + 1}</span>
          {slots.length > 1 && <button type="button" className="enrollment-remove"
            aria-label={`Hapus waktu luang ${index + 1}`}
            onClick={() => setSlots(rows => rows.filter(row => row.id !== slot.id))}>Hapus</button>}
        </div>
        <label className="enrollment-day">Hari
          <select aria-label={`Hari pilihan ${index + 1}`} value={slot.day}
            onChange={event => updateSlot(slot.id, "day", event.target.value)} required>
            <option value="">Pilih hari</option>
            {days.map(day => <option key={day}>{day}</option>)}
          </select>
        </label>
        <label>Jam mulai<input type="time" aria-label={`Jam mulai ${index + 1}`} value={slot.start}
          onChange={event => updateSlot(slot.id, "start", event.target.value)} required/></label>
        <label>Jam selesai<input type="time" aria-label={`Jam selesai ${index + 1}`} value={slot.end}
          onChange={event => updateSlot(slot.id, "end", event.target.value)} required/></label>
      </div>)}
      {slots.length < 14 && <button type="button" className="mcc-secondary enrollment-add" onClick={() => {
        const id = nextId.current++;
        setSlots(rows => [...rows, { ...emptyAvailability, id }]);
      }}>Tambah waktu luang</button>}
    </fieldset>
    </>}

    {error && <p className="enrollment-error" role="alert">{error}</p>}
    <div className="enrollment-actions">
      {review && <button className="mcc-secondary" type="button" disabled={busy}
        onClick={() => { setReview(null); setError(""); }}>Ubah data</button>}
      <button className="mcc-button" type="submit" disabled={busy}>
        {busy ? "Menyimpan…" : !review ? "Periksa pendaftaran" : existing ? "Simpan perubahan" : "Konfirmasi pendaftaran"}
      </button>
    </div>
  </form>;
}

export default function Enrollment({ course }: { course: Course }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState("");
  const [receipt, setReceipt] = useState<Registration | null>(null);
  const receiptTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (receipt) receiptTitle.current?.focus();
  }, [receipt]);

  useEffect(() => {
    let active = true;
    void readCatalog().then(data => { if (active) setCatalog(data); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  async function refresh() {
    setLoadError(false);
    try {
      setCatalog(await readCatalog());
    } catch {
      setLoadError(true);
    }
  }

  function handleSaved(registration: Registration) {
    setCatalog(current => current && { ...current, registration });
    setNotice("");
    setReceipt(registration);
  }

  const registration = catalog?.registration;
  const seat = catalog?.classes.find(candidate => candidate.id === course);
  const unavailable = !catalog?.open || !seat?.remaining;
  const status = registration?.course === course ? "Terdaftar"
    : !catalog ? null
    : !catalog.open ? "Pendaftaran ditutup"
    : seat?.remaining ? "Pendaftaran dibuka" : "Kuota penuh";

  return <div className="mcc-site">
    <header className="mcc-header"><div className="mcc-wrap mcc-nav enrollment-nav">
      <Brand className="mcc-brand"/>
      <a className="enrollment-back" href="/#mcc-courses">Pilihan kelas</a>
    </div></header>
    <main className="enrollment-page">
      {catalog?.demo && <p className="mcc-demo-note">Pratinjau lokal. Gunakan akun dummy di halaman ini.</p>}
      <header className="enrollment-heading">
        <div className="enrollment-heading-top">
          <p className={`enrollment-code enrollment-code-${course}`}>{courseCodes[course]}</p>
          {status && <span className={`enrollment-status${unavailable && registration?.course !== course ? " enrollment-status-closed" : ""}`}>{status}</span>}
        </div>
        <h1>{courseNames[course]}</h1>
        <p>{courseDetails[course]}</p>
        <dl className="enrollment-class-info">
          {seat && <div><dt>Kursi tersisa</dt><dd>{seat.remaining} dari {seat.capacity}</dd></div>}
          <div><dt>Target belajar</dt><dd>16 pertemuan</dd></div>
          <div><dt>Durasi</dt><dd>6 bulan</dd></div>
        </dl>
      </header>
      <section className="enrollment-panel" aria-label="Pendaftaran kelas">
        {loadError ? <>
          <h2>Data kelas belum dapat dimuat</h2>
          <p className="enrollment-error" role="alert">Periksa koneksimu, lalu muat ulang data pendaftaran.</p>
          <button type="button" className="mcc-secondary" onClick={() => void refresh()}>Muat ulang</button>
        </> : !catalog ? <p role="status">Memuat data kelas…</p>
          : receipt ? <section className="enrollment-receipt" aria-live="polite">
            <h2 ref={receiptTitle} tabIndex={-1}>Pendaftaran tersimpan</h2>
            <p>Pengurus akan menghubungimu lewat WhatsApp untuk mencocokkan jadwal study group.</p>
            <EnrollmentSummary course={course} contact={receipt.contact} availability={receipt.availability}/>
            <a href="/" className="mcc-button">Kembali ke beranda</a>
          </section>
          : registration && registration.course !== course ? <>
            <h2>Kamu sudah terdaftar di {courseNames[registration.course]}</h2>
            <p>Satu anggota dapat mengikuti satu kelas. Hubungi pengurus untuk mengganti kelas.</p>
            <a className="mcc-button enrollment-link" href={courseHref(registration.course)}>Lihat pendaftaranku</a>
          </> : !catalog.member ? <>
            <h2>Masuk dengan akun kampus UMK</h2>
            {unavailable && <p>{catalog.open ? "Kuota kelas penuh." : "Pendaftaran sudah ditutup."} Jika sudah terdaftar, masuk untuk melihat atau memperbarui datamu.</p>}
            {notice && <p className="enrollment-error" role="alert">{notice}</p>}
            <LoginForm onSignedIn={async () => { setNotice(""); await refresh(); }}/>
          </> : unavailable && !registration ? <>
            <h2>{catalog.open ? "Kuota kelas penuh" : "Pendaftaran sudah ditutup"}</h2>
            {notice && <p className="enrollment-error" role="alert">{notice}</p>}
            <a className="mcc-secondary enrollment-link" href="/#mcc-courses">Lihat pilihan kelas</a>
          </> : <>
            <h2>{registration ? "Ubah data pendaftaran" : "Data pendaftaran"}</h2>
            <CampusProfile member={catalog.member}/>
            <EnrollmentForm key={registration?.id ?? catalog.member.memberId} course={course}
              existing={registration ?? null} onSaved={handleSaved}
              onRefresh={reason => { setNotice(reason); void refresh(); }}/>
          </>}
      </section>
    </main>
  </div>;
}
