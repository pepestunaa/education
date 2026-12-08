# MCC Education

Portal pendaftaran Web/FS (40 kursi) dan DS/AI (20 kursi). Satu NIM anggota MCC dapat memiliki satu pendaftaran aktif.

## Menjalankan di komputer sendiri

Gunakan Node.js 22.13 atau lebih baru. Dari folder `web`, jalankan:

```sh
npm run install:ci
npm run db:local
npm run dev
```

Buka alamat lokal yang ditampilkan. Data lokal terpisah dari data situs terbit. Situs privat juga mengikuti pengaturan akses pemilik di Sites.

## Akses pengurus

Buka `/pengurus` dan masukkan kunci dari `.sites-runtime/kunci-pengurus.txt` pada komputer pembuat proyek. Simpan kunci ini untuk pengurus. Kode aplikasi hanya menyimpan sidik kuncinya. Kunci asli dan database lokal dikecualikan dari source yang diterbitkan.

Pengurus dapat membuka atau menutup pendaftaran, mengunduh rekap peserta, memindahkan peserta ke kelas dengan kursi tersedia, dan membatalkan pendaftaran selama periode pendaftaran dibuka. Setelah periode ditutup, rekap menjadi dasar pencocokan waktu dan pembentukan study group.

## Daftar anggota dan presensi

Di bagian **Anggota MCC**, impor berkas Excel `.xlsx` dengan kolom **NIM** dan **Nama**. Simpan NIM sebagai teks untuk mempertahankan angka nol di depan. Periksa pratinjau, konfirmasi impor, lalu simpan kode akses yang dihasilkan. Bagikan setiap kode secara pribadi kepada pemilik NIM. Impor ulang bisa memperbarui nama. Pengurus dapat mengganti kode jika anggota kehilangan akses.

Anggota masuk menggunakan NIM dan kode tersebut, mengisi waktu luang dalam WIB, lalu mengonfirmasi komitmen minimal satu pertemuan per pekan kegiatan dan pencatatan kehadiran. Di bagian **Presensi**, pengurus membuat pertemuan per grup, menentukan pekan kegiatan dan peserta, kemudian mencatat kehadiran. Dua pertemuan yang dihadiri pada pekan yang sama dihitung sebagai satu pekan hadir.
