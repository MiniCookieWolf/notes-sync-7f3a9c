import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  Download,
  ExternalLink,
  Flame,
  Infinity as InfinityIcon,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trophy,
  Video,
  Zap,
} from 'lucide-react';
import { getDueIds } from '../lib/srs';
import { addDaysISO, daysBetweenISO } from '../lib/storage';
import {
  buildPlannerICSFile,
  buildStudyPlan,
  computeExamCountdown,
  formatClockWithSeconds,
  formatCompactDurationId,
  formatDateId,
  formatDurationId,
  isSegmentWatched,
  localDateISOFromMs,
} from '../lib/studyPlanner';
import type {
  EndlessDrillStrategy,
  ManifestData,
  PlannerQuizStyle,
  PlannerVideoSegment,
  StudyPlanConfig,
  UserProgress,
  VideoItem,
} from '../lib/types';

export interface PlannerQuizLaunchOpts {
  specialties: string[];
  count: number;
  quizStyle: PlannerQuizStyle;
  title?: string;
  subtitle?: string;
  minutesPerQuestion?: number;
  autoBreakEveryQuestions?: number;
}

export interface EndlessDrillLaunchOpts {
  strategy: EndlessDrillStrategy;
  batchSize: number;
  quizStyle: PlannerQuizStyle;
  specialties?: string[];
  minutesPerQuestion: number;
  autoBreakEveryQuestions?: number;
  round?: number;
}

interface PlannerPageProps {
  manifest: ManifestData;
  progress: UserProgress;
  videos: VideoItem[];
  videosLoading?: boolean;
  onUpdatePlan: (cfg: StudyPlanConfig) => void;
  onRebalance: () => void;
  onToggleShiftToday?: (shift: boolean) => void;
  onToggleVideoSegment: (seg: PlannerVideoSegment) => void;
  onToggleFullVideo: (videoId: string, durationSec: number) => void;
  onStartPlannerQuiz: (opts: PlannerQuizLaunchOpts) => void;
  onStartEndlessDrill: (opts: EndlessDrillLaunchOpts) => void;
  onStartCbtMock: (count: number) => void;
  onOpenLibrary: () => void;
}

type PlannerSubTab = 'jadwal' | 'cakupan' | 'drill' | 'setup';

const SUB_TABS: Array<{ id: PlannerSubTab; label: string }> = [
  { id: 'jadwal', label: 'Jadwal' },
  { id: 'cakupan', label: '18 Stase' },
  { id: 'drill', label: 'Latihan Terus' },
  { id: 'setup', label: 'Atur' },
];

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const VIDEO_SPEEDS = [1, 1.25, 1.5, 1.75, 2];
const MANUAL_HOUR_PRESETS = [60, 120, 180, 240, 300, 360, 480];
const REALTIME_CADENCE_OPTIONS: Array<{ sec: 1 | 15 | 60; short: string; label: string }> = [
  { sec: 1, short: '1d', label: 'Tiap 1 detik (Live)' },
  { sec: 15, short: '15d', label: 'Tiap 15 detik (Cepat)' },
  { sec: 60, short: '1m', label: 'Tiap 1 menit (Hemat)' },
];
const QUIZ_STYLE_META: Record<
  PlannerQuizStyle,
  { label: string; short: string; desc: string }
> = {
  instant_review: {
    label: 'Baca, Jawab & Langsung Pembahasan',
    short: 'Langsung Bahas',
    desc: 'Opsi A–E tampil langsung; begitu memilih jawaban langsung muncul kunci, Mindflow & diagnosis penyakit.',
  },
  active_recall: {
    label: 'Active Recall Dulu + Pembahasan',
    short: 'Active Recall',
    desc: 'Baca kasus & pikirkan diagnosis sendiri dulu, lalu buka opsi A–E & pembahasan per soal.',
  },
  cbt_timed: {
    label: 'Simulasi CBT Berwaktu',
    short: 'Mode CBT',
    desc: 'Timer berjalan tanpa pembahasan sampai seluruh paket soal selesai dikumpulkan.',
  },
};

