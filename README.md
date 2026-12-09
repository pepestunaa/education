# MCC Education

Gunakan Bun 1.4.5 atau lebih baru. Jalankan dari folder yang berisi `package.json`.

```sh
bun install --frozen-lockfile
bun run db:local
bun run dev
```

Buka alamat yang ditampilkan di terminal.

## Pratinjau hasil build

```sh
bun run build
bun run start
```

## Akun demo

Setelah memasang dependensi, jalankan di PowerShell.

```powershell
$env:MCC_DEMO = "1"
bun run dev --port 5174
```

Buka [demo lokal](http://127.0.0.1:5174/) dengan NIM `900000001` (anggota) atau `900000002` (pengurus). Kata sandinya `MccDemo123!`.
