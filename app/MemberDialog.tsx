"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { courseDetails, courseNames, type Course } from "@/lib/courses";
import { days, describeSlot, parseAvailability, type TimeSlot } from "@/lib/schedule";

export type { Course } from "@/lib/courses";
export type Member = { memberId: string; name: string };
export type CampusMember = Member & { photoUrl: string | null; isStaff: boolean };
export type Registration = Member & { id: string; course: Course; contact: string; availability: TimeSlot[]; confirmedAt: string | null };
export type Catalog = {
  classes: { id: Course; capacity: number; remaining: number }[];
  member: CampusMember | null;
  registration: Registration | null;
  open: boolean;
  demo?: boolean;
};

const blankSlot = (): TimeSlot => ({ day: "", start: "", end: "" });

function ClassDetails({ course }: { course: Course }) {
  return <section className="mcc-class-brief" aria-label="Rincian dan komitmen kelas">
    <p className="mcc-class-summary">{courseDetails[course]}</p>
    <h3>Komitmen kelas</h3>
    <ul>
      <li>Ikuti study group yang sama selama enam bulan dengan target 16 pertemuan.</li>
      <li>Hadir minimal sekali per pekan kegiatan. Kehadiran dicatat dan kamu perlu mengabari pendamping jika berhalangan.</li>
      <li>Siapkan materi atau tugas yang disepakati, ikut berdiskusi, dan hargai pendapat anggota lain.</li>
    </ul>
  </section>;
}

export async function readCatalog(): Promise<Catalog> {
  const response = await fetch("/api/kelas", { cache: "no-store" });
  if (!response.ok) throw new Error("Data kelas belum bisa dimuat. Coba muat ulang.");
  return response.json() as Promise<Catalog>;
}

export function CampusProfile({ member }: { member: CampusMember }) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  return <div className="mcc-profile" aria-label="Profil anggota">
    {member.photoUrl && failedPhoto !== member.photoUrl
      ? <img src={member.photoUrl} alt="" width={44} height={44} referrerPolicy="no-referrer" onError={() => setFailedPhoto(member.photoUrl)}/>
      : <span className="mcc-profile-initial" aria-hidden="true">{Array.from(member.name)[0]}</span>}
    <div><strong>{member.name}</strong><small>NIM {member.memberId}</small>
      <span className="mcc-member-verified">Terdata sebagai anggota MCC</span></div>
  </div>;
}

