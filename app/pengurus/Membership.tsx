"use client";

import { useEffect, useState } from "react";
import type { Cell, Workbook, Worksheet } from "exceljs";

type Member = { memberId: string; name: string };
type RosterMember = Member & { isStaff: boolean };
type ImportResult = { added: number; updated: number };
type Preview = { rows: Member[]; issues: string[] };

class StaffRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function cellText(cell: Cell): string {
  const value = cell.value;
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "richText" in value) {
    return value.richText.map(part => part.text).join("").trim();
  }
  return "";
}

function idText(cell: Cell): string {
  if (typeof cell.value !== "number") return cellText(cell);
  const n = cell.value;
  // Excel retains up to 15 significant digits. Reject values with ambiguous
  // formatting so an imported ID cannot silently change its meaning.
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1e15) return "";
  const format = cell.numFmt || "General";
  if (/^0{1,32}$/.test(format)) return String(n).padStart(format.length, "0");
  return /^general$/i.test(format) ? String(n) : "";
}

function inspectSheet(sheet: Worksheet): Preview {
  const rows: Member[] = [];
  const issues: string[] = [];
  const seen = new Map<string, number>();
  let headerFound = false;
  let nim = 0;
  let nama = 0;
  let checked = 0;
  sheet.eachRow((row, number) => {
    if (!headerFound) {
      headerFound = true;
      row.eachCell((cell, column) => {
        const text = cellText(cell).toLowerCase().replace(/\s+/g, " ");
        if (text === "nim") {
          if (nim) issues.push("Kolom NIM muncul lebih dari sekali.");
          nim = column;
        }
        if (text === "nama" || text === "nama lengkap") {
          if (nama) issues.push("Gunakan satu kolom nama saja.");
          nama = column;
        }
      });
      return;
    }
    if (!nim || !nama) return;
    const idCell = row.getCell(nim), nameCell = row.getCell(nama);
    if (idCell.value == null && nameCell.value == null) return;
    if (++checked > 500) return;
    const memberId = idText(idCell).normalize("NFKC").replace(/[ ./\-]/g, "").toUpperCase();
    const name = cellText(nameCell).trim().replace(/\s+/g, " ");
    if (!/^(?=.*\d)[A-Z0-9]{4,32}$/.test(memberId)) {
      issues.push(`Baris ${number}: periksa NIM. Gunakan teks untuk menyimpan NIM panjang atau NIM dengan nol di depan.`);
    } else if (name.length < 1 || name.length > 100) {
      issues.push(`Baris ${number}: nama harus berupa teks sepanjang 1–100 karakter.`);
    } else if (seen.has(memberId)) {
      issues.push(`Baris ${number}: NIM ${memberId} juga muncul di baris ${seen.get(memberId)}.`);
    } else {
      seen.set(memberId, number);
      rows.push({ memberId, name });
    }
  });
  if (!nim || !nama) issues.push("Baris pertama yang terisi harus memuat judul NIM dan Nama atau Nama Lengkap.");
  else if (!checked) issues.push("Lembar ini belum berisi anggota.");
  if (checked > 500) issues.push("Impor maksimal 500 anggota sekaligus. Bagi daftar ini menjadi beberapa lembar.");
  return { rows, issues };
}

