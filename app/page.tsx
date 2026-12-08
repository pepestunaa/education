"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Course = "web" | "ai";
type Seat = { id: Course; capacity: number; remaining: number };
type Registration = { id: string; memberId: string; name: string; contact: string; course: Course };
type Catalog = { classes: Seat[]; registration: Registration | null; signedIn: boolean; open: boolean };
type Member = Pick<Registration, "name" | "memberId" | "contact">;

const courses = {
  web: { code: "Web/FS", title: "Web Full Stack", desc: "Bangun aplikasi web dari tampilan yang dilihat pengguna sampai logika di balik layar.", capacity: 40 },
  ai: { code: "DS/AI", title: "Data Science & AI", desc: "Jelajahi data, temukan pola, dan kenali cara kerja model kecerdasan buatan.", capacity: 20 },
};
const courseIds: Course[] = ["web", "ai"];

async function readCatalog(): Promise<Catalog> {
  const response = await fetch("/api/kelas", { cache: "no-store" });
  if (!response.ok) throw new Error("Data kelas belum bisa dimuat. Coba muat ulang.");
  return response.json() as Promise<Catalog>;
}

function Blocks() {
  return <div className="mcc-blocks" aria-hidden="true"><div className="mcc-floor" />
    <div className="mcc-tower">
      {["left", "back", "right", "front", "top"].map(position =>
        <i key={position} className={"mcc-cube cube-" + position}><b /><span /><em /></i>
      )}
    </div>
  </div>;
}

function CourseArt({ course }: { course: Course }) {
  return <div className={"mcc-course-art art-" + course} aria-hidden="true">
    {course === "web" ? <div className="mcc-browser"><i /><b>{"</>"}</b><em /></div> :
      <div className="mcc-chart">{[2, 4, 3, 5, 7, 6, 8].map((n, i) =>
        <i key={i} style={{ height: n * 9 }} />)}</div>}
  </div>;
}

function Signup({ course, initialSignedIn, available, onClose, onRefresh, onSuccess }: {
  course: Course; initialSignedIn: boolean; available: boolean; onClose: () => void;
  onRefresh: () => Promise<void>; onSuccess: (registration: Registration) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [member, setMember] = useState<Member>({ name: "", memberId: "", contact: "" });
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [authNeeded, setAuthNeeded] = useState(!initialSignedIn);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [review]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !available) return;
    if (!review) { setError(""); setReview(true); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/registrations", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...member, course }),
      });
      const data = await response.json() as { error?: string; registration?: Registration };
      if (!response.ok) {
        if (response.status === 401) setAuthNeeded(true);
        throw new Error(data.error || "Pendaftaran belum berhasil. Coba lagi.");
      }
      if (!data.registration) throw new Error("Buka ulang halaman untuk memeriksa status pendaftaranmu.");
      onSuccess(data.registration);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Periksa koneksimu dan coba lagi.");
      await onRefresh();
    } finally { setBusy(false); }
  }
  return <dialog className="mcc-dialog" aria-labelledby="mcc-dialog-title" ref={dialog}
    onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <div className="mcc-dialog-top"><span className="mcc-code">{courses[course].code}</span>
      <button type="button" className="mcc-close" aria-label="Tutup" disabled={busy} onClick={onClose}>×</button></div>
    <h2 id="mcc-dialog-title" tabIndex={-1} ref={heading}>{authNeeded ? "Masuk untuk mendaftar" : review ? "Periksa pendaftaranmu" : "Daftar kelas"}</h2>
    <p className="mcc-dialog-sub">{courses[course].title}</p>
    {error && <p className="mcc-error" role="alert">{error}</p>}
    {authNeeded ? <><p className="mcc-dialog-note">Gunakan akun yang sama untuk melihat kembali kelas pilihanmu.</p>
      <a className="mcc-button" target="_top" href={"/signin-with-chatgpt?return_to=" + encodeURIComponent("/?kelas=" + course)}>Masuk dengan ChatGPT</a></> :
      <form onSubmit={submit}>
        {review ? <><dl className="mcc-details">
          <dt>Nama</dt><dd>{member.name}</dd><dt>NIM</dt><dd>{member.memberId}</dd>
          <dt>WhatsApp</dt><dd>{member.contact}</dd><dt>Kelas</dt><dd>{courses[course].title}</dd>
        </dl><p className="mcc-dialog-note">Satu anggota dapat mengambil satu kelas. Kursimu tercatat setelah pendaftaran dikonfirmasi.</p></> :
          <div className="mcc-fields">
            <label>Nama lengkap<input required autoComplete="name" maxLength={100} value={member.name}
              onChange={e => setMember({ ...member, name: e.target.value })} /></label>
            <label>Nomor Induk Mahasiswa (NIM)<input required maxLength={32} value={member.memberId}
              onChange={e => setMember({ ...member, memberId: e.target.value })} /></label>
            <label>Nomor WhatsApp<input required type="tel" autoComplete="tel" maxLength={25}
              placeholder="Contoh: 081234567890" value={member.contact}
              onChange={e => setMember({ ...member, contact: e.target.value })} />
              <small>Pengurus akan menghubungimu untuk pembagian study group.</small></label>
          </div>}
        {!available && <p className="mcc-error" role="status">Pendaftaran kelas ini sudah ditutup.</p>}
        <div className="mcc-form-actions">{review && <button type="button" className="mcc-secondary" disabled={busy}
          onClick={() => { setReview(false); setError(""); }}>Ubah data</button>}
        <button className="mcc-button" disabled={busy || !available}>{busy ? "Menyimpan…" : review ? "Konfirmasi pendaftaran" : "Periksa pendaftaran"}</button></div>
      </form>}
  </dialog>;
}

