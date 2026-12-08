"use client";

import { useEffect, useState } from "react";
import type { Cell, Workbook, Worksheet } from "exceljs";

type Member = { memberId: string; name: string };
type PrivateCode = Member & { code: string };
type ImportResult = { added: number; updated: number; codes: PrivateCode[] };
type Preview = { rows: Member[]; issues: string[] };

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

async function callStaff<T>(accessKey: string, method: string, body?: object): Promise<T> {
  const response = await fetch("/api/pengurus/anggota", {
    method, cache: "no-store",
    headers: { Authorization: "Bearer " + accessKey, ...(body && { "Content-Type": "application/json" }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json() as T & {error?: string};
  if (!response.ok) throw new Error(data.error || "Daftar anggota belum dapat diakses.");
  return data;
}

async function saveCodes(codes: PrivateCode[]) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Kode anggota");
  sheet.columns = [
    { header: "NIM", key: "memberId", width: 22 },
    { header: "Nama", key: "name", width: 36 },
    { header: "Kode akses pribadi", key: "code", width: 48 },
  ];
  // String cells retain leading zeros and do not execute as formulas in Excel.
  for (const row of codes) sheet.addRow(row);
  sheet.getRow(1).font = { bold: true };
  const bytes = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([bytes], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  const a = document.createElement("a");
  a.href = url;
  a.download = "kode-akses-anggota-mcc.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Membership({ accessKey }: {accessKey: string}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [book, setBook] = useState<Workbook | null>(null);
  const [sheetName, setSheetName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [codes, setCodes] = useState<PrivateCode[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [fileKey, setFileKey] = useState(0);

  useEffect(() => {
    let active = true;
    setReady(false);
    callStaff<{members: Member[]}>(accessKey, "GET").then(data => {
      if (active) { setMembers(data.members); setReady(true); }
    }).catch(() => { if (active) setError("Gagal memuat daftar anggota. Coba muat ulang."); });
    return () => { active = false; };
  }, [accessKey, revision]);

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

  function rememberCodes(incoming: PrivateCode[]) {
    setCodes(previous => {
      const merged = new Map(previous.map(item => [item.memberId, item]));
      for (const item of incoming) merged.set(item.memberId, item);
      return [...merged.values()];
    });
  }

  async function confirmImport() {
    if (!preview || preview.issues.length || !preview.rows.length || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await callStaff<ImportResult>(accessKey, "POST", {members: preview.rows});
      rememberCodes(result.codes);
      setMessage(`Impor selesai. ${result.added} anggota baru, ${result.updated} nama diperbarui.`);
      setPreview(null); setBook(null); setFileKey(n => n + 1); setRevision(n => n + 1);
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Impor belum berhasil."); }
    finally { setBusy(false); }
  }

  async function rotate(member: Member) {
    if (!window.confirm(`Buat kode baru untuk ${member.name} (${member.memberId})? Kode lama dan sesi masuknya akan berakhir.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      rememberCodes([await callStaff<PrivateCode>(accessKey, "PATCH", {memberId: member.memberId})]);
      setMessage(`Kode baru untuk ${member.name} siap diunduh.`);
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Kode belum bisa dibuat."); }
    finally { setBusy(false); }
  }

  return <section className="ma-roster membership" aria-labelledby="membership-title">
    <header className="ma-roster-top"><h2 id="membership-title">Keanggotaan MCC</h2>
      <button type="button" className="ma-light" disabled={busy} onClick={() => { setError(""); setRevision(n => n + 1); }}>Muat ulang anggota</button>
    </header>
    <p className="membership-intro">Impor daftar anggota sebelum membuka pendaftaran kelas. Anggota masuk dengan NIM dan kode pribadi dari pengurus.</p>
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
    {codes.length > 0 && <aside className="membership-codes">
      <h3>Kode akses pribadi</h3>
      <p>Unduh {codes.length} kode sebelum meninggalkan halaman. Bagikan setiap kode secara pribadi kepada pemilik NIM.</p>
      <button type="button" className="ma-primary" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await saveCodes(codes); } catch { setError("Unduhan gagal. Coba unduh kode kembali."); }
        finally { setBusy(false); }
      }}>Unduh kode akses (.xlsx)</button>
    </aside>}
    <h3>Daftar anggota {ready && <span>({members.length})</span>}</h3>
    {!ready ? <p role="status">Daftar anggota belum termuat.</p> : members.length === 0 ?
      <p className="membership-intro">Belum ada anggota. Pilih berkas Excel untuk menambahkan NIM dan nama.</p> :
      <div className="membership-grid"><table><thead><tr><th scope="col">NIM</th><th scope="col">Nama</th><th scope="col">Akses anggota</th></tr></thead>
        <tbody>{members.map(member => <tr key={member.memberId}><td>{member.memberId}</td><td>{member.name}</td>
          <td><button type="button" className="ma-light" disabled={busy} aria-label={`Buat kode baru untuk ${member.name}`} onClick={() => void rotate(member)}>Buat kode baru</button></td></tr>)}</tbody>
      </table></div>}
  </section>;
}
