# Zalith Control

Converter layout kontrol **Zalith Launcher 1 / PojavLauncher → Zalith Launcher 2**, plus perpustakaan tempat pengguna upload, cari, preview, rating, dan download control bikinan orang lain.

Static frontend + serverless API (Vercel), data disimpan di MongoDB.

## Struktur

```
zalith-control/
├── api/
│   └── controls/
│       ├── index.js            GET  /api/controls          daftar (sort, search, page)
│       │                       POST /api/controls          upload control baru
│       └── [id]/
│           ├── index.js        GET  /api/controls/:id       metadata + rating voter ini
│           │                        (?raw=1 → isi JSON asli, dipakai converter client-side)
│           ├── rate.js         POST /api/controls/:id/rate  kasih/ubah rating
│           └── download.js     GET  /api/controls/:id/download   unduh file asli
├── lib/
│   ├── db.js                   koneksi MongoDB (di-cache antar invokasi) + index
│   └── http.js                 helper response, hash IP/voter, validasi id
├── public/
│   ├── index.html               beranda — penjelasan beda format ZL1 vs ZL2
│   ├── converter.html           convert ZL1 → ZL2 di browser, ada pratinjau
│   ├── control.html             daftar + form upload control
│   ├── preview.html             detail satu control (route /c/:id), rating, download
│   └── assets/
│       ├── style.css
│       ├── zlconv.js            engine parser & converter (dipakai browser DAN lib/ server)
│       └── ui.js                helper DOM/animasi bersama tiap halaman
├── vercel.json
├── package.json
└── .env.example
```

`zlconv.js` isomorphic: `window.ZLConv` di browser, `require(...)` di `api/`. Sengaja ditaruh satu-satunya di `public/assets/` biar nggak ada dua salinan yang bisa beda isi.

## Setup

1. **MongoDB** — bikin cluster (MongoDB Atlas tier gratis juga cukup), catat connection string-nya.
2. Salin `.env.example` jadi `.env`, isi `MONGODB_URI` dan `HASH_SALT` (generate dengan `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
3. Install dependency:
   ```bash
   npm install
   ```
4. Jalan lokal:
   ```bash
   npx vercel dev
   ```
5. Deploy:
   ```bash
   npx vercel        # preview
   npx vercel --prod # production
   ```
   Di Vercel dashboard, set `MONGODB_URI`, `MONGODB_DB`, `HASH_SALT` di **Settings → Environment Variables** — jangan andalkan `.env` di production.

Index MongoDB (unique shortId/hash, dan lain-lain) dibuat otomatis sekali oleh `lib/db.js` pas koneksi pertama.

## Alur data singkat

1. User drop file di **Download Control** → divalidasi & dianalisis di browser (`ZLConv.analyze`) buat preview instan sebelum kirim.
2. Konten mentah dikirim ke `POST /api/controls` → server analisis ulang (jangan percaya client), dedupe pakai hash isi file, simpan ke koleksi `controls`.
3. **preview.html** (`/c/:id`) ambil metadata + file mentah, convert ke ZL2 di client buat di-render ke stage, dan kirim rating ke koleksi `ratings` terpisah (`{controlId, voter}` unique).
4. **converter.html** convert murni di browser; kalau dibuka lewat `?from=<id>`, fetch file mentah control tsb dari API dulu.

## Yang sengaja belum ada

- Rate-limit upload per IP — index `uploaderHash` di `lib/db.js` sudah disiapkan, tapi pengecekannya sendiri belum dipasang di `POST /api/controls`.
- `robots.txt` / `sitemap.xml` — tambahkan kalau mau di-index search engine.
