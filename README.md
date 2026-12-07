# Rintis — AI-Powered Business Companion Platform

> **"Temukan arah, bangun usahamu."**

**Rintis** adalah aplikasi web *full-stack* SaaS pendamping bisnis berbasis AI yang membantu anak muda dan calon entrepreneur memulai usaha dari nol, sekaligus membantu pemilik UMKM yang sudah berjalan mengatasi stagnasi penjualan melalui kombinasi **AI Business Roadmap**, **AI Business Assistant**, **Community Forum**, dan **Mentor Consultation**.

---

## Fitur Utama MVP

1. **Autentikasi & Profil Bisnis (`Supabase Auth` & `PostgreSQL`):**
   - Registrasi, login, logout, dan proteksi rute menggunakan middleware `@supabase/ssr`.
   - Trigger otomatis pembuatan `profiles` dan `subscriptions` (`Rintis Starter`).
   - Pengelolaan konteks usaha (`not_started`, `starting`, `running`).
2. **AI Business Roadmap Generator (`Google Gemini API` + `Zod`):**
   - Formulir *multi-step* adaptif sesuai kondisi bisnis.
   - Menghasilkan 12 komponen strategis + *timeline* tahapan (`stages`) dan daftar tugas (`tasks`) tervalidasi skema JSON ketat.
   - Menyediakan satu roadmap per akun dengan riwayat versi untuk Growth dan Max.
3. **Visualisasi Roadmap & Manajemen Task:**
   - Graf tahap usaha membuka panel daftar tugas. Halaman detail tugas menyediakan pemilih status (`not_started`, `in_progress`, `completed`) yang menghitung ulang persentase progres di server.
4. **Sistem 3 Paket Langganan & Kuota Harian Atomik (`Starter`, `Growth`, `Max`):**
   - Penegakan *entitlement* dan kuota harian berbasis zona waktu `Asia/Jakarta (WIB)` menggunakan fungsi RPC PostgreSQL atomik `check_and_increment_quota`.
5. **AI Business Assistant Kontekstual:**
   - Tersedia untuk **Growth** dan **Max** dengan konteks roadmap dan batas pemakaian wajar di server.
6. **Community Forum:**
   - Diskusi terkurasi dalam 5 kategori bisnis, pencarian kata kunci, komentar, *upvote*, serta proteksi kepemilikan konten (IDOR & RLS).
7. **Direktori Mentor & Booking Konsultasi 1-on-1:**
   - Rintis Max mencakup satu sesi grup dan satu review dokumen tugas per bulan. Pemesanan 1-on-1 memakai jalur add-on.
   - Direktori mentor dengan penanda `Data Demo MVP`, pemilihan slot jadwal tersedia, dan pencegahan *double booking* (`409 Conflict`) khusus pelanggan **Rintis Max**.

---

## Tech Stack

- **Framework:** Next.js (App Router) & TypeScript (`strict: true`)
- **Styling & UI:** Tailwind CSS v4, CSS Variables sesuai spesifikasi HEX eksak `DESIGN.md`, `DM Sans` Bold (700) & `Inter` (400/500/600)
- **Database & Auth:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`) dengan Row Level Security (RLS) untuk data aplikasi
- **AI Engine:** Google Gemini SDK (`@google/genai`) di sisi server
- **Validasi:** `zod`

---

## Panduan Instalasi & Konfigurasi Lokal

### 1. Pasang Dependency
```bash
npm install
```

### 2. Konfigurasi Environment Variables (`.env.local`)
Salin file `.env.example` menjadi `.env.local` dan lengkapi nilainya:
```bash
cp .env.example .env.local
```

Isi variabel berikut pada `.env.local`:
```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
```

### 3. Jalankan Migrasi Database Supabase
Buka **SQL Editor** pada dashboard project Supabase Anda, lalu salin dan jalankan seluruh isi file:
- [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql)

- [`supabase/migrations/20261207024347_subscription_benefits.sql`](supabase/migrations/20261207024347_subscription_benefits.sql)
- [`supabase/migrations/20261207034545_five_hour_login_session.sql`](supabase/migrations/20261207034545_five_hour_login_session.sql)
- [`supabase/migrations/20261207044027_reserve_first_roadmap.sql`](supabase/migrations/20261207044027_reserve_first_roadmap.sql)

Untuk database yang sudah memakai skema awal, jalankan migrasi lanjutan yang belum terpasang sesuai urutan di atas. Sesi dihitung selama lima jam sejak login di Supabase.

Di Supabase, buka **Authentication → Sign In / Providers → Email** lalu matikan **Confirm email** agar pendaftaran langsung membuat sesi. Formulir menerima alamat contoh seperti `nama-uji@example.com`.

Untuk mengaktifkan ruang kerja mentor, operator menautkan ID akun mentor dari `profiles.id` ke ID profil praktisi dari `mentors.id` pada tabel `mentor_staff`. Akun tersebut bisa menerbitkan jadwal grup dan mengirim review dari menu **Ruang kerja mentor** di direktori. Tautan sesi grup diisi oleh mentor saat menerbitkan jadwal. Pengingat tugas tampil di dashboard.

### 4. Jalankan Server Pengembangan
```bash
npm run dev
```
Buka `http://localhost:3000` di browser Anda.

