"use client";

import { useEffect, useRef, useState } from "react";
import Brand from "./Brand";
import MemberDialog, { CampusProfile, readCatalog, type Catalog } from "./MemberDialog";
import { courseDetails, courseNames, type Course } from "@/lib/courses";
import { describeSlot } from "@/lib/schedule";

const capacity = { web: 40, ai: 20 };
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
  const catalogRequest = useRef(0);
  const signingOut = useRef(false);
  async function refresh() {
    const current = ++catalogRequest.current;
    setBusy(true);
    try {
      const next = await readCatalog();
      if (current === catalogRequest.current) {
        setCatalog(next);
        setLoadError(false);
      }
    } catch {
      if (current === catalogRequest.current) setLoadError(true);
    } finally { setBusy(false); }
  }
  useEffect(() => {
    let active = true;
    async function syncCatalog() {
      if (document.visibilityState !== "visible" || signingOut.current) return;
      const current = ++catalogRequest.current;
      try {
        const next = await readCatalog();
        if (active && current === catalogRequest.current) {
          setCatalog(next);
          setLoadError(false);
        }
      } catch {
        if (active && current === catalogRequest.current) setLoadError(true);
      }
    }
    void syncCatalog();
    document.addEventListener("visibilitychange", syncCatalog);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", syncCatalog);
    };
  }, []);
  async function logout() {
    signingOut.current = true;
    ++catalogRequest.current;
    setBusy(true);
    try {
      const response = await fetch("/api/anggota", { method: "DELETE" });
      if (!response.ok) throw new Error();
      setCatalog(current => current && ({ ...current, member: null, registration: null }));
    } catch { setLoadError(true); } finally {
      signingOut.current = false;
      setBusy(false);
    }
  }
  const registration = catalog?.registration;
  return <div className="mcc-site">
    <header className="mcc-header"><div className="mcc-wrap mcc-nav">
      <Brand className="mcc-brand"/>
      <div className="mcc-account-nav">{catalog?.member
        ? <button type="button" className="mcc-member-link" onClick={logout} disabled={busy}>Keluar</button>
        : <button type="button" className="mcc-sign-in" disabled={!catalog} onClick={() => setSelected("login")}>
          <span className="mcc-sign-in-icon" aria-hidden="true"/>Masuk anggota</button>}
        {catalog?.member?.isStaff && <a href="/pengurus" className="mcc-staff-link">Portal pengurus</a>}</div>
    </div></header>
    <main className="mcc-wrap mcc-main">
      {catalog?.demo && <p className="mcc-demo-note">Pratinjau lokal. Gunakan akun dummy di halaman ini.</p>}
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
        <div><h2>Kamu terdaftar di {courseNames[registration.course]}</h2>
        <p>Setelah pendaftaran ditutup, pengurus akan menghubungi nomor {registration.contact} untuk mencocokkan waktu study group.</p>
        <p>{registration.confirmedAt ? "Komitmen kelas sudah dikonfirmasi." : "Lengkapi waktu luang dan konfirmasi komitmen kelasmu."}</p>
        {registration.availability.length > 0 && <p>Waktu luang (WIB): {registration.availability.map(describeSlot).join(", ")}</p>}
        <button type="button" className="mcc-secondary" onClick={() => setSelected(registration.course)}>{registration.confirmedAt ? "Perbarui waktu dan kontak" : "Lengkapi konfirmasi"}</button>
        <p>Jika ingin pindah kelas atau mengundurkan diri, hubungi pengurus MCC.</p></div></section>}
      <section className="mcc-course-section" aria-labelledby="mcc-courses">
        <div className="mcc-section-top"><h2 id="mcc-courses">Pilihan kelas</h2>
          {catalog && <span className={"mcc-open" + (catalog.open ? "" : " closed")}>{catalog.open ? "Pendaftaran dibuka" : "Pendaftaran ditutup"}</span>}</div>
        <div className="mcc-cards">{courseIds.map(id => {
          const seat = catalog?.classes.find(row => row.id === id);
          const full = seat?.remaining === 0;
          return <article key={id} className="mcc-card">
            <CourseArt course={id} />
            <div className="mcc-card-body"><h3>{courseNames[id]}</h3><p>{courseDetails[id]}</p>
              <div className="mcc-card-foot"><div className="mcc-seat" aria-live="polite">
                {seat ? <><strong>{seat.remaining}</strong> / {seat.capacity} kursi tersisa</> : <>Kuota {capacity[id]} kursi</>}
              </div><button type="button" className="mcc-choose" aria-label={"Pilih kelas " + courseNames[id]}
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
      onCatalog={next => {
        ++catalogRequest.current;
        setCatalog(next);
        setLoadError(false);
      }} onClose={() => setSelected(null)}/>}
  </div>;
}
