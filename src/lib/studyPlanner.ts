import { computeSpecialtyStats } from './srs';
import { addDaysISO, daysBetweenISO, todayISO } from './storage';
import type {
  ExamCountdown,
  PlannerAdaptiveStatus,
  PlannerQuizStyle,
  PlannerTimelineBlock,
  PlannerVideoSegment,
  SpecialtyCoverageStatus,
  SpecialtyMeta,
  StudyPlanConfig,
  StudyPlannerDay,
  StudyPlanLiveMetrics,
  StudyPlanResult,
  UserProgress,
  VideoItem,
  VideoWatchInterval,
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

/** Ultra-compact Indonesian duration for dense 3-column mobile cards (e.g. "102j 17m", "4j 59m", "45m"). */
export function formatCompactDurationId(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}j ${m}m`;
  if (h > 0) return `${h}j`;
  return `${m}m`;
}

/** Format minutes-from-midnight into HH:mm (wraps cleanly past 24:00). */
export function formatClockMinutes(totalMinFromMidnight: number): string {
  const wrapped = ((Math.round(totalMinFromMidnight) % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Local YYYY-MM-DD derived from a millisecond timestamp (no UTC drift). */
export function localDateISOFromMs(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Format timestamp into HH:mm:ss local clock string for live update status indicators. */
export function formatClockWithSeconds(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/** Parse HH:mm safely into minutes from midnight [60..1439]. */
export function parseTimeToMinutes(hhmm: string | undefined, fallbackMin: number): number {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return fallbackMin;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallbackMin;
  return clamp(h * 60 + m, 60, 1439);
}

/**
 * Real-time countdown until UKMPPD exam morning (08:00 local time on examDateISO).
 * Uses native Temporal.ZonedDateTime when available (DST-safe), falling back cleanly to local Date.
 */
export function computeExamCountdown(
  examDateISO: string,
  nowMs = Date.now(),
  includeSeconds = true
): ExamCountdown {
  let remainingSec = 0;

  try {
    const TemporalAny = (
      globalThis as unknown as {
        Temporal?: {
          Now: { timeZoneId: () => string };
          Instant: {
            fromEpochMilliseconds: (ms: number) => {
              toZonedDateTimeISO: (tz: string) => {
                until: (
                  other: unknown,
                  opts: { largestUnit: string; smallestUnit: string }
                ) => { total: (unit: string) => number };
              };
            };
          };
          PlainDate: {
            from: (iso: string) => {
              toZonedDateTime: (opts: { timeZone: string; plainTime: string }) => unknown;
            };
          };
        };
      }
    ).Temporal;

    if (TemporalAny && /^\d{4}-\d{2}-\d{2}$/.test(examDateISO)) {
      const tz = TemporalAny.Now.timeZoneId();
      const nowZdt = TemporalAny.Instant.fromEpochMilliseconds(Math.floor(nowMs)).toZonedDateTimeISO(tz);
      const examZdt = TemporalAny.PlainDate.from(examDateISO).toZonedDateTime({
        timeZone: tz,
        plainTime: '08:00:00',
      });
      const diff = nowZdt.until(examZdt, { largestUnit: 'second', smallestUnit: 'second' });
      remainingSec = Math.max(0, Math.floor(diff.total('second')));
    } else {
      throw new Error('fallback');
    }
  } catch {
    const [y, m, d] = (examDateISO || '').split('-').map(Number);
    if (y && m && d) {
      const targetMs = new Date(y, m - 1, d, 8, 0, 0, 0).getTime();
      remainingSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
    }
  }

  const isExamReached = remainingSec <= 0;
  const days = Math.floor(remainingSec / 86400);
  const hours = Math.floor((remainingSec % 86400) / 3600);
  const minutes = Math.floor((remainingSec % 3600) / 60);
  const seconds = remainingSec % 60;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const formattedShort = isExamReached
    ? 'Hari Ujian!'
    : includeSeconds
    ? `${days} hr ${pad2(hours)}j ${pad2(minutes)}m ${pad2(seconds)}d`
    : `${days} hr ${pad2(hours)}j ${pad2(minutes)}m`;

  const isoDuration = `P${days}DT${hours}H${minutes}M${seconds}S`;

  return {
    totalRemainingSec: remainingSec,
    days,
    hours,
    minutes,
    seconds,
    isExamReached,
    formattedShort,
    isoDuration,
  };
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

// ---------------------------------------------------------------------------
// Adaptive Interval Helpers (Video Watch Progress)
// ---------------------------------------------------------------------------

/** Merge overlapping or near-adjacent [startSec, endSec] spans (tolerance 60s). */
export function mergeWatchSpans(
  spans: Array<{ startSec: number; endSec: number }>,
  totalSec: number
): Array<{ startSec: number; endSec: number }> {
  const cleaned = spans
    .map((s) => ({
      startSec: clamp(Math.floor(s.startSec), 0, totalSec),
      endSec: clamp(Math.ceil(s.endSec), 0, totalSec),
    }))
    .filter((s) => s.endSec > s.startSec)
    .sort((a, b) => a.startSec - b.startSec);

  const merged: Array<{ startSec: number; endSec: number }> = [];
  for (const cur of cleaned) {
    const prev = merged[merged.length - 1];
    if (prev && cur.startSec <= prev.endSec + 60) {
      prev.endSec = Math.max(prev.endSec, cur.endSec);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

/** Return total watched seconds for a video (optionally filtering to intervals completed before a cutoff date). */
export function getWatchedSecondsForVideo(
  intervals: VideoWatchInterval[] | undefined,
  totalSec: number,
  cutoff?: { beforeDate: string; includeCutoffDate: boolean }
): number {
  if (!intervals || intervals.length === 0) return 0;
  const filtered = cutoff
    ? intervals.filter((iv) =>
        cutoff.includeCutoffDate
          ? iv.completedAt <= cutoff.beforeDate
          : iv.completedAt < cutoff.beforeDate
      )
    : intervals;
  const merged = mergeWatchSpans(filtered, totalSec);
  return merged.reduce((acc, s) => acc + (s.endSec - s.startSec), 0);
}

/** Compute remaining unwatched [startSec, endSec] spans for a video, dropping tiny <2-min slivers. */
export function getUnwatchedSpansForVideo(
  intervals: VideoWatchInterval[] | undefined,
  totalSec: number,
  cutoff: { beforeDate: string; includeCutoffDate: boolean }
): Array<{ startSec: number; endSec: number }> {
  if (!intervals || intervals.length === 0) {
    return [{ startSec: 0, endSec: totalSec }];
  }
  const relevant = intervals.filter((iv) =>
    cutoff.includeCutoffDate
      ? iv.completedAt <= cutoff.beforeDate
      : iv.completedAt < cutoff.beforeDate
  );
  if (relevant.length === 0) {
    return [{ startSec: 0, endSec: totalSec }];
  }
  const merged = mergeWatchSpans(relevant, totalSec);
  const remaining: Array<{ startSec: number; endSec: number }> = [];
  let cursor = 0;
  for (const w of merged) {
    if (w.startSec - cursor >= 120) {
      remaining.push({ startSec: cursor, endSec: w.startSec });
    }
    cursor = Math.max(cursor, w.endSec);
  }
  if (totalSec - cursor >= 120) {
    remaining.push({ startSec: cursor, endSec: totalSec });
  }
  return remaining;
}

/** Check whether a scheduled video segment has been marked watched in UserProgress. */
export function isSegmentWatched(
  seg: Pick<PlannerVideoSegment, 'segmentKey' | 'videoId' | 'startSec' | 'endSec'>,
  progress: Pick<UserProgress, 'completedVideoSegments' | 'videoWatchRecords'>
): boolean {
  if (progress.completedVideoSegments?.[seg.segmentKey]) return true;
  const intervals = progress.videoWatchRecords?.[seg.videoId];
  if (!intervals || intervals.length === 0) return false;
  const segLen = Math.max(1, seg.endSec - seg.startSec);
  const merged = mergeWatchSpans(intervals, Math.max(seg.endSec, 1));
  let covered = 0;
  for (const iv of merged) {
    const lo = Math.max(seg.startSec, iv.startSec);
    const hi = Math.min(seg.endSec, iv.endSec);
    if (hi > lo) covered += hi - lo;
  }
  return covered / segLen >= 0.85;
}

/** Pure immutable toggle of a video segment's watch interval inside UserProgress. */
export function toggleVideoSegmentInProgress(
  prev: UserProgress,
  seg: Pick<PlannerVideoSegment, 'segmentKey' | 'videoId' | 'startSec' | 'endSec'>,
  today = todayISO()
): UserProgress {
  const watched = isSegmentWatched(seg, prev);
  const nextSegMap = { ...(prev.completedVideoSegments || {}) };
  const nextRecs = { ...(prev.videoWatchRecords || {}) };
  const curList = [...(nextRecs[seg.videoId] || [])];

  if (watched) {
    delete nextSegMap[seg.segmentKey];
    // Subtract [seg.startSec, seg.endSec] from existing intervals
    const trimmed: VideoWatchInterval[] = [];
    for (const iv of curList) {
      if (iv.endSec <= seg.startSec || iv.startSec >= seg.endSec) {
        trimmed.push(iv);
      } else {
        if (iv.startSec < seg.startSec - 30) {
          trimmed.push({ ...iv, endSec: seg.startSec });
        }
        if (iv.endSec > seg.endSec + 30) {
          trimmed.push({ ...iv, startSec: seg.endSec });
        }
      }
    }
    if (trimmed.length > 0) nextRecs[seg.videoId] = trimmed;
    else delete nextRecs[seg.videoId];
  } else {
    nextSegMap[seg.segmentKey] = today;
    curList.push({
      startSec: seg.startSec,
      endSec: seg.endSec,
      completedAt: today,
      source: 'segment',
    });
    nextRecs[seg.videoId] = curList;
  }

  return {
    ...prev,
    completedVideoSegments: nextSegMap,
    videoWatchRecords: nextRecs,
  };
}

/** Pure immutable toggle of an entire video (e.g., from the 18 Stase coverage tab). */
export function toggleFullVideoInProgress(
  prev: UserProgress,
  videoId: string,
  durationSec: number,
  today = todayISO()
): UserProgress {
  const totalSec = Math.max(600, Math.round(durationSec || 3600));
  const curWatched = getWatchedSecondsForVideo(prev.videoWatchRecords?.[videoId], totalSec);
  const isFullDone = curWatched >= totalSec - 120;
  const nextSegMap = { ...(prev.completedVideoSegments || {}) };
  const nextRecs = { ...(prev.videoWatchRecords || {}) };

  // Clear stale segment keys for this videoId
  for (const k of Object.keys(nextSegMap)) {
    if (k.startsWith(`${videoId}#`)) {
      delete nextSegMap[k];
    }
  }

  if (isFullDone) {
    delete nextRecs[videoId];
  } else {
    nextRecs[videoId] = [{ startSec: 0, endSec: totalSec, completedAt: today, source: 'full' }];
    nextSegMap[`${videoId}#1`] = today;
  }

  return {
    ...prev,
    completedVideoSegments: nextSegMap,
    videoWatchRecords: nextRecs,
  };
}

