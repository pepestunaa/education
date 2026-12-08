"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import MemberDialog, { CampusProfile, readCatalog, type CampusMember, type Catalog } from "../MemberDialog";
import Membership from "./Membership";
import Attendance from "./Attendance";
import { describeSlot, type TimeSlot } from "@/lib/schedule";

type Course = "web" | "ai";
type Registration = {
  id: string;
  memberId: string;
  name: string;
  contact: string;
  course: Course;
  availability: TimeSlot[];
  confirmedAt: string | null;
};
type Recap = {
  classes: { id: Course; capacity: number; remaining: number }[];
  registrations: Registration[];
  open: boolean;
};
type Change = { open: boolean } | { id: string; course?: Course };

const titles: Record<Course, string> = { web: "Web/FS", ai: "DS/AI" };

class StaffAccessError extends Error {}

async function staffRequest(onAccessDenied: () => void, method = "GET", change?: Change) {
  const response = await fetch("/api/pengurus", {
    method,
    cache: "no-store",
    headers: change ? { "Content-Type": "application/json" } : undefined,
    body: change ? JSON.stringify(change) : undefined,
  });
  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null);
    const reason = data && typeof data === "object" && "error" in data && typeof data.error === "string"
      ? data.error : "Data belum dapat dimuat. Coba lagi.";
    if (response.status === 401 || response.status === 403) {
      onAccessDenied();
      throw new StaffAccessError(reason);
    }
    throw new Error(reason);
  }
  return response;
}