export default function MemberDialog({ course, catalog, onCatalog, onClose }: {
  course: Course | null; catalog: Catalog; onCatalog: (value: Catalog) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const existing = catalog.registration;
  const [contact, setContact] = useState(existing?.contact || "");
  const [slots, setSlots] = useState<TimeSlot[]>(existing?.availability?.length ? existing.availability : [blankSlot()]);
  const [committed, setCommitted] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const member = catalog.member;
  const available = !!existing || (catalog.open && catalog.classes.some(c => c.id === course && c.remaining > 0));

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (member && !review) {
      if (!parseAvailability(slots)) {
        setError("Periksa waktu luangmu. Jam selesai harus setelah jam mulai dan rentang pada hari yang sama tidak boleh bertumpuk.");
        return;
      }
      setReview(true);
      dialog.current?.scrollTo(0, 0);
      return;
    }
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    try {
      const response = await fetch(member ? "/api/registrations" : "/api/anggota", {
        method: member && existing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(member
          ? { course, contact, availability: slots, committed, attendanceAcknowledged: acknowledged }
          : { username: form.get("nim"), password: form.get("password") }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        if (member && (response.status === 409 || response.status === 401)) onCatalog(await readCatalog());
        const fallback = member ? "Perubahan belum tersimpan. Coba lagi." : "Belum bisa masuk. Periksa koneksi atau coba lagi sebentar.";
        throw new Error(body?.error || fallback);
      }
      if (!member) formElement.reset();
      const next = await readCatalog();
      onCatalog(next);
      if (member || !course || next.registration) onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Periksa koneksimu dan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function updateSlot(index: number, field: keyof TimeSlot, value: string) {
    setSlots(previous => previous.map((slot, i) => i === index ? { ...slot, [field]: value } : slot));
  }

  return <dialog className={`mcc-dialog${course ? " mcc-course-dialog" : ""}`} ref={dialog} aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <div className="mcc-dialog-top"><span className="mcc-code">{course ? courseNames[course] : "MCC Education"}</span>
      <button type="button" aria-label="Tutup" className="mcc-close" onClick={onClose} disabled={busy}>×</button></div>
    <h2 id="dialog-title">{!member ? "Masuk dengan akun kampus UMK" : review ? "Konfirmasi pendaftaran" : "Data pendaftaran"}</h2>
    {course && !review && <ClassDetails course={course}/>}
    <form method="post" onSubmit={submit}>
      {!member ? <>
        <div className="mcc-fields"><label>NIM<input name="nim" autoComplete="username" inputMode="numeric" pattern="[0-9]+" required maxLength={24}/></label>
          <label>Kata sandi<input name="password" type="password" autoComplete="current-password" required maxLength={256}/></label></div>
      </> : review ? <>
        <dl className="mcc-details"><dt>Anggota</dt><dd>{member.name} · {member.memberId}</dd>
          <dt>Kelas</dt><dd>{course && courseNames[course]}</dd><dt>WhatsApp</dt><dd>{contact}</dd>
          <dt>Waktu luang (WIB)</dt><dd>{slots.map(describeSlot).join(", ")}</dd></dl>
        <label className="mcc-consent"><input type="checkbox" checked={committed} required onChange={e => setCommitted(e.target.checked)}/>
          <span>Saya siap mengikuti study group selama satu semester, hadir minimal sekali per pekan kegiatan, dan ikut berkontribusi dengan menghargai anggota lain.</span></label>
        <label className="mcc-consent"><input type="checkbox" checked={acknowledged} required onChange={e => setAcknowledged(e.target.checked)}/>
          <span>Saya memahami bahwa kehadiran saya dicatat di setiap pertemuan dan akan mengabari pendamping jika berhalangan.</span></label>
      </> : <>
        <CampusProfile member={member}/>
        <div className="mcc-fields"><label>Nomor WhatsApp<input type="tel" autoComplete="tel" placeholder="081234567890" required maxLength={25}
          value={contact} onChange={e => setContact(e.target.value)}/></label></div>
        <fieldset className="mcc-slots"><legend>Waktu luang</legend>
          <p>Isi hari dan rentang jam (WIB) saat kamu biasanya bisa hadir setiap minggu. Tambahkan beberapa rentang jika ada agar pengurus bisa mencocokkan jadwal study group.</p>
          {slots.map((slot, i) => <div className="mcc-slot" key={i}>
            <label>Hari<select required value={slot.day} aria-label={`Hari pilihan ${i + 1}`} onChange={e => updateSlot(i, "day", e.target.value)}>
              <option value="">Pilih hari</option>{days.map(day => <option key={day}>{day}</option>)}</select></label>
            <label>Mulai<input aria-label={`Jam mulai ${i + 1}`} type="time" required value={slot.start} onChange={e => updateSlot(i, "start", e.target.value)}/></label>
            <label>Selesai<input aria-label={`Jam selesai ${i + 1}`} type="time" required value={slot.end} onChange={e => updateSlot(i, "end", e.target.value)}/></label>
            {slots.length > 1 && <button type="button" aria-label={`Hapus pilihan ${i + 1}`} onClick={() => setSlots(slots.filter((_, j) => j !== i))}>Hapus</button>}
          </div>)}
          {slots.length < 14 && <button type="button" className="mcc-secondary" onClick={() => setSlots([...slots, blankSlot()])}>Tambah waktu luang</button>}
        </fieldset>
      </>}
      {member && !available && <p className="mcc-error" role="status">Kelas ini sudah penuh atau pendaftaran telah ditutup.</p>}
      {error && <p className="mcc-error" role="alert">{error}</p>}
      <div className="mcc-form-actions">{review && member && <button className="mcc-secondary" type="button" disabled={busy} onClick={() => setReview(false)}>Ubah data</button>}
        <button className="mcc-button" disabled={busy || (!!member && !available)}>{busy ? "Memproses…" : !member ? "Masuk" : !review ? "Periksa pendaftaran" : existing ? "Simpan konfirmasi" : "Konfirmasi pendaftaran"}</button></div>
    </form>
  </dialog>;
}
