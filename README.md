# MCC Education

Portal pendaftaran kelas **Full Stack Web** (FS, 40 kursi) dan **Data Science dan AI** (AI, 20 kursi) untuk anggota MCC. Kelas **Cyber Security** berstatus **Coming soon**.

Anggota masuk dengan akun kampus UMK. Setelah NIM cocok dengan daftar anggota MCC, anggota bisa memilih satu kelas, mengisi waktu luang (WIB), dan menyetujui komitmen minimal satu pertemuan per pekan kegiatan.

## Menjalankan secara lokal

Gunakan Bun 1.4.5 atau lebih baru untuk menjalankan proyek. Siapkan Node.js 22.13 atau lebih baru untuk memasang dependensi dari `package-lock.json`. Jalankan dari folder `web`.

```sh
npm run install:ci
bun run db:local
bun run dev
```

Buka alamat yang ditampilkan. Untuk membuat build, jalankan `bun run build`. Cloudflare Workers menjalankan build terbit dengan runtime `workerd`.

## Coba akun demo

Setelah dependensi terpasang, jalankan di PowerShell dari folder `web`.

```powershell
$env:MCC_DEMO = "1"
bun run dev --port 5174
```

Buka [pratinjau lokal](http://127.0.0.1:5174/) dan gunakan kata sandi `MccDemo123!`.

| NIM | Skenario |
| --- | --- |
| `900000001` | Anggota |
| `900000002` | Pengurus |
| `900000003` | NIM belum terdaftar |

Data demo direset saat server dihentikan.

## Portal pengurus

Akses `/pengurus` memakai akun UMK yang sudah diberi izin pengurus MCC.

- **Anggota MCC** — impor Excel `.xlsx` dengan kolom **NIM** dan **Nama**, periksa pratinjau, lalu konfirmasi. Simpan NIM sebagai teks agar nol di depan tetap terbaca. Izin pengurus juga dikelola di sini.
- **Pendaftaran** — buka atau tutup pendaftaran, unduh rekap, serta pindahkan atau batalkan pendaftaran peserta selama periode masih dibuka.
- **Presensi** — buat pertemuan per study group dan catat kehadiran. Beberapa pertemuan dalam pekan yang sama dihitung sebagai satu pekan hadir.
