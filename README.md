# MCC Education

Portal pendaftaran Web/FS (40 kursi) dan DS/AI (20 kursi). Anggota menggunakan akun masuk, NIM, nama dan nomor WhatsApp. Setiap akun dan NIM dapat memiliki satu pendaftaran aktif.

## Menjalankan di komputer sendiri

Gunakan Node.js 22.13 atau lebih baru. Dari folder `web`, jalankan:

```sh
npm run install:ci
npm run db:local
npm run dev
```

Buka alamat lokal yang ditampilkan. Tombol masuk di server pengembangan memakai akun simulasi lokal. Di situs terbit, anggota menggunakan akun ChatGPT masing-masing. Data percobaan lokal terpisah dari data situs terbit.

## Akses pengurus

Buka `/pengurus` dan masukkan kunci dari `.sites-runtime/kunci-pengurus.txt` pada komputer pembuat proyek. Simpan kunci ini untuk pengurus. Kode aplikasi hanya menyimpan sidik kuncinya. Kunci asli dan database lokal dikecualikan dari source yang diterbitkan.

Pengurus dapat membuka atau menutup pendaftaran, mengunduh rekap peserta, memindahkan peserta ke kelas dengan kursi tersedia, dan membatalkan pendaftaran selama periode pendaftaran dibuka. Setelah periode ditutup, rekap menjadi dasar pencocokan waktu dan pembentukan study group.
