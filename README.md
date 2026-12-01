# SortirFoto

**SortirFoto** adalah aplikasi web 100% *client-side* (serverless) untuk mencari dan menyortir foto seseorang dari folder publik Google Drive menggunakan pengenalan wajah (*Face Recognition*) langsung di browser.

Aplikasi ini dirancang agar siap di-deploy ke **GitHub Pages** tanpa membocorkan URL endpoint pribadi atau data sensitif apa pun di repositori publik.

## Fitur Utama

- **100% Client-Side AI:** Menggunakan `@vladmandic/face-api` (`ssdMobilenetv1`, `faceLandmark68Net`, `faceRecognitionNet`) yang berjalan sepenuhnya di perangkat pengguna.
- **Konfigurasi Server Aman:** Tidak ada URL endpoint yang di-hardcode di repositori publik. URL Google Apps Script dikelola secara dinamis melalui parameter URL, `localStorage` browser, atau file lokal `config.local.js` yang diabaikan Git.
- **Ekstraksi Folder ID Otomatis:** Cukup tempel tautan folder publik Google Drive (atau Folder ID-nya langsung).
- **Wajah Patokan Fleksibel:** Mendukung unggah foto selfie dari galeri (termasuk *drag & drop*) maupun ambil foto langsung dari kamera (*webcam* / kamera depan HP).
- **Slider Toleransi Kemiripan:** Default threshold `0.52` yang bisa disesuaikan secara fleksibel (`0.35` ketat hingga `0.65` longgar).
- **Progress Bar & Live Gallery:** Menampilkan progres pemindaian secara langsung (`Memindai X dari Y foto...`) dan memunculkan kartu foto yang cocok secara *real-time* lengkap dengan tombol unduh resolusi asli.

## Struktur File

```text
sortirfoto/
├── index.html          # Antarmuka utama (dark mode, responsif, Tailwind CSS CDN)
├── app.js              # Logika AI face recognition, manajemen URL aman, dan pemindaian
├── config.example.js   # Template konfigurasi lokal (kosong)
├── .gitignore          # Mengabaikan .env, config.local.js, dan file lokal lainnya
└── README.md           # Dokumentasi penggunaan
```

## Cara Penggunaan

### 1. Hubungkan Endpoint Google Apps Script Anda
Pilih salah satu dari tiga cara berikut (urutan prioritas dari tertinggi ke terendah):

1. **Via Parameter URL (`?api=...`)**
   Buka aplikasi dengan menambahkan `?api=URL_WEB_APP_ANDA` di akhir alamat web. Aplikasi akan otomatis menyimpannya ke `localStorage` browser dan membersihkan parameter `?api` dari *address bar*.
2. **Via Tombol Pengaturan Server (⚙️)**
   Klik ikon **⚙️** di pojok kanan atas aplikasi, tempel URL Web App Apps Script Anda, lalu klik **Simpan URL**.
3. **Via File Lokal (Pengembangan Lokal)**
   Salin `config.example.js` menjadi `config.local.js`, lalu isi `APPS_SCRIPT_URL` di dalamnya. File `config.local.js` sudah terdaftar di `.gitignore` sehingga tidak akan ikut ter-commit ke GitHub.

### 2. Format Respons JSON yang Diharapkan dari Apps Script
Aplikasi akan melakukan permintaan `GET` dengan query parameter `?folderId=<FOLDER_ID>`. Endpoint Apps Script Anda sebaiknya mengembalikan JSON berupa array objek (atau objek dengan properti `files` / `data`) seperti contoh berikut:

```json
[
  {
    "id": "1abcDEF...",
    "name": "IMG_001.jpg",
    "thumbUrl": "https://lh3.googleusercontent.com/...",
    "downloadUrl": "https://drive.google.com/uc?export=download&id=1abcDEF..."
  }
]
```

### 3. Pindai & Unduh Foto
1. Tunggu hingga indikator **AI Siap** dan **API Terhubung** berwarna hijau.
2. Tempel tautan folder publik Google Drive (pastikan akses folder diatur ke *"Siapa saja yang memiliki link"*).
3. Unggah foto selfie atau ambil langsung dari kamera sebagai wajah patokan.
4. Sesuaikan slider **Toleransi Kemiripan Wajah** jika perlu (default `0.52`).
5. Klik **Mulai Pindai Foto** dan unduh foto yang cocok dalam resolusi asli.

## Keamanan & Privasi

- Semua pemrosesan wajah dilakukan secara lokal di browser pengguna; foto selfie patokan tidak pernah diunggah ke server mana pun.
- Pastikan tidak pernah melakukan commit terhadap file `.env` atau `config.local.js` yang berisi URL endpoint pribadi.