export default function Home() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState<Course | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    try {
      const next = await readCatalog();
      setCatalog(next); setLoadError(false);
      if (next.registration) setSelected(null);
    } catch { setLoadError(true); } finally { setBusy(false); }
  }
  useEffect(() => {
    let active = true;
    readCatalog().then(next => {
      if (!active) return;
      setCatalog(next);
      const requested = new URLSearchParams(window.location.search).get("kelas");
      if (courseIds.includes(requested as Course) && next.signedIn && !next.registration && next.open &&
          next.classes.some(c => c.id === requested && c.remaining > 0)) {
        setSelected(requested as Course);
        history.replaceState(null, "", window.location.pathname);
      }
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);
  const registration = catalog?.registration;
  return <div className="mcc-site">
    <header className="mcc-header"><div className="mcc-wrap mcc-nav">
      <a href="/" className="mcc-brand" aria-label="MCC Education, beranda"><span className="mcc-mark" aria-hidden="true"><b /><i /></span><strong>MCC<span> Education</span></strong></a>
      <a href="/pengurus" className="mcc-staff-link">Portal pengurus</a>
    </div></header>
    <main className="mcc-wrap mcc-main">
      <section className="mcc-hero" aria-labelledby="mcc-title">
        <div className="mcc-intro"><p className="mcc-org">MURIA COMPUTER CLUB</p>
          <h1 id="mcc-title">Pendaftaran<br />kelas MCC<span>.</span></h1>
          <p>Pilih satu jalur belajar dan berkembang bersama study group tetapmu selama satu semester.</p>
        </div><Blocks />
      </section>
      <div className="mcc-program"><span><b>16</b> pertemuan</span><span><b>6</b> bulan</span><span>Minimal <b>1×</b> per pekan kegiatan</span></div>
      {loadError && <div className="mcc-load-error" role="alert">Data kelas belum bisa diperbarui. <button type="button" disabled={busy} onClick={refresh}>Muat ulang</button></div>}
      {registration && <section className="mcc-record" aria-live="polite"><div className="mcc-check" aria-hidden="true">✓</div>
        <div><h2>Kamu terdaftar di {courses[registration.course].title}</h2>
        <p>{registration.name} · NIM {registration.memberId}</p>
        <p>Setelah pendaftaran ditutup, pengurus akan menghubungi nomor {registration.contact} untuk mencocokkan waktu study group.</p>
        <p>Jika ingin pindah kelas atau mengundurkan diri, hubungi pengurus MCC.</p></div></section>}
      <section className="mcc-course-section" aria-labelledby="mcc-courses">
        <div className="mcc-section-top"><h2 id="mcc-courses">Pilihan kelas</h2>
          {catalog && <span className={"mcc-open" + (catalog.open ? "" : " closed")}>{catalog.open ? "Pendaftaran dibuka" : "Pendaftaran ditutup"}</span>}</div>
        <div className="mcc-cards">{courseIds.map(id => {
          const c = courses[id], seat = catalog?.classes.find(row => row.id === id);
          const full = seat?.remaining === 0;
          return <article key={id} className="mcc-card">
            <CourseArt course={id} />
            <div className="mcc-card-body"><span className={"mcc-code code-" + id}>{c.code}</span><h3>{c.title}</h3><p>{c.desc}</p>
              <div className="mcc-card-foot"><div className="mcc-seat" aria-live="polite">
                {seat ? <><strong>{seat.remaining}</strong> / {seat.capacity} kursi tersisa</> : <>Kuota {c.capacity} kursi</>}
              </div><button type="button" className="mcc-choose" aria-label={"Pilih kelas " + c.title}
                disabled={!catalog || !catalog.open || !seat || full || !!registration || loadError} onClick={() => setSelected(id)}>
                {registration?.course === id ? "Terdaftar" : full ? "Kelas penuh" : catalog && !catalog.open ? "Ditutup" : "Pilih kelas"}</button></div>
            </div>
          </article>;
        })}</div>
        {catalog && !catalog.signedIn && <p className="mcc-returning">Sudah mendaftar? <a href="/signin-with-chatgpt?return_to=/" target="_top">Masuk untuk melihat kelasmu</a>.</p>}
      </section>
      <section className="mcc-group"><div className="mcc-people" aria-hidden="true"><i /><i /><i /></div><div>
        <h2>Setelah memilih kelas</h2><p>Pengurus akan mencocokkan waktu luangmu dengan pendamping dan anggota lain. Study group-mu tetap sampai akhir semester, dengan jadwal dan kegiatan yang kalian sepakati bersama.</p>
      </div></section>
    </main>
    <footer className="mcc-footer"><div className="mcc-wrap"><b>MCC Education</b><span>Muria Computer Club</span></div></footer>
    {selected && catalog && <Signup key={selected} course={selected} initialSignedIn={catalog.signedIn}
      available={catalog.open && catalog.classes.some(c => c.id === selected && c.remaining > 0)} onClose={() => setSelected(null)}
      onRefresh={refresh} onSuccess={record => {
        setSelected(null); setCatalog({ ...catalog, registration: record,
          classes: catalog.classes.map(c => c.id === record.course ? { ...c, remaining: Math.max(0, c.remaining - 1) } : c) });
        void refresh();
      }}/>}
  </div>;
}
