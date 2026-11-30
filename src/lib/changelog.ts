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