// ---------------------------------------------------------------------------
// Curriculum & Chunk Packing
// ---------------------------------------------------------------------------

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
  spanEndSec: number
): number {
  const minPieceSec = 15 * 60;
  const minLeftoverSec = 15 * 60;
  const lowBound = cursorSec + minPieceSec;
  const highBound = spanEndSec - minLeftoverSec;
  if (lowBound >= highBound) {
    return spanEndSec;
  }
  const clampedIdeal = clamp(idealEndSec, lowBound, highBound);

  const chapters = video.chapters || [];
  let bestSec = Math.round(clampedIdeal / 300) * 300;
  bestSec = clamp(bestSec, lowBound, highBound);

  if (chapters.length > 0) {
    let bestDist = 10 * 60 + 1;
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

interface UnwatchedQueueSpan {
  entry: CurriculumVideoEntry;
  cursorSec: number;
  endSec: number;
}

/** Pack remaining unwatched video spans smoothly across `coverageDayCount` study days without dropping any video. */
function packUnwatchedSpansAcrossDays(
  spans: UnwatchedQueueSpan[],
  coverageDayCount: number,
  videoSpeed: number
): PlannerVideoSegment[][] {
  const buckets: PlannerVideoSegment[][] = Array.from({ length: Math.max(0, coverageDayCount) }, () => []);
  if (spans.length === 0 || coverageDayCount <= 0) return buckets;

  const queue: UnwatchedQueueSpan[] = spans.map((s) => ({ ...s }));
  const remainingEffMinutes = () =>
    queue.reduce((acc, item) => acc + Math.max(0, item.endSec - item.cursorSec) / 60 / videoSpeed, 0);

  const segmentsByVideoId = new Map<string, PlannerVideoSegment[]>();

  let qIdx = 0;
  for (let dayIdx = 0; dayIdx < coverageDayCount && qIdx < queue.length; dayIdx += 1) {
    const daysLeft = coverageDayCount - dayIdx;
    const remTotalMin = remainingEffMinutes();
    const dayTargetMin = daysLeft === 1 ? Infinity : Math.max(20, Math.ceil(remTotalMin / daysLeft));
    let usedMin = 0;

    while (qIdx < queue.length) {
      const cur = queue[qIdx];
      const remSec = cur.endSec - cur.cursorSec;
      const remEffMin = remSec / 60 / videoSpeed;

      if (daysLeft === 1) {
        const seg = createSegment(cur.entry, cur.cursorSec, cur.endSec, videoSpeed);
        buckets[dayIdx].push(seg);
        pushSegMap(segmentsByVideoId, cur.entry.video.videoId, seg);
        cur.cursorSec = cur.endSec;
        qIdx += 1;
        continue;
      }

      const spaceLeft = dayTargetMin - usedMin;
      if (spaceLeft < 18 && usedMin > 0) {
        break;
      }

      const leftoverAfterFit = remEffMin - spaceLeft;
      if (remEffMin <= spaceLeft * 1.18 || leftoverAfterFit < 20) {
        const seg = createSegment(cur.entry, cur.cursorSec, cur.endSec, videoSpeed);
        buckets[dayIdx].push(seg);
        pushSegMap(segmentsByVideoId, cur.entry.video.videoId, seg);
        usedMin += seg.effectiveMinutes;
        cur.cursorSec = cur.endSec;
        qIdx += 1;
        if (usedMin >= dayTargetMin * 0.92) break;
      } else {
        const idealEndSec = cur.cursorSec + Math.round(spaceLeft * videoSpeed * 60);
        const cutSec = snapCutSecToChapter(cur.entry.video, cur.cursorSec, idealEndSec, cur.endSec);
        const seg = createSegment(cur.entry, cur.cursorSec, cutSec, videoSpeed);
        buckets[dayIdx].push(seg);
        pushSegMap(segmentsByVideoId, cur.entry.video.videoId, seg);
        usedMin += seg.effectiveMinutes;
        cur.cursorSec = cutSec;
        if (cur.cursorSec >= cur.endSec - 60) {
          qIdx += 1;
        }
        break;
      }
    }
  }

  for (const list of segmentsByVideoId.values()) {
    const totalParts = list.length;
    list.forEach((seg, i) => {
      seg.partIndex = i + 1;
      seg.totalParts = totalParts;
      seg.segmentKey = `${seg.videoId}#${Math.floor(seg.startSec)}-${Math.floor(seg.endSec)}`;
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
    segmentKey: `${entry.video.videoId}#${Math.floor(startSec)}-${Math.floor(endSec)}`,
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
 * Real-Time Adaptive Smart Study Planner Engine (v2.6.3):
 * - Automatically recalculates from `nowMs` using ONLY unwatched video intervals & remaining questions:
 *   * Missed target / fell behind -> unfinished videos automatically stay in queue & redistribute
 *     across fewer remaining study days (raising Auto daily hours or extending coverage date in Manual)
 *     while STILL guaranteeing 18/18 stase before exam day.
 *   * Real-Time Mode -> continuously recalculates remaining study time today, live timeline clocks
 *     starting from NOW (`HH:mm`), remaining usable time until daily cutoff, overflow spill-over
 *     projection, and instantly prunes full-video / future-day completions without hiding today's
 *     checked-off cards under the user's finger.
 */
export function buildStudyPlan(
  specialties: SpecialtyMeta[],
  progress: UserProgress,
  videos: VideoItem[],
  todayOverride?: string,
  nowMsOverride?: number
): StudyPlanResult {
  const cfg: StudyPlanConfig = progress.planConfig;
  const effectiveNowMs = nowMsOverride ?? Date.now();
  const startDate = todayOverride || localDateISOFromMs(effectiveNowMs);
  const nowDateObj = new Date(effectiveNowMs);
  const nowMinutesOfDay = nowDateObj.getHours() * 60 + nowDateObj.getMinutes();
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
  const realtimeAutoUpdate = cfg.realtimeAutoUpdate !== false;
  const dailyCutoffTime = cfg.dailyCutoffTime || '23:30';
  const dailyCutoffMinutes = parseTimeToMinutes(dailyCutoffTime, 23 * 60 + 30);
  const skipRestOfToday = cfg.skipRestOfTodayDate === startDate;
  const includeTodayInSkip = cfg.recalculateSkipTodayCompleted === startDate || skipRestOfToday;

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
  const todayWasActiveBeforeShift = Boolean(calendarSlots[0] && !calendarSlots[0].isRestDay);
  let todayIsShiftedToTomorrow = false;
  if (skipRestOfToday && calendarSlots.length > 1 && todayWasActiveBeforeShift) {
    calendarSlots[0].isRestDay = true;
    todayIsShiftedToTomorrow = true;
    // Ensure at least one future study day exists
    if (calendarSlots.slice(1).every((c) => c.isRestDay)) {
      calendarSlots[1].isRestDay = false;
    }
  }
  if (calendarSlots.every((c) => c.isRestDay) && calendarSlots.length > 0) {
    calendarSlots[0].isRestDay = false;
    todayIsShiftedToTomorrow = false;
  }

  const studyDayIndices = calendarSlots
    .map((slot, idx) => (slot.isRestDay ? -1 : idx))
    .filter((idx) => idx >= 0);
  const totalStudyDays = studyDayIndices.length;
  const totalRestDays = totalCalendarDays - totalStudyDays;

  // 2. Build prioritized 18-specialty video curriculum & subtract already-watched intervals
  const curriculum = buildPrioritizedVideoCurriculum(specialties, videos, {
    prioritizeUkdiFeb27,
    includeFaseIntensifVideos,
  });

  const watchRecords = progress.videoWatchRecords || {};

  // Identify head video(s) currently assigned to Today so checking a segment on Today's card
  // keeps its green checked badge visible for the rest of today, while ANY future video or
  // full-video check-off (18 Stase tab) prunes the queue instantaneously in real-time mode!
  const todayHeadVideoIds = new Set<string>();
  if (!includeTodayInSkip && realtimeAutoUpdate) {
    let headEffMin = 0;
    for (const entry of curriculum) {
      const totalSec = Math.max(600, entry.video.durationSec || 3600);
      const preSpans = getUnwatchedSpansForVideo(watchRecords[entry.video.videoId], totalSec, {
        beforeDate: startDate,
        includeCutoffDate: false,
      });
      const preSec = preSpans.reduce((acc, s) => acc + (s.endSec - s.startSec), 0);
      if (preSec <= 0) continue;
      todayHeadVideoIds.add(entry.video.videoId);
      headEffMin += preSec / 60 / videoSpeed;
      if (headEffMin >= 75) break;
    }
  }

  let totalVideoRawSec = 0;
  let watchedVideoRawSecAll = 0;
  let completedVideoCount = 0;
  let remainingVideoRawSecForPacking = 0;
  const unwatchedQueue: UnwatchedQueueSpan[] = [];
  const watchedSecByVideo = new Map<string, number>();

  for (const entry of curriculum) {
    const totalSec = Math.max(600, entry.video.durationSec || 3600);
    totalVideoRawSec += totalSec;

    // Total watched across all dates (including today) for real-time progress indicators
    const recs = watchRecords[entry.video.videoId];
    const watchedAll = getWatchedSecondsForVideo(recs, totalSec);
    watchedSecByVideo.set(entry.video.videoId, watchedAll);
    watchedVideoRawSecAll += watchedAll;
    if (watchedAll >= totalSec - 120) {
      completedVideoCount += 1;
    }

    const hasFullMarkToday = Boolean(
      recs?.some((iv) => iv.completedAt === startDate && iv.source === 'full')
    );
    const excludeTodayForVideo =
      includeTodayInSkip ||
      (realtimeAutoUpdate && (!todayHeadVideoIds.has(entry.video.videoId) || hasFullMarkToday));

    const spans = getUnwatchedSpansForVideo(recs, totalSec, {
      beforeDate: startDate,
      includeCutoffDate: excludeTodayForVideo,
    });
    for (const sp of spans) {
      unwatchedQueue.push({
        entry,
        cursorSec: sp.startSec,
        endSec: sp.endSec,
      });
      remainingVideoRawSecForPacking += sp.endSec - sp.startSec;
    }
  }

  const totalVideoRawMinutes = Math.round(totalVideoRawSec / 60);
  const totalVideoEffectiveMinutes = Math.round(totalVideoRawSec / 60 / videoSpeed);
  const watchedVideoRawMinutes = Math.round(watchedVideoRawSecAll / 60);
  const remainingVideoRawMinutes = Math.max(0, Math.round((totalVideoRawSec - watchedVideoRawSecAll) / 60));
  const remainingVideoEffectiveMinutes = Math.max(0, Math.round(remainingVideoRawMinutes / videoSpeed));
  const packingVideoEffectiveMinutes = Math.max(0, Math.round(remainingVideoRawSecForPacking / 60 / videoSpeed));
  const remainingVideoCount = Math.max(0, curriculum.length - completedVideoCount);
  const allVideosActuallyDone = curriculum.length > 0 && remainingVideoRawMinutes === 0;

  // 3. Determine coverage days vs Phase 2 Endless Drill days + adaptive daily study budget
  const desiredDrillDays =
    totalStudyDays >= 30
      ? Math.max(7, Math.round(totalStudyDays * 0.25))
      : totalStudyDays >= 12
      ? Math.max(3, Math.round(totalStudyDays * 0.2))
      : totalStudyDays >= 4
      ? Math.max(1, Math.floor(totalStudyDays * 0.2))
      : 0;

  let coverageDaysCount = 0;
  let effectiveDailyStudyMinutes = 120;
  let autoRecommendedStudyMinutes = 120;
  let workloadLevel: StudyPlanResult['workloadLevel'] = 'ideal';
  let workloadNote: string | undefined;

  if (unwatchedQueue.length === 0 && curriculum.length > 0) {
    // ALL videos already completed -> every remaining study day is pure Endless Drill!
    coverageDaysCount = 0;
    autoRecommendedStudyMinutes = Math.max(
      90,
      studyHoursMode === 'manual' ? clamp(Number(cfg.dailyMinutes) || 180, 30, 720) : 180
    );
    effectiveDailyStudyMinutes = autoRecommendedStudyMinutes;
    workloadLevel = effectiveDailyStudyMinutes <= 150 ? 'santai' : 'ideal';
  } else {
    let targetCoverageDays = Math.max(1, totalStudyDays - desiredDrillDays);
    const rawAutoVideoPerDay = packingVideoEffectiveMinutes / Math.max(1, targetCoverageDays);
    autoRecommendedStudyMinutes = Math.max(
      90,
      roundUpTo(rawAutoVideoPerDay / 0.72, 15)
    );

    // If remaining workload is very dense (e.g. missed days or near exam), expand coverage up to S-1 before pushing >7h/day
    if (autoRecommendedStudyMinutes > 420 && totalStudyDays >= 2) {
      targetCoverageDays = Math.max(targetCoverageDays, totalStudyDays - Math.min(2, totalStudyDays - 1));
      const altVidPerDay = packingVideoEffectiveMinutes / targetCoverageDays;
      autoRecommendedStudyMinutes = Math.max(90, roundUpTo(altVidPerDay / 0.78, 15));
    }

    effectiveDailyStudyMinutes = autoRecommendedStudyMinutes;
    coverageDaysCount = targetCoverageDays;

    if (studyHoursMode === 'manual') {
      const manualMin = clamp(Number(cfg.dailyMinutes) || 180, 30, 720);
      effectiveDailyStudyMinutes = manualMin;
      const manualVidBudgetPerDay = Math.max(20, Math.round(manualMin * 0.75));
      const neededCovDays =
        packingVideoEffectiveMinutes > 0
          ? Math.max(1, Math.ceil(packingVideoEffectiveMinutes / manualVidBudgetPerDay))
          : Math.min(totalStudyDays, Math.max(1, Math.ceil(specialties.length / 2)));

      if (neededCovDays <= totalStudyDays - desiredDrillDays) {
        coverageDaysCount = neededCovDays;
      } else if (neededCovDays <= totalStudyDays - 1 && totalStudyDays >= 2) {
        coverageDaysCount = neededCovDays;
      } else {
        coverageDaysCount = totalStudyDays >= 2 ? totalStudyDays - 1 : totalStudyDays;
        const minNeededPerDay = roundUpTo(
          (packingVideoEffectiveMinutes / Math.max(1, coverageDaysCount)) / 0.78,
          15
        );
        const shortfallMin = Math.max(0, minNeededPerDay - manualMin);
        if (shortfallMin > 15) {
          workloadLevel = minNeededPerDay > 420 ? 'ekstrem' : 'padat';
          workloadNote = `Target manual ${formatDurationId(manualMin)}/hari kurang ~${formatDurationId(shortfallMin)}/hari untuk menuntaskan sisa ${remainingVideoCount} video (${videoSpeed}×) sebelum ujian. Algoritma tetap memasukkan semua sisa stase — disarankan aktifkan Mode Auto atau kecepatan video 1,5×.`;
        }
      }
    }

    if (!workloadNote) {
      if (effectiveDailyStudyMinutes <= 150) {
        workloadLevel = 'santai';
      } else if (effectiveDailyStudyMinutes <= 300) {
        workloadLevel = 'ideal';
      } else if (effectiveDailyStudyMinutes <= 450) {
        workloadLevel = 'padat';
        workloadNote = `Jadwal intensif (${formatDurationId(effectiveDailyStudyMinutes)}/hari belajar aktif di ${videoSpeed}×). Kamu bisa naikkan kecepatan video ke 1,25×–1,5× untuk meringankan durasi nonton.`;
      } else {
        workloadLevel = 'ekstrem';
        workloadNote = `Waktu menuju ujian sangat mepet (H-${daysUntilExam}). Seluruh sisa materi 18/18 stase tetap dipetakan — sangat disarankan kecepatan video 1,5×–2× atau prioritaskan subtopik terlemah.`;
      }
    }
  }

  const drillDaysCount = Math.max(0, totalStudyDays - coverageDaysCount);

  // 4. Pack remaining unwatched video spans across `coverageDaysCount` study days
  const packedVideoBuckets = packUnwatchedSpansAcrossDays(
    unwatchedQueue,
    coverageDaysCount,
    videoSpeed
  );

  // Fallback when videos catalog hasn't loaded yet
  const fallbackSpecsPerDay: string[][] = Array.from({ length: Math.max(0, coverageDaysCount) }, () => []);
  if (curriculum.length === 0 && specialties.length > 0 && coverageDaysCount > 0) {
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

  let studyIdx = 0;
  let totalBreakAcrossStudyDays = 0;
  let totalScheduledQuestions = 0;
  let coverageCompleteDate = startDate;
  let drillPhaseStartDate: string | null = null;
  let totalSegmentsCount = 0;
  let completedSegmentsCount = 0;

  const specScheduledDates = new Map<string, Set<string>>();
  const specSegmentKeys = new Map<string, Map<string, string[]>>();
  for (const s of specialties) {
    specScheduledDates.set(s.id, new Set());
    specSegmentKeys.set(s.id, new Map());
  }

  const offset = progress.scheduleOffsetDays || 0;

  for (let slotIdx = 0; slotIdx < calendarSlots.length; slotIdx += 1) {
    const slot = calendarSlots[slotIdx];
    if (slot.isRestDay) {
      const isShiftedToday = slotIdx === 0 && todayIsShiftedToTomorrow;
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
        focusLabel: isShiftedToday
          ? 'Sisa Hari Ini Digeser ke Besok (Rekalkulasi Otomatis)'
          : 'Hari Istirahat Otomatis (Recovery & Konsolidasi Memori)',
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
            title: isShiftedToday ? 'Sisa Materi Digeser ke Besok' : 'Hari Istirahat Otomatis',
            subtitle: isShiftedToday
              ? 'Seluruh sisa video & soal yang belum selesai otomatis dibagi ulang ke hari belajar besok s.d. H-1.'
              : 'Tanpa target materi baru. Istirahat cukup menjaga retensi jangka panjang; opsional review 5–10 SRS santai.',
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

      for (const sp of daySpecs) {
        specScheduledDates.get(sp)?.add(slot.date);
      }
      for (const seg of segs) {
        totalSegmentsCount += 1;
        if (isSegmentWatched(seg, progress)) completedSegmentsCount += 1;
        for (const sp of seg.specialties) {
          if (sp === 'all' || !specMap[sp]) continue;
          specScheduledDates.get(sp)?.add(slot.date);
          const vSegMap = specSegmentKeys.get(sp)!;
          const arr = vSegMap.get(seg.videoId) || [];
          arr.push(seg.segmentKey);
          vSegMap.set(seg.videoId, arr);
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

  // 6. Build 18-Specialty Coverage Summary from FULL curriculum + watched intervals
  const coverageBySpecialty: SpecialtyCoverageStatus[] = specialties.map((sp) => {
    const dates = Array.from(specScheduledDates.get(sp.id) || []).sort();
    const specEntries = curriculum.filter(
      (c) => !c.isFaseIntensif && c.effectiveSpecialties.includes(sp.id)
    );
    const vSegMap = specSegmentKeys.get(sp.id)!;

    let totalSpecRawSec = 0;
    let watchedSpecRawSec = 0;
    const vidSummaries = specEntries.map((c) => {
      const durSec = Math.max(600, c.video.durationSec || 3600);
      const wSec = watchedSecByVideo.get(c.video.videoId) || 0;
      totalSpecRawSec += durSec;
      watchedSpecRawSec += Math.min(durSec, wSec);
      return {
        videoId: c.video.videoId,
        title: cleanVideoTitle(c.video.title),
        durationText: c.video.durationText || formatDurationId(Math.round(durSec / 60)),
        durationSec: durSec,
        watchedSec: Math.min(durSec, wSec),
        isUkdiFeb27: c.isUkdiFeb27,
        isSupplement: c.isSupplement,
        url: c.video.url || `https://www.youtube.com/watch?v=${c.video.videoId}`,
        segmentKeys: vSegMap.get(c.video.videoId) || [],
      };
    });

    const isCompleted = totalSpecRawSec > 0 && watchedSpecRawSec >= totalSpecRawSec - 120 * Math.max(1, specEntries.length);
    const hasUkdi = vidSummaries.some((v) => v.isUkdiFeb27);
    const hasSupp = vidSummaries.some((v) => v.isSupplement);
    const primarySourceLabel =
      hasUkdi && hasSupp
        ? 'UKDI Feb 27 + Mediko Nov 26'
        : hasUkdi
        ? 'UKDI Feb 27'
        : hasSupp
        ? 'Mediko Nov 26 (Pelengkap)'
        : 'Ensiklopedia + Bank Soal';

    const answeredInSpec = Object.values(progress.srs).filter((r) => r.specialty === sp.id).length;
    const allSegKeys = vidSummaries.flatMap((v) => v.segmentKeys);
    const completedSegsInSpec = allSegKeys.filter((k) => Boolean(progress.completedVideoSegments?.[k])).length;

    return {
      specialtyId: sp.id,
      shortName: sp.shortName,
      name: sp.name,
      color: sp.color,
      weight: sp.weight,
      totalVideos: vidSummaries.length,
      totalSegments: allSegKeys.length,
      completedSegments: completedSegsInSpec,
      watchedVideoMinutes: Math.round(watchedSpecRawSec / 60),
      totalVideoMinutes: Math.round(totalSpecRawSec / 60),
      effectiveVideoMinutes: Math.round(totalSpecRawSec / 60 / videoSpeed),
      scheduledDates: dates,
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
      isCompleted,
      primarySourceLabel,
      videos: vidSummaries,
      answeredQuestions: answeredInSpec,
      totalAvailableQuestions: sp.activeCount ?? sp.questionCount,
    };
  });

  const scheduledSpecialtiesCount = coverageBySpecialty.filter(
    (c) => c.scheduledDates.length > 0 || c.isCompleted
  ).length;
  const effectiveDailyBreakMinutes =
    totalStudyDays > 0 ? Math.round(totalBreakAcrossStudyDays / totalStudyDays) : 0;

  const overallVideoProgressPct =
    totalVideoRawSec > 0
      ? Math.min(100, Math.round((watchedVideoRawSecAll / totalVideoRawSec) * 100))
      : 0;

  const reachedDrillDate = Boolean(drillPhaseStartDate && startDate >= drillPhaseStartDate);
  const allSegmentsChecked = totalSegmentsCount > 0 && completedSegmentsCount >= totalSegmentsCount;
  const allMaterialsCoveredByProgress =
    allVideosActuallyDone || allSegmentsChecked || reachedDrillDate;

  // 7. Compute Adaptive Recalculation Status & Human-Friendly Message
  let adaptiveStatus: PlannerAdaptiveStatus = 'on_track';
  let adaptiveMessage = '';

  if (allMaterialsCoveredByProgress) {
    adaptiveStatus = 'completed';
    adaptiveMessage = `Seluruh 18/18 stase & materi video telah tuntas! Semua ${drillDaysCount} hari tersisa otomatis dialihkan ke Fase Latihan Tanpa Batas.`;
  } else {
    const anchor = cfg.planAnchorDate || startDate;
    const elapsedDays = Math.max(0, daysBetweenISO(anchor, startDate));
    const totalAnchorSpan = Math.max(1, daysBetweenISO(anchor, cfg.examDate));
    const expectedCoverageRatio = Math.min(
      1,
      elapsedDays / Math.max(1, Math.round(totalAnchorSpan * 0.75))
    );
    const actualRatio = totalVideoRawSec > 0 ? watchedVideoRawSecAll / totalVideoRawSec : 0;

    if (elapsedDays > 0 && actualRatio < expectedCoverageRatio - 0.04) {
      adaptiveStatus = 'behind';
      const paceHint =
        studyHoursMode === 'auto'
          ? `target disesuaikan menjadi ${formatDurationId(effectiveDailyStudyMinutes)}/hari`
          : `target tuntas materi disesuaikan ke ${formatDateId(coverageCompleteDate)}`;
      adaptiveMessage = `Jadwal otomatis direkalkulasi: sisa ${remainingVideoCount} video (${formatDurationId(
        remainingVideoEffectiveMinutes
      )}) dibagi ulang ke ${coverageDaysCount} hari belajar tersisa (${paceHint}) agar 18/18 stase tetap tercover sebelum ujian.`;
    } else if (
      (elapsedDays > 0 && actualRatio > expectedCoverageRatio + 0.05) ||
      (elapsedDays === 0 && actualRatio >= 0.04)
    ) {
      adaptiveStatus = 'ahead';
      adaptiveMessage = `Lebih cepat dari target (${overallVideoProgressPct}% video selesai)! Sisa materi otomatis dihitung ulang sehingga beban harian lebih ringan & fase Latihan Tanpa Batas lebih leluasa (${drillDaysCount} hari).`;
    } else {
      adaptiveStatus = 'on_track';
      adaptiveMessage =
        'Mode adaptif aktif: setiap kali ada target video/soal yang terlewat atau selesai lebih cepat, sistem otomatis merekalkulasi sisa jadwal ke hari belajar yang tersisa agar 18/18 stase tetap tercover.';
    }
  }

  // 8. Compute Real-Time Live Remaining Metrics (updated continuously on clock ticks & progress edits)
  const todayDay = days[0] || null;
  const nowClock = formatClockMinutes(nowMinutesOfDay);
  const remainingMinutesUntilCutoffToday = Math.max(0, dailyCutoffMinutes - nowMinutesOfDay);
  const todayQuestionsDone = progress.dailyLogs[startDate]?.answered || 0;

  let todayVideoSegmentsTotal = 0;
  let todayVideoSegmentsRemaining = 0;
  let todayRemainingVideoMinutes = 0;
  let todayQuestionsTarget = 0;
  let todayQuestionsRemaining = 0;
  let todayRemainingQuizMinutes = 0;
  let todayRemainingBreakMinutes = 0;
  let todayRemainingActiveMinutes = 0;
  let todayRemainingTotalMinutes = 0;
  let todayCompletionPct = 100;
  let estimatedFinishClock = nowClock;
  let finishesPastMidnight = false;
  let todayOverflowMinutes = 0;
  let todayLiveTimeline: PlannerTimelineBlock[] = [];

  if (todayDay && !todayDay.isRestDay) {
    todayVideoSegmentsTotal = todayDay.videoSegments.length;
    const remSegments = todayDay.videoSegments.filter((seg) => !isSegmentWatched(seg, progress));
    todayVideoSegmentsRemaining = remSegments.length;
    todayRemainingVideoMinutes = remSegments.reduce((acc, s) => acc + s.effectiveMinutes, 0);
    todayQuestionsTarget = todayDay.targetQuestions;
    todayQuestionsRemaining = Math.max(0, todayQuestionsTarget - todayQuestionsDone);
    todayRemainingQuizMinutes = Math.round(todayQuestionsRemaining * minutesPerQuestion);
    todayRemainingActiveMinutes = todayRemainingVideoMinutes + todayRemainingQuizMinutes;

    if (todayRemainingActiveMinutes > 0) {
      const liveTl = buildDailyTimeline({
        date: startDate,
        startTime: nowClock,
        videoSegments: remSegments,
        targetQuestions: todayQuestionsRemaining,
        quizMinutes: todayRemainingQuizMinutes,
        minutesPerQuestion,
        quizStyle: todayDay.plannerPhase === 'drill' && todayDay.isTaperingDay ? quizStyle : quizStyle,
        specialties: todayDay.specialties,
        specMap,
        autoBreakEnabled,
        breakIntervalMinutes,
        breakDurationMinutes,
        isTaperingDay: todayDay.isTaperingDay,
      });
      todayLiveTimeline = liveTl.timeline;
      todayRemainingBreakMinutes = liveTl.breakMinutes;
    }

    todayRemainingTotalMinutes = todayRemainingActiveMinutes + todayRemainingBreakMinutes;
    const origActive = Math.max(1, todayDay.activeStudyMinutes);
    const doneActive = Math.max(0, origActive - todayRemainingActiveMinutes);
    todayCompletionPct =
      todayRemainingActiveMinutes === 0
        ? 100
        : clamp(Math.round((doneActive / origActive) * 100), 0, 99);

    const finishMin = nowMinutesOfDay + todayRemainingTotalMinutes;
    estimatedFinishClock = formatClockMinutes(finishMin);
    finishesPastMidnight = finishMin >= 1440;
    todayOverflowMinutes = Math.max(0, todayRemainingTotalMinutes - remainingMinutesUntilCutoffToday);
  }

  const futureStudyDays = days.slice(1).filter((d) => !d.isRestDay);
  const futureStudyDaysCount = futureStudyDays.length;
  const futureScheduledQuestions = futureStudyDays.reduce((acc, d) => acc + d.targetQuestions, 0);
  const totalRemainingQuestionsAllDays = todayQuestionsRemaining + futureScheduledQuestions;
  const totalRemainingStudyMinutesAllDays =
    remainingVideoEffectiveMinutes + Math.round(totalRemainingQuestionsAllDays * minutesPerQuestion);

  let projectedDailyStudyMinutes = effectiveDailyStudyMinutes;
  let projectedDailyStudyMinutesIfSpilled = effectiveDailyStudyMinutes;
  if (remainingVideoEffectiveMinutes > 0) {
    const futureDrillTarget =
      futureStudyDaysCount >= 30
        ? Math.max(7, Math.round(futureStudyDaysCount * 0.25))
        : futureStudyDaysCount >= 12
        ? Math.max(3, Math.round(futureStudyDaysCount * 0.2))
        : futureStudyDaysCount >= 4
        ? Math.max(1, Math.floor(futureStudyDaysCount * 0.2))
        : 0;
    const futureCoverageDays = Math.max(1, futureStudyDaysCount - futureDrillTarget);
    const todayUsableFraction =
      !todayDay || todayDay.isRestDay || todayRemainingActiveMinutes === 0
        ? 0
        : clamp(
            remainingMinutesUntilCutoffToday / Math.max(60, effectiveDailyStudyMinutes),
            0,
            1
          );
    const effectiveCoverageDaysNow =
      futureStudyDaysCount === 0 ? 1 : Math.max(1, futureCoverageDays + todayUsableFraction);

    const rawLiveDaily = roundUpTo(
      remainingVideoEffectiveMinutes / effectiveCoverageDaysNow / 0.72,
      15
    );
    const rawSpilledDaily = roundUpTo(
      remainingVideoEffectiveMinutes / Math.max(1, futureCoverageDays) / 0.72,
      15
    );
    projectedDailyStudyMinutes =
      studyHoursMode === 'manual' ? effectiveDailyStudyMinutes : Math.max(90, rawLiveDaily);
    projectedDailyStudyMinutesIfSpilled = Math.max(90, rawSpilledDaily);
  }

  const liveMetrics: StudyPlanLiveMetrics = {
    computedAtMs: effectiveNowMs,
    nowClock,
    dailyCutoffTime,
    remainingMinutesUntilCutoffToday,
    todayVideoSegmentsTotal,
    todayVideoSegmentsRemaining,
    todayRemainingVideoMinutes,
    todayQuestionsTarget,
    todayQuestionsDone,
    todayQuestionsRemaining,
    todayRemainingQuizMinutes,
    todayRemainingBreakMinutes,
    todayRemainingActiveMinutes,
    todayRemainingTotalMinutes,
    todayCompletionPct,
    todayIsShiftedToTomorrow,
    estimatedFinishClock,
    finishesPastMidnight,
    todayOverflowMinutes,
    todayLiveTimeline,
    totalRemainingStudyMinutesAllDays,
    totalRemainingQuestionsAllDays,
    futureStudyDaysCount,
    projectedDailyStudyMinutes,
    projectedDailyStudyMinutesIfSpilled,
    projectedCoverageCompleteDate: coverageCompleteDate,
  };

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
    watchedVideoRawMinutes,
    remainingVideoRawMinutes,
    remainingVideoEffectiveMinutes,
    totalVideoCount: curriculum.length,
    completedVideoCount,
    remainingVideoCount,
    totalVideoSegments: totalSegmentsCount,
    completedVideoSegmentsCount: completedSegmentsCount,
    overallVideoProgressPct,
    adaptiveStatus,
    adaptiveMessage,
    allMaterialsCoveredByProgress,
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
    liveMetrics,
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
