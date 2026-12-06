# Riwayat Update — UKMPPD Active Mastery

## v2.0.0 (2026-12-06) — Bank Soal Multi-Penyedia (24.178 Soal Unik) & Format Pembahasan 7 Seksi
- **Data:** Menggabungkan bank soal `REPACK Drive CBT TO 2026 Update.zip` (`semua_soal.jsonl` 22.568 baris) bersama seluruh 9.758 soal legacy (`Q-...` terjaga 100%, 17.867 pemetaan alias ID) menjadi **24.178 soal unik** (`22.957` bank utama 2026 + `1.221` Extra 2025; `20.987` berkunci terverifikasi) dari **8 penyedia**: `Mediko` (10.351), `FDI` (6.361), `UKDI Corner` (3.011), `Medsense` (1.799), `Lain-lain` (795), `LMS` (251), `SOS` (238), dan `Sejawat` (151), plus optimasi 1.214 gambar soal (`qimg_ai/`) dan 461 gambar pembahasan (`eimg_ai/`).
- **Fitur:** Mengimplementasikan tata letak pembahasan 7 seksi sesuai spesifikasi `00_FORMAT_SOAL_DAN_PEMBAHASAN.md` pada [`PembahasanCard`](src/components/PembahasanCard.tsx): Seksi 1 Jawaban ✅ / banner `⚠️ Kunci belum pasti`, Seksi 2 `🔑 Clue di soal`, Seksi 3 `📌 Pembahasan` (lengkap dengan kartu Klasifikasi & subtopik Materi yang bisa diklik + lipatan *Materi singkat*), Seksi 4 `🙅🏻‍♀️ Kenapa pilihan lainnya kurang tepat?` untuk seluruh opsi A–E, Seksi 5 `🖼️ Gambar teori` (10.823 soal terisi), Seksi 6 `🎬 Video terkait` click-to-play *facade* (`youtube-nocookie.com/embed`) + tombol **"Buka di YouTube ↗"**, serta Seksi 7 `📚 Referensi`.
- **Fitur:** Menambahkan filter penyedia soal di **Bank Soal** (`Penyedia: FDI`, `Mediko`, `Medsense`, `UKDI Corner`, `Sejawat`, `SOS`, `LMS`, `Recall UKNPDPD`, `Try Out FDI`), badge penyedia/recall/`Teks OCR`/`⚠️ Kunci belum pasti` di [`QuizSession`](src/components/QuizSession.tsx), pembaruan cache PWA untuk `qimg_ai/` & `eimg_ai/`, dan dukungan deep-link `?q=` lintas format ID.
- **Pipeline:** Menambahkan [`02b_import_ai_optimized.py`](../ukmppd-pipeline/02b_import_ai_optimized.py) (deduplikasi, pembersihan noise OCR/boilerplate, dan detektor kontradiksi kunci-vs-materi seperti `MDK-FEB26-2358fae5` & `SJW-NOV26-d4bed7d0`), skrip batch [`06_generate_structured_explanations.py`](../ukmppd-pipeline/06_generate_structured_explanations.py) (teruji `--dry-run --sample 50`), optimasi indeks topik & video [`03_match_timestamps.py`](../ukmppd-pipeline/03_match_timestamps.py), serta uji regresi `T11–T12` di [`qa_report.py`](../ukmppd-pipeline/qa_report.py) dengan idempotensi Run-2 0 delta.