function downloadRoster(rows: Registration[], filter: string) {
  const table = [
    ["NIM", "Nama", "WhatsApp", "Kelas", "Waktu luang (WIB)", "Konfirmasi komitmen (UTC)"],
    ...rows.map((row) => [row.memberId, row.name, row.contact, titles[row.course], row.availability.map(describeSlot).join(", "), row.confirmedAt || "Belum dikonfirmasi"]),
  ];
  const csv = table.map((row) => row.map((value) => {
    const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `peserta-mcc-${filter}.csv`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function StaffPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const latestCheck = useRef(0);

  const checkSession = useCallback(async () => {
    const check = ++latestCheck.current;
    try {
      const next = await readCatalog();
      if (check === latestCheck.current) {
        setCatalog(next);
        setError("");
      }
    } catch {
      if (check === latestCheck.current) {
        setCatalog(null);
        setError("Sesi kampus belum dapat diperiksa. Coba lagi.");
      }
    }
  }, []);

  useEffect(() => {
    void checkSession();
    function recheckWhenVisible() {
      if (document.visibilityState === "visible") void checkSession();
    }
    document.addEventListener("visibilitychange", recheckWhenVisible);
    window.addEventListener("pageshow", recheckWhenVisible);
    return () => {
      document.removeEventListener("visibilitychange", recheckWhenVisible);
      window.removeEventListener("pageshow", recheckWhenVisible);
      latestCheck.current++;
    };
  }, [checkSession]);

  const onAccessDenied = useCallback(() => {
    setCatalog(null);
    void checkSession();
  }, [checkSession]);

  async function logout(switchAccount = false) {
    ++latestCheck.current;
    setSigningOut(true);
    setCatalog(null);
    setLoginOpen(false);
    try {
      const response = await fetch("/api/anggota", { method: "DELETE" });
      if (!response.ok) throw new Error();
      await checkSession();
      if (switchAccount) setLoginOpen(true);
    } catch {
      setError("Belum bisa keluar dari akun kampus. Coba lagi.");
    } finally {
      setSigningOut(false);
    }
  }

  const member = catalog?.member;
  return <div className="mcc-admin">
    <nav className="ma-nav" aria-label="Navigasi pengurus">
      <div className="ma-bar">
        <a className="ma-brand" href="/"><span className="ma-emblem" aria-hidden="true">M</span> MCC Education</a>
        <div className="ma-navlinks">
          <a href="/">Halaman anggota</a>
          {member && <button className="ma-quiet" onClick={() => void logout()} disabled={signingOut}>Keluar</button>}
        </div>
      </div>
    </nav>
    <main className="ma-main">
      {member?.isStaff && !signingOut
        ? <StaffDashboard key={member.memberId} member={member} onAccessDenied={onAccessDenied}/>
        : <section className="ma-login">
          <div className="ma-login-band" aria-hidden="true"><i/><i/><i/></div>
          <div className="ma-login-body">
            <p className="ma-kicker">MCC Education</p>
            <h1>Ruang pengurus</h1>
            {signingOut ? <p role="status">Menutup sesi kampus…</p> : error ? <>
              <p className="ma-error" role="alert">{error}</p>
              <button className="ma-primary" onClick={() => void checkSession()}>Periksa sesi</button>
            </> : !catalog ? <p role="status">Memeriksa sesi kampus…</p> : member ? <>
              <div className="mcc-site" style={{ display: "contents" }}><CampusProfile member={member}/></div>
              <p className="ma-sub">Akun ini belum diberi izin sebagai pengurus MCC.</p>
              <div className="ma-controls">
                <button className="ma-primary" onClick={() => void checkSession()}>Periksa izin</button>
                <button className="ma-light" onClick={() => void logout(true)}>Ganti akun kampus</button>
              </div>
            </> : <>
              <p className="ma-sub">Masuk dengan akun kampus UMK yang memiliki izin pengurus.</p>
              <button className="ma-primary" onClick={() => setLoginOpen(true)}>Masuk dengan akun kampus UMK</button>
            </>}
          </div>
        </section>}
    </main>
    {loginOpen && catalog && !catalog.member && <div className="mcc-site" style={{ display: "contents" }}>
      <MemberDialog course={null} catalog={catalog} onClose={() => setLoginOpen(false)} onCatalog={next => {
        latestCheck.current++;
        setCatalog(next);
        setError("");
      }}/>
    </div>}
  </div>;
}

function StaffDashboard({ member, onAccessDenied }: { member: CampusMember; onAccessDenied: () => void }) {
  const [section, setSection] = useState<"rekap" | "anggota" | "presensi">("rekap");
  const [recap, setRecap] = useState<Recap | null>(null);
  const [filter, setFilter] = useState<"semua" | Course>("semua");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stale, setStale] = useState(false);
  const rows = recap?.registrations.filter((row) => filter === "semua" || row.course === filter) ?? [];
  const capacities = Object.fromEntries(recap?.classes.map((course) => [course.id, course.remaining]) ?? []);

  const load = useCallback(async () => {
    const response = await staffRequest(onAccessDenied);
    const snapshot: Recap = await response.json();
    setRecap(snapshot);
    setStale(false);
  }, [onAccessDenied]);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await load();
    } catch (issue) {
      setStale(true);
      setError(issue instanceof Error ? issue.message : "Gagal mengambil data peserta.");
    } finally {
      setBusy(false);
    }
  }, [load]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function update(method: "PATCH" | "DELETE", change: Change, confirmation: string, success: string) {
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await staffRequest(onAccessDenied, method, change);
      setNotice(success);
    } catch (issue) {
      if (issue instanceof StaffAccessError) {
        setBusy(false);
        return;
      }
      setError(issue instanceof Error ? issue.message : "Perubahan belum dapat disimpan.");
    }
    try {
      await load();
    } catch {
      setStale(true);
      setError((previous) => [previous, "Muat ulang rekap untuk melihat data terakhir."].filter(Boolean).join(" "));
    } finally {
      setBusy(false);
    }
  }

  return <>
      {!recap ? <section className="ma-login">
        <div className="ma-login-body">
          <h1>Ruang pengurus</h1>
          {error ? <>
            <p className="ma-error" role="alert">{error}</p>
            <button className="ma-primary" onClick={() => void refresh()} disabled={busy}>Muat ulang rekap</button>
          </> : <p role="status">Memuat rekap pendaftaran…</p>}
        </div>
      </section> : <>
        <header className="ma-heading"><p className="ma-kicker">MCC Education</p><h1>Ruang pengurus</h1></header>
        <nav className="ma-sections" aria-label="Bagian portal pengurus">
          {(["rekap", "anggota", "presensi"] as const).map(id => <button key={id} type="button" disabled={busy}
            aria-current={id === section ? "page" : undefined} onClick={() => setSection(id)}>
            {{ rekap: "Rekap pendaftaran", anggota: "Anggota MCC", presensi: "Presensi" }[id]}</button>)}
        </nav>
        <div hidden={section !== "rekap"}>
        <section className="ma-summary" aria-label="Ringkasan kelas">
          {recap.classes.map(({ id, remaining, capacity }) => <div className={`ma-meter ma-${id}`} key={id}>
            <h2>{titles[id]}</h2>
            <p><strong>{capacity - remaining}</strong> / {capacity} peserta</p>
            <progress aria-label={`Kursi terisi ${titles[id]}`} value={capacity - remaining} max={capacity}/>
            <span>{remaining} kursi tersisa</span>
          </div>)}
          <div className="ma-switch"><h2>Pendaftaran kelas</h2>
            <p>{recap.open ? "Sedang dibuka" : "Sudah ditutup"}</p>
            <button className="ma-light" disabled={busy || stale} onClick={() => void update("PATCH", { open: !recap.open },
              recap.open ? "Tutup pendaftaran kedua kelas? Anggota baru tidak akan bisa mengambil kursi." : "Buka kembali pendaftaran kedua kelas yang masih memiliki kursi?",
              recap.open ? "Pendaftaran telah ditutup." : "Pendaftaran dibuka kembali."
            )}>{recap.open ? "Tutup pendaftaran" : "Buka pendaftaran"}</button>
          </div>
        </section>
        {notice && <p className="ma-success" role="status">{notice}</p>}
        {error && <p className="ma-error" role="alert">{error}</p>}
        <section className="ma-roster" aria-labelledby="ma-roster-title">
          <div className="ma-roster-top"><h2 id="ma-roster-title">Daftar peserta</h2>
            <div className="ma-controls">
              <button className="ma-light" disabled={busy} onClick={() => void refresh()}>{busy ? "Memproses…" : "Muat ulang"}</button>
              <button className="ma-primary" disabled={busy || stale || rows.length === 0} onClick={() => downloadRoster(rows, filter)}>Unduh CSV</button>
            </div>
          </div>
          <div className="ma-filters" role="group" aria-label="Tampilkan kelas">
            {(["semua", "web", "ai"] as const).map((value) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {value === "semua" ? "Semua kelas" : titles[value]}
            </button>)}
          </div>
          {!recap.open && rows.length > 0 && <p className="ma-status-hint">Buka kembali pendaftaran untuk memindahkan atau membatalkan peserta.</p>}
          {rows.length === 0 ? <p className="ma-empty">Belum ada peserta terdaftar{filter !== "semua" && ` di kelas ${titles[filter]}`}.</p> :
          <div className="ma-scroll">
            <table aria-label="Peserta terdaftar"><thead><tr><th scope="col">Nama / NIM</th><th scope="col">WhatsApp</th><th scope="col">Kelas</th><th scope="col">Waktu dan komitmen</th><th scope="col">Tindakan</th></tr></thead>
              <tbody>{rows.map((row) => {
                const target = row.course === "web" ? "ai" : "web";
                return <tr key={row.id}>
                  <th scope="row"><span>{row.name}</span><small>{row.memberId}</small></th>
                  <td>{row.contact}</td><td><span className={`ma-course ma-${row.course}`}>{titles[row.course]}</span></td>
                  <td>{row.availability.length ? row.availability.map(describeSlot).join(", ") + " WIB" : "Belum diisi"}<small>{row.confirmedAt ? "Sudah dikonfirmasi" : "Menunggu konfirmasi"}</small></td>
                  <td className="ma-actions"><button disabled={busy || stale || !recap.open || !capacities[target]} aria-label={`Pindahkan ${row.name} ke ${titles[target]}`}
                    title={capacities[target] ? undefined : "Kelas tujuan penuh"}
                    onClick={() => void update("PATCH", { id: row.id, course: target }, `Pindahkan ${row.name} dari ${titles[row.course]} ke ${titles[target]}?`, "Peserta berhasil dipindahkan.")}>
                    Pindah ke {titles[target]}</button>
                    <button className="ma-danger" disabled={busy || stale || !recap.open} aria-label={`Batalkan pendaftaran ${row.name}`}
                      onClick={() => void update("DELETE", { id: row.id }, `Batalkan pendaftaran ${row.name}? Kursinya di kelas ${titles[row.course]} akan tersedia kembali.`, "Pendaftaran peserta telah dibatalkan.")}>Batalkan</button>
                  </td></tr>;
              })}</tbody>
            </table>
          </div>}
        </section>
        </div>
        {section === "anggota" && <Membership currentMemberId={member.memberId} onAccessDenied={onAccessDenied}/>}
        {section === "presensi" && <Attendance onAccessDenied={onAccessDenied} registrations={recap.registrations}/>}
      </>}
  </>;
}
