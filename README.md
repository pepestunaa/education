# MCC Education

Portal pendaftaran kelas **Full Stack Web** (FS, 40 kursi) dan **Data Science dan AI** (AI, 20 kursi) untuk anggota MCC. Kelas **Cyber Security** berstatus **Coming soon**.

Anggota masuk dengan akun kampus UMK. Setelah NIM cocok dengan daftar anggota MCC, anggota bisa memilih satu kelas, mengisi waktu luang (WIB), dan menyetujui komitmen minimal satu pertemuan per pekan kegiatan.

## Menjalankan secara lokal

Gunakan Node.js 22.13 atau lebih baru. Jalankan perintah ini dari folder `web`, lalu buka alamat yang ditampilkan.

```sh
npm run install:ci
npm run db:local
npm run dev
```

## Coba akun demo

Setelah dependensi terpasang, jalankan di PowerShell dari folder `web`.

```powershell
$env:MCC_DEMO = "1"
node node_modules/vite/bin/vite.js --port 5174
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
