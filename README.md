# WACA — Frontend Statis (Vercel)

Halaman murni HTML/CSS/JS tanpa build — di-host dari GitHub ke Vercel.

## Struktur

Folder ini **terpisah penuh** dari backend (`../backend`) — salin-paste
folder ini saja ke GitHub/Vercel.

| Berkas | Peran |
|---|---|
| `index.html` | Kerangka halaman (memuat semua skrip) |
| `style.css` | Sistem desain merah–emas |
| `logo.js` | `window.WACA_LOGO` — Lencana 3D WACA (base64) |
| `seed.js` | `window.WACA_SEED` — data bawaan (mode demo) |
| `waca-core.js` | Logika alur percabangan + penilaian (identik `Code.gs`) |
| `api.js` | Klien API + **mode demo** (mock localStorage) |
| `export-pdf.js` | Ekspor PDF (jsPDF dari CDN, dimuat saat tombol ditekan) |
| `app.js` | SPA seluruh halaman (hash router) |

## Mode demo vs mode produksi

- **Mode demo (otomatis)**: `WACA_API_URL` di `api.js` masih kosong →
  seluruh aksi dijalankan di browser (localStorage) memakai `seed.js`.
  Cocok untuk mencoba aplikasi sebelum backend dipasang.
- **Mode produksi**: tempel URL Web App Apps Script di `api.js`:

  ```js
  var WACA_API_URL = "https://script.google.com/macros/s/AKfycb…/exec";
  ```

## Deploy ke Vercel

1. Unggah isi folder `frontend/` ke GitHub (bisa folder `/frontend` pada repo WACA).
2. Vercel → **Add New Project** → pilih repo → **Root Directory: `frontend`** →
   Framework Preset: **Other** → Deploy. Tidak ada build step.
3. Setelah backend Apps Script aktif, tempel URL-nya ke `api.js` lalu
   *redeploy* (atau commit ulang).

## Uji lokal

```bash
python3 -m http.server 8080 --directory frontend   # buka http://localhost:8080
```

## Kredensial demo

- Admin: `admin` / `admin123`
- Penguji: `DGW20261` … `DGW202646` / `12345678`
