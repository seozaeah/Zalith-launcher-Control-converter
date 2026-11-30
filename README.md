<div align="center">

# Zalith Control

**Converter layout kontrol antar Zalith Launcher 1 / 2, PojavLauncher, dan DroidBridge Launcher,**
**plus perpustakaan control buatan komunitas.**

Upload · Cari · Preview · Rating · Download

![Vercel](https://img.shields.io/badge/deploy-Vercel-000000?logo=vercel&logoColor=white)
![Node](https://img.shields.io/badge/node-%3E%3D18-339933?logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/database-MongoDB-47A248?logo=mongodb&logoColor=white)
![Frontend](https://img.shields.io/badge/frontend-static%20HTML%2FJS-F7DF1E?logo=javascript&logoColor=black)

</div>

---

## Preview

### Landing Page
Penjelasan beda format ZL1 vs ZL2 dan pintu masuk ke converter.

<img src="https://files.catbox.moe/k9d9si.png" alt="Halaman Landing Page" width="100%">

### Halaman Control
Daftar control dengan tab Terbaru / Terlama / Rating, plus pencarian.

<img src="https://files.catbox.moe/imrhm5.png" alt="Halaman Control" width="100%">

### Halaman Upload
Drop file `.json`, divalidasi dan dianalisis langsung di browser sebelum dikirim.

<img src="https://files.catbox.moe/kux9q6.png" alt="Halaman Upload" width="100%">

### Halaman Detail
Pratinjau layout, isi JSON, jumlah tombol, versi, pembuat, rating, tombol download dan bagikan.

<img src="https://files.catbox.moe/c4kkem.png" alt="Halaman Detail" width="100%">

---

## Fitur

- **Converter ke segala arah**: ZL2, ZL1 / Pojav, dan DroidBridge bisa saling dikonversi (perantaranya ZL2). Diproses sepenuhnya di browser; pratinjau dibaca ulang dari file hasil akhir. PojavLauncher dan Zalith Launcher 1 memakai format yang sama, jadi keduanya satu target.
- **Penanda hasil konversi**: nama control diberi akhiran `- Convert by: zcontrol.` dan (opsional) baris komentar `// Convert by: <link>` di paling atas file. Baris komentar bukan JSON baku: situs ini membacanya dengan `ZLConv.parseLoose`, tetapi launcher belum tentu — matikan opsinya di halaman Converter kalau file ditolak.
- **Format yang dikenali**: ZL2 (dipakai langsung), ZL1 / Pojav (`mControlDataList`), dan DroidBridge (`format: "DroidBridgeTouchControls"`).
- **Upload dari launcher mana pun**: JSON dengan format yang belum dikenali tetap bisa diunggah dan diunduh, hanya tanpa pratinjau dan konversi.
- **Pemutar musik**: dock di kanan-bawah semua halaman (tumpukan kartu yang digulir atas/bawah, seek, mute, Media Session). Daftar lagu di `public/music.json`; lagu dan posisi dibawa antar halaman. Format: `{ "tracks": [{ "title", "artist", "cover", "mp3" }] }`.
- **Hero beranda**: tumpukan icon launcher yang bergantian naik dan masuk ke belakang, plus baris "Powered JSON by".
- **Tag icon launcher**: tiap control menampilkan icon launcher yang bisa memakainya langsung. Format ZL1 tampil sebagai Pojav + Zalith 1 (global), ZL2 hanya Zalith 2, DroidBridge hanya DroidBridge.
- **Perpustakaan control**: upload, cari (judul / pembuat), sort, dan paginasi.
- **Pratinjau layout**: control dirender ke stage langsung dari file aslinya.
- **Rating 1–5 bintang**: satu suara per voter, bisa diubah. Voter dan IP disimpan sebagai hash bergaram, bukan data mentah.
- **Dedupe otomatis**: file dengan isi yang sama tidak diunggah dua kali.
- **Validasi ganda**: dianalisis di client untuk preview instan, dianalisis ulang di server (client tidak dipercaya).
- **Download file asli** dengan penghitung unduhan.

## Konversi DroidBridge → ZL2

| DroidBridge | ZL2 |
|-------------|-----|
| `action: key` (+ `keyCodes` kombinasi) | `clickEvents` bertipe `key` (GLFW) |
| `action: mouse` (0 kiri, 1 kanan) | `launcher_event` `GLFW_MOUSE_BUTTON_*` |
| `action: scroll` | `launcher_event` scroll up / down |
| `action: keyboard` | `launcher_event` keyboard layar |
| `action: toggle_controls` | tombol di layer `gui` yang menyalakan / mematikan layer utama |
| `positionAnchorX/Y` | posisi mengikuti tepi layar (kiri / kanan / tengah, atas / bawah) |
| `width` / `height` px | ukuran persentase terhadap tinggi layar |
| `toggle`, `swipeGesture`, `mousePassThrough` | `isToggleable`, `isSwipple`, `isPenetrable` |
| `virtual_mouse`, `repeatOnHold`, gambar kustom | tidak ada padanan, dilewati dengan peringatan |

## Struktur

```
zalith-control/
├── api/
│   └── controls/
│       ├── index.js            GET  /api/controls            daftar (sort, search, page)
│       │                       POST /api/controls            upload control baru
│       └── [id]/
│           ├── index.js        GET  /api/controls/:id         metadata + rating voter ini
│           │                        (?raw=1 → isi JSON asli untuk converter client-side)
│           ├── rate.js         POST /api/controls/:id/rate    kasih / ubah rating
│           └── download.js     GET  /api/controls/:id/download unduh file asli
├── lib/
│   ├── db.js                   koneksi MongoDB (di-cache) + pembuatan index
│   └── http.js                 helper response, hash IP/voter, validasi id
├── public/
│   ├── index.html              beranda
│   ├── converter.html          convert ke ZL2 di browser
│   ├── control.html            daftar control
│   ├── music.json              daftar lagu pemutar musik
│   ├── upload.html             form unggah control
│   ├── detailcontrol.html      detail control (route /c/:id)
│   └── assets/
│       ├── style.css
│       ├── zlconv.js           engine parser & converter semua arah (browser DAN server)
│       ├── music.js            pemutar musik (dimuat otomatis oleh ui.js)
│       └── ui.js               helper DOM/animasi bersama
├── vercel.json
├── package.json
└── .env.example
```

> `zlconv.js` bersifat isomorphic: `window.ZLConv` di browser, `require(...)` di `api/`. Hanya ada satu salinan di `public/assets/` supaya tidak ada dua versi yang bisa berbeda isi.

## Routes

| Route | Halaman |
|-------|---------|
| `/` | Beranda |
| `/converter` | Converter (`?from=<id>` untuk memuat control dari library) |
| `/control` | Daftar control |
| `/upload` | Unggah control |
| `/c/:id` | Detail control (rewrite ke `/detailcontrol` di `vercel.json`) |

## Setup

**Prasyarat:** Node.js ≥ 18 dan sebuah database MongoDB (Atlas tier gratis sudah cukup).

1. Salin `.env.example` menjadi `.env`, lalu isi:

   | Variabel | Wajib | Keterangan |
   |----------|:-----:|------------|
   | `MONGODB_URI` | ✅ | Connection string MongoDB |
   | `MONGODB_DB` | ➖ | Nama database, default `zalith_controls` |
   | `HASH_SALT` | ✅ | String acak untuk men-salt hash IP & voter |

   Generate `HASH_SALT`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. Install dependency:
   ```bash
   npm install
   ```

3. Jalankan lokal:
   ```bash
   npx vercel dev
   ```

4. Deploy:
   ```bash
   npx vercel          # preview
   npx vercel --prod   # production
   ```
   Di production, set `MONGODB_URI`, `MONGODB_DB`, dan `HASH_SALT` lewat **Vercel Dashboard → Settings → Environment Variables**, jangan mengandalkan file `.env`.

Index MongoDB (unique `shortId` / `hash`, dll.) dibuat otomatis satu kali oleh `lib/db.js` saat koneksi pertama.

## API

| Method | Endpoint | Fungsi |
|--------|----------|--------|
| `GET` | `/api/controls?sort=new\|old\|top\|low&q=&page=&limit=` | Daftar control |
| `POST` | `/api/controls` | Upload control (`{ content, filename, author }`) |
| `GET` | `/api/controls/:id` | Metadata + rating milik voter (header `x-voter`) |
| `GET` | `/api/controls/:id?raw=1` | Isi JSON asli |
| `POST` | `/api/controls/:id/rate` | Kirim rating (`{ stars, voter }`) |
| `GET` | `/api/controls/:id/download` | Unduh file `.json` |

## Alur Data

1. User drop file di **Unggah Control** → divalidasi dan dianalisis di browser (`ZLConv.analyze`) untuk preview instan.
2. Konten dikirim ke `POST /api/controls` → server menganalisis ulang, dedupe pakai hash isi file, lalu simpan ke koleksi `controls`.
3. **Halaman detail** mengambil metadata + file mentah, mengonversinya ke ZL2 di client untuk dirender, dan mengirim rating ke koleksi `ratings` terpisah (`{controlId, voter}` unik).
4. **Converter** berjalan murni di browser; jika dibuka lewat `?from=<id>`, file mentah control tersebut diambil dari API terlebih dulu.

## Belum Ada

- Rate-limit upload per IP: index `uploaderHash` sudah disiapkan di `lib/db.js`, tetapi pengecekannya belum dipasang di `POST /api/controls`.
- `robots.txt` / `sitemap.xml`: tambahkan bila ingin di-index mesin pencari.

## Tech Stack

- **Frontend:** HTML, CSS, dan JavaScript statis (tanpa build step)
- **Backend:** Vercel Serverless Functions (Node.js ≥ 18)
- **Database:** MongoDB (`mongodb` driver ^6.10)

---

## Launcher Terkait

<table>
  <tr>
    <td align="center" width="33%">
      <a href="https://github.com/PojavLauncherTeam/PojavLauncher">
        <img src="https://github.com/PojavLauncherTeam.png?size=120" width="72" height="72" alt="PojavLauncher"><br>
        <b>PojavLauncher</b>
      </a><br>
      <sub>Sumber format kontrol asli</sub>
    </td>
    <td align="center" width="33%">
      <a href="https://github.com/ZalithLauncher/ZalithLauncher">
        <img src="https://github.com/ZalithLauncher.png?size=120" width="72" height="72" alt="Zalith Launcher 1"><br>
        <b>Zalith Launcher 1</b>
      </a><br>
      <sub>Format ZL1</sub>
    </td>
    <td align="center" width="33%">
      <a href="https://github.com/ZalithLauncher/ZalithLauncher2">
        <img src="https://github.com/ZalithLauncher.png?size=120" width="72" height="72" alt="Zalith Launcher 2"><br>
        <b>Zalith Launcher 2</b>
      </a><br>
      <sub>Format ZL2 (target konversi)</sub>
    </td>
  </tr>
</table>

| Launcher | GitHub |
|----------|--------|
| <img src="https://github.com/PojavLauncherTeam.png?size=32" width="20" align="center"> PojavLauncher | https://github.com/PojavLauncherTeam/PojavLauncher |
| <img src="https://github.com/ZalithLauncher.png?size=32" width="20" align="center"> Zalith Launcher 1 | https://github.com/ZalithLauncher/ZalithLauncher |
| <img src="https://github.com/ZalithLauncher.png?size=32" width="20" align="center"> Zalith Launcher 2 | https://github.com/ZalithLauncher/ZalithLauncher2 |

> Proyek ini tidak berafiliasi dengan PojavLauncher, Zalith Launcher, maupun DroidBridge Launcher. Semua nama dan logo adalah milik pemiliknya masing-masing.