export function PlannerPage({
  manifest,
  progress,
  videos,
  videosLoading = false,
  onUpdatePlan,
  onRebalance,
  onToggleShiftToday,
  onToggleVideoSegment,
  onToggleFullVideo,
  onStartPlannerQuiz,
  onStartEndlessDrill,
  onStartCbtMock,
  onOpenLibrary,
}: PlannerPageProps) {
  const dark = progress.settings.darkMode;
  const cfg = progress.planConfig;
  const realtimeEnabled = cfg.realtimeAutoUpdate !== false;
  const realtimeIntervalSec: 1 | 15 | 60 =
    cfg.realtimeIntervalSec === 15 || cfg.realtimeIntervalSec === 60 ? cfg.realtimeIntervalSec : 1;

  // Battery-safe real-time clock ticker (pauses while tab is hidden, syncs immediately on focus/visible)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const syncNow = () => setNowMs(Date.now());
    syncNow();
    const onVis = () => {
      if (document.visibilityState === 'visible') syncNow();
    };
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', onVis);

    if (!realtimeEnabled) {
      return () => {
        window.removeEventListener('focus', syncNow);
        document.removeEventListener('visibilitychange', onVis);
      };
    }

    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    }, realtimeIntervalSec * 1000);

    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [realtimeEnabled, realtimeIntervalSec]);

  // Quantize heavy schedule recalculation to minute ticks (0ms instant on any progress/config change)
  const planNowMs = Math.floor(nowMs / 60000) * 60000;
  const today = localDateISOFromMs(planNowMs);
  const examCountdown = useMemo(
    () => computeExamCountdown(cfg.examDate, nowMs, realtimeEnabled && realtimeIntervalSec === 1),
    [cfg.examDate, nowMs, realtimeEnabled, realtimeIntervalSec]
  );

  // Start on Setup tab on very first visit until user saves their planner, or Jadwal once configured
  const [subTab, setSubTab] = useState<PlannerSubTab>(() =>
    cfg.setupCompleted ? 'jadwal' : 'setup'
  );
  const [agendaFilter, setAgendaFilter] = useState<'14d' | 'all' | 'drill'>('14d');
  const [notifStatus, setNotifStatus] = useState<string>('');
  const [saveToast, setSaveToast] = useState<string>('');

  // Editable form draft (synced whenever saved cfg changes externally)
  const [draft, setDraft] = useState<StudyPlanConfig>(() => ({ ...cfg }));
  const [dateTouched, setDateTouched] = useState(false);
  const [dateError, setDateError] = useState('');
  const examDateInputRef = useRef<HTMLInputElement | null>(null);
  const tabRefs = useRef<Record<PlannerSubTab, HTMLButtonElement | null>>({
    jadwal: null,
    cakupan: null,
    drill: null,
    setup: null,
  });

  // Endless Drill tab state
  const [drillStrategy, setDrillStrategy] = useState<EndlessDrillStrategy>('unseen_all');
  const [drillBatchSize, setDrillBatchSize] = useState<number>(50);
  const [drillStyle, setDrillStyle] = useState<PlannerQuizStyle>(
    cfg.quizStyle || 'instant_review'
  );
  const [drillSpecs, setDrillSpecs] = useState<string[]>([]);

  useEffect(() => {
    setDraft({ ...cfg });
    setDrillStyle(cfg.quizStyle || 'instant_review');
  }, [cfg]);

  // Active plan from saved config (automatically recalculates on minute ticks, date rollovers & progress updates)
  const plan = useMemo(
    () => buildStudyPlan(manifest.specialties, progress, videos, undefined, planNowMs),
    [manifest.specialties, progress, videos, planNowMs]
  );
  const live = plan.liveMetrics;

  // Live preview plan for the Setup & Edit form
  const draftPreviewPlan = useMemo(() => {
    if (subTab !== 'setup') return plan;
    return buildStudyPlan(
      manifest.specialties,
      { ...progress, planConfig: draft },
      videos,
      undefined,
      planNowMs
    );
  }, [subTab, manifest.specialties, progress, draft, videos, plan, planNowMs]);

  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';
  const cardCls = dark
    ? 'border-slate-800 bg-slate-900 text-slate-100'
    : 'border-slate-200 bg-white text-slate-900';
  const subtleBoxCls = dark
    ? 'border-slate-800 bg-slate-950/70'
    : 'border-slate-200 bg-slate-50';
  const inputCls = dark
    ? 'border-slate-700 bg-slate-950 text-white focus:border-emerald-500'
    : 'border-slate-300 bg-slate-50 text-slate-900 focus:border-emerald-600';

  const todayEntry = useMemo(
    () => plan.days.find((d) => d.date === today) || plan.days[0] || null,
    [plan.days, today]
  );
  const nextStudyEntry = useMemo(
    () => plan.days.find((d) => !d.isRestDay && d.date >= today) || plan.days[0] || null,
    [plan.days, today]
  );

  const dueSrsCount = useMemo(() => getDueIds(progress.srs).length, [progress.srs]);
  const wrongCount = useMemo(
    () => Object.values(progress.srs).filter((r) => !r.lastCorrect).length,
    [progress.srs]
  );
  const totalUniqueAnswered = useMemo(() => Object.keys(progress.srs).length, [progress.srs]);
  const totalActiveBank = manifest.activeQuizQuestions ?? manifest.totalQuestions;
  const remainingUnseenBank = Math.max(0, totalActiveBank - totalUniqueAnswered);
  const autoBreakEveryQ =
    cfg.autoBreakEnabled !== false
      ? Math.max(
          8,
          Math.round((cfg.breakIntervalMinutes || 50) / (plan.minutesPerQuestion || 2))
        )
      : undefined;

  // Validate examDate post-interaction (blur/submit)
  const validateExamDate = (iso: string): string => {
    if (!iso) return 'Pilih tanggal target ujian terlebih dahulu.';
    const diff = daysBetweenISO(today, iso);
    if (diff < 1) return 'Tanggal ujian harus minimal besok agar jadwal bisa disusun.';
    return '';
  };

  const handleSaveSetup = (e: React.FormEvent) => {
    e.preventDefault();
    setDateTouched(true);
    const err = validateExamDate(draft.examDate);
    if (err) {
      setDateError(err);
      examDateInputRef.current?.focus();
      return;
    }
    setDateError('');
    const nextCfg: StudyPlanConfig = {
      ...draft,
      setupCompleted: true,
      activeDays: draft.activeDays.length > 0 ? draft.activeDays : [1, 2, 3, 4, 5, 6],
    };
    onUpdatePlan(nextCfg);
    setSaveToast('Study Planner diperbarui! Semua 18 stase & jadwal istirahat otomatis sudah tersusun.');
    setSubTab('jadwal');
    window.setTimeout(() => setSaveToast(''), 4500);
  };

  const toggleDraftDay = (dow: number) => {
    const next = draft.activeDays.includes(dow)
      ? draft.activeDays.filter((d) => d !== dow)
      : [...draft.activeDays, dow].sort((a, b) => a - b);
    if (next.length === 0) return;
    setDraft((prev) => ({ ...prev, activeDays: next }));
  };

  const applyQuickFix = (patch: Partial<StudyPlanConfig>, toastMsg: string) => {
    onUpdatePlan({ ...cfg, ...patch, setupCompleted: true });
    setSaveToast(toastMsg);
    window.setTimeout(() => setSaveToast(''), 4000);
  };

  const handleEnableNotifications = async () => {
    if (!('Notification' in window)) {
      setNotifStatus(
        'Browser ini tidak mendukung Web Notification. Gunakan Export Alarm Kalender (.ics) ke Google Calendar!'
      );
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onUpdatePlan({ ...cfg, notificationsEnabled: true });
      setNotifStatus(
        `Pengingat aktif! Akan mengingatkan tiap ${cfg.reminderTime} saat aplikasi dibuka.`
      );
      const title = 'Study Planner — UKMPPD Active Mastery';
      const opts = { body: `Jadwal Study Planner siap! Target hari ini menunggumu.` };
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && 'showNotification' in reg) {
            await reg.showNotification(title, opts);
            return;
          }
        }
        new Notification(title, opts);
      } catch {
        // Ignore on platforms restricting bare window.Notification
      }
    } else {
      setNotifStatus(
        'Izin notifikasi ditolak. Gunakan tombol Export Alarm Kalender (.ics) di samping!'
      );
    }
  };

  const handleDownloadICS = () => {
    const ics = buildPlannerICSFile(plan, cfg.reminderTime || '19:00');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Study-Planner-UKMPPD-${cfg.examDate}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Keyboard navigation for WAI-ARIA tablist
  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % SUB_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + SUB_TABS.length) % SUB_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = SUB_TABS.length - 1;
    else return;
    e.preventDefault();
    const targetId = SUB_TABS[nextIdx].id;
    setSubTab(targetId);
    tabRefs.current[targetId]?.focus();
  };

  // Future UKMPPD quick date presets
  const examPresets = useMemo(() => {
    const candidates = [
      { label: '+30 hr', date: addDaysISO(today, 30) },
      { label: '+60 hr', date: addDaysISO(today, 60) },
      { label: '+90 hr', date: addDaysISO(today, 90) },
      { label: 'Feb 2027', date: '2027-02-20' },
      { label: 'Mei 2027', date: '2027-05-22' },
      { label: 'Agt 2027', date: '2027-08-21' },
    ];
    return candidates.filter((c) => daysBetweenISO(today, c.date) >= 7).slice(0, 5);
  }, [today]);

  const filteredAgendaDays = useMemo(() => {
    if (agendaFilter === 'drill') {
      return plan.days.filter((d) => d.plannerPhase === 'drill');
    }
    if (agendaFilter === 'all') {
      return plan.days;
    }
    return plan.days.slice(0, 14);
  }, [plan.days, agendaFilter]);

  const totalPhaseStudy = Math.max(1, plan.totalStudyDays);
  const materiPct = Math.round((plan.coverageDaysCount / totalPhaseStudy) * 100);
  const drillPct = Math.max(0, 100 - materiPct);
  const videoProgressPct = plan.overallVideoProgressPct;
  const maxDailyDrillQuestions = Math.max(
    10,
    Math.floor(plan.effectiveDailyStudyMinutes / plan.minutesPerQuestion)
  );

  const toggleDrillSpec = (specId: string) => {
    setDrillSpecs((prev) =>
      prev.includes(specId) ? prev.filter((id) => id !== specId) : [...prev, specId]
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Study Planner Hero Summary */}
      <section className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-base font-black tracking-tight">Study Planner</h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  dark
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                H-{plan.daysUntilExam}
              </span>
              {plan.allMaterialsCoveredByProgress && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    dark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  Fase Drill Aktif
                </span>
              )}
            </div>
            <p className={`mt-0.5 text-xs ${mutedText}`}>
              Ujian {formatDateId(plan.examDate, true)} • {plan.totalStudyDays} hari belajar +{' '}
              {plan.totalRestDays} hari istirahat
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubTab(subTab === 'setup' ? 'jadwal' : 'setup')}
            className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
              subTab === 'setup'
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : dark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:border-emerald-500/50'
                : 'border-slate-300 bg-slate-100 text-slate-800 hover:border-emerald-500'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            {subTab === 'setup' ? 'Lihat Jadwal' : 'Edit'}
          </button>
        </div>

        {/* 4 Key Planner Metrics */}
        <div className="grid grid-cols-2 gap-2">
          <div className={`rounded-xl border p-2.5 ${subtleBoxCls}`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wide ${mutedText}`}>
              Belajar/Hari ({cfg.studyHoursMode === 'manual' ? 'Manual' : 'Auto'})
            </p>
            <p className="mt-0.5 text-sm font-black">
              {formatDurationId(plan.effectiveDailyStudyMinutes)}
            </p>
            <p className={`text-[10px] ${mutedText}`}>
              {cfg.autoBreakEnabled !== false
                ? `+ ${formatDurationId(plan.effectiveDailyBreakMinutes)} auto istirahat`
                : 'Auto istirahat nonaktif'}
            </p>
          </div>

          <div className={`rounded-xl border p-2.5 ${subtleBoxCls}`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wide ${mutedText}`}>
              Cakupan 18 Stase
            </p>
            <p className="mt-0.5 text-sm font-black">
              {plan.scheduledSpecialtiesCount}/{manifest.specialties.length} Stase{' '}
              <span className={`text-xs font-bold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                (100%)
              </span>
            </p>
            <p className={`text-[10px] ${mutedText}`}>
              {plan.totalVideoCount} video ({plan.videoSpeed}×) • tuntas{' '}
              {formatDateId(plan.coverageCompleteDate)}
            </p>
          </div>

          <div className={`rounded-xl border p-2.5 ${subtleBoxCls}`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wide ${mutedText}`}>
              Pace Latihan Soal
            </p>
            <p className="mt-0.5 text-sm font-black">
              {plan.minutesPerQuestion} mnt/soal
            </p>
            <p className={`text-[10px] leading-snug ${mutedText}`}>
              {QUIZ_STYLE_META[plan.quizStyle].short} • ~{plan.totalScheduledQuestions.toLocaleString()} soal
            </p>
          </div>

          <div className={`rounded-xl border p-2.5 ${subtleBoxCls}`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wide ${mutedText}`}>
              Fase Latihan Terus
            </p>
            <p className="mt-0.5 text-sm font-black">
              {plan.drillDaysCount} hari penuh
            </p>
            <p className={`text-[10px] leading-snug ${mutedText}`}>
              {plan.drillPhaseStartDate
                ? `Mulai ${formatDateId(plan.drillPhaseStartDate)} (~${maxDailyDrillQuestions} soal/hr)`
                : 'Tab Latihan Terus siap dipakai'}
            </p>
          </div>
        </div>

        {/* Accessible 4-Tab Bar */}
        <div
          role="tablist"
          aria-label="Menu Study Planner"
          className={`grid grid-cols-[0.9fr_1fr_1.45fr_0.75fr] gap-1 rounded-xl p-1 ${
            dark ? 'bg-slate-950 border border-slate-800' : 'bg-slate-100 border border-slate-200'
          }`}
        >
          {SUB_TABS.map((t, idx) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                id={`planner-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`planner-panel-${t.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setSubTab(t.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative rounded-lg px-1 py-2 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : dark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {t.label}
                {t.id === 'drill' && plan.allMaterialsCoveredByProgress && (
                  <span
                    aria-hidden="true"
                    className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-300 align-middle"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {saveToast && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
            dark
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
          }`}
        >
          {saveToast}
        </div>
      )}

      {videosLoading && videos.length === 0 && (
        <div className={`rounded-2xl border p-3.5 text-xs font-semibold ${cardCls}`}>
          Memuat katalog video UKDI Corner Februari Sore 2027 &amp; durasi kuliah...
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: JADWAL HARIAN                                               */}
      {/* ================================================================= */}
      {subTab === 'jadwal' && (
        <div
          id="planner-panel-jadwal"
          role="tabpanel"
          aria-labelledby="planner-tab-jadwal"
          className="space-y-4"
        >
          {/* Workload Advisory with 1-Tap Adjustments */}
          {plan.workloadNote && (
            <section
              className={`rounded-2xl border p-3.5 space-y-2.5 ${
                plan.workloadLevel === 'ekstrem'
                  ? dark
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-100'
                    : 'border-rose-300 bg-rose-50 text-rose-950'
                  : dark
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <p className="text-xs leading-relaxed font-medium">{plan.workloadNote}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {cfg.studyHoursMode === 'manual' && (
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickFix(
                        { studyHoursMode: 'auto' },
                        'Beralih ke Mode Auto — durasi harian disesuaikan otomatis!'
                      )
                    }
                    className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white"
                  >
                    Pakai Mode Auto ({formatDurationId(plan.autoRecommendedStudyMinutes)}/hr)
                  </button>
                )}
                {plan.videoSpeed < 1.5 && (
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickFix(
                        { videoSpeed: 1.5 },
                        'Kecepatan video diubah ke 1,5× — durasi nonton lebih ringan!'
                      )
                    }
                    className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold ${
                      dark
                        ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                        : 'border-amber-400 bg-white text-amber-950'
                    }`}
                  >
                    Set Video 1,5×
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Real-Time Remaining & Adaptive Recalculation Card */}
          <section
            className={`rounded-2xl border p-3.5 space-y-2.5 ${
              plan.adaptiveStatus === 'behind'
                ? dark
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
                : plan.adaptiveStatus === 'ahead' || plan.adaptiveStatus === 'completed'
                ? dark
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : dark
                ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-100'
                : 'border-cyan-200 bg-cyan-50 text-cyan-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wide flex items-center gap-1.5 min-w-0">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                    realtimeEnabled
                      ? 'bg-emerald-400 animate-pulse'
                      : dark
                      ? 'bg-slate-500'
                      : 'bg-slate-400'
                  }`}
                />
                <span className="truncate">
                  {plan.adaptiveStatus === 'behind'
                    ? 'Rekalkulasi Aktif'
                    : plan.adaptiveStatus === 'ahead'
                    ? 'Lebih Cepat'
                    : plan.adaptiveStatus === 'completed'
                    ? 'Materi Tuntas'
                    : realtimeEnabled
                    ? 'Sisa Waktu Live'
                    : 'Mode Manual'}
                </span>
              </span>

              <label
                htmlFor="planner-realtime-quick-switch"
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-extrabold ${
                  realtimeEnabled
                    ? dark
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      : 'border-emerald-400 bg-emerald-100 text-emerald-900'
                    : dark
                    ? 'border-white/15 bg-white/5 text-slate-300'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                <input
                  id="planner-realtime-quick-switch"
                  type="checkbox"
                  role="switch"
                  {...({ switch: '' } as Record<string, string>)}
                  checked={realtimeEnabled}
                  onChange={(e) => {
                    const nextOn = e.target.checked;
                    onUpdatePlan({ ...cfg, realtimeAutoUpdate: nextOn });
                    setSaveToast(
                      nextOn
                        ? `Mode Real-Time aktif — sisa waktu & jadwal otomatis dihitung ulang tiap ${
                            realtimeIntervalSec === 1
                              ? '1 detik'
                              : realtimeIntervalSec === 15
                              ? '15 detik'
                              : '1 menit'
                          }.`
                        : 'Mode Real-Time dimatikan (update saat tombol Rekalkulasi ditekan / hari berganti).'
                    );
                    window.setTimeout(() => setSaveToast(''), 3500);
                  }}
                  className="h-3.5 w-3.5 cursor-pointer accent-emerald-500"
                />
                <span>Real-Time</span>
              </label>
            </div>

            {/* Live 3-Column Remaining Time Strip */}
            <div className="grid grid-cols-3 gap-1.5">
              <div
                className={`min-w-0 rounded-xl border px-2 py-1.5 ${
                  dark ? 'border-white/10 bg-slate-950/50' : 'border-slate-200/80 bg-white/85'
                }`}
              >
                <p className={`text-[9px] font-bold uppercase tracking-wide ${mutedText}`}>
                  Sisa Ujian
                </p>
                <time
                  dateTime={examCountdown.isoDuration}
                  className="mt-0.5 block font-mono text-[11px] font-black tabular-nums leading-tight"
                >
                  {examCountdown.isExamReached
                    ? 'Hari H!'
                    : `${examCountdown.days}h ${String(examCountdown.hours).padStart(2, '0')}j`}
                </time>
                <p className={`font-mono text-[9px] tabular-nums ${mutedText}`}>
                  {examCountdown.isExamReached
                    ? formatDateId(plan.examDate)
                    : realtimeEnabled && realtimeIntervalSec === 1
                    ? `${String(examCountdown.minutes).padStart(2, '0')}m ${String(
                        examCountdown.seconds
                      ).padStart(2, '0')}d`
                    : `${String(examCountdown.minutes).padStart(2, '0')} mnt`}
                </p>
              </div>

              <div
                className={`min-w-0 rounded-xl border px-2 py-1.5 ${
                  live.todayOverflowMinutes > 10 && !todayEntry?.isRestDay
                    ? dark
                      ? 'border-amber-400/50 bg-amber-500/15'
                      : 'border-amber-400 bg-amber-50'
                    : dark
                    ? 'border-white/10 bg-slate-950/50'
                    : 'border-slate-200/80 bg-white/85'
                }`}
              >
                <p className={`text-[9px] font-bold uppercase tracking-wide ${mutedText}`}>
                  Sisa Hari Ini
                </p>
                <p className="mt-0.5 font-mono text-[11px] font-black tabular-nums leading-tight">
                  {todayEntry?.isRestDay
                    ? live.todayIsShiftedToTomorrow
                      ? 'Digeser'
                      : 'Istirahat'
                    : live.todayRemainingTotalMinutes === 0
                    ? 'Tuntas ✓'
                    : formatCompactDurationId(live.todayRemainingTotalMinutes)}
                </p>
                <p className={`font-mono text-[9px] tabular-nums ${mutedText}`}>
                  {todayEntry?.isRestDay
                    ? live.todayIsShiftedToTomorrow
                      ? 'ke besok'
                      : 'Recovery'
                    : live.todayRemainingTotalMinutes === 0
                    ? '100% tuntas'
                    : `→ ${live.estimatedFinishClock}${live.finishesPastMidnight ? ' +1h' : ''}`}
                </p>
              </div>

              <div
                className={`min-w-0 rounded-xl border px-2 py-1.5 ${
                  dark ? 'border-white/10 bg-slate-950/50' : 'border-slate-200/80 bg-white/85'
                }`}
              >
                <p className={`text-[9px] font-bold uppercase tracking-wide ${mutedText}`}>
                  Sisa Video
                </p>
                <p className="mt-0.5 font-mono text-[11px] font-black tabular-nums leading-tight">
                  {plan.remainingVideoEffectiveMinutes > 0
                    ? formatCompactDurationId(plan.remainingVideoEffectiveMinutes)
                    : 'Tuntas ✓'}
                </p>
                <p className={`font-mono text-[9px] tabular-nums ${mutedText}`}>
                  {plan.remainingVideoCount > 0
                    ? `${plan.remainingVideoCount}v • ${formatCompactDurationId(
                        live.projectedDailyStudyMinutes
                      )}/h`
                    : `${plan.drillDaysCount}h drill`}
                </p>
              </div>
            </div>

            {/* Real-Time Late-Night / Cutoff Overflow Advisory */}
            {!todayEntry?.isRestDay && live.todayOverflowMinutes > 10 && (
              <div
                className={`rounded-xl border p-2.5 space-y-2 ${
                  dark
                    ? 'border-amber-400/40 bg-amber-950/50 text-amber-100'
                    : 'border-amber-300 bg-white text-amber-950'
                }`}
              >
                <p className="text-[11px] leading-snug font-medium">
                  <strong>Sisa waktu hari ini tinggal {formatDurationId(live.remainingMinutesUntilCutoffToday)}</strong>{' '}
                  (s.d. {live.dailyCutoffTime}), lebih sempit {formatDurationId(live.todayOverflowMinutes)} dari sisa target hari ini. Jika sisa digeser ke besok → beban besok s.d. H-1 menjadi{' '}
                  <strong>{formatDurationId(live.projectedDailyStudyMinutesIfSpilled)}/hari</strong>.
                </p>
                {onToggleShiftToday && live.futureStudyDaysCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleShiftToday(true);
                      setSaveToast(
                        'Sisa target hari ini otomatis digeser & direkalkulasi ke besok s.d. H-1!'
                      );
                      window.setTimeout(() => setSaveToast(''), 4000);
                    }}
                    className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-extrabold text-slate-950"
                  >
                    Istirahat &amp; Geser Sisa ke Besok
                  </button>
                )}
              </div>
            )}

            {live.todayIsShiftedToTomorrow && onToggleShiftToday && (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
                  dark
                    ? 'border-teal-500/40 bg-teal-950/50 text-teal-100'
                    : 'border-teal-300 bg-white text-teal-950'
                }`}
              >
                <span className="font-semibold">
                  Sisa hari ini sedang digeser ke besok s.d. H-1.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onToggleShiftToday(false);
                    setSaveToast('Geser hari ini dibatalkan — target hari ini dikembalikan.');
                    window.setTimeout(() => setSaveToast(''), 3500);
                  }}
                  className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-extrabold ${
                    dark
                      ? 'border-teal-400/50 bg-teal-500/20 text-teal-100'
                      : 'border-teal-400 bg-teal-50 text-teal-900'
                  }`}
                >
                  Batalkan
                </button>
              </div>
            )}

            <p className="text-[11px] leading-relaxed">{plan.adaptiveMessage}</p>

            {/* Footer: Live Cadence Selector + Last Sync Clock + Manual Rebalance */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono text-[10px] tabular-nums opacity-85 truncate">
                  {realtimeEnabled
                    ? `Update ${formatClockWithSeconds(nowMs)}`
                    : `Manual • ${formatClockWithSeconds(nowMs)}`}
                </span>
                {realtimeEnabled && (
                  <div className="inline-flex items-center gap-0.5" role="group" aria-label="Frekuensi update real-time">
                    {REALTIME_CADENCE_OPTIONS.map((opt) => {
                      const active = realtimeIntervalSec === opt.sec;
                      return (
                        <button
                          key={opt.sec}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onUpdatePlan({ ...cfg, realtimeIntervalSec: opt.sec })}
                          title={opt.label}
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-extrabold transition-colors ${
                            active
                              ? 'bg-emerald-600 text-white'
                              : dark
                              ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                              : 'bg-white/80 text-slate-700 border border-slate-300'
                          }`}
                        >
                          {opt.short}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setNowMs(Date.now());
                  onRebalance();
                  setSaveToast(
                    'Jadwal direkalkulasi ulang dari sisa materi & video yang belum selesai!'
                  );
                  window.setTimeout(() => setSaveToast(''), 4000);
                }}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-extrabold ${
                  dark
                    ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Rekalkulasi
              </button>
            </div>
          </section>

          {/* 2-Phase Master Progress Bar (Materi 18 Stase -> Latihan Tanpa Batas) */}
          <section className={`rounded-2xl border p-4 space-y-2.5 ${cardCls}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider">
                Peta Fase Menuju Ujian
              </h3>
              <span className={`text-[11px] font-bold ${mutedText}`}>
                {plan.completedVideoCount}/{plan.totalVideoCount} video ({videoProgressPct}%)
              </span>
            </div>
            <div
              className={`flex h-3 overflow-hidden rounded-full ${
                dark ? 'bg-slate-800' : 'bg-slate-200'
              }`}
            >
              <div
                className="bg-emerald-500 transition-all"
                style={{ width: `${materiPct}%` }}
                title={`Fase Materi 18 Stase (${plan.coverageDaysCount} hari)`}
              />
              <div
                className="bg-amber-500 transition-all"
                style={{ width: `${drillPct}%` }}
                title={`Fase Latihan Tanpa Batas (${plan.drillDaysCount} hari)`}
              />
            </div>
            <div className={`flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold ${mutedText}`}>
              <span>
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 mr-1" />
                Tuntas 18 Stase + Video ({plan.coverageDaysCount} hr)
              </span>
              <span>
                <span className="inline-block h-2 w-2 rounded-full bg-amber-500 mr-1" />
                Latihan Terus Maksimal ({plan.drillDaysCount} hr)
              </span>
            </div>
            <div className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${subtleBoxCls}`}>
              Prioritas video:{' '}
              <strong className={dark ? 'text-emerald-300' : 'text-emerald-800'}>
                {cfg.prioritizeUkdiFeb27 !== false
                  ? 'UKDI Corner Februari Sore 2027'
                  : 'Mediko Intensif Nov 2026'}
              </strong>{' '}
              (sisa {plan.remainingVideoCount} video • {formatDurationId(plan.remainingVideoEffectiveMinutes)}).
              Setelah semua materi selesai ({formatDateId(plan.coverageCompleteDate)}),
              buka tab{' '}
              <button
                type="button"
                onClick={() => setSubTab('drill')}
                className={`font-extrabold underline ${
                  dark ? 'text-amber-300' : 'text-amber-800'
                }`}
              >
                Latihan Terus
              </button>{' '}
              untuk maraton soal sebanyak-banyaknya.
            </div>
          </section>

          {/* Today's Expanded Mission Card */}
          {todayEntry && (
            <section
              className={`rounded-2xl border p-4 space-y-3 ${
                todayEntry.isRestDay
                  ? dark
                    ? 'border-teal-500/40 bg-teal-950/30 text-slate-100'
                    : 'border-teal-200 bg-teal-50/70 text-slate-900'
                  : dark
                  ? 'border-emerald-500/50 bg-emerald-950/20 text-slate-100'
                  : 'border-emerald-300 bg-emerald-50/50 text-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        todayEntry.isRestDay
                          ? dark
                            ? 'bg-teal-500/20 text-teal-300'
                            : 'bg-teal-100 text-teal-800'
                          : dark
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {todayEntry.date === today ? 'Fokus Hari Ini' : formatDateId(todayEntry.date)} •{' '}
                      {todayEntry.isRestDay
                        ? live.todayIsShiftedToTomorrow
                          ? 'Digeser ke Besok'
                          : 'Auto Istirahat'
                        : todayEntry.plannerPhase === 'drill'
                        ? 'Fase Drill'
                        : todayEntry.plannerPhase === 'intensif'
                        ? 'Fase Intensif'
                        : 'Fase Materi'}
                    </span>
                    {!todayEntry.isRestDay && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          live.todayCompletionPct >= 100
                            ? dark
                              ? 'bg-emerald-500/25 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-800'
                            : dark
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-white text-slate-700 border border-slate-200'
                        }`}
                      >
                        {live.todayCompletionPct}% tuntas
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-sm font-black">{todayEntry.focusLabel}</h3>
                  {!todayEntry.isRestDay && (
                    <p className={`mt-0.5 text-[11px] leading-snug ${mutedText}`}>
                      {live.todayRemainingActiveMinutes === 0 ? (
                        <strong className={dark ? 'text-emerald-300' : 'text-emerald-700'}>
                          Semua target hari ini tuntas! ({live.todayQuestionsDone} soal +{' '}
                          {live.todayVideoSegmentsTotal} segmen video selesai)
                        </strong>
                      ) : realtimeEnabled ? (
                        <>
                          Sisa hari ini:{' '}
                          {live.todayRemainingVideoMinutes > 0
                            ? `Video ${formatDurationId(live.todayRemainingVideoMinutes)} • `
                            : ''}
                          {live.todayQuestionsRemaining}/{live.todayQuestionsTarget} soal (
                          {formatDurationId(live.todayRemainingQuizMinutes)})
                          {live.todayRemainingBreakMinutes > 0
                            ? ` • Rehat ${formatDurationId(live.todayRemainingBreakMinutes)}`
                            : ''}{' '}
                          • <strong className="tabular-nums">Selesai ±{live.estimatedFinishClock}</strong>
                        </>
                      ) : (
                        <>
                          Video {formatDurationId(todayEntry.videoMinutes)} • Latihan{' '}
                          {todayEntry.targetQuestions} soal ({formatDurationId(todayEntry.quizMinutes)})
                          {todayEntry.breakMinutes > 0
                            ? ` • Auto Istirahat ${formatDurationId(todayEntry.breakMinutes)}`
                            : ''}
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>

              {todayEntry.isRestDay ? (
                <div className="space-y-2.5">
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    {live.todayIsShiftedToTomorrow ? (
                      <>
                        Sisa target hari ini sudah <strong>digeser otomatis ke besok s.d. H-1</strong>{' '}
                        dan beban harian besok sudah direkalkulasi agar 18/18 stase tetap tuntas.
                      </>
                    ) : (
                      <>
                        Hari ini adalah <strong>Hari Istirahat Otomatis</strong> agar memori jangka panjang
                        mengkonsolidasi materi yang sudah dipelajari. Kalau tetap ingin ringan-ringan,
                        kamu bisa kerjakan 10 soal santai atau intip sesi berikutnya.
                      </>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onStartPlannerQuiz({
                          specialties: nextStudyEntry?.specialties || [],
                          count: 10,
                          quizStyle: plan.quizStyle,
                          title: 'Review Santai Hari Istirahat',
                          subtitle: `10 Soal • ${QUIZ_STYLE_META[plan.quizStyle].short}`,
                          minutesPerQuestion: plan.minutesPerQuestion,
                        })
                      }
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                        dark
                          ? 'border-teal-500/40 bg-teal-500/15 text-teal-200'
                          : 'border-teal-300 bg-white text-teal-900'
                      }`}
                    >
                      Review Ringan 10 Soal
                    </button>
                    {live.todayIsShiftedToTomorrow && onToggleShiftToday && (
                      <button
                        type="button"
                        onClick={() => onToggleShiftToday(false)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                          dark
                            ? 'border-slate-700 bg-slate-800 text-slate-200'
                            : 'border-slate-300 bg-white text-slate-800'
                        }`}
                      >
                        Batalkan Geser Hari Ini
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Video Segments Checklist for Today */}
                  {todayEntry.videoSegments.length > 0 && (
                    <div className="space-y-2">
                      <p className={`text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${mutedText}`}>
                        <Video className="h-3.5 w-3.5" aria-hidden="true" /> Video Materi Hari Ini (
                        {todayEntry.videoSegments.length - live.todayVideoSegmentsRemaining}/
                        {todayEntry.videoSegments.length} selesai)
                      </p>
                      {todayEntry.videoSegments.map((seg) => {
                        const checked = isSegmentWatched(seg, progress);
                        return (
                          <div
                            key={seg.segmentKey}
                            className={`rounded-xl border p-3 space-y-2 ${
                              checked
                                ? dark
                                  ? 'border-emerald-500/40 bg-emerald-500/10'
                                  : 'border-emerald-300 bg-emerald-50'
                                : dark
                                ? 'border-slate-800 bg-slate-900'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                                      seg.isUkdiFeb27
                                        ? dark
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-emerald-100 text-emerald-800'
                                        : dark
                                        ? 'bg-cyan-500/20 text-cyan-300'
                                        : 'bg-cyan-100 text-cyan-800'
                                    }`}
                                  >
                                    {seg.isUkdiFeb27
                                      ? 'UKDI Feb 27'
                                      : seg.isSupplement
                                      ? 'Pelengkap Muskulo'
                                      : seg.playlistTitle}
                                  </span>
                                  {seg.totalParts > 1 && (
                                    <span className={`text-[10px] font-bold ${mutedText}`}>
                                      Bag. {seg.partIndex}/{seg.totalParts}
                                    </span>
                                  )}
                                  <span className={`text-[10px] font-bold ${mutedText}`}>
                                    {seg.startTs}–{seg.endTs} ({formatDurationId(seg.effectiveMinutes)}
                                    {plan.videoSpeed > 1 ? ` @${plan.videoSpeed}×` : ''})
                                  </span>
                                </div>
                                <p className="mt-1 text-xs font-extrabold leading-snug">{seg.title}</p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={seg.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white"
                              >
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                Tonton Mulai {seg.startTs}
                              </a>
                              <button
                                type="button"
                                aria-pressed={checked}
                                onClick={() => onToggleVideoSegment(seg)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                                  checked
                                    ? 'border-emerald-500 bg-emerald-600 text-white'
                                    : dark
                                    ? 'border-slate-700 bg-slate-800 text-slate-200'
                                    : 'border-slate-300 bg-slate-50 text-slate-800'
                                }`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                {checked ? 'Sudah Ditonton' : 'Tandai Selesai'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {todayEntry.videoSegments.every((s) => isSegmentWatched(s, progress)) &&
                        plan.remainingVideoCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onRebalance();
                              setSaveToast(
                                'Mantap! Video hari ini disimpan tuntas & materi berikutnya ditarik masuk.'
                              );
                              window.setTimeout(() => setSaveToast(''), 4000);
                            }}
                            className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 px-3 text-[11px] font-extrabold ${
                              dark
                                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                                : 'border-cyan-300 bg-cyan-50 text-cyan-900'
                            }`}
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            Semua Video Hari Ini Tuntas — Tarik Materi Berikutnya
                          </button>
                        )}
                    </div>
                  )}

                  {/* Daily Auto-Break Timeline (Live from NOW in Real-Time Mode) */}
                  {(() => {
                    const activeTimeline = realtimeEnabled ? live.todayLiveTimeline : todayEntry.timeline;
                    const timelineDur = realtimeEnabled
                      ? live.todayRemainingTotalMinutes
                      : todayEntry.totalWithBreakMinutes;
                    return (
                      <details className={`rounded-xl border p-3 ${subtleBoxCls}`} open>
                        <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-xs font-extrabold">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                            <span className="truncate">
                              {realtimeEnabled ? 'Sisa Sesi' : 'Timeline Sesi'} (
                              {formatCompactDurationId(timelineDur)})
                            </span>
                          </span>
                          <span className={`shrink-0 text-[10px] font-semibold tabular-nums ${mutedText}`}>
                            {realtimeEnabled && activeTimeline.length > 0
                              ? `${live.nowClock} • ${activeTimeline.length} blok`
                              : `${activeTimeline.length} blok`}
                          </span>
                        </summary>
                        {activeTimeline.length === 0 ? (
                          <p className={`mt-2 text-[11px] font-semibold ${dark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                            ✓ Seluruh blok video dan soal hari ini sudah tuntas! Kamu bisa istirahat atau lanjut soal bonus di bawah.
                          </p>
                        ) : (
                          <ol className="mt-2.5 space-y-1.5">
                            {activeTimeline.map((blk) => (
                              <li
                                key={blk.id}
                                className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-[11px] ${
                                  blk.kind === 'break'
                                    ? dark
                                      ? 'bg-amber-500/10 text-amber-200 border border-amber-500/25'
                                      : 'bg-amber-50 text-amber-900 border border-amber-200'
                                    : blk.kind === 'video'
                                    ? dark
                                      ? 'bg-slate-900 border border-slate-800'
                                      : 'bg-white border border-slate-200'
                                    : dark
                                    ? 'bg-emerald-500/10 border border-emerald-500/25'
                                    : 'bg-emerald-50 border border-emerald-200'
                                }`}
                              >
                                <span className={`shrink-0 font-mono text-[10px] font-bold tabular-nums mt-0.5 ${mutedText}`}>
                                  {blk.startClock}–{blk.endClock}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold leading-snug flex items-start gap-1">
                                    {blk.kind === 'break' && (
                                      <Coffee className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                                    )}
                                    <span>{blk.title}</span>
                                  </p>
                                  {blk.subtitle && (
                                    <p className={`text-[10px] ${mutedText}`}>{blk.subtitle}</p>
                                  )}
                                </div>
                                <span className="shrink-0 text-[10px] font-extrabold tabular-nums">
                                  {blk.durationMinutes}m
                                </span>
                              </li>
                            ))}
                          </ol>
                        )}
                      </details>
                    );
                  })()}

                  {/* Primary Quiz Launch CTA for Today (Live Remaining Count) */}
                  {(() => {
                    const launchCount =
                      live.todayQuestionsRemaining > 0 ? live.todayQuestionsRemaining : 10;
                    const launchMins =
                      live.todayQuestionsRemaining > 0
                        ? live.todayRemainingQuizMinutes
                        : Math.round(10 * plan.minutesPerQuestion);
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          onStartPlannerQuiz({
                            specialties: todayEntry.specialties,
                            count: launchCount,
                            quizStyle: plan.quizStyle,
                            title: `Study Planner: ${todayEntry.focusLabel}`,
                            subtitle: `${launchCount} Soal (${plan.minutesPerQuestion} mnt/soal • ${QUIZ_STYLE_META[plan.quizStyle].short})`,
                            minutesPerQuestion: plan.minutesPerQuestion,
                            autoBreakEveryQuestions: autoBreakEveryQ,
                          })
                        }
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 px-4 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 active:scale-[0.99]"
                      >
                        <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                        {live.todayQuestionsRemaining === 0
                          ? `Target ${todayEntry.targetQuestions} Soal Tuntas ✓ — Bonus +10 Soal`
                          : live.todayQuestionsDone > 0
                          ? `Lanjut Sisa ${live.todayQuestionsRemaining} Soal (${formatDurationId(
                              launchMins
                            )} • ${QUIZ_STYLE_META[plan.quizStyle].short})`
                          : `Mulai Latihan ${todayEntry.targetQuestions} Soal (${formatDurationId(
                              todayEntry.quizMinutes
                            )} • ${QUIZ_STYLE_META[plan.quizStyle].short})`}
                      </button>
                    );
                  })()}
                </>
              )}
            </section>
          )}

          {/* Upcoming Agenda with Filter Chips */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={`text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> Agenda Study Planner
              </h3>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: '14d', label: '14 Hari' },
                    { id: 'all', label: `Semua (${plan.days.length})` },
                    { id: 'drill', label: `Fase Drill (${plan.drillDaysCount})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={agendaFilter === chip.id}
                    onClick={() => setAgendaFilter(chip.id)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                      agendaFilter === chip.id
                        ? 'bg-emerald-600 text-white'
                        : dark
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAgendaDays.length === 0 ? (
              <div className={`rounded-2xl border p-4 text-xs ${cardCls}`}>
                <p className="font-bold">Belum ada hari khusus Fase Drill pada kalender ini.</p>
                <p className={`mt-1 ${mutedText}`}>
                  Waktu ujian cukup dekat sehingga seluruh hari dialokasikan untuk menuntaskan 18
                  stase, namun kamu tetap bisa membuka tab <strong>Latihan Terus</strong> kapan saja.
                </p>
              </div>
            ) : (
              filteredAgendaDays.map((day) => {
                const isToday = day.date === today;
                const log = progress.dailyLogs[day.date];
                const quizDone = !day.isRestDay && Boolean(log && log.answered >= day.targetQuestions);
                const vidsDoneCount = day.videoSegments.filter((s) => isSegmentWatched(s, progress)).length;

                if (day.isRestDay) {
                  return (
                    <div
                      key={day.date}
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 ${
                        dark
                          ? 'border-teal-800/50 bg-teal-950/20 text-teal-200'
                          : 'border-teal-200 bg-teal-50/60 text-teal-900'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <Coffee className="h-4 w-4 shrink-0 text-teal-500" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold">
                            {isToday ? 'HARI INI • ' : ''}
                            {formatDateId(day.date)} — Hari Istirahat Otomatis
                          </p>
                          <p className={`text-[10px] ${mutedText}`}>
                            Recovery &amp; konsolidasi memori (tanpa target materi baru)
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          dark ? 'bg-teal-500/20 text-teal-300' : 'bg-teal-100 text-teal-800'
                        }`}
                      >
                        Rest
                      </span>
                    </div>
                  );
                }

                return (
                  <details
                    key={day.date}
                    className={`rounded-2xl border p-3.5 ${
                      isToday
                        ? dark
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-emerald-300 bg-emerald-50/80'
                        : cardCls
                    }`}
                  >
                    <summary className="cursor-pointer list-none flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold">
                            {isToday ? 'HARI INI' : formatDateId(day.date)}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              day.plannerPhase === 'materi'
                                ? dark
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-emerald-100 text-emerald-800'
                                : day.plannerPhase === 'intensif'
                                ? dark
                                  ? 'bg-cyan-500/20 text-cyan-300'
                                  : 'bg-cyan-100 text-cyan-800'
                                : dark
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {day.plannerPhase === 'materi'
                              ? 'Materi'
                              : day.plannerPhase === 'intensif'
                              ? 'Intensif'
                              : day.isTaperingDay
                              ? 'Tapering'
                              : 'Drill'}
                          </span>
                          {quizDone && (
                            <span
                              className={`text-[10px] font-bold ${
                                dark ? 'text-emerald-400' : 'text-emerald-700'
                              }`}
                            >
                              ✓ Soal Tuntas
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs font-bold truncate">{day.focusLabel}</p>
                        <p className={`text-[11px] ${mutedText}`}>
                          {day.videoSegments.length > 0
                            ? `${day.videoSegments.length} video (${formatDurationId(day.videoMinutes)}, ${vidsDoneCount}/${day.videoSegments.length} selesai) • `
                            : ''}
                          {day.targetQuestions} soal ({formatDurationId(day.quizMinutes)})
                          {day.breakMinutes > 0 ? ` • +${day.breakMinutes}m rehat` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold ${
                          dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        Detail ▾
                      </span>
                    </summary>

                    <div className="mt-3 space-y-2.5 border-t pt-3 border-slate-700/30">
                      {day.videoSegments.map((seg) => {
                        const checked = isSegmentWatched(seg, progress);
                        return (
                          <div
                            key={seg.segmentKey}
                            className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${subtleBoxCls}`}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-bold truncate">
                                {seg.title}
                                {seg.totalParts > 1 ? ` (Bag. ${seg.partIndex}/${seg.totalParts})` : ''}
                              </p>
                              <p className={`text-[10px] ${mutedText}`}>
                                {seg.isUkdiFeb27 ? 'UKDI Feb 27' : 'Pelengkap Mediko'} •{' '}
                                {seg.startTs}–{seg.endTs} ({formatDurationId(seg.effectiveMinutes)})
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={seg.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Tonton ${seg.title} mulai ${seg.startTs}`}
                                className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-extrabold text-white"
                              >
                                YouTube
                              </a>
                              <button
                                type="button"
                                aria-pressed={checked}
                                onClick={() => onToggleVideoSegment(seg)}
                                className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                                  checked
                                    ? 'border-emerald-500 bg-emerald-600 text-white'
                                    : dark
                                    ? 'border-slate-700 bg-slate-800 text-slate-300'
                                    : 'border-slate-300 bg-white text-slate-700'
                                }`}
                              >
                                {checked ? '✓' : 'Selesai'}
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] ${mutedText}`}>
                          Total sesi: <strong>{formatDurationId(day.totalWithBreakMinutes)}</strong>{' '}
                          ({day.breakMinutes > 0 ? `termasuk ${day.breakMinutes}m istirahat` : 'tanpa jeda'})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onStartPlannerQuiz({
                              specialties: day.specialties,
                              count: day.targetQuestions,
                              quizStyle: plan.quizStyle,
                              title: `Latihan ${formatDateId(day.date)}`,
                              subtitle: `${day.targetQuestions} Soal (${plan.minutesPerQuestion} mnt/soal • ${QUIZ_STYLE_META[plan.quizStyle].short})`,
                              minutesPerQuestion: plan.minutesPerQuestion,
                              autoBreakEveryQuestions: autoBreakEveryQ,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white"
                        >
                          <Play className="h-3 w-3" fill="currentColor" aria-hidden="true" />
                          Kerjakan {day.targetQuestions} Soal
                        </button>
                      </div>
                    </div>
                  </details>
                );
              })
            )}
          </section>

          {/* Alarm / Google Calendar Export */}
          <section className={`rounded-2xl border p-4 space-y-2.5 ${cardCls}`}>
            <p className={`text-xs font-extrabold ${mutedText}`}>Pengingat &amp; Sinkron Kalender</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleEnableNotifications}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                  dark
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                <Bell className="h-4 w-4" aria-hidden="true" /> Notifikasi HP
              </button>
              <button
                type="button"
                onClick={handleDownloadICS}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow"
              >
                <Download className="h-4 w-4" aria-hidden="true" /> Export Kalender (.ics)
              </button>
            </div>
            {notifStatus && (
              <p role="status" className={`text-[11px] font-medium ${dark ? 'text-amber-300' : 'text-amber-800'}`}>
                {notifStatus}
              </p>
            )}
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CAKUPAN 18 STASE (100% COVERAGE TRACKER)                    */}
      {/* ================================================================= */}
      {subTab === 'cakupan' && (
        <div
          id="planner-panel-cakupan"
          role="tabpanel"
          aria-labelledby="planner-tab-cakupan"
          className="space-y-3"
        >
          <section className={`rounded-2xl border p-4 space-y-2.5 ${cardCls}`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black">
                  Jaminan Cakupan 18/18 Stase UKMPPD
                </h3>
                <p className={`text-xs ${mutedText}`}>
                  {plan.totalVideoCount} video ({formatDurationId(plan.totalVideoRawMinutes)} asli
                  {plan.videoSpeed > 1
                    ? ` → ${formatDurationId(plan.totalVideoEffectiveMinutes)} di ${plan.videoSpeed}×`
                    : ''}
                  ) tuntas pada <strong>{formatDateId(plan.coverageCompleteDate, true)}</strong>
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-black ${
                  dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {videoProgressPct}%
              </span>
            </div>
            <div className={`h-2.5 overflow-hidden rounded-full ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${videoProgressPct}%` }}
              />
            </div>
            <p className={`text-[11px] ${mutedText}`}>
              Mengutamakan seluruh 30 video <strong>UKDI Corner Februari Sore 2027</strong> (termasuk
              24 MS Bedah 2 untuk Ortopedi/Fraktur) + 1 video pelengkap{' '}
              <strong>Mediko Nov 2026 Muskuloskeletal</strong> agar tidak ada satu pun stase yang
              terlewat.
            </p>
          </section>

          {plan.coverageBySpecialty.map((cov) => {
            const pct =
              cov.totalVideoMinutes > 0
                ? Math.min(100, Math.round((cov.watchedVideoMinutes / cov.totalVideoMinutes) * 100))
                : cov.isCompleted
                ? 100
                : 0;
            const doneAll = cov.isCompleted;
            return (
              <details
                key={cov.specialtyId}
                className={`rounded-2xl border p-3.5 ${cardCls}`}
              >
                <summary className="cursor-pointer list-none flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cov.color }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-extrabold">{cov.name}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          cov.primarySourceLabel.includes('UKDI Feb 27')
                            ? dark
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-800'
                            : dark
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-cyan-100 text-cyan-800'
                        }`}
                      >
                        {cov.primarySourceLabel}
                      </span>
                      {doneAll && (
                        <span className={`text-[10px] font-bold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                          ✓ Tuntas
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 text-[11px] ${mutedText}`}>
                      {doneAll
                        ? 'Video stase tuntas'
                        : cov.firstDate
                        ? `Jadwal: ${formatDateId(cov.firstDate)}${
                            cov.lastDate && cov.lastDate !== cov.firstDate
                              ? ` – ${formatDateId(cov.lastDate)}`
                              : ''
                          }`
                        : 'Dijadwalkan'}{' '}
                      • {cov.totalVideos} video ({formatDurationId(cov.effectiveVideoMinutes)}) •{' '}
                      {cov.answeredQuestions}/{cov.totalAvailableQuestions} soal
                    </p>
                  </div>
                  <span className={`shrink-0 text-xs font-black ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    {pct}%
                  </span>
                </summary>

                <div className="mt-3 space-y-2 border-t pt-3 border-slate-700/30">
                  {cov.videos.map((v) => {
                    const vPct =
                      v.durationSec > 0
                        ? Math.min(100, Math.round((v.watchedSec / v.durationSec) * 100))
                        : 0;
                    const vDone = v.watchedSec >= v.durationSec - 120;
                    return (
                      <div
                        key={v.videoId}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${subtleBoxCls}`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold truncate">{v.title}</p>
                          <p className={`text-[10px] ${mutedText}`}>
                            Durasi {v.durationText} • {vPct}% selesai
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={v.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-extrabold text-white"
                          >
                            Buka
                          </a>
                          <button
                            type="button"
                            aria-pressed={vDone}
                            onClick={() => onToggleFullVideo(v.videoId, v.durationSec)}
                            className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                              vDone
                                ? 'border-emerald-500 bg-emerald-600 text-white'
                                : dark
                                ? 'border-slate-700 bg-slate-800 text-slate-200'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {vDone ? '✓ Selesai' : 'Tandai'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onStartPlannerQuiz({
                          specialties: [cov.specialtyId],
                          count: 20,
                          quizStyle: plan.quizStyle,
                          title: `Latihan Stase ${cov.shortName}`,
                          subtitle: `20 Soal (${plan.minutesPerQuestion} mnt/soal • ${QUIZ_STYLE_META[plan.quizStyle].short})`,
                          minutesPerQuestion: plan.minutesPerQuestion,
                          autoBreakEveryQuestions: autoBreakEveryQ,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white"
                    >
                      <Play className="h-3 w-3" fill="currentColor" aria-hidden="true" />
                      Latih 20 Soal {cov.shortName}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenLibrary}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold ${
                        dark
                          ? 'border-slate-700 bg-slate-800 text-slate-200'
                          : 'border-slate-300 bg-slate-50 text-slate-800'
                      }`}
                    >
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                      Baca Ensiklopedia
                    </button>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: LATIHAN TERUS-MENERUS SEBANYAK-BANYAKNYA (ENDLESS DRILL)    */}
      {/* ================================================================= */}
      {subTab === 'drill' && (
        <div
          id="planner-panel-drill"
          role="tabpanel"
          aria-labelledby="planner-tab-drill"
          className="space-y-4"
        >
          {/* Unlock / Coverage Status Hero */}
          <section
            className={`rounded-2xl border p-4 space-y-2.5 ${
              plan.allMaterialsCoveredByProgress
                ? dark
                  ? 'border-emerald-500/60 bg-gradient-to-br from-emerald-950/80 via-teal-950/60 to-slate-900 text-slate-100'
                  : 'border-emerald-300 bg-gradient-to-br from-emerald-50 via-teal-50 to-white text-slate-900'
                : cardCls
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                  plan.allMaterialsCoveredByProgress
                    ? 'bg-emerald-600 text-white'
                    : dark
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {plan.allMaterialsCoveredByProgress ? (
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <InfinityIcon className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-black">
                  {plan.allMaterialsCoveredByProgress
                    ? 'Semua Materi Tercover! Mode Latihan Tanpa Batas Aktif'
                    : 'Tab Latihan Terus-Menerus Sebanyak-Banyaknya'}
                </h3>
                <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
                  {plan.allMaterialsCoveredByProgress
                    ? 'Target 18/18 stase sudah tuntas! Kerjakan ronde demi ronde soal baru secara beruntun tanpa batas hingga hari ujian.'
                    : `Fase drill penuh terjadwal otomatis setelah seluruh materi selesai (${
                        plan.drillPhaseStartDate
                          ? formatDateId(plan.drillPhaseStartDate, true)
                          : formatDateId(plan.coverageCompleteDate, true)
                      }, progres video saat ini ${videoProgressPct}%). Kamu tetap bisa mulai maraton latihan kapan saja di bawah ini.`}
                </p>
              </div>
            </div>

            {/* Bank Soal Exhaustion Tracker */}
            <div className={`grid grid-cols-3 gap-2 rounded-xl border p-2.5 text-center ${subtleBoxCls}`}>
              <div>
                <p className="text-sm font-black text-emerald-500">
                  {totalUniqueAnswered.toLocaleString()}
                </p>
                <p className={`text-[10px] ${mutedText}`}>Sudah Dikerjakan</p>
              </div>
              <div>
                <p className="text-sm font-black text-cyan-500">
                  {remainingUnseenBank.toLocaleString()}
                </p>
                <p className={`text-[10px] ${mutedText}`}>Soal Baru Tersisa</p>
              </div>
              <div>
                <p className="text-sm font-black text-amber-500">~{maxDailyDrillQuestions}</p>
                <p className={`text-[10px] ${mutedText}`}>Kapasitas/Hari</p>
              </div>
            </div>

            <p className={`text-[11px] leading-relaxed ${mutedText}`}>
              Perhitungan kapasitas:{' '}
              <strong>{formatDurationId(plan.effectiveDailyStudyMinutes)}</strong> belajar aktif ÷{' '}
              <strong>{plan.minutesPerQuestion} mnt/soal</strong> ={' '}
              <strong>~{maxDailyDrillQuestions} soal/hari</strong> ({QUIZ_STYLE_META[drillStyle].short}
              {cfg.autoBreakEnabled !== false
                ? ` + pengingat istirahat tiap ~${autoBreakEveryQ || 25} soal`
                : ''}
              ).
            </p>
          </section>

          {/* Continuous Marathon Configurator */}
          <section className={`rounded-2xl border p-4 space-y-4 ${cardCls}`}>
            <h3 className="text-sm font-black flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-orange-500" aria-hidden="true" />
              Konfigurasi Maraton Soal Tanpa Batas
            </h3>

            {/* Strategy Radio Fieldset */}
            <fieldset className="space-y-1.5">
              <legend className={`text-xs font-extrabold ${mutedText}`}>
                Pilih Strategi Soal
              </legend>
              {(
                [
                  {
                    id: 'unseen_all',
                    label: 'Soal Baru Dulu (Semua 18 Stase)',
                    desc: 'Prioritaskan soal yang belum pernah dikerjakan agar bank soal terkuras maksimal.',
                  },
                  {
                    id: 'smart_mix',
                    label: 'Smart Mix Proporsional Blueprint UKMPPD',
                    desc: 'Campuran bobot 18 stase + prioritas stase lemah & jatuh tempo SRS.',
                  },
                  {
                    id: 'wrong_and_srs',
                    label: `Serang Soal Salah & SRS (${wrongCount + dueSrsCount} antrean)`,
                    desc: 'Kuras habis soal yang pernah salah dan wajib ulang SRS sampai mantap.',
                  },
                  {
                    id: 'custom_specs',
                    label: 'Pilih Stase Tertentu',
                    desc: 'Latihan beruntun khusus 1 atau beberapa stase pilihanmu.',
                  },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  htmlFor={`drill-strategy-${opt.id}`}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                    drillStrategy === opt.id
                      ? dark
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-emerald-500 bg-emerald-50'
                      : subtleBoxCls
                  }`}
                >
                  <input
                    id={`drill-strategy-${opt.id}`}
                    type="radio"
                    name="drillStrategy"
                    value={opt.id}
                    checked={drillStrategy === opt.id}
                    onChange={() => setDrillStrategy(opt.id)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-extrabold">{opt.label}</span>
                    <span className={`block text-[10px] ${mutedText}`}>{opt.desc}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            {/* Specialty multi-select when custom_specs selected */}
            {drillStrategy === 'custom_specs' && (
              <div className="space-y-1.5">
                <p className={`text-[11px] font-bold ${mutedText}`}>
                  Pilih Stase ({drillSpecs.length || 'Semua 18'} dipilih):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {manifest.specialties.map((sp) => {
                    const active = drillSpecs.includes(sp.id);
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDrillSpec(sp.id)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                          active
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : dark
                            ? 'border-slate-700 bg-slate-800 text-slate-300'
                            : 'border-slate-300 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {sp.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Batch size per round with live estimated duration */}
            <div className="space-y-1.5">
              <p className={`text-xs font-extrabold ${mutedText}`}>
                Jumlah Soal per Ronde (otomatis bisa lanjut ronde berikutnya)
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {[20, 50, 100, 150].map((n) => {
                  const active = drillBatchSize === n;
                  const estMin = Math.round(n * plan.minutesPerQuestion);
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDrillBatchSize(n)}
                      className={`rounded-xl border py-2 px-1 text-center transition-colors ${
                        active
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : dark
                          ? 'border-slate-700 bg-slate-800 text-slate-200'
                          : 'border-slate-300 bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span className="block text-xs font-black">{n} soal</span>
                      <span
                        className={`block text-[10px] ${
                          active ? 'text-emerald-100' : mutedText
                        }`}
                      >
                        ~{formatDurationId(estMin)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quiz style quick toggle */}
            <fieldset className="space-y-1.5">
              <legend className={`text-xs font-extrabold ${mutedText}`}>
                Mode Baca &amp; Pembahasan
              </legend>
              <div className="grid grid-cols-3 gap-1.5">
                {(['instant_review', 'active_recall', 'cbt_timed'] as PlannerQuizStyle[]).map(
                  (st) => (
                    <label
                      key={st}
                      htmlFor={`drill-style-${st}`}
                      className={`flex flex-col items-center justify-center rounded-xl border p-2 text-center cursor-pointer ${
                        drillStyle === st
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : dark
                          ? 'border-slate-700 bg-slate-800 text-slate-200'
                          : 'border-slate-300 bg-slate-50 text-slate-800'
                      }`}
                    >
                      <input
                        id={`drill-style-${st}`}
                        type="radio"
                        name="drillStyle"
                        value={st}
                        checked={drillStyle === st}
                        onChange={() => setDrillStyle(st)}
                        className="sr-only"
                      />
                      <span className="text-[11px] font-extrabold leading-tight">
                        {QUIZ_STYLE_META[st].short}
                      </span>
                    </label>
                  )
                )}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={() =>
                onStartEndlessDrill({
                  strategy: drillStrategy,
                  batchSize: drillBatchSize,
                  quizStyle: drillStyle,
                  specialties:
                    drillStrategy === 'custom_specs' && drillSpecs.length > 0
                      ? drillSpecs
                      : undefined,
                  minutesPerQuestion: plan.minutesPerQuestion,
                  autoBreakEveryQuestions: autoBreakEveryQ,
                  round: 1,
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 px-4 text-sm font-black text-white shadow-lg shadow-emerald-600/25 active:scale-[0.99]"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              Mulai Maraton Tanpa Batas ({drillBatchSize} Soal/Ronde)
            </button>
          </section>

          {/* 1-Tap Drill Presets */}
          <section className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                onStartEndlessDrill({
                  strategy: 'unseen_all',
                  batchSize: 25,
                  quizStyle: 'instant_review',
                  minutesPerQuestion: plan.minutesPerQuestion,
                  autoBreakEveryQuestions: autoBreakEveryQ,
                  round: 1,
                })
              }
              className={`rounded-2xl border p-3 text-left transition active:scale-[0.99] ${cardCls}`}
            >
              <p className="text-xs font-extrabold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Sprint 25 Soal Baru
              </p>
              <p className={`mt-1 text-[10px] ${mutedText}`}>
                ~{formatDurationId(Math.round(25 * plan.minutesPerQuestion))} • Langsung pembahasan
              </p>
            </button>

            <button
              type="button"
              onClick={() => onStartCbtMock(150)}
              className={`rounded-2xl border p-3 text-left transition active:scale-[0.99] ${cardCls}`}
            >
              <p className="text-xs font-extrabold flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                Simulasi CBT 150 Soal
              </p>
              <p className={`mt-1 text-[10px] ${mutedText}`}>
                Proporsional blueprint 18 stase • 150 menit
              </p>
            </button>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: SETUP & EDIT PLANNER (SEMANTIC ACCESSIBLE FORM)             */}
      {/* ================================================================= */}
      {subTab === 'setup' && (
        <div
          id="planner-panel-setup"
          role="tabpanel"
          aria-labelledby="planner-tab-setup"
        >
          <form
            onSubmit={handleSaveSetup}
            aria-labelledby="planner-setup-heading"
            noValidate
            className="space-y-4"
          >
            {/* Section 1: Exam Date & Start Time */}
            <fieldset className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
              <legend id="planner-setup-heading" className="px-1 text-sm font-black">
                1. Target Tanggal Ujian &amp; Jam Mulai
              </legend>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sp-exam-date" className={`block text-xs font-bold ${mutedText}`}>
                    Tanggal Ujian <span aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={examDateInputRef}
                    id="sp-exam-date"
                    name="examDate"
                    type="date"
                    required
                    min={addDaysISO(today, 1)}
                    value={draft.examDate}
                    aria-invalid={Boolean(dateTouched && dateError)}
                    aria-describedby={dateTouched && dateError ? 'sp-exam-date-err' : 'sp-exam-date-hint'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({ ...prev, examDate: val }));
                      if (dateError) setDateError(validateExamDate(val));
                    }}
                    onBlur={(e) => {
                      setDateTouched(true);
                      setDateError(validateExamDate(e.target.value));
                    }}
                    className={`mt-1 w-full rounded-xl border px-3 py-2.5 text-sm font-bold ${inputCls}`}
                  />
                  {dateTouched && dateError ? (
                    <p
                      id="sp-exam-date-err"
                      role="alert"
                      className="mt-1 text-[11px] font-bold text-rose-500"
                    >
                      {dateError}
                    </p>
                  ) : (
                    <p id="sp-exam-date-hint" className={`mt-1 text-[10px] ${mutedText}`}>
                      H-{Math.max(0, daysBetweenISO(today, draft.examDate))} dari hari ini
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="sp-start-time" className={`block text-xs font-bold ${mutedText}`}>
                    Jam Mulai / Pengingat
                  </label>
                  <input
                    id="sp-start-time"
                    name="reminderTime"
                    type="time"
                    value={draft.reminderTime}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, reminderTime: e.target.value }))
                    }
                    className={`mt-1 w-full rounded-xl border px-3 py-2.5 text-sm font-bold ${inputCls}`}
                  />
                  <p className={`mt-1 text-[10px] ${mutedText}`}>
                    Dipakai untuk timeline jam harian &amp; .ics
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {examPresets.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, examDate: p.date }));
                      setDateError('');
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      draft.examDate === p.date
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : dark
                        ? 'border-slate-700 bg-slate-800 text-slate-300'
                        : 'border-slate-300 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Section 2: Study Hours Mode (Auto vs Manual) */}
            <fieldset className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
              <legend className="px-1 text-sm font-black">
                2. Durasi Belajar Harian (Auto atau Manual)
              </legend>

              <div className="space-y-2">
                <label
                  htmlFor="sp-mode-auto"
                  className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer ${
                    (draft.studyHoursMode || 'auto') === 'auto'
                      ? dark
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-emerald-500 bg-emerald-50'
                      : subtleBoxCls
                  }`}
                >
                  <input
                    id="sp-mode-auto"
                    type="radio"
                    name="studyHoursMode"
                    value="auto"
                    checked={(draft.studyHoursMode || 'auto') === 'auto'}
                    onChange={() =>
                      setDraft((prev) => ({ ...prev, studyHoursMode: 'auto' }))
                    }
                    className="mt-0.5 accent-emerald-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-extrabold">
                      Auto — Hitung Otomatis oleh Algoritma (Disarankan)
                    </span>
                    <span className={`block text-[11px] ${mutedText}`}>
                      Menyesuaikan tanggal ujian agar 18/18 stase &amp; video tuntas tepat waktu
                      plus menyisakan fase Latihan Tanpa Batas (rekomendasi saat ini:{' '}
                      <strong>
                        {formatDurationId(draftPreviewPlan.autoRecommendedStudyMinutes)}/hari
                      </strong>
                      ).
                    </span>
                  </span>
                </label>

                <label
                  htmlFor="sp-mode-manual"
                  className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer ${
                    draft.studyHoursMode === 'manual'
                      ? dark
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-emerald-500 bg-emerald-50'
                      : subtleBoxCls
                  }`}
                >
                  <input
                    id="sp-mode-manual"
                    type="radio"
                    name="studyHoursMode"
                    value="manual"
                    checked={draft.studyHoursMode === 'manual'}
                    onChange={() =>
                      setDraft((prev) => ({ ...prev, studyHoursMode: 'manual' }))
                    }
                    className="mt-0.5 accent-emerald-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-extrabold">
                      Atur Sendiri Berapa Jam / Hari
                    </span>
                    <span className={`block text-[11px] ${mutedText}`}>
                      Tentukan target jam belajar aktif harianmu (30 menit – 12 jam/hari).
                    </span>
                  </span>
                </label>
              </div>

              {draft.studyHoursMode === 'manual' && (
                <div className={`rounded-xl border p-3 space-y-2.5 ${subtleBoxCls}`}>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="sp-manual-minutes" className={`font-bold ${mutedText}`}>
                      Jam Belajar Aktif per Hari
                    </label>
                    <span className={`font-black ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      {formatDurationId(draft.dailyMinutes)}
                    </span>
                  </div>
                  <input
                    id="sp-manual-minutes"
                    name="dailyMinutes"
                    type="range"
                    min={30}
                    max={720}
                    step={15}
                    value={Math.max(30, Math.min(720, draft.dailyMinutes))}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, dailyMinutes: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-500"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {MANUAL_HOUR_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, dailyMinutes: m }))}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                          draft.dailyMinutes === m
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : dark
                            ? 'border-slate-700 bg-slate-800 text-slate-300'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {m / 60} jam
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </fieldset>

            {/* Section 3: Video Materi Priority & Speed */}
            <fieldset className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
              <legend className="px-1 text-sm font-black">
                3. Video Materi &amp; Prioritas UKDI Feb 2027
              </legend>

              <label
                htmlFor="sp-ukdi-feb27"
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer ${subtleBoxCls}`}
              >
                <input
                  id="sp-ukdi-feb27"
                  name="prioritizeUkdiFeb27"
                  type="checkbox"
                  checked={draft.prioritizeUkdiFeb27 !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, prioritizeUkdiFeb27: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold">
                    Utamakan Playlist UKDI Corner Februari Sore 2027
                  </span>
                  <span className={`block text-[10px] ${mutedText}`}>
                    Menggunakan 26 video stase UKDI Feb 27 + 1 pelengkap Mediko Muskuloskeletal agar
                    seluruh 18/18 stase tercover lengkap dengan perhitungan durasi asli.
                  </span>
                </span>
              </label>

              <label
                htmlFor="sp-include-intensif"
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer ${subtleBoxCls}`}
              >
                <input
                  id="sp-include-intensif"
                  name="includeFaseIntensifVideos"
                  type="checkbox"
                  checked={draft.includeFaseIntensifVideos !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      includeFaseIntensifVideos: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold">
                    Sertakan 4 Video Fase Intensif 1–4 (UKDI Feb 27)
                  </span>
                  <span className={`block text-[10px] ${mutedText}`}>
                    Review menyeluruh seluruh 18 stase sebelum masuk fase Latihan Tanpa Batas.
                  </span>
                </span>
              </label>

              <div className="space-y-1.5">
                <p className={`text-xs font-bold ${mutedText}`}>
                  Kecepatan Nonton Video (mempengaruhi perhitungan durasi):
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {VIDEO_SPEEDS.map((spd) => {
                    const active = (draft.videoSpeed || 1) === spd;
                    return (
                      <button
                        key={spd}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraft((prev) => ({ ...prev, videoSpeed: spd }))}
                        className={`rounded-xl border py-2 text-xs font-extrabold ${
                          active
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : dark
                            ? 'border-slate-700 bg-slate-800 text-slate-300'
                            : 'border-slate-300 bg-slate-50 text-slate-800'
                        }`}
                      >
                        {spd}×
                      </button>
                    );
                  })}
                </div>
              </div>
            </fieldset>

            {/* Section 4: Practice Question Pace & Review Mode */}
            <fieldset className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
              <legend className="px-1 text-sm font-black">
                4. Latihan Soal (Pace Menit/Soal &amp; Pembahasan)
              </legend>

              <div className={`rounded-xl border p-3 space-y-2 ${subtleBoxCls}`}>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="sp-mpq" className={`font-bold ${mutedText}`}>
                    Estimasi Waktu per Soal (Baca + Jawab + Pembahasan)
                  </label>
                  <span className={`font-black ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    {draft.minutesPerQuestion ?? 2} mnt/soal
                  </span>
                </div>
                <input
                  id="sp-mpq"
                  name="minutesPerQuestion"
                  type="range"
                  min={1}
                  max={5}
                  step={0.5}
                  value={draft.minutesPerQuestion ?? 2}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      minutesPerQuestion: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-emerald-500"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[1, 1.5, 2, 2.5, 3].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, minutesPerQuestion: v }))}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                        (draft.minutesPerQuestion ?? 2) === v
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : dark
                          ? 'border-slate-700 bg-slate-800 text-slate-300'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {v} mnt
                    </button>
                  ))}
                </div>
                <p className={`text-[10px] ${mutedText}`}>
                  Contoh: dalam 60 menit latihan soal, kamu bisa menyelesaikan{' '}
                  <strong>{Math.floor(60 / (draft.minutesPerQuestion ?? 2))} soal</strong>. Bisa
                  diubah lagi kapan saja!
                </p>
              </div>

              <div className="space-y-1.5">
                <p className={`text-xs font-bold ${mutedText}`}>Mode Pengerjaan Soal:</p>
                {(['instant_review', 'active_recall', 'cbt_timed'] as PlannerQuizStyle[]).map(
                  (st) => (
                    <label
                      key={st}
                      htmlFor={`sp-qstyle-${st}`}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer ${
                        (draft.quizStyle || 'instant_review') === st
                          ? dark
                            ? 'border-emerald-500 bg-emerald-500/15'
                            : 'border-emerald-500 bg-emerald-50'
                          : subtleBoxCls
                      }`}
                    >
                      <input
                        id={`sp-qstyle-${st}`}
                        type="radio"
                        name="quizStyle"
                        value={st}
                        checked={(draft.quizStyle || 'instant_review') === st}
                        onChange={() => setDraft((prev) => ({ ...prev, quizStyle: st }))}
                        className="mt-0.5 accent-emerald-500"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-extrabold">
                          {QUIZ_STYLE_META[st].label}
                        </span>
                        <span className={`block text-[10px] ${mutedText}`}>
                          {QUIZ_STYLE_META[st].desc}
                        </span>
                      </span>
                    </label>
                  )
                )}
              </div>
            </fieldset>

            {/* Section 5: Auto Istirahat & Hari Aktif */}
            <fieldset className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
              <legend className="px-1 text-sm font-black">
                5. Auto Istirahat &amp; Hari Aktif Belajar
              </legend>

              <label
                htmlFor="sp-auto-break"
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer ${subtleBoxCls}`}
              >
                <input
                  id="sp-auto-break"
                  name="autoBreakEnabled"
                  type="checkbox"
                  checked={draft.autoBreakEnabled !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, autoBreakEnabled: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold">
                    Aktifkan Auto Istirahat Dalam Sesi Belajar
                  </span>
                  <span className={`block text-[10px] ${mutedText}`}>
                    Menyelipkan jeda otomatis antar blok video/soal + istirahat panjang tiap 3 blok
                    untuk mencegah kelelahan kognitif.
                  </span>
                </span>
              </label>

              {draft.autoBreakEnabled !== false && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="sp-break-interval"
                      className={`block text-[11px] font-bold ${mutedText}`}
                    >
                      Istirahat Tiap (menit)
                    </label>
                    <select
                      id="sp-break-interval"
                      name="breakIntervalMinutes"
                      value={draft.breakIntervalMinutes ?? 50}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          breakIntervalMinutes: Number(e.target.value),
                        }))
                      }
                      className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs font-bold ${inputCls}`}
                    >
                      <option value={30}>30 menit (Pomodoro)</option>
                      <option value={45}>45 menit</option>
                      <option value={50}>50 menit (Ideal)</option>
                      <option value={60}>60 menit</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="sp-break-dur"
                      className={`block text-[11px] font-bold ${mutedText}`}
                    >
                      Durasi Jeda (menit)
                    </label>
                    <select
                      id="sp-break-dur"
                      name="breakDurationMinutes"
                      value={draft.breakDurationMinutes ?? 10}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          breakDurationMinutes: Number(e.target.value),
                        }))
                      }
                      className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs font-bold ${inputCls}`}
                    >
                      <option value={5}>5 mnt (panjang 10m)</option>
                      <option value={10}>10 mnt (panjang 20m)</option>
                      <option value={15}>15 mnt (panjang 30m)</option>
                    </select>
                  </div>
                </div>
              )}

              <label
                htmlFor="sp-auto-rest-day"
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer ${subtleBoxCls}`}
              >
                <input
                  id="sp-auto-rest-day"
                  name="autoRestDayEnabled"
                  type="checkbox"
                  checked={draft.autoRestDayEnabled !== false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setDraft((prev) => {
                      const restDow = prev.restDayOfWeek ?? 0;
                      const nextActive = checked
                        ? prev.activeDays.filter((d) => d !== restDow)
                        : Array.from(new Set([...prev.activeDays, restDow])).sort((a, b) => a - b);
                      return {
                        ...prev,
                        autoRestDayEnabled: checked,
                        activeDays: nextActive.length ? nextActive : [1, 2, 3, 4, 5, 6],
                      };
                    });
                  }}
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold">
                    Auto Hari Istirahat Mingguan (Recovery Day)
                  </span>
                  <span className={`block text-[10px] ${mutedText}`}>
                    1 hari/minggu tanpa materi baru untuk konsolidasi memori &amp; cegah burnout.
                  </span>
                </span>
              </label>

              <div>
                <p className={`mb-1.5 text-[11px] font-bold ${mutedText}`}>
                  Hari Aktif Belajar (hari non-aktif otomatis menjadi Hari Istirahat):
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAY_LABELS.map((lbl, dow) => {
                    const active = draft.activeDays.includes(dow);
                    return (
                      <button
                        key={dow}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDraftDay(dow)}
                        className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : dark
                            ? 'bg-slate-800/80 text-slate-400 hover:bg-slate-800'
                            : 'border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            </fieldset>

            {/* Section 6: Real-Time Remaining Time Options */}
            <fieldset className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
              <legend className="px-1 text-sm font-black">
                6. Opsi Update Real-Time &amp; Batas Jam Malam
              </legend>

              <label
                htmlFor="sp-realtime-auto"
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer ${subtleBoxCls}`}
              >
                <input
                  id="sp-realtime-auto"
                  name="realtimeAutoUpdate"
                  type="checkbox"
                  role="switch"
                  {...({ switch: '' } as Record<string, string>)}
                  checked={draft.realtimeAutoUpdate !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, realtimeAutoUpdate: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-500 cursor-pointer"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold">
                    Aktifkan Kalkulasi Sisa Waktu Real-Time (Otomatis)
                  </span>
                  <span className={`block text-[10px] ${mutedText}`}>
                    Countdown ujian, sisa waktu hari ini, estimasi jam selesai (mulai dari jam
                    sekarang), &amp; sisa jadwal besok s.d. H-1 diperbarui otomatis setiap saat.
                  </span>
                </span>
              </label>

              {draft.realtimeAutoUpdate !== false && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <p className={`text-[11px] font-bold ${mutedText}`}>
                      Frekuensi Refresh Otomatis:
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {REALTIME_CADENCE_OPTIONS.map((opt) => {
                        const active = (draft.realtimeIntervalSec ?? 1) === opt.sec;
                        return (
                          <button
                            key={opt.sec}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setDraft((prev) => ({ ...prev, realtimeIntervalSec: opt.sec }))
                            }
                            className={`rounded-xl border px-2 py-2 text-[11px] font-extrabold transition-colors ${
                              active
                                ? 'border-emerald-500 bg-emerald-600 text-white'
                                : dark
                                ? 'border-slate-700 bg-slate-800 text-slate-300'
                                : 'border-slate-300 bg-slate-50 text-slate-800'
                            }`}
                          >
                            {opt.sec === 1
                              ? '1 dtk (Live)'
                              : opt.sec === 15
                              ? '15 dtk'
                              : '1 mnt (Hemat)'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="sp-cutoff-time"
                      className={`block text-[11px] font-bold ${mutedText}`}
                    >
                      Batas Jam Belajar Malam (Cutoff Hari Ini)
                    </label>
                    <input
                      id="sp-cutoff-time"
                      name="dailyCutoffTime"
                      type="time"
                      value={draft.dailyCutoffTime || '23:30'}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, dailyCutoffTime: e.target.value }))
                      }
                      className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs font-bold ${inputCls}`}
                    />
                    <p className={`mt-1 text-[10px] ${mutedText}`}>
                      Jika sisa target hari ini melebihi waktu tersisa sebelum jam ini, planner
                      otomatis memberi peringatan &amp; menghitung ulang beban besok s.d. H-1.
                    </p>
                  </div>
                </div>
              )}
            </fieldset>

            {/* Live Algorithm Preview Box before Saving */}
            <section
              className={`rounded-2xl border p-4 space-y-2 ${
                dark
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-slate-100'
                  : 'border-emerald-300 bg-emerald-50/70 text-slate-900'
              }`}
            >
              <p className={`text-xs font-black uppercase tracking-wide ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                Pratinjau Hasil Algoritma
              </p>
              <ul className="space-y-1 text-xs">
                <li>
                  • <strong>Durasi Harian:</strong>{' '}
                  {formatDurationId(draftPreviewPlan.effectiveDailyStudyMinutes)} belajar aktif
                  {draftPreviewPlan.effectiveDailyBreakMinutes > 0
                    ? ` + ${formatDurationId(draftPreviewPlan.effectiveDailyBreakMinutes)} auto istirahat`
                    : ''}
                </li>
                <li>
                  • <strong>Cakupan Materi:</strong> {draftPreviewPlan.scheduledSpecialtiesCount}/
                  {manifest.specialties.length} stase &amp; {draftPreviewPlan.totalVideoCount} video
                  tuntas pada <strong>{formatDateId(draftPreviewPlan.coverageCompleteDate, true)}</strong>
                </li>
                <li>
                  • <strong>Fase Latihan Tanpa Batas:</strong>{' '}
                  <strong>{draftPreviewPlan.drillDaysCount} hari</strong> menuju ujian (~
                  {Math.floor(
                    draftPreviewPlan.effectiveDailyStudyMinutes /
                      draftPreviewPlan.minutesPerQuestion
                  )}{' '}
                  soal/hari @ {draftPreviewPlan.minutesPerQuestion} mnt/soal)
                </li>
              </ul>
              {draftPreviewPlan.workloadNote && (
                <p className={`text-[11px] font-semibold ${dark ? 'text-amber-300' : 'text-amber-900'}`}>
                  Catatan: {draftPreviewPlan.workloadNote}
                </p>
              )}
            </section>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 px-4 text-sm font-black text-white shadow-lg shadow-emerald-600/25 active:scale-[0.99]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Simpan &amp; Susun Study Planner
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