async function callStaff<T>(method: string, body?: object): Promise<T> {
  const response = await fetch("/api/pengurus/anggota", {
    method, cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new StaffRequestError(data?.error || "Daftar anggota belum dapat diakses.", response.status);
  return data;
}

function accessDenied(issue: unknown) {
  return issue instanceof StaffRequestError && (issue.status === 401 || issue.status === 403);
}

export default function Membership({ currentMemberId, onAccessDenied }: {
  currentMemberId: string;
  onAccessDenied: () => void;
}) {
  const [members, setMembers] = useState<RosterMember[]>([]);
  const [query, setQuery] = useState("");
  const [book, setBook] = useState<Workbook | null>(null);
  const [sheetName, setSheetName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const search = query.trim().toLowerCase();
  const visibleMembers = members.filter(member =>
    member.name.toLowerCase().includes(search) || member.memberId.toLowerCase().includes(search));

  useEffect(() => {
    let active = true;
    setReady(false);
    callStaff<{ members: RosterMember[] }>("GET").then(data => {
      if (active) { setMembers(data.members); setReady(true); }
    }).catch((issue: unknown) => {
      if (active) {
        setMembers([]);
        if (accessDenied(issue)) onAccessDenied();
        else setError(issue instanceof Error ? issue.message : "Gagal memuat daftar anggota. Coba muat ulang.");
      }
    });
    return () => { active = false; };
  }, [currentMemberId, onAccessDenied, revision]);

  async function readFile(file?: File) {
    setBook(null); setPreview(null); setError(""); setMessage("");
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      setError("Pilih berkas Excel .xlsx berukuran maksimal 5 MB."); return;
    }
    setBusy(true);
    try {
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const first = workbook.worksheets[0];
      if (!first) throw new Error();
      setBook(workbook); setSheetName(first.name); setPreview(inspectSheet(first));
    } catch { setError("Berkas Excel belum bisa dibaca. Simpan sebagai .xlsx tanpa sandi dan coba lagi."); }
    finally { setBusy(false); }
  }

  async function confirmImport() {
    if (!preview || preview.issues.length || !preview.rows.length || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await callStaff<ImportResult>("POST", { members: preview.rows });
      setMessage(`Impor selesai. ${result.added} anggota baru, ${result.updated} nama diperbarui.`);
      setPreview(null); setBook(null); setFileKey(n => n + 1); setRevision(n => n + 1);
    } catch (issue) {
      if (accessDenied(issue)) onAccessDenied();
      else setError(issue instanceof Error ? issue.message : "Impor belum berhasil.");
    }
    finally { setBusy(false); }
  }

  async function updateAccess(member: RosterMember) {
    if (busy || member.memberId === currentMemberId) return;
    const isStaff = !member.isStaff;
    const confirmation = isStaff
      ? `Beri akses pengurus kepada ${member.name}? Pengurus dapat melihat data anggota, mengelola pendaftaran dan presensi, serta mengubah akses pengurus lain.`
      : `Cabut akses pengurus ${member.name}? Ia tetap dapat masuk sebagai anggota MCC.`;
    if (!window.confirm(confirmation)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await callStaff<Pick<RosterMember, "memberId" | "isStaff">>("PATCH", {
        memberId: member.memberId,
        isStaff,
      });
      setMembers(current => current.map(row => row.memberId === result.memberId ? { ...row, isStaff: result.isStaff } : row));
      setMessage(result.isStaff ? `Akses pengurus diberikan kepada ${member.name}.` : `Akses pengurus ${member.name} dicabut.`);
    } catch (issue) {
      if (accessDenied(issue)) onAccessDenied();
      else setError(issue instanceof Error ? issue.message : "Akses pengurus belum dapat diubah.");
    } finally {
      setRevision(n => n + 1);
      setBusy(false);
    }
  }

  return <section className="ma-roster membership" aria-labelledby="membership-title">
    <header className="ma-roster-top"><h2 id="membership-title">Keanggotaan MCC</h2>
      <button type="button" className="ma-light" disabled={busy} onClick={() => { setError(""); setRevision(n => n + 1); }}>Muat ulang anggota</button>
    </header>
    <p className="membership-intro">Impor daftar anggota sebelum membuka pendaftaran kelas. Saat mahasiswa masuk dengan akun UMK, MCC mencocokkan NIM dari profil kampus dengan daftar ini.</p>
    <div className="membership-import">
      <label htmlFor="member-file">Daftar anggota dari Excel</label>
      <p id="member-hint">Isi baris judul dengan NIM dan Nama atau Nama Lengkap. Gunakan format teks untuk menjaga nol di awal NIM. Maksimal 500 anggota per impor.</p>
      <input key={fileKey} id="member-file" aria-describedby="member-hint" type="file" accept=".xlsx" disabled={busy} onChange={e => void readFile(e.currentTarget.files?.[0])}/>
      {book && book.worksheets.length > 1 && <label className="membership-picker">Lembar yang akan diimpor
        <select disabled={busy} value={sheetName} onChange={e => {
          const sheet = book.getWorksheet(e.target.value);
          if (sheet) { setSheetName(sheet.name); setPreview(inspectSheet(sheet)); }
        }}>{book.worksheets.map(sheet => <option key={sheet.id}>{sheet.name}</option>)}</select></label>}
      {preview && <div className="membership-preview">
        <h3>Pratinjau · {sheetName}</h3>
        {preview.issues.length > 0 && <div className="ma-error" role="alert"><strong>Periksa lembar Excel sebelum mengimpor.</strong>
          <ul>{preview.issues.slice(0, 8).map((issue, i) => <li key={i}>{issue}</li>)}</ul>
          {preview.issues.length > 8 && <p>Ada {preview.issues.length - 8} masalah lain.</p>}</div>}
        {preview.rows.length > 0 && <><p>{preview.rows.length} baris siap dibaca. Nama untuk NIM yang sudah terdaftar akan diperbarui.</p>
          <div className="membership-grid"><table><thead><tr><th scope="col">NIM</th><th scope="col">Nama</th></tr></thead><tbody>
            {preview.rows.map(row => <tr key={row.memberId}><td>{row.memberId}</td><td>{row.name}</td></tr>)}
          </tbody></table></div></>}
        <button type="button" className="ma-primary" disabled={busy || !!preview.issues.length || !preview.rows.length} onClick={() => void confirmImport()}>Konfirmasi impor</button>
      </div>}
    </div>
    {message && <p className="ma-success" role="status">{message}</p>}
    {error && <p className="ma-error" role="alert">{error}</p>}
    <h3>Daftar anggota {ready && <span>({members.length})</span>}</h3>
    {ready && members.length > 0 && <label htmlFor="member-search" className="membership-search">
      Cari nama atau NIM
      <input id="member-search" type="search" value={query} onChange={event => setQuery(event.target.value)}/>
    </label>}
    {!ready ? <p role="status">Daftar anggota belum termuat.</p> : members.length === 0 ?
      <p className="membership-intro">Belum ada anggota. Pilih berkas Excel untuk menambahkan NIM dan nama.</p> :
      visibleMembers.length === 0 ? <p role="status">Tidak ada anggota yang cocok.</p> :
      <div className="membership-grid"><table><thead><tr><th scope="col">NIM</th><th scope="col">Nama</th><th scope="col">Peran</th><th scope="col">Akses pengurus</th></tr></thead>
        <tbody>{visibleMembers.map(member => {
          const isCurrentMember = member.memberId === currentMemberId;
          const action = member.isStaff ? "Cabut akses" : "Beri akses";
          return <tr key={member.memberId}>
            <td>{member.memberId}</td>
            <td>{member.name}{isCurrentMember && <small>Akun kamu</small>}</td>
            <td>{member.isStaff ? "Pengurus" : "Anggota"}</td>
            <td><button type="button" className="ma-light" disabled={busy || isCurrentMember}
              aria-label={`${action} pengurus ${member.name}`} onClick={() => void updateAccess(member)}>{action}</button></td>
          </tr>;
        })}</tbody>
      </table></div>}
  </section>;
}
