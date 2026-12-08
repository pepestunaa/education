"use client";

import { useEffect, useState } from "react";
import MemberDialog, { CampusProfile, readCatalog, type Catalog, type Course } from "./MemberDialog";
import { describeSlot } from "@/lib/schedule";

const courses = {
  web: { code: "Web/FS", title: "Web Full Stack", desc: "Bangun aplikasi web dari tampilan yang dilihat pengguna sampai logika di balik layar.", capacity: 40 },
  ai: { code: "DS/AI", title: "Data Science & AI", desc: "Jelajahi data, temukan pola, dan kenali cara kerja model kecerdasan buatan.", capacity: 20 },
};
const courseIds: Course[] = ["web", "ai"];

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

export default function Home() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState<Course | "login" | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    try {
      const next = await readCatalog();
      setCatalog(next); setLoadError(false);
    } catch { setLoadError(true); } finally { setBusy(false); }
  }
  useEffect(() => {
    let active = true;
    readCatalog().then(next => {
      if (!active) return;
      setCatalog(next);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);
  async function logout() {
    setBusy(true);
    try {
      const response = await fetch("/api/anggota", { method: "DELETE" });
      if (!response.ok) throw new Error();
      setCatalog(current => current && ({ ...current, member: null, registration: null }));
    } catch { setLoadError(true); } finally { setBusy(false); }
  }
  const registration = catalog?.registration;
  return <div className="mcc-site">
    <header className="mcc-header"><div className="mcc-wrap mcc-nav">
      <a href="/" className="mcc-brand" aria-label="MCC Education, beranda"><span className="mcc-mark" aria-hidden="true"><b /><i /></span><strong>MCC<span> Education</span></strong></a>
      <div className="mcc-account-nav">{catalog?.member
        ? <button type="button" className="mcc-member-link" onClick={logout} disabled={busy}>Keluar</button>
        : <button type="button" className="mcc-member-link" disabled={!catalog} onClick={() => setSelected("login")}>Masuk anggota</button>}
        <a href="/pengurus" className="mcc-staff-link">Portal pengurus</a></div>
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
      {catalog?.member && <CampusProfile member={catalog.member}/>}
      {registration && <section className="mcc-record" aria-live="polite"><div className="mcc-check" aria-hidden="true">✓</div>
        <div><h2>Kamu terdaftar di {courses[registration.course].title}</h2>
        <p>Setelah pendaftaran ditutup, pengurus akan menghubungi nomor {registration.contact} untuk mencocokkan waktu study group.</p>
        <p>{registration.confirmedAt ? "Komitmen kehadiran sudah dikonfirmasi." : "Lengkapi pilihan waktu dan konfirmasi komitmen kehadiranmu."}</p>
        {registration.availability.length > 0 && <p>Waktu luang (WIB): {registration.availability.map(describeSlot).join(", ")}</p>}
        <button type="button" className="mcc-secondary" onClick={() => setSelected(registration.course)}>{registration.confirmedAt ? "Perbarui waktu dan kontak" : "Lengkapi konfirmasi"}</button>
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
      </section>
      <section className="mcc-group"><div className="mcc-people" aria-hidden="true"><i /><i /><i /></div><div>
        <h2>Setelah memilih kelas</h2><p>Pengurus akan mencocokkan waktu luangmu dengan pendamping dan anggota lain. Study group-mu tetap sampai akhir semester, dengan jadwal dan kegiatan yang kalian sepakati bersama.</p>
      </div></section>
    </main>
    <footer className="mcc-footer"><div className="mcc-wrap"><b>MCC Education</b><span>Muria Computer Club</span></div></footer>
    {selected && catalog && <MemberDialog course={selected === "login" ? null : selected} catalog={catalog}
      onCatalog={setCatalog} onClose={() => setSelected(null)}/>}
  </div>;
}
