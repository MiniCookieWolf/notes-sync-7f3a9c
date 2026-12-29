import { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  HardDriveDownload,
  Settings,
} from 'lucide-react';
import { prefetchAllOfflineData } from '../lib/dataLoader';
import { computeOverallReadiness, ENTRANCE_QUESTIONS_PER_SPECIALTY } from '../lib/motivation';
import { computeSpecialtyStats } from '../lib/srs';
import type { ManifestData, UserProgress } from '../lib/types';

interface StatsPageProps {
  manifest: ManifestData;
  progress: UserProgress;
  onOpenSettings: () => void;
  onStartEntranceTest: () => void;
  onStartSpecialtyWeak: (specialtyId: string) => void;
}

export function StatsPage({
  manifest,
  progress,
  onOpenSettings,
  onStartEntranceTest,
  onStartSpecialtyWeak,
}: StatsPageProps) {
  const dark = progress.settings.darkMode;
  const includeExtra2025 = Boolean(progress.settings.includeExtra2025);
  const effectiveSpecialties = manifest.specialties.map((s) => ({
    ...s,
    questionCount: s.questionCount + (includeExtra2025 ? s.extra2025Count || 0 : 0),
  }));
  const effectiveTotalQuestions =
    manifest.totalQuestions + (includeExtra2025 ? manifest.extra2025TotalQuestions || 0 : 0);

  const readiness = computeOverallReadiness(progress, effectiveSpecialties);
  const specStats = computeSpecialtyStats(effectiveSpecialties, progress);

  const [offlineState, setOfflineState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [offlineMsg, setOfflineMsg] = useState('');

  const handleDownloadOffline = async () => {
    setOfflineState('loading');
    try {
      const res = await prefetchAllOfflineData((done, total, label) => {
        setOfflineMsg(`Mengunduh ${done}/${total}: ${label}...`);
      }, includeExtra2025);
      setOfflineState('done');
      setOfflineMsg(
        `Tersimpan offline di HP! ${res.questions.toLocaleString()} soal, ${res.flashcards} flashcard, & ${res.images} gambar klinis siap dibuka tanpa kuota.`
      );
    } catch {
      setOfflineState('idle');
      setOfflineMsg('Sebagian file gagal diunduh, coba pastikan server/internet aktif.');
    }
  };

  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';
  const statTileBg = dark ? 'bg-slate-800/50' : 'bg-slate-100';
  const trackBg = dark ? 'bg-slate-800' : 'bg-slate-200';

  return (
    <div className="space-y-4 pb-6">
      {/* Offline Pack Downloader */}
      <section
        className={`rounded-2xl border p-4 space-y-3 ${
          dark ? 'border-emerald-500/30 bg-emerald-950/20' : 'border-emerald-200 bg-emerald-50'
        }`}
      >
        <div className="flex items-start gap-3">
          <HardDriveDownload className={`h-6 w-6 shrink-0 mt-0.5 ${dark ? 'text-emerald-400' : 'text-emerald-700'}`} />
          <div>
            <h3 className="text-sm font-extrabold">Simpan Semua Bank Soal Offline di HP</h3>
            <p className={`mt-0.5 text-xs ${mutedText}`}>
              Sekali klik untuk menyimpan seluruh {effectiveTotalQuestions.toLocaleString()} soal, pembahasan, & gambar klinis ke memori HP Android agar bisa dibuka kapan saja tanpa internet.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={offlineState === 'loading'}
          onClick={handleDownloadOffline}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white disabled:opacity-60"
        >
          {offlineState === 'done' ? (
            <>
              <CheckCircle2 className="h-4 w-4" /> Sudah Tersimpan Offline
            </>
          ) : offlineState === 'loading' ? (
            'Menyimpan Data Offline...'
          ) : (
            <>
              <HardDriveDownload className="h-4 w-4" /> Simpan Semua Data Offline Sekarang
            </>
          )}
        </button>
        {offlineMsg && (
          <p className={`text-[11px] font-medium ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>
            {offlineMsg}
          </p>
        )}
      </section>

      {/* Overall Readiness Card */}
      <section
        className={`rounded-2xl border p-4 ${
          dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
        }`}
      >
        <h3 className={`text-xs font-extrabold uppercase tracking-wider ${mutedText}`}>
          Analitik Kesiapan UKMPPD
        </h3>
        <div className="mt-3 grid grid-cols-3 gap-3 text-center">
          <div className={`rounded-xl p-2.5 ${statTileBg}`}>
            <p className={`text-xl font-black ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              {readiness.isReadinessReady ? `${readiness.weightedAccuracy}%` : '—%'}
            </p>
            <p className={`text-[10px] ${mutedText}`}>
              {readiness.isReadinessReady
                ? 'Kesiapan Adaptif'
                : `Siap ${readiness.readySpecialtiesCount}/${readiness.totalSpecialties} bidang`}
            </p>
          </div>
          <div className={`rounded-xl p-2.5 ${statTileBg}`}>
            <p className={`text-xl font-black ${dark ? 'text-cyan-400' : 'text-cyan-700'}`}>
              {readiness.attemptedTotal}
            </p>
            <p className={`text-[10px] ${mutedText}`}>Soal Dikuasai</p>
          </div>
          <div className={`rounded-xl p-2.5 ${statTileBg}`}>
            <p className={`text-xl font-black ${dark ? 'text-amber-400' : 'text-amber-700'}`}>
              {readiness.coveragePct}%
            </p>
            <p className={`text-[10px] ${mutedText}`}>Cakupan Bank</p>
          </div>
        </div>
        {readiness.isReadinessReady ? (
          <div
            className={`mt-2.5 space-y-1.5 rounded-xl border px-3 py-2 text-[11px] ${
              dark
                ? 'border-emerald-500/25 bg-emerald-500/10'
                : 'border-emerald-200 bg-emerald-50'
            }`}
          >
            {readiness.baselineAccuracy !== null && (
              <div className="flex items-center justify-between gap-2">
                <span className={dark ? 'text-slate-300' : 'text-slate-700'}>
                  Baseline Entrance Test: <strong>{readiness.baselineAccuracy}%</strong>
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                    (readiness.deltaFromBaseline || 0) > 0
                      ? dark
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-emerald-100 text-emerald-800'
                      : (readiness.deltaFromBaseline || 0) < 0
                        ? dark
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-rose-100 text-rose-800'
                        : dark
                          ? 'bg-slate-700/60 text-slate-300'
                          : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {(readiness.deltaFromBaseline || 0) > 0
                    ? `+${readiness.deltaFromBaseline}% dr baseline`
                    : (readiness.deltaFromBaseline || 0) < 0
                    ? `${readiness.deltaFromBaseline}% dr baseline`
                    : 'Sama dengan baseline'}
                </span>
              </div>
            )}
            <p className={dark ? 'text-emerald-200/85' : 'text-emerald-900'}>
              Angka kesiapan terus beradaptasi otomatis mengikuti hasil latihan &amp; review SRS-mu.
            </p>
          </div>
        ) : (
          <div
            className={`mt-2.5 space-y-2 rounded-xl border p-3 ${
              dark ? 'bg-amber-500/10 border-amber-500/25' : 'bg-amber-50 border-amber-200'
            }`}
          >
            <p className={`text-[11px] leading-relaxed ${dark ? 'text-amber-300' : 'text-amber-900'}`}>
              Angka kesiapan baru dikalkulasi setelah mengerjakan Entrance Test ({ENTRANCE_QUESTIONS_PER_SPECIALTY} soal acak/bidang) atau minimal {readiness.minPerSpecialty} soal di masing-masing bidang ({readiness.readySpecialtiesCount}/{readiness.totalSpecialties} bidang terpenuhi).
            </p>
            <button
              type="button"
              onClick={onStartEntranceTest}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white shadow"
            >
              <ClipboardCheck className="h-4 w-4" />
              {readiness.entranceAnswered > 0
                ? `Lanjutkan Entrance Test (${readiness.entranceAnswered}/${readiness.entranceTotal})`
                : `Mulai Entrance Test Baseline (${ENTRANCE_QUESTIONS_PER_SPECIALTY} Soal/Bidang)`}
            </button>
          </div>
        )}
      </section>

      {/* 18 Specialty Breakdown */}
      <section
        className={`rounded-2xl border p-4 space-y-2.5 ${
          dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
        }`}
      >
        <h3 className={`text-xs font-extrabold uppercase tracking-wider ${mutedText}`}>
          Progres &amp; Kesiapan Adaptif Per Bidang (Tap untuk Latihan)
        </h3>
        <div className="space-y-2">
          {effectiveSpecialties.map((s) => {
            const st = specStats[s.id];
            const solved = st?.uniqueSolved || 0;
            const remaining = Math.max(0, readiness.minPerSpecialty - solved);
            const adaptivePct = readiness.adaptiveBySpecialty[s.id] ?? st?.accuracy ?? 0;
            const basePct = progress.entranceTest?.baselineBySpecialty?.[s.id];
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onStartSpecialtyWeak(s.id)}
                className={`block w-full text-left space-y-1 rounded-xl p-1.5 transition-colors ${
                  dark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-100'
                }`}
              >
                <div className="flex justify-between text-xs gap-2">
                  <span className="font-bold">{s.shortName}</span>
                  <span className={`text-[11px] text-right ${mutedText}`}>
                    {(readiness.isReadinessReady ? solved > 0 : solved >= readiness.minPerSpecialty)
                      ? `✓ ${solved}/${s.questionCount} • Adaptif ${adaptivePct}%${
                          typeof basePct === 'number' ? ` (Base ${basePct}%)` : ''
                        }`
                      : solved > 0
                      ? `${solved}/${s.questionCount} • kurang ${remaining} soal lagi`
                      : `0/${s.questionCount} • butuh ${readiness.minPerSpecialty} soal`}
                  </span>
                </div>
                <div className={`h-2 overflow-hidden rounded-full ${trackBg}`}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${st?.coveragePct || 0}%`,
                      backgroundColor: s.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Shortcut to Dedicated Settings Page */}
      <button
        type="button"
        onClick={onOpenSettings}
        className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition active:scale-[0.99] ${
          dark ? 'border-slate-800 bg-slate-900 hover:border-emerald-500/40' : 'border-slate-200 bg-white hover:border-emerald-400'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className={`rounded-xl p-2 ${dark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'}`}>
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-extrabold">Buka Halaman Pengaturan Lengkap</p>
            <p className={`text-[11px] ${mutedText}`}>
              Matikan sembunyikan opsi A–E, ukuran teks, ganti PIN, & backup
            </p>
          </div>
        </div>
        <span className={`text-xs font-bold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>Buka →</span>
      </button>
    </div>
  );
}
