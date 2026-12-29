import { useEffect, useState } from 'react';
import { ClipboardCheck, Clock, Play, Shuffle, Sparkles, Stethoscope, Trophy } from 'lucide-react';
import { ENTRANCE_QUESTIONS_PER_SPECIALTY } from '../lib/motivation';
import { computeSpecialtyStats } from '../lib/srs';
import type { ManifestData, QuestionQualityFilter, UserProgress } from '../lib/types';

interface QuizHubPageProps {
  manifest: ManifestData;
  progress: UserProgress;
  onToggleActiveRecall: (nextVal: boolean) => void;
  onStartRandom: (opts: {
    count: number;
    filter: 'smart' | 'all' | 'unseen' | 'wrong' | 'bookmarked';
    activeRecall: boolean;
    qualityFilter?: QuestionQualityFilter;
  }) => void;
  onStartSpecialty: (opts: {
    specialtyId: string;
    count: number;
    categoryFilter: string;
    activeRecall: boolean;
    qualityFilter?: QuestionQualityFilter;
  }) => void;
  onStartCbt: (count: number) => void;
  onStartEntranceTest: () => void;
}

const QUALITY_FILTERS: Array<{ id: QuestionQualityFilter; label: string; desc: string }> = [
  { id: 'eligible', label: 'Layak Latihan (Default)', desc: 'Kecualikan soal karantina & tersembunyi' },
  { id: 'complete', label: 'Pembahasan Lengkap', desc: 'Kunci pasti + rasional utama & ≥2 opsi' },
  { id: 'verified_clinical', label: 'Terverifikasi / LevelUpFlash', desc: 'Direview klinis atau pembahasan lengkap LevelUpFlash' },
  { id: 'all', label: 'Semua (Termasuk Perlu Review)', desc: 'Tampilkan seluruh bank kecuali soal disembunyikan' },
];

const SOURCE_FILTERS = [
  { id: 'all', label: 'Semua Sumber' },
  { id: 'intensive_feb27', label: 'Intensive UKDI Feb 27 (Seri 1–5)' },
  { id: 'provider:FDI', label: 'Penyedia: FDI' },
  { id: 'provider:Mediko', label: 'Penyedia: Mediko' },
  { id: 'provider:LevelUpFlash', label: 'Penyedia: LevelUpFlash' },
  { id: 'provider:Medsense', label: 'Penyedia: Medsense' },
  { id: 'provider:UKDI Corner', label: 'Penyedia: UKDI Corner' },
  { id: 'provider:Sejawat', label: 'Penyedia: Sejawat' },
  { id: 'provider:SOS', label: 'Penyedia: SOS' },
  { id: 'provider:LMS', label: 'Penyedia: LMS' },
  { id: 'Utama', label: 'Bank Utama LevelUpFlash' },
  { id: 'try_out', label: 'Try Out (FDI & LevelUpFlash)' },
  { id: 'recall', label: 'Recall UKNPDPD' },
  { id: 'coretan', label: 'Coretan Soal' },
  { id: 'latihan', label: 'Latihan Soal' },
  { id: 'materi', label: 'Soal Materi' },
  { id: 'fast_uc', label: 'Fast UC 2026' },
  { id: 'post_test', label: 'Post Test' },
  { id: 'pre_test', label: 'Pre Test' },
  { id: 'soal_pendalaman', label: 'Soal Pendalaman' },
  { id: 'drilling', label: 'Drilling Soal' },
  { id: 'to_akbar', label: 'TO Akbar' },
  { id: 'baper', label: 'Kelon Baper' },
  { id: 'prediksi', label: 'Kelon Prediksi' },
  { id: 'jawara', label: 'Review Jawara' },
  { id: 'ukomnas', label: 'Try Out UKOMNAS' },
  { id: 'free_to', label: 'Free Try Out' },
];