---

## Perintah Verifikasi Kualitas
- Pengujian orkestrasi AI (Node.js 24+): `npm run test:ai`
- Pemeriksaan Tipe TypeScript: `npx tsc --noEmit`
- Pemeriksaan Linter: `npm run lint`
- Build Produksi: `npm run build`

## Orkestrasi Multi-Agent Gemini

Modul AI memakai SDK `@google/genai` dan `GEMINI_MODEL` yang sama untuk beberapa peran dengan instruksi dan konteks terpisah. Tidak memerlukan API key baru, framework agen tambahan, atau migrasi database.

- **Roadmap** memakai enam peran. Koordinator memilih agen Pasar & Pelanggan, Keuangan, Pemasaran, atau Operasional & Eksekusi sesuai profil. Spesialis terpilih bekerja paralel dan mengirim hasil ke koordinator yang menyusun draf 12 komponen. Agen peninjau memeriksa dan memperbaiki draf sebelum disimpan. Tiga tindakan prioritas ditautkan ke tugas tahap pertama di Pelacak Progres. Alur ini memakai 4–7 panggilan Gemini.
- **Assistant:** router memilih 1–2 spesialis yang relevan dengan pesan terbaru. Spesialis bekerja paralel, lalu koordinator menyusun satu balasan berdasarkan analisis, 10 pesan terbaru, dan konteks roadmap milik pengguna (3–4 panggilan Gemini).
- Setiap keluaran agen menggunakan JSON Schema dan divalidasi ulang dengan Zod. Roadmap minimal memiliki 5 tahap berurutan, masing-masing minimal 3 tugas. Kegagalan salah satu agen menghentikan alur; hasil parsial tidak diteruskan sebagai hasil akhir.
- Pemanggilan hanya berlangsung di server. Agen tidak memperoleh akses database, token autentikasi, atau alat untuk melakukan tindakan sendiri. Hak akses dan kuota tetap diperiksa di API sebelum orkestrasi; satu permintaan pengguna tetap dihitung sekali, bukan per agen. Seperti sebelumnya, percobaan yang gagal setelah pemeriksaan kuota tetap menggunakan kuota.
- Anggaran waktu orkestrasi: 120 detik untuk roadmap, 60 detik untuk chat; satu panggilan maksimal 60 detik tanpa retry otomatis SDK. Pembatalan lokal menghentikan penantian dan panggilan lain yang masih berjalan, tetapi tidak menjamin pemrosesan/biaya di penyedia ikut dibatalkan. `maxDuration` route adalah 180/90 detik untuk memberi waktu penyimpanan; batas hosting harus mendukungnya.

Multi-agent meningkatkan jumlah panggilan dan token dibandingkan alur satu agen, sehingga biaya dan waktu respons dapat meningkat. Target awal roadmap <30 detik pada PRD perlu diukur kembali dengan model dan beban produksi.

Pengujian `test:ai` memakai respons terkontrol untuk memeriksa orkestrasi dan jalur kegagalan tanpa biaya API; ini tidak menggantikan uji integrasi Gemini/Supabase sungguhan. Implementasi structured output mengikuti [dokumentasi Gemini](https://ai.google.dev/gemini-api/docs/structured-output).
