import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CalendarCheck,
  ClipboardCheck,
  Flame,
  Shuffle,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { computeOverallReadiness, ENTRANCE_QUESTIONS_PER_SPECIALTY, getMotivationalPush, getRankInfo } from '../lib/motivation';
import { computeSpecialtyStats, getDueIds } from '../lib/srs';
import { daysBetweenISO } from '../lib/storage';
import {
  buildStudyPlan,
  computeExamCountdown,
  formatDurationId,
  localDateISOFromMs,
} from '../lib/studyPlanner';
import type { ManifestData, UserProgress, VideoItem } from '../lib/types';

interface HomePageProps {
  manifest: ManifestData;
  progress: UserProgress;
  videos?: VideoItem[];
  onStartQuick5: () => void;
  onStartRandom: (count: number) => void;
  onStartDueSrs: () => void;
  onStartWeakest: (specialtyId: string) => void;
  onStartTodayMission: (specialties: string[], targetQ: number) => void;
  onStartEntranceTest: () => void;
  onOpenTab: (tab: 'quiz' | 'planner' | 'library' | 'stats') => void;
}

export function HomePage({
  manifest,
  progress,
  videos = [],
  onStartQuick5,
  onStartRandom,
  onStartDueSrs,
  onStartWeakest,
  onStartTodayMission,
  onStartEntranceTest,
  onOpenTab,
}: HomePageProps) {
  const dark = progress.settings.darkMode;
  const realtimeEnabled = progress.planConfig.realtimeAutoUpdate !== false;
  const realtimeIntervalSec = progress.planConfig.realtimeIntervalSec ?? 1;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const sync = () => setNowMs(Date.now());
    sync();
    const onVis = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVis);
    if (!realtimeEnabled) {
      return () => {
        window.removeEventListener('focus', sync);
        document.removeEventListener('visibilitychange', onVis);
      };
    }
    // Keep Home lightweight: update every 15s (or 60s in battery saver) + immediately on focus/visibility
    const cadenceMs = realtimeIntervalSec === 60 ? 60000 : 15000;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setNowMs(Date.now());
    }, cadenceMs);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [realtimeEnabled, realtimeIntervalSec]);

  const planNowMs = Math.floor(nowMs / 60000) * 60000;
  const includeExtra2025 = Boolean(progress.settings.includeExtra2025);
  const effectiveSpecialties = useMemo(
    () =>
      manifest.specialties.map((s) => ({
        ...s,
        questionCount: s.questionCount + (includeExtra2025 ? s.extra2025Count || 0 : 0),
      })),
    [manifest.specialties, includeExtra2025]
  );
  const effectiveTotalQuestions =
    manifest.totalQuestions + (includeExtra2025 ? manifest.extra2025TotalQuestions || 0 : 0);
  const effectiveVerifiedQuestions =
    manifest.verifiedQuestions +
    (includeExtra2025 ? manifest.extra2025VerifiedQuestions ?? manifest.extra2025TotalQuestions ?? 0 : 0);

  const today = localDateISOFromMs(planNowMs);
  const daysLeft = Math.max(0, daysBetweenISO(today, progress.planConfig.examDate));
  const countdown = useMemo(
    () => computeExamCountdown(progress.planConfig.examDate, nowMs, false),
    [progress.planConfig.examDate, nowMs]
  );
  const dueIds = getDueIds(progress.srs);
  const specStats = computeSpecialtyStats(effectiveSpecialties, progress);

  const weakestSpec = [...effectiveSpecialties].sort(
    (a, b) => (specStats[b.id]?.weakScore || 0) - (specStats[a.id]?.weakScore || 0)
  )[0];

  const readiness = computeOverallReadiness(progress, effectiveSpecialties);
  const rank = getRankInfo(progress.xp);
  const push = getMotivationalPush(progress, weakestSpec?.shortName || 'Bedah', dueIds.length);
  const studyPlan = useMemo(
    () => buildStudyPlan(effectiveSpecialties, progress, videos, undefined, planNowMs),
    [effectiveSpecialties, progress, videos, planNowMs]
  );
  const live = studyPlan.liveMetrics;
  const todayMission = studyPlan.days.find((d) => d.date === today) || studyPlan.days[0];
  const todayLog = progress.dailyLogs[today];
  const answeredToday = todayLog?.answered || 0;
  const missionPct = todayMission && !todayMission.isRestDay ? live.todayCompletionPct : 100;
  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';
  const trackBg = dark ? 'bg-slate-800' : 'bg-slate-200';

  return (
    <div className="space-y-4 pb-6">
      {/* Countdown & Readiness Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-5 text-white shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur">
              <Sparkles className="h-3 w-3 text-amber-300" />
              Lv.{rank.level} {rank.title}
            </span>
            <h2 className="mt-2 text-3xl font-black tracking-tight">H-{daysLeft}</h2>
            <p className="text-xs text-emerald-100/80">
              {realtimeEnabled && !countdown.isExamReached ? (
                <time dateTime={countdown.isoDuration} className="tabular-nums">
                  {countdown.formattedShort}
                </time>
              ) : (
                `Target UKMPPD (${progress.planConfig.examDate})`
              )}{' '}
              • {progress.xp} XP
            </p>
          </div>

          <div className="text-right">
            <button
              type="button"
              onClick={() => (readiness.isReadinessReady ? onOpenTab('stats') : onStartEntranceTest())}
              className="inline-flex flex-col items-center rounded-2xl bg-black/25 px-3.5 py-2 backdrop-blur text-center transition hover:bg-black/35 active:scale-[0.98]"
            >
              <span className="text-[10px] uppercase tracking-wider text-emerald-200">Kesiapan</span>
              <span className="text-2xl font-black">
                {readiness.isReadinessReady
                  ? `${readiness.weightedAccuracy}%`
                  : readiness.entranceAnswered > 0
                  ? `${readiness.entranceAnswered}/${readiness.entranceTotal}`
                  : 'Baseline'}
              </span>
              <span className="text-[10px] text-emerald-200/80">
                {readiness.isReadinessReady
                  ? readiness.deltaFromBaseline !== null && readiness.deltaFromBaseline !== 0
                    ? `${readiness.deltaFromBaseline > 0 ? '+' : ''}${readiness.deltaFromBaseline}% dr baseline`
                    : 'Lulus ≥66%'
                  : 'Entrance Test'}
              </span>
            </button>
          </div>
        </div>

        {/* Streak & Coverage Mini Stats */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-black/20 p-2.5 text-center backdrop-blur">
          <div>
            <p className="text-sm font-extrabold flex items-center justify-center gap-1">
              <Flame className="h-4 w-4 text-orange-400" />
              {progress.streakDays} hr
            </p>
            <p className="text-[10px] text-emerald-100/75">Streak Aktif</p>
          </div>
          <div>
            <p className="text-sm font-extrabold">{answeredToday} soal</p>
            <p className="text-[10px] text-emerald-100/75">Tuntas Hari Ini</p>
          </div>
          <div>
            <p className="text-sm font-extrabold">{dueIds.length}</p>
            <p className="text-[10px] text-emerald-100/75">Wajib Ulang SRS</p>
          </div>
        </div>
      </section>

      {/* Entrance Test Baseline CTA Card (shown before readiness is unlocked) */}
      {!readiness.isReadinessReady && (
        <section
          className={`rounded-2xl border p-4 space-y-2.5 ${
            dark ? 'border-cyan-500/35 bg-cyan-500/10' : 'border-cyan-200 bg-cyan-50'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${dark ? 'bg-cyan-500/20 text-cyan-400' : 'bg-cyan-100 text-cyan-700'}`}>
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-extrabold">
                Entrance Test Baseline ({ENTRANCE_QUESTIONS_PER_SPECIALTY} Soal × {readiness.totalSpecialties} Bidang)
              </h3>
              <p className={`mt-1 text-xs leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
                Kerjakan {ENTRANCE_QUESTIONS_PER_SPECIALTY} soal acak dari masing-masing bidang untuk mengukur angka kesiapan awalmu. Bisa dijeda &amp; dilanjutkan kapan saja — setelah selesai, % kesiapan otomatis adaptif mengikuti latihanmu.
              </p>
            </div>
          </div>

          {readiness.entranceAnswered > 0 && (
            <div className="space-y-1">
              <div className={`h-2 w-full overflow-hidden rounded-full ${trackBg}`}>
                <div
                  className="h-full rounded-full bg-cyan-500 transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((readiness.entranceAnswered / Math.max(1, readiness.entranceTotal)) * 100))}%`,
                  }}
                />
              </div>
              <p className={`text-[11px] font-semibold ${dark ? 'text-cyan-300' : 'text-cyan-800'}`}>
                Progres tersimpan: {readiness.entranceAnswered}/{readiness.entranceTotal} soal dijawab
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onStartEntranceTest}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 py-2.5 text-xs font-extrabold text-white shadow active:scale-[0.99]"
          >
            {readiness.entranceAnswered > 0
              ? `Lanjutkan Entrance Test (${readiness.entranceAnswered}/${readiness.entranceTotal})`
              : `Mulai Entrance Test Baseline (${readiness.totalSpecialties * ENTRANCE_QUESTIONS_PER_SPECIALTY} Soal)`}
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      )}

      {/* Motivational Push Coach Card */}
      <section
        className={`rounded-2xl border p-4 ${
          dark ? 'border-amber-500/30 bg-amber-500/10' : 'border-amber-200 bg-amber-50'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${dark ? 'bg-amber-500/20 text-amber-400' : 'bg-amber-100 text-amber-700'}`}>
            <Zap className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-extrabold">{push.headline}</h3>
            <p className={`mt-1 text-xs leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
              {push.body}
            </p>
            <button
              onClick={dueIds.length > 0 ? onStartDueSrs : onStartQuick5}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow active:scale-[0.98]"
            >
              {push.cta} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Today's Study Planner Mission */}
      {todayMission && (
        <section
          className={`rounded-2xl border p-4 ${
            dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarCheck className={`h-4 w-4 shrink-0 ${dark ? 'text-emerald-400' : 'text-emerald-600'}`} />
              <span className={`text-xs font-extrabold uppercase tracking-wider truncate ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                Study Planner Hari Ini •{' '}
                {todayMission.isRestDay
                  ? 'Auto Istirahat'
                  : todayMission.plannerPhase === 'drill'
                  ? 'Fase Drill'
                  : todayMission.plannerPhase === 'intensif'
                  ? 'Fase Intensif'
                  : 'Fase Materi'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenTab('planner')}
              className={`shrink-0 text-[11px] font-semibold ${dark ? 'text-cyan-400' : 'text-cyan-700'}`}
            >
              Buka Planner
            </button>
          </div>

          <h4 className="mt-2 text-base font-bold">{todayMission.focusLabel}</h4>
          <p className={`mt-0.5 text-xs ${mutedText}`}>
            {todayMission.isRestDay
              ? live.todayIsShiftedToTomorrow
                ? 'Sisa target hari ini sudah digeser otomatis ke besok s.d. H-1.'
                : 'Hari istirahat otomatis untuk konsolidasi memori — tanpa target materi baru.'
              : live.todayRemainingActiveMinutes === 0
              ? `Target hari ini 100% tuntas! (${live.todayQuestionsDone} soal + ${live.todayVideoSegmentsTotal} segmen video selesai)`
              : realtimeEnabled
              ? `Sisa hari ini: ${
                  live.todayRemainingVideoMinutes > 0
                    ? `Video ${formatDurationId(live.todayRemainingVideoMinutes)} • `
                    : ''
                }${live.todayQuestionsRemaining} soal (${formatDurationId(
                  live.todayRemainingQuizMinutes
                )})${
                  live.todayRemainingBreakMinutes > 0
                    ? ` • +${live.todayRemainingBreakMinutes}m rehat`
                    : ''
                } • Selesai ±${live.estimatedFinishClock}`
              : `${
                  todayMission.videoMinutes > 0
                    ? `Video ${formatDurationId(todayMission.videoMinutes)} • `
                    : ''
                }${todayMission.targetQuestions} soal (${studyPlan.minutesPerQuestion} mnt/soal = ${formatDurationId(
                  todayMission.quizMinutes
                )})${
                  todayMission.breakMinutes > 0
                    ? ` • +${todayMission.breakMinutes}m auto istirahat`
                    : ''
                }`}
          </p>

          {!todayMission.isRestDay && (
            <div className="mt-3 flex items-center gap-2">
              <div className={`h-2 flex-1 overflow-hidden rounded-full ${trackBg}`}>
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${missionPct}%` }}
                />
              </div>
              <span className={`text-xs font-bold tabular-nums ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>{missionPct}%</span>
            </div>
          )}

          <div className="mt-3 flex gap-2">
            {todayMission.isRestDay ? (
              <button
                type="button"
                onClick={() => onOpenTab('planner')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white shadow-md active:scale-[0.99]"
              >
                Lihat Jadwal Study Planner <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onStartTodayMission(
                      todayMission.specialties,
                      live.todayQuestionsRemaining > 0 ? live.todayQuestionsRemaining : 10
                    )
                  }
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 active:scale-[0.99]"
                >
                  {live.todayQuestionsRemaining === 0
                    ? 'Target Tuntas ✓ (+10 Bonus)'
                    : live.todayQuestionsDone > 0
                    ? `Lanjut Sisa ${live.todayQuestionsRemaining} Soal`
                    : `Mulai ${todayMission.targetQuestions} Soal`}{' '}
                  <ArrowRight className="h-4 w-4" />
                </button>
                {todayMission.videoSegments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenTab('planner')}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold ${
                      dark
                        ? 'border-slate-700 bg-slate-800 text-slate-200'
                        : 'border-slate-300 bg-slate-100 text-slate-800'
                    }`}
                  >
                    Video ({live.todayVideoSegmentsRemaining}/{live.todayVideoSegmentsTotal})
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Quick Action Grid */}
      <section className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onStartQuick5}
          className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
            dark ? 'border-slate-800 bg-slate-900 hover:border-emerald-500/40' : 'border-slate-200 bg-white hover:border-emerald-400'
          }`}
        >
          <div className={`rounded-xl p-2 ${dark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'}`}>
            <Zap className="h-5 w-5" />
          </div>
          <span className="mt-2.5 text-sm font-bold">5 Menit Aja!</span>
          <span className={`text-[11px] ${mutedText}`}>3–5 soal kilat anti-mager</span>
        </button>

        <button
          type="button"
          onClick={() => onStartRandom(20)}
          className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
            dark ? 'border-slate-800 bg-slate-900 hover:border-cyan-500/40' : 'border-slate-200 bg-white hover:border-cyan-400'
          }`}
        >
          <div className={`rounded-xl p-2 ${dark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-700'}`}>
            <Shuffle className="h-5 w-5" />
          </div>
          <span className="mt-2.5 text-sm font-bold">Random Tiap Saat</span>
          <span className={`text-[11px] ${mutedText}`}>Acak dari {effectiveVerifiedQuestions.toLocaleString()} soal</span>
        </button>

        <button
          type="button"
          onClick={onStartDueSrs}
          className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
            dark ? 'border-slate-800 bg-slate-900 hover:border-violet-500/40' : 'border-slate-200 bg-white hover:border-violet-400'
          }`}
        >
          <div className={`rounded-xl p-2 ${dark ? 'bg-violet-500/15 text-violet-400' : 'bg-violet-50 text-violet-700'}`}>
            <Brain className="h-5 w-5" />
          </div>
          <span className="mt-2.5 text-sm font-bold">Ulangi SRS ({dueIds.length})</span>
          <span className={`text-[11px] ${mutedText}`}>Spaced repetition anti-lupa</span>
        </button>

        <button
          type="button"
          onClick={() => weakestSpec && onStartWeakest(weakestSpec.id)}
          className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
            dark ? 'border-slate-800 bg-slate-900 hover:border-rose-500/40' : 'border-slate-200 bg-white hover:border-rose-400'
          }`}
        >
          <div className={`rounded-xl p-2 ${dark ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50 text-rose-700'}`}>
            <Target className="h-5 w-5" />
          </div>
          <span className="mt-2.5 text-sm font-bold">Serang Lemah</span>
          <span className={`text-[11px] truncate w-full ${mutedText}`}>
            Fokus: {weakestSpec?.shortName || 'Bedah'}
          </span>
        </button>
      </section>

      {/* Materi High-Yield & Klasifikasi Card */}
      <section>
        <button
          type="button"
          onClick={() => onOpenTab('library')}
          className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.99] ${
            dark
              ? 'border-teal-700/50 bg-teal-950/30 hover:border-teal-500/70 text-slate-100'
              : 'border-teal-200 bg-teal-50/80 hover:border-teal-400 text-slate-900'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                  dark ? 'bg-teal-900 text-teal-200' : 'bg-teal-700 text-white'
                }`}
              >
                Ensiklopedia Materi
              </span>
              <span className={`text-[11px] font-bold ${dark ? 'text-teal-300' : 'text-teal-800'}`}>
                {Object.keys(progress.studiedSubtopics || {}).length}/{manifest.totalStudySubtopics ?? 180} subtopik dipelajari
              </span>
            </div>
            <p className="mt-1.5 text-sm font-extrabold">
              Ringkasan 18 Stase &amp; {manifest.totalClassifications ?? 116} Tabel Klasifikasi
            </p>
            <p className={`text-[11px] mt-0.5 ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
              11 bagian penyakit lengkap, jembatan keledai, diagram Mediko, &amp; video kuliah bimbel
            </p>
          </div>
          <ArrowRight className={`h-5 w-5 shrink-0 ${dark ? 'text-teal-300' : 'text-teal-700'}`} />
        </button>
      </section>

      {/* Content Overview Footer */}
      <section
        className={`rounded-2xl border p-3.5 text-xs ${
          dark ? 'border-slate-800 bg-slate-900/60 text-slate-400' : 'border-slate-200 bg-white text-slate-600'
        }`}
      >
        <div className="flex items-center justify-between">
          <span>
            <strong className={dark ? 'text-slate-200' : 'text-slate-900'}>{effectiveTotalQuestions.toLocaleString()}</strong> Bank Soal •{' '}
            <strong className={dark ? 'text-slate-200' : 'text-slate-900'}>{manifest.totalFlashcards}</strong> Flashcard •{' '}
            <strong className={dark ? 'text-slate-200' : 'text-slate-900'}>{manifest.totalVideos}</strong> Video
          </span>
          <button
            type="button"
            onClick={() => onOpenTab('library')}
            className={`font-bold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}
          >
            Buka Materi →
          </button>
        </div>
      </section>
    </div>
  );
}