## v1.12.0 (2026-12-05) — Pembahasan Sekuensial & Audit Klasifikasi 9.758 Soal
- **Fitur:** Menata ulang **Pembahasan (`PembahasanCard`)** sehingga **"Mengapa Jawabannya [Kunci]?"** selalu berada di **Bagian 1 paling atas** dengan alur berpikir runtut **1. Kata Kunci di Soal → 2. Teori & Algoritma → 3. Jadi, Inilah Jawabannya**, lengkap dengan tabel klasifikasi & subtopik materi yang bisa langsung diklik.
- **Fitur:** Mengupgrade **Bagian 2 ("Mengapa Opsi Lain Salah?")** agar merangkum **seluruh opsi pengecoh A–E** (berbasis rasional resmi, konsep pembeda terkurasi, tabel klasifikasi, dan kontras temuan klinis soal) beserta **Jebakan Soal UKMPPD**.
- **Data:** Menindaklanjuti laporan feedback user untuk `Q-870043f77f` (perbaikan stem Mata OD/OS Antimetropia & penambahan kartu `kelainan_refraksi_klasifikasi`) dan `Q-19fd8f12ec` (penambahan kartu `algoritma_terapi_dm_perkeni` untuk indikasi Insulin PERKENI, penghapusan tautan topik menyimpang, & pembahasan lengkap Opsi A–E).
- **Pipeline:** Menambahkan *negation-aware regex guard*, konsistensi diagnosis untuk tautan klasifikasi/subtopik, perbaikan stem & ekor soal yang bocor ke pembahasan, pemangkasan topik/slide menyimpang, skor pemilihan poin materi terbaik untuk `answerReasoning`, pembangun otomatis `distractorHints`, serta uji regresi `T8–T10` di `qa_report.py`.

## v1.11.0 (2026-12-04) — Feedback Pembahasan Soal Otomatis ke Google Sheets
- **Fitur:** Menambahkan tombol **"Beri Feedback Pembahasan"** dan kode soal (`Kode: Q-...`) pada kartu pembahasan (`PembahasanCard`) untuk melaporkan kunci jawaban keliru, pembahasan kurang lengkap/ilmiah, salah taut klasifikasi/materi, atau masalah teks/gambar soal.
- **Fitur:** Dialog form aksesibel (`FeedbackModal` berbasis native `<dialog>`) lengkap dengan pilihan jenis masalah, saran kunci alternatif, validasi pasca-interaksi, serta antrean offline lokal yang otomatis tersinkron ke Google Sheets **Feedback Soal Aplikasi UKNPDPD** via Google Apps Script Web App.
- **Fitur:** Panel **Feedback Pembahasan Soal (Google Sheets)** di halaman **Pengaturan** lengkap dengan validator URL `/exec`, tombol **Tes Koneksi**, panduan setup + tombol **Copy Kode Apps Script** (`scripts/google-apps-script-feedback.gs`), **Kirim Ulang Antrean**, **Salin TSV**, dan **Export JSON**.

## v1.10.0 (2026-12-04) — Materi High-Yield 18 Stase & Alur Pikir Pembahasan
- **Fitur:** Menambahkan modul **Materi** komprehensif mencakup **78 topik (60 topik inti + catatan slide pelengkap) & 176 subtopik** di seluruh **18 stase UKMPPD** (Ringkasan Inti, Petunjuk Kunci, Patofisiologi, Penunjang, Tatalaksana, Jebakan Soal, Catatan Slide Mediko + Diagram Zoom, & Timestamp Video Kuliah) beserta pelacak status **Sudah Dipelajari** dan peluncur **"Latih Soal Subtopik"** 1 ketuk.
- **Fitur:** Mengupgrade **Pembahasan Soal (`PembahasanCard`)** menjadi **Alur Pikir Klinis 4 Langkah** (*1. Bedah Kasus & Petunjuk Kunci → 2. Konsep & Klasifikasi → 3. Kenapa Jawabannya Kunci? → 4. Eliminasi Pengecoh & Jebakan*) untuk mengajarkan cara berpikir mengerjakan soal langkah demi langkah.
- **Fitur:** Menambahkan **Sumber Belajar Terkait yang Dapat Diklik** langsung di dalam kuis melalui dialog referensi (`StudyResourceModal`) tanpa mengganggu progres soal maupun ujian CBT.
- **Data:** Memperluas kartu klasifikasi terkurasi menjadi **116 kartu** (≥5 kartu di tiap 18 stase), membangkitkan `classifications.json`, `materials_index.json`, serta `materials/<stase>.json`, dan mengisi **3.592** rasional jawaban ilmiah berbasis klasifikasi/subtopik/peer/kuliah.
- **Fix:** Pembaruan cache offline PWA (limit 180 entri data), angka playlist & video dinamis, tab WAI-ARIA, serta kontras mode terang WCAG yang tajam di halaman Materi, Video & Flashcard.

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
