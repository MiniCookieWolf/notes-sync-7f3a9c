import { useMemo, useState } from 'react';
import { Bell, Calendar, Download, Play, RefreshCw } from 'lucide-react';
import { buildAdaptiveSchedule, generateICSFile } from '../lib/scheduler';
import { daysBetweenISO, todayISO } from '../lib/storage';
import type { ManifestData, StudyPlanConfig, UserProgress } from '../lib/types';

interface PlannerPageProps {
  manifest: ManifestData;
  progress: UserProgress;
  onUpdatePlan: (cfg: StudyPlanConfig) => void;
  onRebalance: () => void;
  onStartDayMission: (specialties: string[], count: number) => void;
}

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function PlannerPage({
  manifest,
  progress,
  onUpdatePlan,
  onRebalance,
  onStartDayMission,
}: PlannerPageProps) {
  const dark = progress.settings.darkMode;
  const cfg = progress.planConfig;
  const [notifStatus, setNotifStatus] = useState<string>('');
  const specMap = useMemo(
    () => Object.fromEntries(manifest.specialties.map((s) => [s.id, s])),
    [manifest.specialties]
  );

  const schedule = useMemo(
    () => buildAdaptiveSchedule(manifest.specialties, progress),
    [manifest.specialties, progress]
  );

  const daysLeft = Math.max(0, daysBetweenISO(todayISO(), cfg.examDate));

  const toggleDay = (dow: number) => {
    const next = cfg.activeDays.includes(dow)
      ? cfg.activeDays.filter((d) => d !== dow)
      : [...cfg.activeDays, dow].sort();
    if (next.length === 0) return;
    onUpdatePlan({ ...cfg, activeDays: next });
  };

  const handleEnableNotifications = async () => {
    if (!('Notification' in window)) {
      setNotifStatus('Browser ini tidak mendukung Web Notification. Gunakan Export .ICS ke Google Calendar!');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onUpdatePlan({ ...cfg, notificationsEnabled: true });
      setNotifStatus(`Pengingat aktif! Akan mengingatkan tiap ${cfg.reminderTime} saat aplikasi dibuka.`);
      const title = 'UKMPPD Active Mastery';
      const opts = { body: `Jadwal harianmu siap! Target hari ini menunggumu 🔥` };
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
        // Ignore on platforms that block window.Notification constructor without active SW registration
      }
    } else {
      setNotifStatus('Izin notifikasi ditolak. Gunakan tombol Export Google Calendar (.ics) di bawah!');
    }
  };

  const handleDownloadICS = () => {
    const ics = generateICSFile(schedule, cfg.reminderTime);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Jadwal-UKMPPD-${cfg.examDate}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const phaseCounts = useMemo(() => {
    const c = { Fondasi: 0, Penguatan: 0, Simulasi: 0 };
    schedule.forEach((d) => {
      c[d.phase] += 1;
    });
    return c;
  }, [schedule]);

  const totalPhaseDays = Math.max(1, phaseCounts.Fondasi + phaseCounts.Penguatan + phaseCounts.Simulasi);
  const fondasiPct = Math.round((phaseCounts.Fondasi / totalPhaseDays) * 100);
  const penguatanPct = Math.round((phaseCounts.Penguatan / totalPhaseDays) * 100);
  const simulasiPct = Math.max(0, 100 - fondasiPct - penguatanPct);
  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className="space-y-4 pb-6">
      {/* Target Configuration Card */}
      <section
        className={`space-y-4 rounded-2xl border p-4 ${
          dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold">Jadwal Target UKMPPD</h2>
            <p className={`text-xs ${mutedText}`}>
              {daysLeft} hari menuju ujian • {schedule.length} sesi belajar terjadwal
            </p>
          </div>
          <button
            type="button"
            onClick={onRebalance}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
              dark ? 'bg-cyan-500/15 text-cyan-300' : 'bg-cyan-50 text-cyan-800 border border-cyan-200'
            }`}
            title="Atur ulang jadwal kalau sempat bolos"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reschedule
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="planner-exam-date" className={`text-[11px] font-semibold ${mutedText}`}>
              Tanggal Target Ujian
            </label>
            <input
              id="planner-exam-date"
              type="date"
              value={cfg.examDate}
              onChange={(e) => onUpdatePlan({ ...cfg, examDate: e.target.value })}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs font-bold ${
                dark ? 'border-slate-700 bg-slate-950 text-white' : 'border-slate-300 bg-slate-50 text-slate-900'
              }`}
            />
          </div>
          <div>
            <label htmlFor="planner-reminder-time" className={`text-[11px] font-semibold ${mutedText}`}>
              Jam Pengingat
            </label>
            <input
              id="planner-reminder-time"
              type="time"
              value={cfg.reminderTime}
              onChange={(e) => onUpdatePlan({ ...cfg, reminderTime: e.target.value })}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs font-bold ${
                dark ? 'border-slate-700 bg-slate-950 text-white' : 'border-slate-300 bg-slate-50 text-slate-900'
              }`}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs">
            <label htmlFor="planner-daily-minutes" className={`font-semibold ${mutedText}`}>
              Durasi Belajar Harian
            </label>
            <span className={`font-extrabold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              {cfg.dailyMinutes} menit/hari
            </span>
          </div>
          <input
            id="planner-daily-minutes"
            type="range"
            min={20}
            max={180}
            step={10}
            value={cfg.dailyMinutes}
            onChange={(e) => onUpdatePlan({ ...cfg, dailyMinutes: Number(e.target.value) })}
            className="mt-1.5 w-full accent-emerald-500"
          />
        </div>

        <div>
          <p className={`mb-1.5 text-[11px] font-semibold ${mutedText}`}>Hari Aktif Belajar</p>
          <div className="grid grid-cols-7 gap-1.5">
            {DAY_LABELS.map((lbl, dow) => {
              const active = cfg.activeDays.includes(dow);
              return (
                <button
                  key={dow}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(dow)}
                  className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : dark
                        ? 'bg-slate-800/80 text-slate-400 hover:bg-slate-800'
                        : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-Phase Progress Bar (real phase proportions) */}
        <div className="space-y-1.5 pt-1">
          <p className={`text-[11px] font-semibold ${mutedText}`}>Peta 3 Fase Menuju One-Shot:</p>
          <div className={`flex h-2.5 overflow-hidden rounded-full ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
            <div className="bg-emerald-500" style={{ width: `${fondasiPct}%` }} title={`Fondasi (${phaseCounts.Fondasi} hr)`} />
            <div className="bg-cyan-500" style={{ width: `${penguatanPct}%` }} title={`Penguatan (${phaseCounts.Penguatan} hr)`} />
            <div className="bg-amber-500" style={{ width: `${simulasiPct}%` }} title={`Simulasi (${phaseCounts.Simulasi} hr)`} />
          </div>
          <div className={`flex justify-between text-[10px] font-medium ${mutedText}`}>
            <span>🟢 Fondasi ({phaseCounts.Fondasi} hr)</span>
            <span>🔵 Penguatan ({phaseCounts.Penguatan} hr)</span>
            <span>🟠 Simulasi ({phaseCounts.Simulasi} hr)</span>
          </div>
        </div>

        {/* Alarm / Calendar Export Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={handleEnableNotifications}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
              dark
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            <Bell className="h-4 w-4" /> Notifikasi HP
          </button>
          <button
            type="button"
            onClick={handleDownloadICS}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow"
          >
            <Download className="h-4 w-4" /> Alarm Kalender (.ics)
          </button>
        </div>
        {notifStatus && (
          <p className={`text-[11px] font-medium ${dark ? 'text-amber-300' : 'text-amber-800'}`}>
            {notifStatus}
          </p>
        )}
      </section>

      {/* Upcoming 14-Day Schedule Agenda */}
      <section className="space-y-2.5">
        <h3 className={`text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
          <Calendar className="h-3.5 w-3.5" /> Agenda 14 Hari Mendatang
        </h3>
        {schedule.slice(0, 14).map((day) => {
          const isToday = day.date === todayISO();
          const log = progress.dailyLogs[day.date];
          const done = log && log.answered >= day.targetQuestions;
          return (
            <div
              key={day.date}
              className={`flex items-center justify-between rounded-2xl border p-3.5 ${
                isToday
                  ? dark
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : 'border-emerald-300 bg-emerald-50/80'
                  : dark
                    ? 'border-slate-800 bg-slate-900'
                    : 'border-slate-200 bg-white'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold">{isToday ? 'HARI INI' : day.date}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      day.phase === 'Fondasi'
                        ? dark
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-emerald-100 text-emerald-800'
                        : day.phase === 'Penguatan'
                          ? dark
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-cyan-100 text-cyan-800'
                          : dark
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {day.phase}
                  </span>
                  {done && (
                    <span className={`text-[10px] font-bold ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      ✓ Selesai
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs font-bold truncate">{day.focusLabel}</p>
                <p className={`text-[11px] ${mutedText}`}>
                  {day.targetQuestions} soal • {day.targetSrs} SRS •{' '}
                  {day.specialties.map((s) => specMap[s]?.shortName || s).join(', ')}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Mulai misi ${day.focusLabel}`}
                onClick={() => onStartDayMission(day.specialties, day.targetQuestions)}
                className={`ml-2 rounded-xl p-2.5 transition-colors ${
                  dark
                    ? 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white'
                    : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                }`}
              >
                <Play className="h-4 w-4" fill="currentColor" />
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
}
