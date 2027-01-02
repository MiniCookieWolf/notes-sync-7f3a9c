export type ChangeType = 'fix' | 'data' | 'fitur' | 'pipeline';

export interface ChangelogItem {
  type: ChangeType;
  text: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  changes: ChangelogItem[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.6.3',
    date: '2027-01-02',
    title: 'Kalkulasi Sisa Waktu Study Planner Real-Time (Opsi Live 1d/15d/1m, Timeline Jam Sekarang & Auto-Geser Lembur)',
    changes: [
      {
        type: 'fitur',
        text: 'Menambahkan Mode Real-Time (opsi ON/OFF 1-ketuk + pilihan frekuensi Tiap 1 detik / 15 detik / 1 menit & batas jam malam default 23:30) di Study Planner: countdown ujian berjalan live, sisa waktu hari ini & estimasi jam selesai ("Selesai ±HH:mm") langsung berkurang seketika setiap kali segmen video dicentang atau soal dikerjakan, serta Timeline Sesi Hari Ini otomatis menyesuaikan jam lokal sekarang tanpa menunggu besok.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan deteksi real-time kehabisan waktu harian (overflow terhadap batas jam malam) lengkap dengan proyeksi ulang beban besok s.d. H-1 dan tombol 1-ketuk "Istirahat & Geser Sisa ke Besok" (bisa dibatalkan kapan saja), pemangkasan instan antrean video bila menandai video selesai di tab 18 Stase, sinkronisasi live kartu misi Beranda, dan perluasan unit test menjadi 28/28 lulus.',
      },
    ],
  },
  {
    version: '2.6.2',
    date: '2027-01-01',
    title: 'Perbaikan Keandalan Cek & Terapkan Update PWA (Cache-Busted Reload, Auto-Banner & Paksa Refresh)',
    changes: [
      {
        type: 'fix',
        text: 'Memperbaiki tombol "Cek & Terapkan Update Sekarang" agar langsung memperbarui versi tanpa tertahan cache Service Worker/CDN lama: setiap build otomatis menghasilkan version.json (dikecualikan dengan strategi NetworkOnly pada Workbox), pemeriksaan membaca version.json?t=nonce dengan cache: no-store, serta jika versi baru tersedia di server langsung membersihkan precache shell/data lama + unregister SW usang (100% progres belajar di localStorage & cache gambar klinis tetap utuh) lalu memuat ulang lewat URL cache-busted (?_upd=...) yang dibersihkan otomatis setelah boot.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan deteksi update otomatis ringan di Web/PWA (muncul banner "Update vX.Y.Z tersedia!" dengan tombol Terapkan 1-ketuk saat dibuka online atau kembali dari latar belakang), umpan balik status langkah-demi-langkah, serta tombol "Paksa Refresh & Bersihkan Cache" di Pengaturan sebagai jalan pintas instan bila browser masih memegang versi lama.',
      },
    ],
  },
  {
    version: '2.6.1',
    date: '2027-01-01',
    title: 'Study Planner Adaptif Penuh: Rekalkulasi Otomatis Interval Video & Penyesuaian Target Harian',
    changes: [
      {
        type: 'fitur',
        text: 'Meningkatkan Study Planner menjadi adaptif penuh berbasis interval detik tonton (videoWatchRecords): setiap kali target terlewat atau hari berganti, seluruh sisa video yang belum selesai otomatis direkalkulasi ke sisa hari menuju ujian (menyesuaikan durasi harian pada Mode Auto atau tanggal selesai materi pada Mode Manual) agar 18/18 stase tetap tercover.',
      },
      {
        type: 'fitur',
        text: 'Segmen video yang sudah ditandai selesai sebelum hari ini otomatis dilewati dan dilanjutkan tepat di timestamp terakhir tanpa mengulang bagian yang sudah ditonton. Menambahkan kartu Status Adaptif (Sesuai Target / Rekalkulasi Aktif / Lebih Cepat / Tuntas), tombol "Rekalkulasi Sekarang" & "Tarik Materi Berikutnya", serta tombol tandai selesai per video penuh di tab 18 Stase (23/23 unit test lulus).',
      },
    ],
  },
  {
    version: '2.6.0',
    date: '2027-01-01',
    title: 'Tab Study Planner Cerdas: Prioritas Video UKDI Feb 2027, Pace 2 Mnt/Soal, Auto Istirahat, Cakupan 18/18 Stase & Tab Latihan Tanpa Batas',
    changes: [
      {
        type: 'fitur',
        text: 'Menghadirkan tab Study Planner baru berbasis algoritma (studyPlanner.ts) yang menyusun jadwal otomatis dari tanggal target ujian, mendukung mode Jam Belajar Auto (rekomendasi algoritma) maupun Manual (30 menit – 12 jam/hari), kecepatan nonton video (1×–2×), serta dapat diatur saat setup awal maupun diedit kapan saja.',
      },
      {
        type: 'fitur',
        text: 'Memprioritaskan 30 video UKDI Corner Februari Sore 2027 (termasuk 26 video stase + 4 Fase Intensif) dan otomatis melengkapi 1 video Mediko Nov 2026 Muskuloskeletal agar 18/18 stase tercover 100% sebelum hari ujian, lengkap dengan perhitungan durasi asli, pemecahan segmen video berbasis chapter timestamp YouTube, checklist progres nonton, serta pelacak Cakupan 18 Stase.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan kalkulator pace latihan soal (default 2 menit/soal, dapat diubah 1–5 menit/soal) untuk menghitung jumlah soal harian yang realistis, default mode "Baca, Jawab & Langsung Pembahasan per Soal" (bisa diubah ke Active Recall atau CBT), Auto Istirahat otomatis dalam sesi (Pomodoro/blok belajar + istirahat panjang tiap 3 blok) dan Auto Hari Libur Mingguan, serta sinkronisasi Export Google Calendar (.ics).',
      },
      {
        type: 'fitur',
        text: 'Menambahkan sub-tab khusus "Latihan Terus" (Latihan Tanpa Batas) setelah seluruh materi tercover untuk maraton soal sebanyak-banyaknya secara beruntun ronde demi ronde tanpa mengulang soal yang sama (mendukung strategi Soal Baru 18 Stase, Smart Mix Blueprint, Serang Soal Salah & SRS, atau Stase Pilihan) plus tombol "Lanjut Ronde Berikutnya" langsung di akhir QuizSession. Unit test diperluas menjadi 20/20 lulus dan cache PWA dinaikkan ke studypro-data-cache-v13.',
      },
    ],
  },
  {
    version: '2.5.0',
    date: '2026-12-29',
    title: 'QA Menyeluruh 30.361 Soal, Ensiklopedia Penyakit 11 Bagian (180 Subtopik), Diagnosis Sub-Window & Perbaikan Fitur Aplikasi',
    changes: [
      {
        type: 'fitur',
        text: 'Membangun Ensiklopedia Penyakit 11 Bagian lengkap untuk seluruh 180/180 subtopik terkurasi di 18 stase (total 77 topik & 197 subtopik termasuk 17 bundel slide Mediko): Definisi, Epidemiologi, Faktor Risiko, Etiologi, Patogenesis & Patofisiologi, Gejala Klinis & Tanda Khas/Patognomonik, Pemeriksaan Penunjang, Penatalaksanaan, Komplikasi, Pencegahan, dan Prognosis — dilengkapi quick-jump pill, Klasifikasi terkait, Highlight/Jembatan Keledai Bimbel, Jebakan Soal, Catatan Slide Mediko, 844 tautan Video Kuliah Bimbel YouTube (180/180 subtopik tertaut), serta Referensi Resmi (PPK FKTP Kemenkes, SKDI, PERKI, PDPI, PAPDI, PERKENI, IDAI, POGI, PERDOSSI, PERDOSKI, PERDAMI, PERHATI-KL, PDSKJI, WHO, GINA, GOLD, KDIGO, ATLS/ACLS) & transkrip 161 kuliah bimbel.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan field diagnosis bersih pada tiap soal penyakit (25.316/28.439 soal aktif berdiagnosis; 99,33% dari 25.313 soal klinis non-IKM/Forensik; 26.656 total seluruh bank) disertai banner "Diagnosis Kasus" dan tombol "Buka Materi Penyakit Lengkap" langsung di PembahasanCard yang membuka sub-window referensi 11 bagian (StudyResourceModal) tanpa meninggalkan soal/kuis, serta tombol "Sub-Window Cepat" di daftar subtopik tab Materi.',
      },
      {
        type: 'data',
        text: 'QA menyeluruh bank 30.361 soal (dataVersion 5c0e04d7ff94, Pass idempoten Modified files: 0, backup v2.4.0 aman di branch backup/pre-v2.5.0-qa & tag v2.4.0-backup): 38 soal pindah ke stase tepat, 2.721+58 pembersihan typo/spasi/formatting klinis, 1.872 perbaikan fokus pertanyaan (questionFocus), 9.952 tautan subtopik baru sehingga 28.439/28.439 (100%) soal aktif tertaut subtopik materi, 2.394 pengayaan pola pikir Mindflow & 359 penambahan clue klinis sehingga 0 soal aktif memakai fallback Mindflow generik dan 0 soal aktif tanpa penjelasan pengecoh. Seluruh 9.758/9.758 ID legacy, 29.589 soal bervideo (79.959 clip), T5–T15 = 0 pelanggaran, dan 0 gambar rusak terjaga 100%.',
      },
      {
        type: 'fix',
        text: 'QA penuh seluruh fitur aplikasi (Beranda, Bank Soal, Materi, Jadwal, Statistik, Pengaturan, QuizSession & Modal): filter ketat soal aktif/karantina pada Misi Harian & Ulangi SRS, filter sumber Bank Soal kini menyertakan Bank Utama LevelUpFlash, Coretan Bimbel, Latihan, Materi, UKOMNAS, Free TO, dan Try Out terpadu tanpa silently-dropping filter kosong, latihan subtopik memuat soal lintas stase + menghormati toggle Extra 2025, pintasan keyboard desktop (A–E/1–5 & panah), proporsi bar 3 fase Jadwal dinamis dari data nyata, tombol semantik & aksesibilitas WCAG penuh, perbaikan kontras Mode Terang lintas halaman, 16/16 unit test lulus, serta cache PWA dinaikkan ke studypro-data-cache-v12 (eviksi v11).',
      },
    ],
  },
  {
    version: '2.4.0',
    date: '2026-12-26',
    title: 'Import Intensive Soal UKDI Feb 27 (Seri 1–5), Deduplikasi 2-Tingkat & Penyelamatan 180 Soal Tanpa Kunci',
    changes: [
      {
        type: 'data',
        text: 'Mengekstrak 375/375 soal dari 5 PDF Intensive Soal UKDI Feb 27 (Seri 1–5 dr. Kiki; 7 duplikat lintas-PDF digabung → 368 soal unik) dan menduplikasi 2-tingkat terhadap 30.347 soal bank: menambahkan 14 soal baru unik (UC-INT27-*, masing-masing dilengkapi 2 clip video pembahasan → total +28 clip) dan menandai 354 soal duplikat di bank eksisting dengan alsoIn "Intensive UKDI Feb 27 (Seri X)" tanpa menggandakan baris (total 30.361 soal: 29.140 bank 2026 + 1.221 Extra 2025, 0 duplikat stem, dataVersion be9410a9fd02).',
      },
      {
        type: 'fix',
        text: 'Menyelamatkan seluruh 180 soal karantina tanpa_kunci yang cocok dengan kunci terverifikasi klinis, pembahasan runtut (Kata kunci → Teori/algoritma → Jawaban), dan rasional A–E lengkap (verified_clinical naik 63 → 258, aktif latihan 28.245 → 28.439, karantina turun 2.102 → 1.922). Memperkaya 159 soal aktif dengan pembahasan kosong (termasuk 1 koreksi kunci klinis UC-NOV26-eb00597d E→B Anoreksia nervosa) dan melampirkan 5 gambar klinis bersih terverifikasi visual di /assets/qimg_int27/ (tabel 2×2 sifilis, xantelasma, miringitis bulosa, EKG STEMI inferior, tromboflebitis superfisial).',
      },
      {
        type: 'fitur',
        text: 'Menambahkan filter sumber baru "Intensive UKDI Feb 27 (Seri 1–5)" di Bank Soal (mencocokkan soal baru maupun 354 soal duplikat bertag alsoIn via helper matchesCategoryFilter). Seluruh 9.758/9.758 ID legacy, 29.589 soal bervideo (79.959 clip), 0 soal aktif tanpa penjelasan pengecoh, T5–T15 = 0 pelanggaran, 0 gambar rusak, serta Pass 2 idempoten (Modified files: 0) terverifikasi penuh. Cache data PWA dinaikkan ke studypro-data-cache-v11 (eviksi v10).',
      },
    ],
  },
  {
    version: '2.3.4',
    date: '2026-12-25',
    title: 'QA Pembahasan Menyeluruh & Penjelasan Opsi Pengecoh 100% Lengkap (2.833 Soal Diselamatkan)',
    changes: [
      {
        type: 'data',
        text: 'Menghilangkan seluruh pesan "Penjelasan alasan masing-masing opsi pengecoh belum tersedia untuk soal ini." pada 28.245 soal aktif (2.687 → 0 soal tanpa penjelasan pengecoh; 2.833 soal diselamatkan termasuk pembersihan hint lama). Sebanyak 9.599 penjelasan klinis ringkas untuk 2.273 soal ditulis khusus satu per satu (21 chunk + 4 soal ekor, lulus validator anti-boilerplate 21/21 [OK]), dilengkapi ekstraksi pembahasan asli, fakta konsep UKMPPD kurasi, serta definisi bank soal tersaring ketat (total distractorHints: 25.848 entri, dataVersion efd9e4626430).',
      },
      {
        type: 'fix',
        text: 'Koreksi klinis & pergeseran kunci pembahasan (42 perbaikan klinis terverifikasi + 1 karantina, verified_clinical naik menjadi 63): mengkarantina FDI-JAN26-FREE1314-115 (opsi A rusak OCR & kunci vakum pada kala 1 DKP), memperbaiki 6 salah kunci langsung (MDK-NOV26-2c2dffc1 E→B, MDK-NOV26-f4df3419 A→C, MDK-NOV26-09a93b3a E→B, MDK-FEB26-8a7d6b5a C→D, FDI-AGT26-TO05-085 E→C, FDI-AGT26-TO18-144 B→D), memperbaiki 5 optionRationales kontradiktif pada kunci benar (Q-78b9a328ad, Q-c019008149, Q-0dcb162564, Q-4206f77292, FDI-FEB26-TO11-047), serta menyelaraskan kembali 51 pergeseran optionRationales FDI beserta 31 koreksi kunci terverifikasi (T11 turun menjadi 0 pelanggaran).',
      },
      {
        type: 'pipeline',
        text: 'Membersihkan 890 duplikasi prefiks huruf opsi ("A. ..."), 141 tautan subtopik lintas stase yang salah (mis. mata kering → benda asing laring, Ca kolorektal → PPOK), 613 kebocoran kasus pasien di distractorHints, 577 hint terpotong diperbaiki / 267 dihapus, 37 hint klasifikasi generik tidak relevan, 5 simbol OCR «/» → ≤/≥, 2 label "→ Benar" menyesatkan, serta 1 watermark "Stud y Club". Seluruh 9.758 ID legacy, 29.575 soal bervideo (79.931 clip), dan T5–T15 lulus 0 pelanggaran (Pass 2 = 0 file berubah). Cache data PWA dinaikkan ke studypro-data-cache-v10 (eviksi v9).',
      },
    ],
  },
  {
    version: '2.3.3',
    date: '2026-12-25',
    title: 'Integrasi 29/30 Transkrip, Chapter & Timestamp Pembahasan UKDI CORNER FEBRUARI SORE 2027',
    changes: [
      {
        type: 'data',
        text: 'Mengintegrasikan 29/30 transkrip Bahasa Indonesia (11.463 segmen waktu) dari playlist UKDI CORNER FEBRUARI SORE 2027 (PLKgufAGSfYo4) ke videos_index.json sehingga menghasilkan 672 chapter lengkap dengan kata kunci TF-IDF dan timestamp yang dapat dicari di tab Materi → Video (dataVersion 79d0149a3efd). 1 video masih belum memiliki transkrip (LsCA-W_U1jA — 23 MS Dermatovenerologi 2, status hasTranscript: false) dan dapat ditambahkan kapan saja.',
      },
      {
        type: 'fitur',
        text: 'Pencocokan inkremental non-destruktif menambahkan 31.915 clip video relevan pada 22.961 soal (contoh: Q-5a62b0c280 kini menempatkan 04 MS Kardiologi di posisi teratas dengan overlapWords 5). Total cakupan video meningkat menjadi 29.575/30.347 soal (97,5%; 28.445 soal bank 2026 bertimestamp) dengan 79.931 clip total dan batas maksimal 4 clip terkuat per soal (semua verified tetap terjaga).',
      },
      {
        type: 'fix',
        text: 'Seluruh 9.758/9.758 ID legacy, patch klinis v2.3.0 (MDK-FEB26-2358fae5 tetap 0 video, Q-9df19fa860 tetap menjaga 1 exact_timestamp terverifikasi), dan label jujur "Video terkait (perlu verifikasi)" dipertahankan 100% (unverified exact_timestamp: 0, T5–T15 lulus 0 pelanggaran, idempotensi Pass 2 = 0 update / 0 clip baru). Cache data PWA dinaikkan ke studypro-data-cache-v9 (eviksi v8).',
      },
    ],
  },
  {
    version: '2.3.2',
    date: '2026-12-25',
    title: 'Penambahan Playlist Video UKDI CORNER FEBRUARI SORE 2027 (30 Video)',
    changes: [
      {
        type: 'data',
        text: 'Menambahkan seluruh 30 video dari playlist UKDI CORNER FEBRUARI SORE 2027 (PLKgufAGSfYo4, diurutkan 01–30 lengkap dengan durasi akurat H:MM:SS dan tautan YouTube) ke tab Materi → Video sehingga total katalog meningkat menjadi 15 playlist / 174 video (dataVersion 02feb2be8f3d). Seluruh 30.347 soal, perbaikan klinis v2.3.0, dan 48.016 clip video v2.3.1 tetap utuh tanpa diubah.',
      },
      {
        type: 'pipeline',
        text: 'Menambahkan skrip inkremental non-destruktif add_youtube_playlist.py (mendukung mode metadata maupun pencocokan transkrip lokal .json/.srt/.vtt/.txt tanpa menimpa patch klinis), memperbaiki parsing durasi format titik Indonesia (mis. 2.55.04 → 2:55:04) di 01_fetch_youtube.py, serta menambah alias stase Respirologi → Pulmo, Ophtalmologi → Mata, dan Tropical Medicine → Infeksi di common.py.',
      },
      {
        type: 'fix',
        text: 'Status jujur transkrip: karena YouTube membatasi pengambilan caption dari IP server cloud (bot check), chapter/keywords/timestamp pembahasan soal untuk 30 video baru ini belum diisi (hasTranscript: false, tanpa timestamp palsu atau placeholder 0:00) dan siap dicocokkan otomatis segera setelah file transkrip tersedia. Cache data PWA dinaikkan ke studypro-data-cache-v8 (eviksi v7).',
      },
    ],
  },
  {
    version: '2.3.1',
    date: '2026-12-24',
    title: 'Pemulihan Cerdas Clip Video Pembahasan (28.117 Soal / 48.016 Clip)',
    changes: [
      {
        type: 'fix',
        text: 'Memulihkan clip video pembahasan yang terhapus akibat filter v2.3.0 yang terlalu ketat (sebelumnya turun menjadi 4.648 soal / 5.469 clip). Filter relevansi cerdas baru di review_v230.py kini mencocokkan stem + opsi jawaban + rationale + explanationParagraphs + keywords + materiSummary + judul slide terhadap snippet & kata kunci chapter, termasuk istilah medis pendek (LAD, ICS, EKG, DM, TB, HIV, PPOK, RJP, dll.) dengan daftar stopword percakapan/judul stase yang diperketat.',
      },
      {
        type: 'data',
        text: 'Hasil pemulihan dari backup backup/pre-v2.3.0-review (dataVersion 52c00d3fa427, idempoten Run 1 = Run 2 0 delta, 9.758/9.758 ID legacy terjaga 100%): 28.117/30.347 soal (92,7%; 27.120 soal 2026) kembali memiliki 48.016 clip video relevan, sementara 12.639 clip beda stase atau 0 kecocokan tetap dipangkas (termasuk video tidak relevan pada MDK-FEB26-2358fae5 tetap bersih dan Q-9df19fa860 tetap menjaga 1 exact_timestamp terverifikasi).',
      },
      {
        type: 'fitur',
        text: 'Mengurutkan clip video pada PembahasanCard berdasarkan status verifikasi lalu skor kecocokan overlapWords tertinggi, tetap menggunakan label jujur "Video terkait (perlu verifikasi)" (label "Pas di topik ini" hanya untuk verified: true), dan menaikkan cache data PWA ke studypro-data-cache-v7 (eviksi v6) agar seluruh perangkat langsung memuat data video yang telah dipulihkan.',
      },
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-21',
    title: 'Implementasi Review Besar 30.347 Soal: Koreksi 29 Temuan Prioritas X!, Karantina & Kepercayaan UI',
    changes: [
      {
        type: 'data',
        text: 'Menyelesaikan seluruh 29 temuan prioritas X! (10 koreksi kunci klinis termasuk FDI-AGT26-TO05-122 Pentad Reynolds → D & pindah ke GEH, MDK-FEB26-2358fae5 RJP 30:2 → B, serta 9 koreksi/penulisan pembahasan + MDK-FEB26-dfc3042d & Q-49830097ba, penggabungan 3 duplikat korup via mergedInto & alias ID, serta karantina 7 record cacat), 9 perbaikan mismatch Bagian 5.3, dan pemindahan stase MDK-FEB26-a975584a → Psikiatri.',
      },
      {
        type: 'pipeline',
        text: 'Pembersihan bank menyeluruh (30.347 soal; 9.758/9.758 ID legacy terjaga 100%; 17.939 alias ID): mendeteksi 86 gambar hitam/kosong & mencabut 98 tautan gambar kosong (GB → 0), menghapus watermark/boilerplate FDI/Study Club/promo (P1 → 0) & kebocoran UI/typo (Y1), mencabut label exact_timestamp tidak terverifikasi (55.186 tautan video V0/V2/salah stase dipangkas, tersisa 5.469 video dengan 1 exact terverifikasi), menonaktifkan fallback transkrip kuliah sebagai pembahasan (T0/T1 → 0), menurunkan 1.709 kunci_inferensi (KI) menjadi belum terverifikasi, serta menggabungkan 60 duplikat persis & mengkarantina 10 duplikat konflik kunci.',
      },
      {
        type: 'data',
        text: 'Status audit jujur bank soal (dataVersion 7abd2bc45dec): 28.246 soal aktif untuk latihan & 2.101 dikarantina (tanpa_kunci 1.509, opsi_bermasalah 239, format_sct 211, duplikat_persis 59, butuh_gambar_kosong 55, duplikat_kunci_konflik 10, soal_tidak_valid 10, duplikat_korup 3, dll.). Rincian status review: 21 direview klinis (verified_clinical), 25.006 lolos pemeriksaan struktural (structural_ok), 3.219 perlu tinjauan lanjut (needs_review), dan 2.101 dikarantina — kami tidak mengklaim seluruh 30.347 soal telah diverifikasi klinis.',
      },
      {
        type: 'fitur',
        text: 'Upgrade kepercayaan & UX aplikasi: banner peringatan karantina di QuizSession & PembahasanCard, badge status jujur ("✓ Direview Klinis", "Hasil OCR — perlu verifikasi", "Pembahasan belum diverifikasi"), pengecualian otomatis soal karantina/K0/SCT/KI dari Simulasi CBT & Entrance Test, Filter Kualitas Soal di Bank Soal, tampilan materiSummary tanpa "0 bagian", pemberitahuan jujur saat rasional pengecoh kosong, label video jujur ("Pas di topik ini" hanya jika verified), sitasi guideline di Referensi, tombol Sembunyikan Soal + manajemennya di Pengaturan, serta 3 kategori baru + input guideline opsional di FeedbackModal.',
      },
      {
        type: 'fix',
        text: 'Memperbaiki overflow horizontal 11px pada halaman Pengaturan di layar 360px, memperluas resolusi deep-link ?q= agar mengikuti mergedInto & alias ID (mis. LAIN-UMUM-070a7e21 → Q-ada1d1b2f5), menambah regresi ketat T15 di qa_report.py --strict (seluruh T5–T15 lulus 0 pelanggaran, idempoten Run 1 = Run 2 0 delta), menaikkan cache PWA ke studypro-data-cache-v6 (eviksi v5), serta memperluas scripts/test-core.mjs menjadi 11/11 tes lulus.',
      },
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-21',
    title: 'Tabel Klasifikasi & Slide Responsif, Hierarki Materi Berindentasi & RSI 3 Iterasi (30.347 Soal)',
    changes: [
      {
        type: 'fitur',
        text: 'Menghadirkan komponen tabel responsif aksesibel ResponsiveTable (sticky header & kolom pertama, sorotan baris cerdas per jawaban/obat seperti Captopril 25 mg SL → Hipertensi Urgensi, navigasi scroll horizontal aman di layar 360px tanpa overflow) untuk 118/118 kartu klasifikasi (sebelumnya 0/118) serta tabel pipa Markdown di dalam stem & pembahasan soal LevelUpFlash melalui parser bersama tableParser.ts.',
      },
      {
        type: 'fitur',
        text: 'Merestrukturisasi catatan slide Mediko (topics/*.json dan q.materiSections) melalui slide_structurer.py & StructuredSlideSection menjadi subjudul berindentasi hierarkis (contoh: Hipertensi Urgensi → Hipertensi Emergensi → Target Organ: Otak/Mata/Paru) serta merekonstruksi tabel dosis obat (mis. Captopril/Clonidine/Labetalol pada T-bc72a4004e), menurunkan bagian slide terfragmentasi dari 856 → 0 (1.037/1.037 topik) dan 11.188 → 0 (28.157/28.242 soal).',
      },
      {
        type: 'data',
        text: 'Menambah 18 tabel klasifikasi terkurasi textbook (termasuk hipertensi_klasifikasi, asma_gina, ppok_gold, tb_paru_oat, anemia_morfologi, nyha_gagal_jantung, killip_ska, syok_hemoragik_atls, gcs_cedera_kepala, ikterus_kramer, dehidrasi_who, hipertensi_kehamilan, sjs_ten, dm_perkeni, algoritma_terapi_dm_perkeni, derajat_luka_bakar, kelainan_refraksi_klasifikasi, dan ckd_kdigo) serta pemuatan subtopik lintas stase otomatis di QuizSession (mis. nefrologi → kardiologi:krisis_hipertensi).',
      },
      {
        type: 'pipeline',
        text: 'Menjalankan loop Recursive Self-Improvement (RSI) 3 iterasi berbasis quality_audit.py di 30.347 soal: menata ulang ekstraksi clue klinis (perbaikan ribuan titik ribuan Indonesia untuk Leukosit/Trombosit & guard negasi tanda patognomonik) sehingga clue kosong turun 6.581 → 2.451, clue tunggal 11.549 → 4.971, clue hanya lab normal 21 → 3, pertinent negative terlewat 1.331 → 35, rata-rata clue 1,53 → 2,93, overlap clue–rasional 22,8% → 62,1%; kebocoran distraktor negatif 53 → 0, rasional diawali opsi salah 92 → 0, prefiks redundan 72 → 0, tanda baca liar di opsi 351 → 0, URL kurung tutup berlebih 1 → 0, soal terverifikasi minim penjelasan 2.044 → 1.815 (5.910 rasional terisi), dan subtopik belum tertaut 13.171 → 10.250.',
      },
      {
        type: 'fix',
        text: 'Menambah proteksi regresi T14 di qa_report.py --strict (seluruh T5–T14 lulus 0 pelanggaran, 0 gambar rusak, 9.758/9.758 ID legacy terjaga 100%, idempoten Iter 3A = Iter 3B 0 delta, dataVersion 82e30a880426), menaikkan cache data PWA ke studypro-data-cache-v5 (eviksi v4), serta memperluas scripts/test-core.mjs menjadi 8/8 tes lulus.',
      },
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-16',
    title: 'Ekspansi LevelUpFlash 30.347 Soal Unik (9 Penyedia), Audit Kualitas QA & Perbaikan Core App',
    changes: [
      {
        type: 'data',
        text: 'Mengimpor bank soal LevelUpFlash melalui 02c_import_levelupflash.py hingga 30.347 soal unik (29.126 bank utama 2026 + 1.221 Extra 2025; 27.156 berkunci terverifikasi 2026; LevelUpFlash menyumbang 6.169 soal baru lintas 18 stase dengan paragraf pembahasan terstruktur, tabel klinis, 350 gambar soal qimg_luf/, dan 4 gambar pembahasan eimg_luf/) dengan seluruh 9.758 ID legacy terjaga 100% dan 17.875 pemetaan alias ID.',
      },
      {
        type: 'data',
        text: 'Menangani temuan QA soal: memperbaiki rasional & opsi A–E untuk seluruh 9 soal T3 dengan tetap menjaga kunci jawaban terverifikasi, membersihkan karakter OCR em-dash tengah kata (R1), nomor halaman tertinggal (R2), simbol PUA & bullet yatim (R3), header menggantung (R4), stem echo menjadi 0 (R5), memparsing daftar opsi mentah menjadi penjelasan terstruktur (S4), serta memulihkan opsi aman atau menandai soal <5 opsi (T4) dengan proteksi regresi T5–T13 lolos 100%.',
      },
      {
        type: 'fix',
        text: 'Perbaikan reliabilitas & UX: jadwal SRS "Sulit" kini tidak pernah lebih lama dari "Bisa" (B01), CBT habis waktu mencatat jawaban terverifikasi ke SRS/statistik (B02), notifikasi Android via ServiceWorkerRegistration + try/catch anti-crash di App & Jadwal (B03), peringatan kuota penuh & return boolean saveProgress (B04) dengan penyimpanan debounce + flush otomatis saat tutup/sembunyi (O01), reset streak akurat saat bolong hari (B05), perapian bullet yatim & newline tabel di PembahasanCard (B06), batas cache gambar offline diperluas menjadi 15.000 entri + eviksi cache data v3 (B07), urutan hooks QuizSession aman sebelum early return (B08), durasi event .ics akurat (B09), versi backup memakai APP_VERSION (B10), serta sinkronisasi koreksi akurasi/XP harian saat ganti rating soal tanpa kunci (N01).',
      },
      {
        type: 'fitur',
        text: 'Menambahkan filter Penyedia: LevelUpFlash di Bank Soal, skrip tes otomatis Node native scripts/test-core.mjs untuk SRS, storage, scheduler, & migrasi (N04), serta mengeluarkan tsconfig.tsbuildinfo dari pelacakan Git (N03).',
      },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-06',
    title: 'Ekspansi Bank Soal 24.178 Soal (8 Penyedia), Format Pembahasan 7 Seksi & Proteksi Kunci Tidak Pasti',
    changes: [
      {
        type: 'data',
        text: 'Mengimpor dan mendeduplikasi bank soal REPACK Drive CBT TO 2026 AI-Optimized hingga 24.178 soal unik (22.957 bank utama 2026 + 1.221 Extra 2025; 20.987 berkunci terverifikasi) lintas 8 penyedia (Mediko 10.351, FDI 6.361, UKDI Corner 3.011, Medsense 1.799, Lain-lain 795, LMS 251, SOS 238, Sejawat 151) dengan 9.758 ID legacy terjaga 100% dan 17.867 pemetaan alias ID.',
      },
      {
        type: 'fitur',
        text: 'Menata ulang PembahasanCard sesuai spesifikasi 00_FORMAT_SOAL_DAN_PEMBAHASAN.md menjadi 7 seksi baku (1. Jawaban ✅ / ⚠️ Kunci belum pasti, 2. 🔑 Clue di soal, 3. 📌 Pembahasan + Tabel Klasifikasi & Materi yang dapat diklik, 4. 🙅🏻‍♀️ Evaluasi seluruh opsi A–E, 5. 🖼️ Galeri Gambar teori dengan zoom pada 10.823 soal, 6. 🎬 Pemutar YouTube click-to-play facade + Buka di YouTube, 7. 📚 Referensi) tanpa mengarang clue maupun alasan opsi di browser.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan filter penyedia soal di Bank Soal (FDI, Mediko, Medsense, UKDI Corner, Sejawat, SOS, LMS, Recall UKNPDPD, Try Out FDI), badge penyedia/recall/Teks OCR/⚠️ Kunci belum pasti di sesi kuis, serta dukungan deep-link ?q= untuk seluruh format ID lintas penyedia.',
      },
      {
        type: 'pipeline',
        text: 'Menambahkan 02b_import_ai_optimized.py (deteksi kontradiksi kunci vs materi, pembersihan boilerplate/OCR, optimasi JPEG qimg_ai & eimg_ai), proteksi T11 (kunci bermasalah tidak diklaim benar) & T12 (0 gambar teori rusak) di qa_report.py, serta 06_generate_structured_explanations.py untuk generator LLM offline §5.',
      },
    ],
  },
  {
    version: '1.12.0',
    date: '2026-12-05',
    title: 'Pembahasan Sekuensial ("Mengapa Jawabannya Ini?" di Awal) & Audit Klasifikasi',
    changes: [
      {
        type: 'fitur',
        text: 'Menata ulang PembahasanCard agar "Mengapa Jawabannya [Kunci]?" selalu tampil sebagai Bagian 1 paling atas dengan alur runtut 3 langkah (Kata Kunci di Soal → Teori & Algoritma yang Dapat Diklik → Jadi, Inilah Jawabannya).',
      },
      {
        type: 'fitur',
        text: 'Menyempurnakan Bagian 2 "Mengapa Opsi Lain Salah?" untuk menampilkan penjelasan semua opsi pengecoh A–E berbasis rasional resmi, konsep pembeda terkurasi (6.700+ opsi), tabel klasifikasi, dan kontras kata kunci kasus.',
      },
      {
        type: 'data',
        text: 'Menangani feedback user pada Q-870043f77f (Antimetropia — perbaikan stem terpotong & kartu Kelainan Refraksi) dan Q-19fd8f12ec (Insulin — algoritma terapi DM PERKENI, rasional lengkap, dan penghapusan topik menyimpang), serta membersihkan kebocoran ekor pertanyaan & memperbaiki 20+ pola klasifikasi/subtopik.',
      },
      {
        type: 'pipeline',
        text: 'Menambah validasi negasi & konsistensi diagnosis pada 04_enrich_explanations.py, pemangkasan topik menyimpang, pembangun answerReasoning berbasis skor peluru terbaik, pembangun distractorHints lintas-opsi, serta regresi T8–T10 di qa_report.py.',
      },
    ],
  },
  {
    version: '1.11.0',
    date: '2026-12-04',
    title: 'Feedback Pembahasan Soal Otomatis ke Google Sheets',
    changes: [
      {
        type: 'fitur',
        text: 'Menambahkan tombol "Beri Feedback Pembahasan" di kartu pembahasan setiap soal dengan modal aksesibel <dialog> untuk melaporkan kunci salah/meragukan, pembahasan kurang jelas, salah taut materi/klasifikasi, typo, atau masalah gambar.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan pengiriman otomatis ke Google Sheets ("Feedback Soal Aplikasi UKNPDPD") lewat Google Apps Script Web App beserta antrean offline lokal dan auto-sync saat online.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan panel pengelolaan Feedback Pembahasan Soal di Pengaturan lengkap dengan validator URL, Tes Koneksi, panduan setup 1 menit + tombol Salin Apps Script, kirim ulang antrean, serta ekspor TSV/JSON.',
      },
    ],
  },
  {
    version: '1.10.0',
    date: '2026-12-04',
    title: 'Materi High-Yield 18 Stase & Alur Pikir Pembahasan',
    changes: [
      {
        type: 'fitur',
        text: 'Tab Materi kini menghadirkan ringkasan high-yield terstruktur untuk 78 topik (60 topik inti + catatan slide pelengkap) & 176 subtopik di seluruh 18 stase UKMPPD lengkap dengan progres "Sudah Dipelajari", gambar slide, timestamp video kuliah, dan tombol "Latih Soal Subtopik".',
      },
      {
        type: 'fitur',
        text: 'Setiap pembahasan soal kini dipandu oleh Alur Pikir Klinis 4 langkah (Bedah Kasus & Petunjuk Kunci → Konsep & Klasifikasi Penyakit → Kenapa Jawabannya [Kunci]? → Eliminasi Pengecoh & Jebakan Soal).',
      },
      {
        type: 'fitur',
        text: 'Sumber belajar terkait (tabel klasifikasi lengkap, subtopik high-yield, catatan slide Mediko, diagram zoom, & link video kuliah) dapat langsung diklik dari dalam pembahasan tanpa kehilangan progres kuis.',
      },
      {
        type: 'data',
        text: 'Memperluas pustaka klasifikasi & kriteria klinis menjadi 116 kartu (≥5 kartu per stase), menyertakan 3.592 rasional jawaban ilmiah tambahan untuk soal ringkas, dan menautkan ribuan soal ke subtopik materi secara deterministik.',
      },
      {
        type: 'fix',
        text: 'Perbaikan aksesibilitas tab WAI-ARIA, penampil modal referensi asli <dialog>, konversi angka video/playlist dinamis, dan kontras mode terang yang lebih tajam.',
      },
    ],
  },
  {
    version: '1.9.0',
    date: '2026-11-30',
    title: 'Integritas Data, Perbaikan SRS & Riwayat Update',
    changes: [
      {
        type: 'fix',
        text: 'ID soal & flashcard sekarang permanen berbasis isi + migrasi otomatis riwayat belajar/bookmark/catatan dari versi lama.',
      },
      {
        type: 'fix',
        text: 'Memperbaiki bug penjadwalan SRS ganda saat menekan tombol rating — sekarang tersedia 4 pilihan (Lagi / Sulit / Bisa / Mudah) dengan preview hari, dan tidak langsung lompat soal.',
      },
      {
        type: 'fix',
        text: 'Soal tanpa kunci resmi (sebagian Jawara/UKOMNAS) tidak lagi otomatis dihitung benar — tersedia penilaian mandiri setelah melihat pembahasan.',
      },
      {
        type: 'data',
        text: 'Memperbaiki klasifikasi ratusan soal yang salah bidang (contoh: 60 soal Post Test IKM-Statistik keluar dari Neurologi) serta normalisasi bobot CBT ke total 100%.',
      },
      {
        type: 'data',
        text: 'Menghapus salinan teks soal dari kotak Inti Pembahasan (~1.800+ soal) dan memperketat relevansi materi tambahan agar tidak salah topik.',
      },
      {
        type: 'fitur',
        text: 'Menonjolkan perbandingan "Pilihanmu vs Kunci" jika jawaban salah, memperbaiki kontras mode terang, dan menambah dialog konfirmasi sebelum keluar dari CBT aktif.',
      },
      {
        type: 'fitur',
        text: 'Menambahkan halaman Riwayat Update di Pengaturan serta laporan QA otomatis di pipeline.',
      },
    ],
  },
  {
    version: '1.8.6',
    date: '2026-11-29',
    title: 'Zoom Gambar 2 Jari (Pinch-to-Zoom)',
    changes: [
      {
        type: 'fitur',
        text: 'Penampil gambar soal & diagram pembahasan kini mendukung pinch-to-zoom 2 jari (1×–5×), geser 1 jari, ketuk 2×, serta tombol reset.',
      },
    ],
  },
  {
    version: '1.8.5',
    date: '2026-11-29',
    title: 'Pengayaan Pembahasan & 50+ Klasifikasi UKMPPD',
    changes: [
      {
        type: 'data',
        text: 'Menambahkan kartu referensi klasifikasi & skor UKMPPD (Le Fort I–III, Gustilo-Anderson, Salter-Harris, ATLS, NYHA, Killip, GINA, GOLD, KDIGO, WHO, dll.).',
      },
      {
        type: 'data',
        text: 'Peningkatan pencocokan topik medis bilingual Inggris–Indonesia sehingga ribuan soal terhubung ke ringkasan penyakit.',
      },
    ],
  },
  {
    version: '1.8.4',
    date: '2026-11-29',
    title: 'Audit Visual 452 Gambar Soal',
    changes: [
      {
        type: 'data',
        text: 'Memindahkan 63 gambar pembahasan (tabel/algoritma) yang sempat muncul di stem soal ke bagian Gambar Pembahasan, serta menghapus 4 gambar artefak hitam.',
      },
    ],
  },
  {
    version: '1.8.3',
    date: '2026-11-28',
    title: 'Pembersihan Opsi & Perbaikan Cache Update PWA',
    changes: [
      {
        type: 'fix',
        text: 'Membersihkan sisa watermark pemateri pada 36 opsi jawaban dan memperbaiki mekanisme cache PWA agar data terbaru langsung termuat saat update.',
      },
    ],
  },
  {
    version: '1.8.2',
    date: '2026-11-28',
    title: 'Pemasangan Slide Soal–Rasionale Mediko',
    changes: [
      {
        type: 'data',
        text: 'Memasangkan 1.500+ slide Soal dan Rasionale agar skenario kasus selalu tampil bersih dan diagram masuk ke pembahasan.',
      },
    ],
  },
];
