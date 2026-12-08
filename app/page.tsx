"use client";

import { useEffect, useRef, useState } from "react";
import Brand from "./Brand";
import { CampusProfile, readCatalog, type Catalog } from "./MemberAccount";
import { courses, courseHref, upcomingCourse, type Course } from "@/lib/courses";
import { describeSlot } from "@/lib/schedule";

const courseList = [...Object.values(courses), upcomingCourse];

function Blocks() {
  return <div className="mcc-blocks" aria-hidden="true"><div className="mcc-floor" />
    <div className="mcc-tower">
      {["left", "back", "right", "front", "top"].map(position =>
        <i key={position} className={"mcc-cube cube-" + position}><b /><span /><em /></i>
      )}
    </div>
  </div>;
}

function CourseArt({ course }: { course: Course | typeof upcomingCourse.id }) {
  return <div className={"mcc-course-art art-" + course} aria-hidden="true">
    {course === "web" && <div className="mcc-browser"><i /><b>{"</>"}</b><em /></div>}
    {course === "ai" && <div className="mcc-chart">{[2, 4, 3, 5, 7, 6, 8].map((n, i) =>
      <i key={i} style={{ height: n * 9 }} />)}</div>}
    {course === "cyber" && <div className="mcc-lock"/>}
  </div>;
}

export default function Home() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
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
      if (signingOut.current) return;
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
    function refreshWhenVisible() {
      if (document.visibilityState === "visible") void syncCatalog();
    }
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("pageshow", refreshWhenVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("pageshow", refreshWhenVisible);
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
        : <a href="/masuk" className="mcc-sign-in">Masuk anggota</a>}
        {catalog?.member?.isStaff && <a href="/pengurus" className="mcc-staff-link">Portal pengurus</a>}</div>
    </div></header>
    <main className="mcc-wrap mcc-main">
      {catalog?.demo && <p className="mcc-demo-note">Pratinjau lokal. Gunakan akun dummy di halaman ini.</p>}
      <section className="mcc-hero" aria-labelledby="mcc-title">
        <div className="mcc-intro"><p className="mcc-org">MURIA COMPUTER CLUB</p>
          <h1 id="mcc-title">Pendaftaran<br />kelas MCC<span>.</span></h1>
          <p>Pilih satu jalur belajar dan berkembang bersama study group tetapmu selama satu semester.</p>
        </div>
        <Blocks />
      </section>
      <div className="mcc-program"><span><b>16</b> pertemuan</span><span><b>6</b> bulan</span><span>Minimal <b>1×</b> per pekan kegiatan</span></div>
      {loadError && <div className="mcc-load-error" role="alert">Data kelas belum bisa diperbarui. <button type="button" disabled={busy} onClick={refresh}>Muat ulang</button></div>}
      {registration && <section className="mcc-record" aria-labelledby="mcc-record-title" aria-live="polite">
        <div className="mcc-record-header">
          <div>
            <h2 id="mcc-record-title">{courses[registration.course].name}</h2>
            <p className="mcc-record-status">{registration.confirmedAt ? "Terdaftar · Komitmen dikonfirmasi" : "Terdaftar · Konfirmasi belum lengkap"}</p>
          </div>
          <a href={courseHref(registration.course)} className="mcc-secondary mcc-action-link">{registration.confirmedAt ? "Perbarui waktu dan kontak" : "Lengkapi konfirmasi"}</a>
        </div>
        <dl className="mcc-summary-data">
          <div><dt>WhatsApp</dt><dd>{registration.contact}</dd></div>
          <div><dt>Waktu luang (WIB)</dt><dd>
            {registration.availability.length > 0
              ? <ul>{registration.availability.map(slot => <li key={describeSlot(slot)}>{describeSlot(slot)}</li>)}</ul>
              : "Belum diisi"}
          </dd></div>
        </dl>
        <p className="mcc-record-note">Pengurus akan menghubungimu lewat WhatsApp soal jadwal study group setelah pendaftaran ditutup. Hubungi pengurus MCC jika ingin pindah kelas atau mengundurkan diri.</p>
      </section>}
      {catalog?.member && <div className="mcc-home-profile"><CampusProfile member={catalog.member}/></div>}
      <section className="mcc-course-section" aria-labelledby="mcc-courses">
        <div className="mcc-section-top"><h2 id="mcc-courses">Pilihan kelas</h2>
          {catalog && <span className={"mcc-open" + (catalog.open ? "" : " closed")}>{catalog.open ? "Pendaftaran dibuka" : "Pendaftaran ditutup"}</span>}</div>
        <div className="mcc-cards">{courseList.map(definition => {
          const { id } = definition;
          const seat = catalog?.classes.find(row => row.id === id);
          const { code, name, description } = seat ?? definition;
          const full = seat?.remaining === 0;
          const selectable = catalog?.open && seat && !full && !registration && !loadError;
          return <article key={id} className="mcc-card">
            <CourseArt course={id} />
            <div className="mcc-card-body"><span className={"mcc-code code-" + id}>{code}</span><h3>{name}</h3><p>{description}</p>
              <div className="mcc-card-foot">
                {id === upcomingCourse.id ? <span className="mcc-coming-soon">{definition.status}</span> : <>
                  <div className="mcc-seat" aria-live="polite">
                    {seat ? <><strong>{seat.remaining}</strong> / {seat.capacity} kursi tersisa</> : loadError ? "Kuota belum tersedia" : "Memuat kuota…"}
                  </div>
                  {selectable
                    ? <a href={courseHref(id)} className="mcc-choose" aria-label={"Pilih kelas " + name}>Pilih kelas</a>
                    : <button type="button" className="mcc-choose" disabled>
                      {registration?.course === id ? "Terdaftar" : registration ? "Sudah memilih kelas" : full ? "Kelas penuh" : catalog && !catalog.open ? "Ditutup" : "Pilih kelas"}</button>}
                </>}
              </div>
            </div>
          </article>;
        })}</div>
      </section>
      <section className="mcc-group"><div className="mcc-people" aria-hidden="true"><i /><i /><i /></div><div>
        <h2>Setelah memilih kelas</h2><p>Pengurus akan mencocokkan waktu luangmu dengan pendamping dan anggota lain. Study group-mu tetap sampai akhir semester, dengan jadwal dan kegiatan yang kalian sepakati bersama.</p>
      </div></section>
    </main>
    <footer className="mcc-footer"><div className="mcc-wrap"><b>MCC Education</b><span>Muria Computer Club</span></div></footer>
  </div>;
}
