import { computeSpecialtyStats } from './srs';
import { addDaysISO, daysBetweenISO, todayISO } from './storage';
import type {
  PlannerQuizStyle,
  PlannerTimelineBlock,
  PlannerVideoSegment,
  SpecialtyCoverageStatus,
  SpecialtyMeta,
  StudyPlanConfig,
  StudyPlannerDay,
  StudyPlanResult,
  UserProgress,
  VideoItem,
} from './types';

export const UKDI_FEB27_PLAYLIST_KEY = 'UKDI_CORNER_FEB27';
const FALLBACK_MATERI_PLAYLISTS = [
  'NOV_INTENSIF',
  'MEI_MATERI',
  'BATCHMEI_REKAMAN',
  'JAWARA_FEB26',
];

const ID_DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const ID_MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des',
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function roundUpTo(n: number, step: number): number {
  return Math.ceil(n / step) * step;
}

/** Location-agnostic weekday (0=Sun..6=Sat) from YYYY-MM-DD using UTC calendar math (no TZ drift). */
export function getDayOfWeekISO(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

/** Format YYYY-MM-DD into concise Indonesian date (e.g. "Sen, 4 Jan 2027") without timezone shift. */
export function formatDateId(iso: string, includeYear = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dow = getDayOfWeekISO(iso);
  const base = `${ID_DAY_SHORT[dow]}, ${d} ${ID_MONTH_SHORT[m - 1] || ''}`;
  return includeYear ? `${base} ${y}` : base;
}

/** Format seconds into H:MM:SS or M:SS. */
export function formatSecToTs(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/** Format minutes into readable Indonesian duration using Intl.DurationFormat when available. */
export function formatDurationId(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  try {
    const IntlAny = Intl as unknown as {
      DurationFormat?: new (locale: string, opts: { style: string }) => {
        format: (d: { hours?: number; minutes?: number }) => string;
      };
    };
    if (typeof IntlAny.DurationFormat === 'function') {
      const fmt = new IntlAny.DurationFormat('id-ID', { style: 'short' });
      const parts: { hours?: number; minutes?: number } = {};
      if (h > 0) parts.hours = h;
      if (m > 0 || h === 0) parts.minutes = m;
      return fmt.format(parts);
    }
  } catch {
    // Fallback below
  }
  if (h > 0 && m > 0) return `${h} jam ${m} mnt`;
  if (h > 0) return `${h} jam`;
  return `${m} mnt`;
}

/** Format minutes-from-midnight into HH:mm (wraps cleanly past 24:00). */
export function formatClockMinutes(totalMinFromMidnight: number): string {
  const wrapped = ((Math.round(totalMinFromMidnight) % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function cleanVideoTitle(title: string): string {
  return (title || '').replace(/\s{2,}/g, ' ').trim();
}

export function buildYouTubeTimestampUrl(videoId: string, baseUrl: string, startSec: number): string {
  const sec = Math.max(0, Math.floor(startSec));
  if (sec <= 0) {
    return baseUrl || `https://www.youtube.com/watch?v=${videoId}`;
  }
  const root = (baseUrl || `https://www.youtube.com/watch?v=${videoId}`).replace(/([&?])t=\d+s?/gi, '');
  const sep = root.includes('?') ? '&' : '?';
  return `${root}${sep}t=${sec}s`;
}

interface CurriculumVideoEntry {
  video: VideoItem;
  effectiveSpecialties: string[];
  isUkdiFeb27: boolean;
  isSupplement: boolean;
  isFaseIntensif: boolean;
}

/**
 * Build an ordered, 100%-coverage video syllabus prioritizing UKDI CORNER FEBRUARI SORE 2027.
 * Multi-part videos of the same specialty are grouped consecutively so clinical learning stays coherent,
 * and any specialty lacking a standalone video in the primary playlist (notably Muskuloskeletal)
 * receives its best Mediko supplement video so all 18 UKMPPD specialties are 100% covered.
 */
export function buildPrioritizedVideoCurriculum(
  specialties: SpecialtyMeta[],
  videos: VideoItem[],
  opts?: { prioritizeUkdiFeb27?: boolean; includeFaseIntensifVideos?: boolean }
): CurriculumVideoEntry[] {
  const prioritizeFeb27 = opts?.prioritizeUkdiFeb27 !== false;
  const includeIntensif = opts?.includeFaseIntensifVideos !== false;
  const validSpecIds = new Set(specialties.map((s) => s.id));

  const feb27All = videos.filter((v) => v.playlistKey === UKDI_FEB27_PLAYLIST_KEY);
  const primaryPool = prioritizeFeb27
    ? feb27All
    : videos.filter((v) => v.playlistKey === 'NOV_INTENSIF');

  const corePrimary = primaryPool.filter((v) => !v.specialties.includes('all'));
  const intensifVideos = feb27All.filter((v) => v.specialties.includes('all'));

  // Group primary specialty videos consecutively by their primary specialty (preserving first-seen order)
  const specOrder: string[] = [];
  const grouped = new Map<string, CurriculumVideoEntry[]>();

  for (const v of corePrimary) {
    const cleanSpecs = v.specialties.filter((s) => validSpecIds.has(s));
    const primarySpec = cleanSpecs[0] || 'bedah';
    // 24 MS Bedah 2 in UKDI Feb 27 covers Ortopedi/Fraktur/Kompartemen/Muskuloskeletal
    const isBedahOrtho =
      v.playlistKey === UKDI_FEB27_PLAYLIST_KEY &&
      /bedah\s*2/i.test(cleanVideoTitle(v.title));
    const effectiveSpecs = isBedahOrtho
      ? Array.from(new Set([...cleanSpecs, 'muskuloskeletal']))
      : cleanSpecs.length > 0
      ? cleanSpecs
      : [primarySpec];

    if (!grouped.has(primarySpec)) {
      specOrder.push(primarySpec);
      grouped.set(primarySpec, []);
    }
    grouped.get(primarySpec)!.push({
      video: v,
      effectiveSpecialties: effectiveSpecs,
      isUkdiFeb27: v.playlistKey === UKDI_FEB27_PLAYLIST_KEY,
      isSupplement: false,
      isFaseIntensif: false,
    });
  }

  const ordered: CurriculumVideoEntry[] = [];
  const dedicatedSpecSet = new Set<string>();

  for (const sp of specOrder) {
    const entries = grouped.get(sp) || [];
    ordered.push(...entries);
    dedicatedSpecSet.add(sp);

    // Insert dedicated Muskuloskeletal supplement right after Bedah so Ortopedi + Reumatologi flow naturally
    if (sp === 'bedah' && validSpecIds.has('muskuloskeletal') && !dedicatedSpecSet.has('muskuloskeletal')) {
      const muskSupp = pickFallbackVideoForSpecialty('muskuloskeletal', videos, prioritizeFeb27);
      if (muskSupp) {
        ordered.push({
          video: muskSupp,
          effectiveSpecialties: ['muskuloskeletal'],
          isUkdiFeb27: muskSupp.playlistKey === UKDI_FEB27_PLAYLIST_KEY,
          isSupplement: muskSupp.playlistKey !== UKDI_FEB27_PLAYLIST_KEY,
          isFaseIntensif: false,
        });
        dedicatedSpecSet.add('muskuloskeletal');
      }
    }
  }

  // Ensure every single remaining specialty (18/18) has a dedicated video if available in catalog
  for (const s of specialties) {
    if (dedicatedSpecSet.has(s.id)) continue;
    const fallback = pickFallbackVideoForSpecialty(s.id, videos, prioritizeFeb27);
    if (fallback) {
      ordered.push({
        video: fallback,
        effectiveSpecialties: [s.id],
        isUkdiFeb27: fallback.playlistKey === UKDI_FEB27_PLAYLIST_KEY,
        isSupplement: prioritizeFeb27 && fallback.playlistKey !== UKDI_FEB27_PLAYLIST_KEY,
        isFaseIntensif: false,
      });
      dedicatedSpecSet.add(s.id);
    }
  }

  if (includeIntensif && intensifVideos.length > 0) {
    for (const iv of intensifVideos) {
      ordered.push({
        video: iv,
        effectiveSpecialties: ['all'],
        isUkdiFeb27: true,
        isSupplement: false,
        isFaseIntensif: true,
      });
    }
  }

  return ordered;
}

function pickFallbackVideoForSpecialty(
  specialtyId: string,
  videos: VideoItem[],
  prioritizeFeb27: boolean
): VideoItem | null {
  const priorityOrder = prioritizeFeb27
    ? FALLBACK_MATERI_PLAYLISTS
    : [UKDI_FEB27_PLAYLIST_KEY, ...FALLBACK_MATERI_PLAYLISTS];
  for (const plKey of priorityOrder) {
    const match = videos.find(
      (v) =>
        v.playlistKey === plKey &&
        v.specialties.includes(specialtyId) &&
        !v.specialties.includes('all') &&
        (v.durationSec || 0) > 0
    );
    if (match) return match;
  }
  return (
    videos.find(
      (v) =>
        v.specialties.includes(specialtyId) &&
        !v.specialties.includes('all') &&
        (v.durationSec || 0) > 0
    ) || null
  );
}

/** Snap a desired cut timestamp (in raw seconds) to the nearest chapter boundary within +-10 minutes. */
function snapCutSecToChapter(
  video: VideoItem,
  cursorSec: number,
  idealEndSec: number,
  totalSec: number
): number {
  const minPieceSec = 15 * 60;
  const minLeftoverSec = 15 * 60;
  const lowBound = cursorSec + minPieceSec;
  const highBound = totalSec - minLeftoverSec;
  if (lowBound >= highBound) {
    return totalSec;
  }
  const clampedIdeal = clamp(idealEndSec, lowBound, highBound);

  const chapters = video.chapters || [];
  let bestSec = Math.round(clampedIdeal / 300) * 300; // default 5-min clean snap
  bestSec = clamp(bestSec, lowBound, highBound);

  if (chapters.length > 0) {
    let bestDist = 10 * 60 + 1; // +-10 min search window
    for (const ch of chapters) {
      if (ch.t < lowBound || ch.t > highBound) continue;
      const dist = Math.abs(ch.t - clampedIdeal);
      if (dist < bestDist) {
        bestDist = dist;
        bestSec = ch.t;
      }
    }
  }
  return bestSec;
}

/** Pack all curriculum videos smoothly across `coverageDayCount` study days without dropping any video. */
function packVideosAcrossCoverageDays(
  curriculum: CurriculumVideoEntry[],
  coverageDayCount: number,
  videoSpeed: number
): PlannerVideoSegment[][] {
  const buckets: PlannerVideoSegment[][] = Array.from({ length: Math.max(1, coverageDayCount) }, () => []);
  if (curriculum.length === 0 || coverageDayCount <= 0) return buckets;

  interface CursorItem {
    entry: CurriculumVideoEntry;
    cursorSec: number;
    totalSec: number;
  }

  const queue: CursorItem[] = curriculum.map((entry) => ({
    entry,
    cursorSec: 0,
    totalSec: Math.max(600, entry.video.durationSec || 3600),
  }));

  const remainingEffMinutes = () =>
    queue.reduce((acc, item) => acc + Math.max(0, item.totalSec - item.cursorSec) / 60 / videoSpeed, 0);

  // Track raw pieces per video so we can stamp accurate partIndex/totalParts afterwards
  const segmentsByVideoId = new Map<string, PlannerVideoSegment[]>();

  let qIdx = 0;
  for (let dayIdx = 0; dayIdx < coverageDayCount && qIdx < queue.length; dayIdx += 1) {
    const daysLeft = coverageDayCount - dayIdx;
    const remTotalMin = remainingEffMinutes();
    const dayTargetMin = daysLeft === 1 ? Infinity : Math.max(20, Math.ceil(remTotalMin / daysLeft));
    let usedMin = 0;

    while (qIdx < queue.length) {
      const cur = queue[qIdx];
      const remSec = cur.totalSec - cur.cursorSec;
      const remEffMin = remSec / 60 / videoSpeed;

      if (daysLeft === 1) {
        // Final coverage day absorbs any remaining segments so 100% coverage is guaranteed
        const seg = createSegment(cur.entry, cur.cursorSec, cur.totalSec, videoSpeed);
        buckets[dayIdx].push(seg);
        pushSegMap(segmentsByVideoId, cur.entry.video.videoId, seg);
        cur.cursorSec = cur.totalSec;
        qIdx += 1;
        continue;
      }

      const spaceLeft = dayTargetMin - usedMin;
      if (spaceLeft < 18 && usedMin > 0) {
        break;
      }

      // Take whole remaining video if it fits within 18% grace or leftover would be a tiny orphan (< 20 min)
      const leftoverAfterFit = remEffMin - spaceLeft;
      if (remEffMin <= spaceLeft * 1.18 || leftoverAfterFit < 20) {
        const seg = createSegment(cur.entry, cur.cursorSec, cur.totalSec, videoSpeed);
        buckets[dayIdx].push(seg);
        pushSegMap(segmentsByVideoId, cur.entry.video.videoId, seg);
        usedMin += seg.effectiveMinutes;
        cur.cursorSec = cur.totalSec;
        qIdx += 1;
        if (usedMin >= dayTargetMin * 0.92) break;
      } else {
        // Split video cleanly at chapter boundary or 5-min mark
        const idealEndSec = cur.cursorSec + Math.round(spaceLeft * videoSpeed * 60);
        const cutSec = snapCutSecToChapter(cur.entry.video, cur.cursorSec, idealEndSec, cur.totalSec);
        const seg = createSegment(cur.entry, cur.cursorSec, cutSec, videoSpeed);
        buckets[dayIdx].push(seg);
        pushSegMap(segmentsByVideoId, cur.entry.video.videoId, seg);
        usedMin += seg.effectiveMinutes;
        cur.cursorSec = cutSec;
        if (cur.cursorSec >= cur.totalSec - 60) {
          qIdx += 1;
        }
        break;
      }
    }
  }

  // Stamp exact partIndex (1..totalParts) and segmentKey
  for (const list of segmentsByVideoId.values()) {
    const totalParts = list.length;
    list.forEach((seg, i) => {
      seg.partIndex = i + 1;
      seg.totalParts = totalParts;
      seg.segmentKey = `${seg.videoId}#${i + 1}`;
    });
  }

  return buckets;
}

function pushSegMap(map: Map<string, PlannerVideoSegment[]>, key: string, seg: PlannerVideoSegment) {
  const arr = map.get(key);
  if (arr) arr.push(seg);
  else map.set(key, [seg]);
}

function createSegment(
  entry: CurriculumVideoEntry,
  startSec: number,
  endSec: number,
  videoSpeed: number
): PlannerVideoSegment {
  const rawSec = Math.max(60, endSec - startSec);
  const rawMinutes = Math.max(1, Math.round(rawSec / 60));
  const effectiveMinutes = Math.max(1, Math.round(rawSec / 60 / videoSpeed));
  return {
    segmentKey: `${entry.video.videoId}#1`,
    videoId: entry.video.videoId,
    title: cleanVideoTitle(entry.video.title),
    playlistKey: entry.video.playlistKey,
    playlistTitle: entry.video.playlistTitle,
    isUkdiFeb27: entry.isUkdiFeb27,
    isSupplement: entry.isSupplement,
    specialties: entry.effectiveSpecialties,
    partIndex: 1,
    totalParts: 1,
    startSec,
    endSec,
    rawMinutes,
    effectiveMinutes,
    startTs: formatSecToTs(startSec),
    endTs: formatSecToTs(endSec),
    url: buildYouTubeTimestampUrl(entry.video.videoId, entry.video.url, startSec),
  };
}

/** Build intra-day timeline interleaving video blocks, question blocks, and automatic breaks. */
function buildDailyTimeline(opts: {
  date: string;
  startTime: string;
  videoSegments: PlannerVideoSegment[];
  targetQuestions: number;
  quizMinutes: number;
  minutesPerQuestion: number;
  quizStyle: PlannerQuizStyle;
  specialties: string[];
  specMap: Record<string, SpecialtyMeta>;
  autoBreakEnabled: boolean;
  breakIntervalMinutes: number;
  breakDurationMinutes: number;
  isTaperingDay?: boolean;
}): { timeline: PlannerTimelineBlock[]; breakMinutes: number } {
  const [hh, mm] = (opts.startTime || '19:00').split(':').map((x) => Number(x) || 0);
  let clockMin = hh * 60 + mm;
  const interval = clamp(opts.breakIntervalMinutes, 25, 90);
  const shortBreak = clamp(opts.breakDurationMinutes, 5, 25);
  const longBreak = Math.min(30, shortBreak * 2);

  interface RawWorkUnit {
    kind: 'video' | 'quiz';
    title: string;
    subtitle: string;
    durationMinutes: number;
    videoSegment?: PlannerVideoSegment;
    questionCount?: number;
    specialties?: string[];
  }

  const workUnits: RawWorkUnit[] = [];

  // Break long video segments into study-focus blocks <= interval so auto-breaks appear naturally
  for (const seg of opts.videoSegments) {
    const partLabel = seg.totalParts > 1 ? ` (Bag. ${seg.partIndex}/${seg.totalParts})` : '';
    const badge = seg.isUkdiFeb27 ? 'UKDI Feb 27' : seg.isSupplement ? 'Pelengkap Mediko' : seg.playlistTitle;
    if (!opts.autoBreakEnabled || seg.effectiveMinutes <= interval + 12) {
      workUnits.push({
        kind: 'video',
        title: `${seg.title}${partLabel}`,
        subtitle: `${badge} • ${seg.startTs}–${seg.endTs}`,
        durationMinutes: seg.effectiveMinutes,
        videoSegment: seg,
        specialties: seg.specialties,
      });
    } else {
      const slices = Math.ceil(seg.effectiveMinutes / interval);
      let remMin = seg.effectiveMinutes;
      for (let s = 0; s < slices; s += 1) {
        const chunkMin = s === slices - 1 ? remMin : Math.round(seg.effectiveMinutes / slices);
        remMin -= chunkMin;
        workUnits.push({
          kind: 'video',
          title: `${seg.title}${partLabel}`,
          subtitle: `${badge} • Sesi ${s + 1}/${slices} (${seg.startTs}–${seg.endTs})`,
          durationMinutes: Math.max(10, chunkMin),
          videoSegment: s === 0 ? seg : undefined,
          specialties: seg.specialties,
        });
      }
    }
  }

  // Add practice question block(s)
  if (opts.targetQuestions > 0 && opts.quizMinutes > 0) {
    const specNames =
      opts.specialties.length >= 6
        ? 'Campuran 18 Stase'
        : opts.specialties.map((id) => opts.specMap[id]?.shortName || id).join(' & ');
    const styleLabel =
      opts.quizStyle === 'instant_review'
        ? 'Baca, jawab & langsung pembahasan'
        : opts.quizStyle === 'active_recall'
        ? 'Active Recall + pembahasan'
        : 'Simulasi CBT berwaktu';

    if (!opts.autoBreakEnabled || opts.quizMinutes <= interval + 15) {
      workUnits.push({
        kind: 'quiz',
        title: opts.isTaperingDay
          ? `Review Ringan ${opts.targetQuestions} Soal`
          : `Latihan ${opts.targetQuestions} Soal (${specNames})`,
        subtitle: `${opts.minutesPerQuestion} mnt/soal • ${styleLabel}`,
        durationMinutes: opts.quizMinutes,
        questionCount: opts.targetQuestions,
        specialties: opts.specialties,
      });
    } else {
      const slices = Math.ceil(opts.quizMinutes / interval);
      let remQ = opts.targetQuestions;
      let remM = opts.quizMinutes;
      for (let s = 0; s < slices; s += 1) {
        const qPart = s === slices - 1 ? remQ : Math.round(opts.targetQuestions / slices);
        const mPart = s === slices - 1 ? remM : Math.round(qPart * opts.minutesPerQuestion);
        remQ -= qPart;
        remM -= mPart;
        workUnits.push({
          kind: 'quiz',
          title: `Latihan ${qPart} Soal — Ronde ${s + 1}/${slices} (${specNames})`,
          subtitle: `${opts.minutesPerQuestion} mnt/soal • ${styleLabel}`,
          durationMinutes: Math.max(5, mPart),
          questionCount: qPart,
          specialties: opts.specialties,
        });
      }
    }
  }

  const timeline: PlannerTimelineBlock[] = [];
  let breakMinutes = 0;
  let studyBlockCount = 0;

  for (let i = 0; i < workUnits.length; i += 1) {
    const u = workUnits[i];
    const startClock = formatClockMinutes(clockMin);
    clockMin += u.durationMinutes;
    const endClock = formatClockMinutes(clockMin);
    studyBlockCount += 1;

    timeline.push({
      id: `${opts.date}-work-${i}`,
      kind: u.kind,
      title: u.title,
      subtitle: u.subtitle,
      durationMinutes: u.durationMinutes,
      startClock,
      endClock,
      videoSegment: u.videoSegment,
      questionCount: u.questionCount,
      specialties: u.specialties,
    });

    // Insert Auto Break between consecutive study blocks (never after the last block)
    if (opts.autoBreakEnabled && i < workUnits.length - 1) {
      const isLong = studyBlockCount % 3 === 0;
      const bDur = isLong ? longBreak : shortBreak;
      const bStart = formatClockMinutes(clockMin);
      clockMin += bDur;
      const bEnd = formatClockMinutes(clockMin);
      breakMinutes += bDur;
      timeline.push({
        id: `${opts.date}-break-${i}`,
        kind: 'break',
        title: isLong ? 'Istirahat Panjang Otomatis' : 'Istirahat Singkat Otomatis',
        subtitle: isLong
          ? 'Recharge 20 menit: berdiri, makan ringan/minum, jauhkan layar'
          : 'Rehat mata 20-20-20, peregangan bahu & minum air',
        durationMinutes: bDur,
        startClock: bStart,
        endClock: bEnd,
        isLongBreak: isLong,
      });
    }
  }

  return { timeline, breakMinutes };
}

/**
 * Core Study Planner Algorithm (v2.6.0):
 * - Takes target exam date + Auto/Manual daily hours + minutesPerQuestion (default 2) + Auto Break settings
 * - Prioritizes UKDI CORNER FEBRUARI SORE 2027 videos (with exact durations & chapter-aware chunking)
 * - Supplements Muskuloskeletal so ALL 18/18 UKMPPD specialties are guaranteed covered before exam day
 * - Reserves post-coverage phase for continuous maximum-volume question drilling ("Latihan Tanpa Batas")
 */
export function buildStudyPlan(
  specialties: SpecialtyMeta[],
  progress: UserProgress,
  videos: VideoItem[],
  todayOverride?: string
): StudyPlanResult {
  const cfg: StudyPlanConfig = progress.planConfig;
  const startDate = todayOverride || todayISO();
  const rawDaysUntilExam = daysBetweenISO(startDate, cfg.examDate);
  const daysUntilExam = Math.max(1, rawDaysUntilExam);
  const totalCalendarDays = clamp(daysUntilExam, 1, 180);

  const studyHoursMode = cfg.studyHoursMode || 'auto';
  const minutesPerQuestion = clamp(Number(cfg.minutesPerQuestion) || 2, 1, 5);
  const quizStyle: PlannerQuizStyle = cfg.quizStyle || 'instant_review';
  const autoBreakEnabled = cfg.autoBreakEnabled !== false;
  const breakIntervalMinutes = clamp(Number(cfg.breakIntervalMinutes) || 50, 25, 90);
  const breakDurationMinutes = clamp(Number(cfg.breakDurationMinutes) || 10, 5, 25);
  const autoRestDayEnabled = cfg.autoRestDayEnabled !== false;
  const restDayOfWeek = cfg.restDayOfWeek ?? 0;
  const videoSpeed = clamp(Number(cfg.videoSpeed) || 1, 1, 2);
  const prioritizeUkdiFeb27 = cfg.prioritizeUkdiFeb27 !== false;
  const includeFaseIntensifVideos = cfg.includeFaseIntensifVideos !== false;

  const specMap: Record<string, SpecialtyMeta> = Object.fromEntries(
    specialties.map((s) => [s.id, s])
  );
  const specStats = computeSpecialtyStats(specialties, progress);
  const rankedSpecs = [...specialties].sort((a, b) => {
    const sa = specStats[a.id]?.weakScore || a.weight;
    const sb = specStats[b.id]?.weakScore || b.weight;
    return sb - sa;
  });

  // 1. Build calendar dates with explicit Rest Days
  const baseActiveSet = new Set(
    cfg.activeDays && cfg.activeDays.length > 0 ? cfg.activeDays : [1, 2, 3, 4, 5, 6]
  );
  // If autoRestDayEnabled and user left all 7 days checked (and we have > 5 days), honor restDayOfWeek
  const effectiveActiveSet = new Set(baseActiveSet);
  if (autoRestDayEnabled && effectiveActiveSet.size === 7 && totalCalendarDays > 5) {
    effectiveActiveSet.delete(restDayOfWeek);
  }

  const calendarSlots: Array<{ date: string; isRestDay: boolean; dayNumber: number }> = [];
  for (let i = 0; i < totalCalendarDays; i += 1) {
    const dISO = addDaysISO(startDate, i);
    const dow = getDayOfWeekISO(dISO);
    const isRest = !effectiveActiveSet.has(dow);
    calendarSlots.push({ date: dISO, isRestDay: isRest, dayNumber: i + 1 });
  }
  // Guarantee at least 1 study day
  if (calendarSlots.every((c) => c.isRestDay) && calendarSlots.length > 0) {
    calendarSlots[0].isRestDay = false;
  }

  const studyDayIndices = calendarSlots
    .map((slot, idx) => (slot.isRestDay ? -1 : idx))
    .filter((idx) => idx >= 0);
  const totalStudyDays = studyDayIndices.length;
  const totalRestDays = totalCalendarDays - totalStudyDays;

  // 2. Build prioritized 18-specialty video curriculum
  const curriculum = buildPrioritizedVideoCurriculum(specialties, videos, {
    prioritizeUkdiFeb27,
    includeFaseIntensifVideos,
  });
  const totalVideoRawMinutes = curriculum.reduce(
    (acc, c) => acc + Math.max(10, Math.round((c.video.durationSec || 3600) / 60)),
    0
  );
  const totalVideoEffectiveMinutes = curriculum.reduce(
    (acc, c) => acc + Math.max(1, Math.round((c.video.durationSec || 3600) / 60 / videoSpeed)),
    0
  );

  // 3. Determine target coverage days vs Phase 2 Endless Drill days + daily study budget
  const desiredDrillDays =
    totalStudyDays >= 30
      ? Math.max(7, Math.round(totalStudyDays * 0.25))
      : totalStudyDays >= 12
      ? Math.max(3, Math.round(totalStudyDays * 0.2))
      : totalStudyDays >= 4
      ? Math.max(1, Math.floor(totalStudyDays * 0.2))
      : 0;

  let targetCoverageDays = Math.max(1, totalStudyDays - desiredDrillDays);

  // Compute what Auto recommends for comfortable 100% coverage (72% video / 28% practice split)
  const rawAutoVideoPerDay = totalVideoEffectiveMinutes / Math.max(1, targetCoverageDays);
  let autoRecommendedStudyMinutes = Math.max(
    90,
    roundUpTo(rawAutoVideoPerDay / 0.72, 15)
  );

  // If exam is very close (auto > 7 hours/day), expand coverage days up to S-1 (keeping >= 1 drill day if possible)
  if (autoRecommendedStudyMinutes > 420 && totalStudyDays >= 2) {
    const expandedCov = Math.max(targetCoverageDays, totalStudyDays - Math.min(2, totalStudyDays - 1));
    targetCoverageDays = expandedCov;
    const altVidPerDay = totalVideoEffectiveMinutes / targetCoverageDays;
    autoRecommendedStudyMinutes = Math.max(90, roundUpTo(altVidPerDay / 0.78, 15));
  }

  let effectiveDailyStudyMinutes = autoRecommendedStudyMinutes;
  let coverageDaysCount = targetCoverageDays;
  let workloadLevel: StudyPlanResult['workloadLevel'] = 'ideal';
  let workloadNote: string | undefined;

  if (studyHoursMode === 'manual') {
    const manualMin = clamp(Number(cfg.dailyMinutes) || 180, 30, 720);
    effectiveDailyStudyMinutes = manualMin;

    // How many days does manualMin need (allocating ~75% to video so every day still has questions)?
    const manualVidBudgetPerDay = Math.max(20, Math.round(manualMin * 0.75));
    const neededCovDays =
      totalVideoEffectiveMinutes > 0
        ? Math.max(1, Math.ceil(totalVideoEffectiveMinutes / manualVidBudgetPerDay))
        : Math.min(totalStudyDays, Math.max(1, Math.ceil(specialties.length / 2)));

    if (neededCovDays <= totalStudyDays - desiredDrillDays) {
      coverageDaysCount = neededCovDays;
    } else if (neededCovDays <= totalStudyDays - 1 && totalStudyDays >= 2) {
      coverageDaysCount = neededCovDays;
    } else {
      // Manual hours are tight — STILL guarantee 100% coverage before exam by using up to S-1 days
      coverageDaysCount = totalStudyDays >= 2 ? totalStudyDays - 1 : totalStudyDays;
      const minNeededPerDay = roundUpTo(
        (totalVideoEffectiveMinutes / Math.max(1, coverageDaysCount)) / 0.78,
        15
      );
      const shortfallMin = Math.max(0, minNeededPerDay - manualMin);
      if (shortfallMin > 15) {
        workloadLevel = minNeededPerDay > 420 ? 'ekstrem' : 'padat';
        workloadNote = `Target manual ${formatDurationId(manualMin)}/hari kurang ~${formatDurationId(shortfallMin)}/hari agar semua ${curriculum.length} video (${videoSpeed}×) tuntas nyaman sebelum ujian. Algoritma tetap memasukkan 18/18 stase — disarankan aktifkan Mode Auto atau kecepatan video 1,5×.`;
      }
    }
  }

  // Evaluate overall workload honesty
  if (!workloadNote) {
    if (effectiveDailyStudyMinutes <= 150) {
      workloadLevel = 'santai';
    } else if (effectiveDailyStudyMinutes <= 300) {
      workloadLevel = 'ideal';
    } else if (effectiveDailyStudyMinutes <= 450) {
      workloadLevel = 'padat';
      workloadNote = `Jadwal intensif (${formatDurationId(effectiveDailyStudyMinutes)}/hari belajar aktif di kecepatan ${videoSpeed}×). Kamu bisa set kecepatan video 1,25×–1,5× untuk meringankan durasi nonton.`;
    } else {
      workloadLevel = 'ekstrem';
      workloadNote = `Waktu menuju ujian sangat mepet (H-${daysUntilExam}). Seluruh 18/18 stase tetap dipetakan — sangat disarankan kecepatan video 1,5×–2× atau prioritaskan subtopik terlemah.`;
    }
  }

  const drillDaysCount = Math.max(0, totalStudyDays - coverageDaysCount);

  // 4. Pack all curriculum videos cleanly across `coverageDaysCount` study days
  const packedVideoBuckets = packVideosAcrossCoverageDays(
    curriculum,
    coverageDaysCount,
    videoSpeed
  );

  // Fallback if videos haven't loaded yet: still distribute all 18 specialties across coverageDaysCount
  const fallbackSpecsPerDay: string[][] = Array.from({ length: coverageDaysCount }, () => []);
  if (curriculum.length === 0 && specialties.length > 0) {
    specialties.forEach((sp, i) => {
      const bucketIdx = Math.min(
        coverageDaysCount - 1,
        Math.floor((i * coverageDaysCount) / specialties.length)
      );
      fallbackSpecsPerDay[bucketIdx].push(sp.id);
    });
  }

  // 5. Assemble full calendar days (Study Days + Explicit Auto Rest Days)
  const days: StudyPlannerDay[] = [];
  const allSpecIds = specialties.map((s) => s.id);
  const completedMap = progress.completedVideoSegments || {};

  let studyIdx = 0;
  let totalBreakAcrossStudyDays = 0;
  let totalScheduledQuestions = 0;
  let coverageCompleteDate = startDate;
  let drillPhaseStartDate: string | null = null;
  let totalSegmentsCount = 0;
  let completedSegmentsCount = 0;

  // Coverage tracking per specialty
  const specScheduledDates = new Map<string, Set<string>>();
  const specVideosMap = new Map<
    string,
    Map<
      string,
      {
        videoId: string;
        title: string;
        durationText: string;
        rawMin: number;
        effMin: number;
        isUkdiFeb27: boolean;
        isSupplement?: boolean;
        url: string;
        segmentKeys: string[];
      }
    >
  >();
  for (const s of specialties) {
    specScheduledDates.set(s.id, new Set());
    specVideosMap.set(s.id, new Map());
  }

  const offset = progress.scheduleOffsetDays || 0;

  for (let slotIdx = 0; slotIdx < calendarSlots.length; slotIdx += 1) {
    const slot = calendarSlots[slotIdx];
    if (slot.isRestDay) {
      days.push({
        date: slot.date,
        phase: studyIdx < coverageDaysCount ? 'Fondasi' : 'Simulasi',
        plannerPhase: 'rest',
        isRestDay: true,
        dayNumber: slot.dayNumber,
        studySessionIndex: 0,
        specialties: [],
        targetQuestions: 0,
        targetSrs: 0,
        targetFlashcards: 0,
        estimatedMinutes: 0,
        focusLabel: 'Hari Istirahat Otomatis (Recovery & Konsolidasi Memori)',
        videoSegments: [],
        videoMinutes: 0,
        quizMinutes: 0,
        breakMinutes: 0,
        activeStudyMinutes: 0,
        totalWithBreakMinutes: 0,
        timeline: [
          {
            id: `${slot.date}-rest`,
            kind: 'rest',
            title: 'Hari Istirahat Otomatis',
            subtitle:
              'Tanpa target materi baru. Istirahat cukup menjaga retensi jangka panjang; opsional review 5–10 SRS santai.',
            durationMinutes: 0,
          },
        ],
        coveredSpecialtiesToday: [],
      });
      continue;
    }

    const curStudyIdx = studyIdx;
    studyIdx += 1;
    const isCoverageDay = curStudyIdx < coverageDaysCount;

    if (isCoverageDay) {
      const segs = packedVideoBuckets[curStudyIdx] || [];
      const videoMinutes = segs.reduce((acc, s) => acc + s.effectiveMinutes, 0);
      const isIntensifOnly = segs.length > 0 && segs.every((s) => s.specialties.includes('all'));

      let daySpecs: string[] = [];
      if (segs.length > 0) {
        const set = new Set<string>();
        for (const seg of segs) {
          for (const sp of seg.specialties) {
            if (sp !== 'all' && specMap[sp]) set.add(sp);
          }
        }
        daySpecs = Array.from(set);
      } else if (fallbackSpecsPerDay[curStudyIdx]?.length > 0) {
        daySpecs = fallbackSpecsPerDay[curStudyIdx];
      }
      if (daySpecs.length === 0) {
        daySpecs = rankedSpecs.slice(0, 4).map((s) => s.id);
      }

      // Compute practice questions budget for this day (always paired with video!)
      const minQuizMin = Math.min(
        Math.max(10, Math.round(minutesPerQuestion * 5)),
        Math.max(10, Math.round(effectiveDailyStudyMinutes * 0.25))
      );
      const rawQuizBudget = Math.max(minQuizMin, effectiveDailyStudyMinutes - videoMinutes);
      const targetQuestions = Math.max(5, Math.floor(rawQuizBudget / minutesPerQuestion));
      const quizMinutes = Math.round(targetQuestions * minutesPerQuestion);
      const targetSrs = Math.max(3, Math.round(targetQuestions * 0.25));
      const targetFlashcards = Math.max(4, Math.round(targetQuestions * 0.2));

      const { timeline, breakMinutes } = buildDailyTimeline({
        date: slot.date,
        startTime: cfg.reminderTime || '19:00',
        videoSegments: segs,
        targetQuestions,
        quizMinutes,
        minutesPerQuestion,
        quizStyle,
        specialties: daySpecs,
        specMap,
        autoBreakEnabled,
        breakIntervalMinutes,
        breakDurationMinutes,
      });

      // Record per-specialty coverage stats
      for (const sp of daySpecs) {
        specScheduledDates.get(sp)?.add(slot.date);
      }
      for (const seg of segs) {
        totalSegmentsCount += 1;
        if (completedMap[seg.segmentKey]) completedSegmentsCount += 1;
        for (const sp of seg.specialties) {
          if (sp === 'all' || !specMap[sp]) continue;
          specScheduledDates.get(sp)?.add(slot.date);
          const vMap = specVideosMap.get(sp)!;
          const existing = vMap.get(seg.videoId);
          if (existing) {
            existing.rawMin += seg.rawMinutes;
            existing.effMin += seg.effectiveMinutes;
            existing.segmentKeys.push(seg.segmentKey);
          } else {
            const origVid = videos.find((v) => v.videoId === seg.videoId);
            vMap.set(seg.videoId, {
              videoId: seg.videoId,
              title: seg.title,
              durationText: origVid?.durationText || formatDurationId(seg.rawMinutes),
              rawMin: seg.rawMinutes,
              effMin: seg.effectiveMinutes,
              isUkdiFeb27: seg.isUkdiFeb27,
              isSupplement: seg.isSupplement,
              url: origVid?.url || `https://www.youtube.com/watch?v=${seg.videoId}`,
              segmentKeys: [seg.segmentKey],
            });
          }
        }
      }

      const activeStudyMinutes = videoMinutes + quizMinutes;
      const totalWithBreakMinutes = activeStudyMinutes + breakMinutes;
      totalBreakAcrossStudyDays += breakMinutes;
      totalScheduledQuestions += targetQuestions;
      coverageCompleteDate = slot.date;

      const specNames = daySpecs.map((id) => specMap[id]?.shortName || id).join(' & ');
      const focusLabel = isIntensifOnly
        ? `Fase Intensif UKDI Feb 27 + ${targetQuestions} Soal Campuran`
        : segs.length > 0
        ? `Video ${specNames} + Latihan ${targetQuestions} Soal`
        : `Materi ${specNames} + Latihan ${targetQuestions} Soal`;

      days.push({
        date: slot.date,
        phase: isIntensifOnly ? 'Penguatan' : 'Fondasi',
        plannerPhase: isIntensifOnly ? 'intensif' : 'materi',
        isRestDay: false,
        dayNumber: slot.dayNumber,
        studySessionIndex: studyIdx,
        specialties: daySpecs,
        targetQuestions,
        targetSrs,
        targetFlashcards,
        estimatedMinutes: totalWithBreakMinutes,
        focusLabel,
        videoSegments: segs,
        videoMinutes,
        quizMinutes,
        breakMinutes,
        activeStudyMinutes,
        totalWithBreakMinutes,
        timeline,
        coveredSpecialtiesToday: isIntensifOnly ? [] : daySpecs,
      });
    } else {
      // Phase 2: Post-Coverage Continuous Drill ("Latihan Tanpa Batas")
      if (!drillPhaseStartDate) drillPhaseStartDate = slot.date;
      const drillIdx = curStudyIdx - coverageDaysCount;
      const isLastStudyDay = curStudyIdx === totalStudyDays - 1;
      const isTaperingDay = isLastStudyDay && totalStudyDays >= 10;

      const shifted = drillIdx + offset;
      let targetQuestions = Math.max(10, Math.floor(effectiveDailyStudyMinutes / minutesPerQuestion));
      let daySpecs: string[] = allSpecIds;
      let focusLabel = '';

      if (isTaperingDay) {
        targetQuestions = Math.min(20, Math.max(10, Math.floor((effectiveDailyStudyMinutes * 0.35) / minutesPerQuestion)));
        daySpecs = rankedSpecs.slice(0, 4).map((s) => s.id);
        focusLabel = 'Tapering H-1: Review Ringkas & Jaga Stamina Ujian';
      } else if (drillIdx % 4 === 3 && targetQuestions >= 40) {
        focusLabel = `Simulasi CBT / Try Out Campuran (${targetQuestions} Soal)`;
        daySpecs = allSpecIds;
      } else if (drillIdx % 2 === 0) {
        focusLabel = `Maraton Soal Baru 18 Stase (${targetQuestions} Soal)`;
        daySpecs = allSpecIds;
      } else {
        const weakPool = rankedSpecs.slice(0, 6);
        const s1 = weakPool[shifted % weakPool.length];
        const s2 = weakPool[(shifted + 2) % weakPool.length];
        daySpecs = s1 && s2 && s1.id !== s2.id ? [s1.id, s2.id] : weakPool.slice(0, 3).map((s) => s.id);
        focusLabel = `Drill Fokus Titik Lemah: ${daySpecs.map((id) => specMap[id]?.shortName || id).join(' & ')} (${targetQuestions} Soal)`;
      }

      const quizMinutes = Math.round(targetQuestions * minutesPerQuestion);
      const targetSrs = Math.max(5, Math.round(targetQuestions * 0.3));
      const targetFlashcards = isTaperingDay ? 10 : Math.max(5, Math.round(targetQuestions * 0.15));

      const { timeline, breakMinutes } = buildDailyTimeline({
        date: slot.date,
        startTime: cfg.reminderTime || '19:00',
        videoSegments: [],
        targetQuestions,
        quizMinutes,
        minutesPerQuestion,
        quizStyle: drillIdx % 4 === 3 && !isTaperingDay && targetQuestions >= 40 ? 'cbt_timed' : quizStyle,
        specialties: daySpecs,
        specMap,
        autoBreakEnabled,
        breakIntervalMinutes,
        breakDurationMinutes,
        isTaperingDay,
      });

      const activeStudyMinutes = quizMinutes;
      const totalWithBreakMinutes = activeStudyMinutes + breakMinutes;
      totalBreakAcrossStudyDays += breakMinutes;
      totalScheduledQuestions += targetQuestions;

      days.push({
        date: slot.date,
        phase: 'Simulasi',
        plannerPhase: 'drill',
        isRestDay: false,
        isTaperingDay,
        dayNumber: slot.dayNumber,
        studySessionIndex: studyIdx,
        specialties: daySpecs,
        targetQuestions,
        targetSrs,
        targetFlashcards,
        estimatedMinutes: totalWithBreakMinutes,
        focusLabel,
        videoSegments: [],
        videoMinutes: 0,
        quizMinutes,
        breakMinutes,
        activeStudyMinutes,
        totalWithBreakMinutes,
        timeline,
        coveredSpecialtiesToday: [],
      });
    }
  }

  // 6. Build 18-Specialty Coverage Summary
  const coverageBySpecialty: SpecialtyCoverageStatus[] = specialties.map((sp) => {
    const dates = Array.from(specScheduledDates.get(sp.id) || []).sort();
    const vList = Array.from(specVideosMap.get(sp.id)?.values() || []);
    const segKeys = vList.flatMap((v) => v.segmentKeys);
    const doneSegs = segKeys.filter((k) => Boolean(completedMap[k])).length;
    const hasUkdi = vList.some((v) => v.isUkdiFeb27);
    const hasSupp = vList.some((v) => v.isSupplement);
    const primarySourceLabel =
      hasUkdi && hasSupp
        ? 'UKDI Feb 27 + Mediko Nov 26'
        : hasUkdi
        ? 'UKDI Feb 27'
        : hasSupp
        ? 'Mediko Nov 26 (Pelengkap)'
        : 'Ensiklopedia + Bank Soal';

    const answeredInSpec = Object.values(progress.srs).filter((r) => r.specialty === sp.id).length;

    return {
      specialtyId: sp.id,
      shortName: sp.shortName,
      name: sp.name,
      color: sp.color,
      weight: sp.weight,
      totalVideos: vList.length,
      totalSegments: segKeys.length,
      completedSegments: doneSegs,
      totalVideoMinutes: vList.reduce((a, v) => a + v.rawMin, 0),
      effectiveVideoMinutes: vList.reduce((a, v) => a + v.effMin, 0),
      scheduledDates: dates,
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
      primarySourceLabel,
      videos: vList.map((v) => ({
        videoId: v.videoId,
        title: v.title,
        durationText: v.durationText,
        isUkdiFeb27: v.isUkdiFeb27,
        isSupplement: v.isSupplement,
        url: v.url,
        segmentKeys: v.segmentKeys,
      })),
      answeredQuestions: answeredInSpec,
      totalAvailableQuestions: sp.activeCount ?? sp.questionCount,
    };
  });

  const scheduledSpecialtiesCount = coverageBySpecialty.filter(
    (c) => c.scheduledDates.length > 0
  ).length;
  const effectiveDailyBreakMinutes =
    totalStudyDays > 0 ? Math.round(totalBreakAcrossStudyDays / totalStudyDays) : 0;

  const reachedDrillDate = Boolean(drillPhaseStartDate && startDate >= drillPhaseStartDate);
  const allVideosChecked = totalSegmentsCount > 0 && completedSegmentsCount >= totalSegmentsCount;

  return {
    examDate: cfg.examDate,
    startDate,
    daysUntilExam,
    totalCalendarDays,
    totalStudyDays,
    totalRestDays,
    coverageDaysCount,
    drillDaysCount,
    coverageCompleteDate,
    drillPhaseStartDate,
    effectiveDailyStudyMinutes,
    effectiveDailyBreakMinutes,
    effectiveDailyTotalMinutes: effectiveDailyStudyMinutes + effectiveDailyBreakMinutes,
    autoRecommendedStudyMinutes,
    totalVideoRawMinutes,
    totalVideoEffectiveMinutes,
    totalVideoCount: curriculum.length,
    totalVideoSegments: totalSegmentsCount,
    completedVideoSegmentsCount: completedSegmentsCount,
    allMaterialsCoveredByProgress: allVideosChecked || reachedDrillDate,
    allSpecialtiesScheduled: scheduledSpecialtiesCount === specialties.length,
    scheduledSpecialtiesCount,
    totalScheduledQuestions,
    minutesPerQuestion,
    quizStyle,
    videoSpeed,
    workloadLevel,
    workloadNote,
    days,
    coverageBySpecialty,
  };
}

/** Export Study Planner days into Google Calendar (.ics) including video titles, question pace & auto breaks. */
export function buildPlannerICSFile(plan: StudyPlanResult, reminderTime: string): string {
  const [hh, mm] = (reminderTime || '19:00').split(':').map((x) => Number(x) || 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UKMPPD Active Mastery Study Planner//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const day of plan.days.slice(0, 90)) {
    if (day.isRestDay) continue;
    const dtStr = day.date.replace(/-/g, '');
    const startStr = `${dtStr}T${pad(hh)}${pad(mm)}00`;
    const startTotalMin = hh * 60 + mm;
    const durationMin = Math.max(15, Math.round(day.totalWithBreakMinutes || day.estimatedMinutes || 60));
    const endTotalMin = Math.min(23 * 60 + 59, startTotalMin + durationMin);
    const endHour = Math.floor(endTotalMin / 60);
    const endMin = endTotalMin % 60;
    const endStr = `${dtStr}T${pad(endHour)}${pad(endMin)}00`;

    const videoSummary =
      day.videoSegments.length > 0
        ? `Video: ${day.videoSegments
            .map((v) => `${v.title} (${v.startTs}-${v.endTs})`)
            .join('; ')} | `
        : '';
    const breakInfo = day.breakMinutes > 0 ? ` + Auto Istirahat ${day.breakMinutes} mnt` : '';
    const phaseTag =
      day.plannerPhase === 'drill'
        ? 'Drill Maksimal'
        : day.plannerPhase === 'intensif'
        ? 'Intensif'
        : 'Materi';

    lines.push(
      'BEGIN:VEVENT',
      `UID:ukmppd-planner-${dtStr}@activemastery.local`,
      `DTSTART:${startStr}`,
      `DTEND:${endStr}`,
      `SUMMARY:[Study Planner - ${phaseTag}] ${day.focusLabel}`,
      `DESCRIPTION:${videoSummary}Latihan ${day.targetQuestions} soal (${plan.minutesPerQuestion} mnt/soal = ${day.quizMinutes} mnt)${breakInfo}.`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:Waktunya Study Planner UKMPPD: ${day.focusLabel}`,
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
