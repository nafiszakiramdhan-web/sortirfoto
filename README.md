# SortirFoto

**SortirFoto** adalah aplikasi web 100% *client-side* (serverless) dengan desain **Clean Editorial Minimalist** untuk mencari dan menyortir foto seseorang dari folder publik Google Drive menggunakan AI Face Recognition langsung di browser.

Aplikasi ini aman untuk di-deploy ke **GitHub Pages** tanpa membocorkan URL endpoint pribadi atau token sensitif di repositori publik.

## Fitur Utama

- **Clean Editorial Minimalist UI:** Antarmuka terang yang bersih (`#FAFAFA` / `#FFFFFF`), tipografi `Plus Jakarta Sans` & `JetBrains Mono`, responsif di desktop maupun perangkat mobile.
- **100% Client-Side Face Recognition:** Menggunakan `@vladmandic/face-api` (`ssdMobilenetv1`, `faceLandmark68Net`, `faceRecognitionNet`) yang berjalan sepenuhnya di perangkat pengguna.
- **Konfigurasi URL API Aman:** Tidak ada URL endpoint yang di-hardcode. URL Google Apps Script dikelola melalui `?api=...` (otomatis disimpan ke `localStorage` dan dibersihkan via `window.history.replaceState`), modal **Pengaturan Server (⚙️)**, atau `config.local.js` lokal.
- **Input 2 Langkah Berdampingan:** Ekstraksi Folder ID Google Drive dengan validasi instan, serta unggah selfie (*drag & drop*) atau ambil langsung dari **Kamera Selfie**.
- **Pengaturan Toleransi Collapsible:** Slider akurasi kemiripan (`Ketat 0.45` — `Seimbang 0.52` — `Longgar 0.60`).
- **Live Scanning & Galeri Real-Time:** Progress bar, thumbnail foto yang sedang diperiksa, badge persentase kemiripan, modal lightbox, serta tombol **Download Semua (.ZIP)** menggunakan `JSZip`.

## Struktur File

```text
sortirfoto/
├── index.html          # Antarmuka Clean Editorial Minimalist (Tailwind CSS CDN)
├── app.js              # Logika AI face recognition, manajemen URL aman, dan JSZip
├── config.example.js   # Template konfigurasi lokal kosong
├── .gitignore          # Mengabaikan .env, config.local.js, dan .DS_Store
└── README.md           # Dokumentasi penggunaan
```

## Cara Menghubungkan Server Apps Script

1. **Via Parameter URL (`?api=...`):** Buka aplikasi dengan menambahkan `?api=URL_WEB_APP_ANDA`. URL akan otomatis tersimpan ke `localStorage` dan dibersihkan dari *address bar*.
2. **Via Tombol Pengaturan (⚙️):** Klik ikon **⚙️** di pojok kanan atas, tempel URL Web App Apps Script Anda, lalu klik **Simpan**.
3. **Via File Lokal:** Salin `config.example.js` menjadi `config.local.js` dan isi `APPS_SCRIPT_URL` (file ini diabaikan oleh `.gitignore`).
