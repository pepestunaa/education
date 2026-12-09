# MCC Education

Portal kelas untuk anggota MCC. Masuk dengan akun kampus UMK, pilih satu kelas, lalu isi WhatsApp dan waktu luang (WIB).

- **FS** — Full Stack Web, 40 kursi
- **AI** — Data Science dan AI, 20 kursi
- **CS** — Cyber Security, coming soon

## Jalankan di komputer

Siapkan Bun 1.4.5+ dan Node.js 22.13+. Jalankan dari folder `web`.

```sh
npm run install:ci
bun run --bun db:local
bun run dev:bun
```

Buka alamat yang ditampilkan. Untuk menguji hasil build, jalankan `bun run build:bun` lalu `npm start`.

## Akun demo

Setelah memasang dependensi, jalankan di PowerShell.

```powershell
$env:MCC_DEMO = "1"
bun run dev:bun --port 5174
```

Buka [pratinjau lokal](http://127.0.0.1:5174/) dengan kata sandi `MccDemo123!`. Gunakan NIM `900000001` untuk anggota, `900000002` untuk pengurus, atau `900000003` untuk mencoba skenario NIM belum terdaftar.

## Portal pengurus

Di `/pengurus`, akun berizin dapat mengimpor anggota, mengatur pendaftaran, mengunduh rekap, dan mencatat presensi. Berkas impor memakai format `.xlsx` dengan kolom **NIM** (teks) dan **Nama**.
