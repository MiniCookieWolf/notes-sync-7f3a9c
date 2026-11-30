# Riwayat Update — UKMPPD Active Mastery

## v1.9.0 (2026-11-30) — Integritas Data, Perbaikan SRS & Riwayat Update
- **Fix:** ID soal dan flashcard sekarang permanen berbasis isi (`Q-...`, `F-...`) dengan migrasi otomatis riwayat belajar, bookmark, catatan, dan Entrance Test dari versi lama (`id_map.json`).
- **Fix:** Memperbaiki bug penjadwalan SRS yang terhitung dua kali saat menekan tombol rating; diganti menjadi 4 tombol (**Lagi / Sulit / Bisa / Mudah**) lengkap dengan preview interval hari dan tanpa lompat soal otomatis.
- **Fix:** Soal tanpa kunci resmi (`answerVerified: false`) tidak lagi otomatis dihitung benar atau masuk statistik akurasi tanpa penilaian mandiri user.
- **Data:** Memperbaiki klasifikasi ratusan soal yang salah bidang (termasuk 60 soal `IKM-Statistik Post Test` yang sebelumnya masuk Neurologi) dan menormalkan bobot blueprint CBT menjadi tepat 100.
- **Data:** Menghapus salinan teks soal dari kotak Inti Pembahasan (~1.800+ soal) dan memperketat relevansi materi tambahan serta klasifikasi agar tidak salah topik (seperti Diabetes Insipidus vs KAD/HHS).
- **Fitur:** Menambahkan perbandingan **"Pilihanmu vs Kunci"** saat salah, perbaikan keterbacaan mode terang, konfirmasi keluar CBT agar progres tidak hilang tak sengaja, dan menu **Riwayat Update** di Pengaturan.
- **Pipeline:** `run_all.py` kini menjalankan tahapan lengkap (01–04 + `qa_report.py --strict`), tanggal manifest dinamis, serta menjaga hasil audit gambar v1.8.4.

## v1.8.6 (2026-11-29) — Zoom Gambar 2 Jari
- **Fitur:** Penampil gambar kini mendukung *pinch-to-zoom* 2 jari (1×–5×), geser 1 jari, ketuk 2×, kontrol +/−/Reset, dan dukungan scroll mouse.

## v1.8.5 (2026-11-29) — Klasifikasi UKMPPD & Topic Matcher Bilingual
- **Data:** Menambahkan 50+ kartu klasifikasi, *staging*, dan skor UKMPPD serta pencocokan topik medis bilingual Inggris–Indonesia.

## v1.8.4 (2026-11-29) — Audit Visual Gambar Soal
- **Data:** Memindahkan 63 gambar pembahasan yang tampil di stem ke gambar pembahasan dan menghapus 4 artefak hitam.

## v1.8.3 (2026-11-28) — Cache Busting PWA & Pembersihan Opsi
- **Fix:** Pembersihan sisa watermark opsi dan penyegaran cache JSON otomatis saat versi naik.

## v1.8.2 (2026-11-28) — Pairing Slide Soal & Rasionale
- **Data:** Memasangkan slide SOAL dan RASIONALE Mediko agar vignette klinis selalu akurat dan diagram masuk ke pembahasan.
