# MCC Education

Portal pendaftaran Pengembangan Web Full Stack (40 kursi) dan Data Science dan AI (20 kursi). Satu NIM anggota MCC dapat memiliki satu pendaftaran aktif.

## Menjalankan di komputer sendiri

Gunakan Node.js 22.13 atau lebih baru. Dari folder `web`, jalankan:

```sh
npm run install:ci
npm run db:local
npm run dev
```

Buka alamat lokal yang ditampilkan. Data lokal terpisah dari data situs terbit. Situs privat juga mengikuti pengaturan akses pemilik di Sites.

### Pratinjau dengan akun dummy

Dari folder `web`, jalankan di PowerShell:

```powershell
$env:MCC_DEMO = "1"
node node_modules/vite/bin/vite.js --port 5174
```

Buka `http://127.0.0.1:5174/` dan gunakan kata sandi `MccDemo123!`. NIM `900000001` masuk sebagai anggota, `900000002` masuk sebagai pengurus, dan `900000003` mensimulasikan NIM yang belum terdata. Data pratinjau tersimpan di memori sampai server dimatikan. Mode ini hanya berjalan di komputer lokal dan memakai respons simulasi.

## Akses pengurus

Buka `/pengurus` dan masuk dengan akun kampus UMK. Portal pengurus memeriksa izin dari daftar anggota MCC setiap kali data diakses. Pengurus dapat memberi dan mencabut izin pengurus anggota lain di menu **Anggota MCC**. Izin akun sendiri dikelola pengurus lain.

Pengurus dapat membuka atau menutup pendaftaran, mengunduh rekap peserta, memindahkan peserta ke kelas dengan kursi tersedia, dan membatalkan pendaftaran selama periode pendaftaran dibuka. Setelah periode ditutup, rekap menjadi dasar pencocokan waktu dan pembentukan study group.

## Daftar anggota dan presensi

Di bagian **Anggota MCC**, impor berkas Excel `.xlsx` dengan kolom **NIM** dan **Nama**. Simpan NIM sebagai teks untuk mempertahankan angka nol di depan. Periksa pratinjau dan konfirmasi impor. Impor ulang bisa memperbarui nama di daftar pengurus.

Anggota masuk memakai akun kampus UMK. MCC mencocokkan NIM dari profil KRS dengan daftar anggota, menampilkan nama dari KRS, dan mengambil foto dari Kanal bila tersedia. Verifikasi mengirim kata sandi ke SSO UMK selama permintaan login. Sesi MCC menyimpan profil dan tokennya sendiri. Setelah masuk, anggota mengisi waktu luang dalam WIB dan mengonfirmasi komitmen minimal satu pertemuan per pekan kegiatan.

Di bagian **Presensi**, pengurus membuat pertemuan per grup, menentukan pekan kegiatan dan peserta, kemudian mencatat kehadiran. Dua pertemuan yang dihadiri pada pekan yang sama dihitung sebagai satu pekan hadir.