export function QuizHubPage({
  manifest,
  progress,
  onToggleActiveRecall,
  onStartRandom,
  onStartSpecialty,
  onStartCbt,
  onStartEntranceTest,
}: QuizHubPageProps) {
  const [subTab, setSubTab] = useState<'specialty' | 'random' | 'cbt'>('specialty');
  const [randomCount, setRandomCount] = useState(20);
  const [randomFilter, setRandomFilter] = useState<'smart' | 'all' | 'unseen' | 'wrong' | 'bookmarked'>('smart');
  const [specCount, setSpecCount] = useState(15);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [qualityFilter, setQualityFilter] = useState<QuestionQualityFilter>('eligible');
  const [activeRecall, setActiveRecall] = useState(progress.settings.activeRecallDefault);

  useEffect(() => {
    setActiveRecall(progress.settings.activeRecallDefault);
  }, [progress.settings.activeRecallDefault]);

  const includeExtra2025 = Boolean(progress.settings.includeExtra2025);
  const availableFilters =
    includeExtra2025 && (manifest.extra2025TotalQuestions || 0) > 0
      ? [...SOURCE_FILTERS, { id: 'extra_2025', label: 'Extra Materi 2025' }]
      : SOURCE_FILTERS;

  useEffect(() => {
    if (!includeExtra2025 && categoryFilter === 'extra_2025') {
      setCategoryFilter('all');
    }
  }, [includeExtra2025, categoryFilter]);

  const effectiveSpecialties = manifest.specialties.map((s) => ({
    ...s,
    questionCount: s.questionCount + (includeExtra2025 ? s.extra2025Count || 0 : 0),
  }));

  const dark = progress.settings.darkMode;
  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';
  const trackBg = dark ? 'bg-slate-800' : 'bg-slate-200';
  const specStats = computeSpecialtyStats(effectiveSpecialties, progress);

  return (
    <div className="space-y-4 pb-6">
      {/* Mode Selector Pills */}
      <div className={`grid grid-cols-3 gap-1.5 rounded-2xl p-1 ${dark ? 'bg-slate-900' : 'bg-slate-200'}`}>
        <button
          type="button"
          onClick={() => setSubTab('specialty')}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'specialty'
              ? 'bg-emerald-600 text-white shadow'
              : dark
                ? 'text-slate-400'
                : 'text-slate-700'
          }`}
        >
          Per Bidang (18)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('random')}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'random'
              ? 'bg-cyan-600 text-white shadow'
              : dark
                ? 'text-slate-400'
                : 'text-slate-700'
          }`}
        >
          Random Acak
        </button>
        <button
          type="button"
          onClick={() => setSubTab('cbt')}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'cbt'
              ? 'bg-amber-600 text-white shadow'
              : dark
                ? 'text-slate-400'
                : 'text-slate-700'
          }`}
        >
          Simulasi CBT
        </button>
      </div>

      {/* Active Recall Global Toggle */}
      <div
        className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
          dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Sparkles className={`h-4 w-4 ${dark ? 'text-emerald-400' : 'text-emerald-600'}`} />
          <div>
            <p className="text-xs font-bold">Active Recall First</p>
            <p className={`text-[11px] ${mutedText}`}>Sembunyikan opsi A–E sebelum menebak diagnosis</p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={activeRecall}
          aria-label="Aktifkan Active Recall First"
          onClick={() => {
            const next = !activeRecall;
            setActiveRecall(next);
            onToggleActiveRecall(next);
          }}
          className={`h-6 w-11 rounded-full transition-colors p-0.5 ${
            activeRecall ? 'bg-emerald-500' : dark ? 'bg-slate-700' : 'bg-slate-300'
          }`}
        >
          <div
            className={`h-5 w-5 rounded-full bg-white transition-transform ${
              activeRecall ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Sub-tab 1: 18 Specialties */}
      {subTab === 'specialty' && (
        <div className="space-y-3">
          {/* Controls: Question count, Source filter & Quality filter */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className={`flex items-center gap-1 rounded-xl p-1 ${dark ? 'bg-slate-900/70' : 'bg-slate-200'}`}>
                {[10, 15, 30, 50].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSpecCount(c)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      specCount === c
                        ? 'bg-emerald-600 text-white'
                        : dark
                          ? 'text-slate-400'
                          : 'text-slate-700'
                    }`}
                  >
                    {c} Soal
                  </button>
                ))}
              </div>
              <select
                aria-label="Filter Sumber Soal"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={`flex-1 min-w-[140px] rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  dark ? 'border-slate-800 bg-slate-900 text-slate-200' : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                {availableFilters.map((sf) => (
                  <option key={sf.id} value={sf.id}>
                    {sf.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="quality-filter-spec" className={`shrink-0 text-[11px] font-bold ${mutedText}`}>
                Filter Kualitas Soal:
              </label>
              <select
                id="quality-filter-spec"
                value={qualityFilter}
                onChange={(e) => setQualityFilter(e.target.value as QuestionQualityFilter)}
                className={`flex-1 min-w-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  dark ? 'border-slate-800 bg-slate-900 text-slate-200' : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                {QUALITY_FILTERS.map((qf) => (
                  <option key={qf.id} value={qf.id}>
                    {qf.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {effectiveSpecialties.map((s) => {
              const st = specStats[s.id];
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    onStartSpecialty({
                      specialtyId: s.id,
                      count: specCount,
                      categoryFilter,
                      activeRecall,
                      qualityFilter,
                    })
                  }
                  className={`flex w-full text-left items-center justify-between rounded-2xl border p-3.5 transition active:scale-[0.99] ${
                    dark
                      ? 'border-slate-800 bg-slate-900 hover:border-slate-700'
                      : 'border-slate-200 bg-white hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: s.color }}
                    >
                      <Stethoscope className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold truncate">{s.name}</span>
                        {st && st.dueCount > 0 && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              dark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {st.dueCount} SRS
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-[11px] truncate ${mutedText}`}>
                          {st?.uniqueSolved || 0}/{s.questionCount} soal dikerjakan • Bobot {s.weight}%
                        </p>
                        {st && st.attempted > 0 && (
                          <span
                            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                              st.accuracy >= 75
                                ? dark
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-emerald-100 text-emerald-800'
                                : st.accuracy >= 65
                                  ? dark
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-amber-100 text-amber-900'
                                  : dark
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            Akurasi {st.accuracy}%
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className={`h-1.5 flex-1 overflow-hidden rounded-full ${trackBg}`}>
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${st?.coveragePct || 0}%`,
                              backgroundColor: s.color,
                            }}
                          />
                        </div>
                        <span className={`text-[10px] font-bold ${mutedText}`}>
                          {st?.uniqueSolved ? `${st.coveragePct}%` : '0%'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div
                    className={`ml-2 rounded-xl p-2 ${
                      dark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    <Play className="h-4 w-4" fill="currentColor" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Random Anytime */}
      {subTab === 'random' && (
        <div
          className={`space-y-4 rounded-2xl border p-4 ${
            dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`rounded-xl p-2.5 ${dark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-700'}`}>
              <Shuffle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">Latihan Random Tiap Saat</h3>
              <p className={`text-xs ${mutedText}`}>Campuran acak lintas 18 bidang UKMPPD</p>
            </div>
          </div>

          <div>
            <p className={`mb-2 text-xs font-bold ${mutedText}`}>Jumlah Soal</p>
            <div className="grid grid-cols-4 gap-2">
              {[5, 10, 20, 50].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setRandomCount(c)}
                  className={`rounded-xl py-2.5 text-xs font-extrabold border ${
                    randomCount === c
                      ? dark
                        ? 'border-cyan-500 bg-cyan-500/20 text-cyan-300'
                        : 'border-cyan-600 bg-cyan-50 text-cyan-800'
                      : dark
                        ? 'border-slate-800 bg-slate-950/50 text-slate-400'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {c} Soal
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className={`mb-2 text-xs font-bold ${mutedText}`}>Strategi Pemilihan Soal</p>
            <div className="space-y-2">
              {[
                { id: 'smart', title: 'Smart Mix Adaptif (Rekomendasi)', desc: 'Prioritas SRS jatuh tempo + bidang terlemah + soal baru' },
                { id: 'all', title: 'Acak Total Semua Bank Soal', desc: 'Acak murni seluruh soal terverifikasi' },
                { id: 'unseen', title: 'Hanya Soal Belum Pernah Dikerjakan', desc: 'Eksplorasi kasus klinis baru' },
                { id: 'wrong', title: 'Soal yang Pernah Salah', desc: 'Perbaiki kesalahan & perkuat pemahaman' },
                { id: 'bookmarked', title: `Soal Tersimpan / Bookmark (${progress.bookmarks.length})`, desc: 'Review koleksi soal favoritmu' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRandomFilter(opt.id as typeof randomFilter)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    randomFilter === opt.id
                      ? dark
                        ? 'border-cyan-500 bg-cyan-500/15'
                        : 'border-cyan-600 bg-cyan-50'
                      : dark
                        ? 'border-slate-800 bg-slate-950/40'
                        : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.title}</p>
                  <p className={`text-[11px] ${mutedText}`}>{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="quality-filter-random" className={`mb-1.5 block text-xs font-bold ${mutedText}`}>
              Filter Kualitas Soal
            </label>
            <select
              id="quality-filter-random"
              value={qualityFilter}
              onChange={(e) => setQualityFilter(e.target.value as QuestionQualityFilter)}
              className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${
                dark ? 'border-slate-800 bg-slate-950/60 text-slate-200' : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              {QUALITY_FILTERS.map((qf) => (
                <option key={qf.id} value={qf.id}>
                  {qf.label} — {qf.desc}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() =>
              onStartRandom({
                count: randomCount,
                filter: randomFilter,
                activeRecall,
                qualityFilter,
              })
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-cyan-600/25 active:scale-[0.98]"
          >
            <Shuffle className="h-4 w-4" /> Mulai Latihan Random ({randomCount} Soal)
          </button>
        </div>
      )}

      {/* Sub-tab 3: CBT Simulation */}
      {subTab === 'cbt' && (
        <div
          className={`space-y-4 rounded-2xl border p-4 ${
            dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`rounded-xl p-2.5 ${dark ? 'bg-amber-500/15 text-amber-400' : 'bg-amber-50 text-amber-700'}`}>
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">Simulasi CBT &amp; Entrance Test</h3>
              <p className={`text-xs ${mutedText}`}>Tes diagnostik baseline 18 bidang + Try Out CBT berwaktu</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartEntranceTest}
            className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.99] ${
              dark
                ? 'border-cyan-500/40 bg-cyan-500/15'
                : 'border-cyan-300 bg-cyan-50 hover:bg-cyan-100/80'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`rounded-xl p-2 shrink-0 ${dark ? 'bg-cyan-500/20 text-cyan-300' : 'bg-cyan-100 text-cyan-800'}`}>
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-extrabold ${dark ? 'text-cyan-200' : 'text-cyan-950'}`}>
                  Entrance Test Baseline ({manifest.specialties.length * ENTRANCE_QUESTIONS_PER_SPECIALTY} Soal — {ENTRANCE_QUESTIONS_PER_SPECIALTY}/Bidang)
                </p>
                <p className={`text-[11px] truncate ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {progress.entranceTest?.completedAt
                    ? `✅ Selesai • Baseline ${progress.entranceTest.baselineAccuracy}% (Tap untuk ulangi)`
                    : progress.entranceTest && Object.keys(progress.entranceTest.answers || {}).length > 0
                    ? `Lanjutkan (${Object.keys(progress.entranceTest.answers).length}/${progress.entranceTest.questionIds.length} soal tersimpan)`
                    : 'Tanpa timer • Ukur kesiapan awal lintas 18 bidang'}
                </p>
              </div>
            </div>
            <Play className={`h-4 w-4 shrink-0 ${dark ? 'text-cyan-300' : 'text-cyan-700'}`} fill="currentColor" />
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            {[
              { count: 50, mins: 50, label: 'Mini TO 50 Soal' },
              { count: 100, mins: 100, label: 'Mid TO 100 Soal' },
              { count: 150, mins: 150, label: 'Full Try Out 150 Soal' },
              { count: 200, mins: 200, label: 'Marathon 200 Soal' },
            ].map((item) => (
              <button
                key={item.count}
                type="button"
                onClick={() => onStartCbt(item.count)}
                className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                  dark
                    ? 'border-slate-800 bg-slate-950/60 hover:border-amber-500/40'
                    : 'border-slate-200 bg-slate-50 hover:border-amber-400'
                }`}
              >
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${dark ? 'text-amber-400' : 'text-amber-700'}`}>
                  <Clock className="h-3.5 w-3.5" /> {item.mins} Menit
                </span>
                <span className="mt-1.5 text-sm font-extrabold">{item.label}</span>
                <span className={`text-[11px] ${mutedText}`}>Pembahasan keluar di akhir</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
